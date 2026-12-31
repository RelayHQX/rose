package online.relayhq.rose

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Captures 16 kHz mono PCM microphone audio on Android and streams normalized float chunks
 * (`[-1.0, 1.0]`) to the TinyASR engine.
 */
class RoseRecorder(
  private val sampleRate: Int = 16_000,
  private val chunkSamples: Int = 1_600
) {
  private val recording = AtomicBoolean(false)
  private var audioRecord: AudioRecord? = null
  private var recordThread: Thread? = null

  val isRecording: Boolean
    get() = recording.get()

  @SuppressLint("MissingPermission")
  fun start(onAudioChunk: (samples: FloatArray, count: Int) -> Unit, onError: (Throwable) -> Unit) {
    if (recording.getAndSet(true)) {
      throw IllegalStateException("[RECORDING_IN_PROGRESS] Audio recording is already active.")
    }

    val minBufBytes = AudioRecord.getMinBufferSize(
      sampleRate,
      AudioFormat.CHANNEL_IN_MONO,
      AudioFormat.ENCODING_PCM_16BIT
    )
    if (minBufBytes <= 0) {
      recording.set(false)
      throw IllegalStateException("[AUDIO_ERROR] AudioRecord.getMinBufferSize failed ($minBufBytes).")
    }

    val bufferBytes = maxOf(minBufBytes * 2, chunkSamples * 2 * 4)
    val recorder = createAudioRecord(bufferBytes)
      ?: run {
        recording.set(false)
        throw IllegalStateException("[AUDIO_ERROR] Unable to initialize Android AudioRecord at 16 kHz mono.")
      }

    audioRecord = recorder
    try {
      recorder.startRecording()
      if (recorder.recordingState != AudioRecord.RECORDSTATE_RECORDING) {
        throw IllegalStateException("[AUDIO_ERROR] AudioRecord failed to enter recording state.")
      }
    } catch (e: Throwable) {
      recording.set(false)
      runCatching { recorder.release() }
      audioRecord = null
      throw IllegalStateException("[AUDIO_ERROR] Failed to start microphone capture: ${e.message}", e)
    }

    val thread = Thread({
      android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_AUDIO)
      val shortBuf = ShortArray(chunkSamples)
      try {
        while (recording.get()) {
          val read = recorder.read(shortBuf, 0, shortBuf.size)
          if (read > 0) {
            val floatBuf = FloatArray(read)
            for (i in 0 until read) {
              floatBuf[i] = shortBuf[i] / 32768.0f
            }
            onAudioChunk(floatBuf, read)
          } else if (read < 0) {
            if (recording.get()) {
              onError(IllegalStateException("[AUDIO_ERROR] AudioRecord.read returned error code $read"))
            }
            break
          }
        }
      } catch (e: Throwable) {
        if (recording.get()) {
          onError(e)
        }
      }
    }, "RoseAudioRecorder")

    recordThread = thread
    thread.start()
  }

  fun stop() {
    if (!recording.getAndSet(false)) {
      return
    }
    val recorder = audioRecord
    val thread = recordThread
    audioRecord = null
    recordThread = null

    if (recorder != null) {
      runCatching {
        if (recorder.recordingState == AudioRecord.RECORDSTATE_RECORDING) {
          recorder.stop()
        }
      }
    }
    if (thread != null && thread != Thread.currentThread()) {
      runCatching { thread.join(2_000) }
    }
    if (recorder != null) {
      runCatching { recorder.release() }
    }
  }

  @SuppressLint("MissingPermission")
  private fun createAudioRecord(bufferBytes: Int): AudioRecord? {
    val sources = intArrayOf(
      MediaRecorder.AudioSource.VOICE_RECOGNITION,
      MediaRecorder.AudioSource.MIC
    )
    for (source in sources) {
      val candidate = runCatching {
        AudioRecord(
          source,
          sampleRate,
          AudioFormat.CHANNEL_IN_MONO,
          AudioFormat.ENCODING_PCM_16BIT,
          bufferBytes
        )
      }.getOrNull()
      if (candidate != null && candidate.state == AudioRecord.STATE_INITIALIZED) {
        return candidate
      }
      runCatching { candidate?.release() }
    }
    return null
  }
}
