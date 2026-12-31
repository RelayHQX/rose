package online.relayhq.rose

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import org.json.JSONArray
import java.io.File
import java.io.FileInputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.Future
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Coordinates TinyASR model lifecycle, live audio streaming sessions, and chunked file transcription
 * on a dedicated single-thread executor.
 */
class RoseEngine(
  private val emitter: RoseEventEmitter
) {
  private val executor = Executors.newSingleThreadExecutor { r ->
    Thread(r, "RoseTinyAsrWorker").apply { isDaemon = true }
  }
  private val recorder = RoseRecorder()
  private val sessionCancelled = AtomicBoolean(false)

  @Volatile
  var loadedModelId: String? = null
    private set

  @Volatile
  private var modelHandle: Long = 0L

  @Volatile
  private var sessionHandle: Long = 0L

  @Volatile
  private var sessionStartedAtMs: Long = 0L

  @Volatile
  private var sessionLanguage: String = ""

  private fun <T> runOnWorker(block: () -> T): T {
    val future: Future<T> = executor.submit(Callable { block() })
    return try {
      future.get()
    } catch (e: java.util.concurrent.ExecutionException) {
      throw e.cause ?: e
    }
  }

  fun loadModel(
    modelId: String,
    asrPath: String,
    vadPath: String,
    paraPath: String?,
    threads: Int
  ): List<String> = runOnWorker {
    if (sessionHandle != 0L || recorder.isRecording) {
      throw IllegalStateException("[RECORDING_IN_PROGRESS] Cannot switch models while recording is active.")
    }
    if (modelHandle != 0L) {
      nativeFreeModel(modelHandle)
      modelHandle = 0L
      loadedModelId = null
    }

    val handle = nativeLoadModel(asrPath, vadPath, paraPath, threads)
    if (handle == 0L) {
      throw IllegalStateException("[MODEL_LOAD_FAILED] TinyASR returned a null model handle.")
    }
    modelHandle = handle
    loadedModelId = modelId
    nativeGetModelLanguages(handle).toList()
  }

  fun unloadModel() = runOnWorker {
    if (recorder.isRecording) {
      recorder.stop()
    }
    if (sessionHandle != 0L) {
      nativeSessionFree(sessionHandle)
      sessionHandle = 0L
    }
    if (modelHandle != 0L) {
      nativeFreeModel(modelHandle)
      modelHandle = 0L
    }
    loadedModelId = null
  }

  fun start(
    language: String,
    beam: Int,
    lowCpu: Boolean,
    contextTitle: String?,
    contextDescription: String?,
    contextCaption: String?,
    contextScore: Float
  ) {
    if (recorder.isRecording) {
      throw IllegalStateException("[RECORDING_IN_PROGRESS] Dictation is already running.")
    }

    runOnWorker {
      if (modelHandle == 0L) {
        throw IllegalStateException("[MODEL_NOT_LOADED] No model is loaded. Call Rose.models.load(...) first.")
      }
      if (sessionHandle != 0L) {
        nativeSessionFree(sessionHandle)
        sessionHandle = 0L
      }
      val session = nativeSessionNew(modelHandle, language, beam, lowCpu)
      if (session == 0L) {
        throw IllegalStateException("[NATIVE_ERROR] Failed to create TinyASR session.")
      }
      if (!contextTitle.isNullOrEmpty() || !contextDescription.isNullOrEmpty() || !contextCaption.isNullOrEmpty()) {
        nativeSessionSetContext(session, contextTitle, contextDescription, contextCaption, contextScore)
      }
      sessionHandle = session
      sessionLanguage = language
      sessionCancelled.set(false)
      sessionStartedAtMs = System.currentTimeMillis()
      emitter.reset(language)
    }

    emitter.emitStateChange("recording", language)

    try {
      recorder.start(
        onAudioChunk = { samples, count ->
          executor.execute {
            val handle = sessionHandle
            if (handle != 0L && !sessionCancelled.get()) {
              val json = nativeSessionPush(handle, samples, count)
              emitter.emitRawTinyAsrEvents(json, isFinal = false)
            }
          }
        },
        onError = { err ->
          emitter.emitError("AUDIO_ERROR", err.message ?: "Microphone capture error")
        }
      )
    } catch (e: Throwable) {
      runOnWorker {
        if (sessionHandle != 0L) {
          nativeSessionFree(sessionHandle)
          sessionHandle = 0L
        }
      }
      emitter.emitStateChange("ready")
      throw e
    }
  }

  fun stop(): Map<String, Any?> {
    if (!recorder.isRecording && sessionHandle == 0L) {
      throw IllegalStateException("[NOT_RECORDING] No active dictation session to stop.")
    }
    emitter.emitStateChange("stopping", sessionLanguage)
    recorder.stop()

    return runOnWorker {
      val handle = sessionHandle
      if (handle == 0L) {
        throw IllegalStateException("[NOT_RECORDING] No active dictation session.")
      }
      try {
        val json = nativeSessionFinish(handle)
        emitter.emitRawTinyAsrEvents(json, isFinal = true)
        val durationMs = (System.currentTimeMillis() - sessionStartedAtMs).coerceAtLeast(0L)
        emitter.emitFinalAndBuildResult(durationMs)
      } finally {
        nativeSessionFree(handle)
        sessionHandle = 0L
        emitter.emitStateChange("ready")
      }
    }
  }

  fun cancel() {
    sessionCancelled.set(true)
    recorder.stop()
    runOnWorker {
      if (sessionHandle != 0L) {
        nativeSessionFree(sessionHandle)
        sessionHandle = 0L
      }
      emitter.reset()
      emitter.emitStateChange("ready")
    }
  }

  fun transcribeFile(
    rawPath: String,
    language: String,
    beam: Int,
    contextTitle: String?,
    contextDescription: String?,
    contextCaption: String?,
    contextScore: Float
  ): Map<String, Any?> {
    val file = resolveLocalFile(rawPath)
    if (!file.exists() || !file.isFile) {
      throw IllegalArgumentException("[INVALID_ARGUMENT] Audio file not found: $rawPath")
    }

    emitter.emitStateChange("transcribing_file", language)
    try {
      val pcm16k = decodeAudioTo16kMonoFloat(file)
      val durationSeconds = pcm16k.size.toDouble() / TARGET_SAMPLE_RATE.toDouble()

      return runOnWorker {
        if (modelHandle == 0L) {
          throw IllegalStateException("[MODEL_NOT_LOADED] No model is loaded. Call Rose.models.load(...) first.")
        }
        val fileHandle = nativeFileNew(modelHandle, language, beam)
        if (fileHandle == 0L) {
          throw IllegalStateException("[NATIVE_ERROR] Failed to create file transcription session.")
        }

        val allWords = mutableListOf<RoseWordData>()
        try {
          if (!contextTitle.isNullOrEmpty() || !contextDescription.isNullOrEmpty() || !contextCaption.isNullOrEmpty()) {
            nativeFileSetContext(fileHandle, contextTitle, contextDescription, contextCaption, contextScore)
          }

          val chunkSize = 16_000 * 2 // 2 seconds per push
          var offset = 0
          while (offset < pcm16k.size) {
            val len = minOf(chunkSize, pcm16k.size - offset)
            val slice = pcm16k.copyOfRange(offset, offset + len)
            nativeFilePush(fileHandle, slice, len)
            offset += len

            while (true) {
              val pieceJson = nativeFileNext(fileHandle) ?: break
              allWords.addAll(RoseEventEmitter.parseWords(JSONArray(pieceJson)))
              emitter.emitFileProgress(
                nativeFileProgress(fileHandle),
                nativeFilePosition(fileHandle)
              )
            }
          }

          nativeFileFinish(fileHandle)
          while (true) {
            val pieceJson = nativeFileNext(fileHandle) ?: break
            allWords.addAll(RoseEventEmitter.parseWords(JSONArray(pieceJson)))
            emitter.emitFileProgress(
              nativeFileProgress(fileHandle),
              nativeFilePosition(fileHandle)
            )
          }

          val text = RoseEventEmitter.joinWords(allWords)
          mapOf(
            "text" to text,
            "words" to allWords.map { it.toMap() },
            "language" to language,
            "durationSeconds" to durationSeconds
          )
        } finally {
          nativeFileFree(fileHandle)
        }
      }
    } finally {
      emitter.emitStateChange("ready")
    }
  }

  fun release() {
    sessionCancelled.set(true)
    recorder.stop()
    runOnWorker {
      if (sessionHandle != 0L) {
        nativeSessionFree(sessionHandle)
        sessionHandle = 0L
      }
      if (modelHandle != 0L) {
        nativeFreeModel(modelHandle)
        modelHandle = 0L
      }
      loadedModelId = null
      emitter.reset()
      emitter.emitStateChange("uninitialized")
    }
  }

  private fun resolveLocalFile(rawPath: String): File {
    return if (rawPath.startsWith("file://")) {
      File(Uri.parse(rawPath).path ?: rawPath.removePrefix("file://"))
    } else {
      File(rawPath)
    }
  }

  private fun decodeAudioTo16kMonoFloat(file: File): FloatArray {
    if (isWavFile(file)) {
      return decodeWavTo16kMonoFloat(file)
    }
    return decodeWithMediaCodec(file)
  }

  private fun isWavFile(file: File): Boolean {
    if (file.length() < 12) return false
    val header = ByteArray(12)
    FileInputStream(file).use { it.read(header) }
    return header[0] == 'R'.code.toByte() &&
      header[1] == 'I'.code.toByte() &&
      header[2] == 'F'.code.toByte() &&
      header[3] == 'F'.code.toByte() &&
      header[8] == 'W'.code.toByte() &&
      header[9] == 'A'.code.toByte() &&
      header[10] == 'V'.code.toByte() &&
      header[11] == 'E'.code.toByte()
  }

  private fun decodeWavTo16kMonoFloat(file: File): FloatArray {
    val bytes = file.readBytes()
    val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
    var pos = 12
    var audioFormat = 1
    var channels = 1
    var sampleRate = TARGET_SAMPLE_RATE
    var bitsPerSample = 16
    var dataOffset = -1
    var dataSize = 0

    while (pos + 8 <= bytes.size) {
      val chunkId = String(bytes, pos, 4, Charsets.US_ASCII)
      val chunkSize = buf.getInt(pos + 4)
      val payloadPos = pos + 8
      if (chunkSize < 0 || payloadPos + chunkSize > bytes.size) break

      if (chunkId == "fmt " && chunkSize >= 16) {
        audioFormat = buf.getShort(payloadPos).toInt() and 0xFFFF
        channels = buf.getShort(payloadPos + 2).toInt() and 0xFFFF
        sampleRate = buf.getInt(payloadPos + 4)
        bitsPerSample = buf.getShort(payloadPos + 14).toInt() and 0xFFFF
      } else if (chunkId == "data") {
        dataOffset = payloadPos
        dataSize = chunkSize
        break
      }
      pos = payloadPos + chunkSize + (chunkSize and 1)
    }

    if (dataOffset < 0 || dataSize <= 0) {
      throw IllegalArgumentException("[AUDIO_ERROR] Invalid WAV file (missing data chunk): ${file.name}")
    }
    if (channels <= 0 || sampleRate <= 0) {
      throw IllegalArgumentException("[AUDIO_ERROR] Invalid WAV stream metadata.")
    }

    val bytesPerSample = bitsPerSample / 8
    val totalFrames = dataSize / (bytesPerSample * channels)
    val mono = FloatArray(totalFrames)

    for (frame in 0 until totalFrames) {
      var sum = 0.0f
      for (ch in 0 until channels) {
        val samplePos = dataOffset + (frame * channels + ch) * bytesPerSample
        val sample = when {
          audioFormat == 3 && bitsPerSample == 32 -> buf.getFloat(samplePos)
          audioFormat == 1 && bitsPerSample == 16 -> buf.getShort(samplePos) / 32768.0f
          audioFormat == 1 && bitsPerSample == 8 -> ((bytes[samplePos].toInt() and 0xFF) - 128) / 128.0f
          else -> throw IllegalArgumentException("[AUDIO_ERROR] Unsupported WAV encoding (format=$audioFormat, bits=$bitsPerSample)")
        }
        sum += sample
      }
      mono[frame] = sum / channels.toFloat()
    }

    return resampleTo16k(mono, sampleRate)
  }

  private fun decodeWithMediaCodec(file: File): FloatArray {
    val extractor = MediaExtractor()
    var codec: MediaCodec? = null
    try {
      extractor.setDataSource(file.absolutePath)
      var trackIndex = -1
      var trackFormat: MediaFormat? = null
      for (i in 0 until extractor.trackCount) {
        val fmt = extractor.getTrackFormat(i)
        val mime = fmt.getString(MediaFormat.KEY_MIME) ?: ""
        if (mime.startsWith("audio/")) {
          trackIndex = i
          trackFormat = fmt
          break
        }
      }
      if (trackIndex < 0 || trackFormat == null) {
        throw IllegalArgumentException("[AUDIO_ERROR] No audio track found in ${file.name}")
      }

      extractor.selectTrack(trackIndex)
      val mime = trackFormat.getString(MediaFormat.KEY_MIME)!!
      var sampleRate = trackFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE)
      var channels = trackFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT)

      codec = MediaCodec.createDecoderByType(mime)
      codec.configure(trackFormat, null, null, 0)
      codec.start()

      val bufferInfo = MediaCodec.BufferInfo()
      val chunks = mutableListOf<FloatArray>()
      var totalSamples = 0
      var sawInputEOS = false
      var sawOutputEOS = false

      while (!sawOutputEOS) {
        if (!sawInputEOS) {
          val inIdx = codec.dequeueInputBuffer(10_000)
          if (inIdx >= 0) {
            val inBuf = codec.getInputBuffer(inIdx)!!
            val sampleSize = extractor.readSampleData(inBuf, 0)
            if (sampleSize < 0) {
              codec.queueInputBuffer(inIdx, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              sawInputEOS = true
            } else {
              codec.queueInputBuffer(inIdx, 0, sampleSize, extractor.sampleTime, 0)
              extractor.advance()
            }
          }
        }

        val outIdx = codec.dequeueOutputBuffer(bufferInfo, 10_000)
        if (outIdx >= 0) {
          val outBuf = codec.getOutputBuffer(outIdx)
          if (outBuf != null && bufferInfo.size > 0) {
            outBuf.position(bufferInfo.offset)
            outBuf.limit(bufferInfo.offset + bufferInfo.size)
            val shortCount = bufferInfo.size / 2
            val shorts = ShortArray(shortCount)
            outBuf.order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(shorts)
            val frames = shortCount / maxOf(channels, 1)
            val mono = FloatArray(frames)
            for (f in 0 until frames) {
              var sum = 0.0f
              for (ch in 0 until channels) {
                sum += shorts[f * channels + ch] / 32768.0f
              }
              mono[f] = sum / channels.toFloat()
            }
            chunks.add(mono)
            totalSamples += mono.size
          }
          codec.releaseOutputBuffer(outIdx, false)
          if ((bufferInfo.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
            sawOutputEOS = true
          }
        } else if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
          val outFmt = codec.outputFormat
          if (outFmt.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
            sampleRate = outFmt.getInteger(MediaFormat.KEY_SAMPLE_RATE)
          }
          if (outFmt.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
            channels = outFmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
          }
        }
      }

      val combined = FloatArray(totalSamples)
      var offset = 0
      for (chunk in chunks) {
        System.arraycopy(chunk, 0, combined, offset, chunk.size)
        offset += chunk.size
      }
      return resampleTo16k(combined, sampleRate)
    } finally {
      runCatching { codec?.stop() }
      runCatching { codec?.release() }
      runCatching { extractor.release() }
    }
  }

  private fun resampleTo16k(samples: FloatArray, srcRate: Int): FloatArray {
    if (srcRate == TARGET_SAMPLE_RATE || samples.isEmpty()) {
      return samples
    }
    val ratio = srcRate.toDouble() / TARGET_SAMPLE_RATE.toDouble()
    val outLen = maxOf(1, (samples.size / ratio).toInt())
    val out = FloatArray(outLen)
    for (i in 0 until outLen) {
      val srcPos = i * ratio
      val idx0 = srcPos.toInt().coerceIn(0, samples.size - 1)
      val idx1 = minOf(idx0 + 1, samples.size - 1)
      val frac = (srcPos - idx0).toFloat()
      out[i] = samples[idx0] * (1.0f - frac) + samples[idx1] * frac
    }
    return out
  }

  companion object {
    private const val TARGET_SAMPLE_RATE = 16_000

    init {
      System.loadLibrary("rose_jni")
    }

    @JvmStatic external fun nativeVersion(): Int
    @JvmStatic external fun nativePinBigCores(): Int
    @JvmStatic external fun nativeLoadModel(asrPath: String, vadPath: String, paraPath: String?, threads: Int): Long
    @JvmStatic external fun nativeFreeModel(modelHandle: Long)
    @JvmStatic external fun nativeGetChunkMs(modelHandle: Long): Int
    @JvmStatic external fun nativeGetModelLanguages(modelHandle: Long): Array<String>
    @JvmStatic external fun nativeSessionNew(modelHandle: Long, language: String, beam: Int, lowCpu: Boolean): Long
    @JvmStatic external fun nativeSessionSetContext(sessionHandle: Long, title: String?, description: String?, caption: String?, score: Float)
    @JvmStatic external fun nativeSessionPush(sessionHandle: Long, pcm: FloatArray, count: Int): String?
    @JvmStatic external fun nativeSessionFinish(sessionHandle: Long): String?
    @JvmStatic external fun nativeSessionFree(sessionHandle: Long)
    @JvmStatic external fun nativeFileNew(modelHandle: Long, language: String, beam: Int): Long
    @JvmStatic external fun nativeFileSetContext(fileHandle: Long, title: String?, description: String?, caption: String?, score: Float)
    @JvmStatic external fun nativeFilePush(fileHandle: Long, pcm: FloatArray, count: Int)
    @JvmStatic external fun nativeFileFinish(fileHandle: Long)
    @JvmStatic external fun nativeFileNext(fileHandle: Long): String?
    @JvmStatic external fun nativeFileProgress(fileHandle: Long): Float
    @JvmStatic external fun nativeFilePosition(fileHandle: Long): Float
    @JvmStatic external fun nativeFileFree(fileHandle: Long)
  }
}
