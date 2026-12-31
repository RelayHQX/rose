package online.relayhq.rose

import org.json.JSONArray
import org.json.JSONObject

data class RoseWordData(
  val text: String,
  val start: Double,
  val end: Double,
  val join: Boolean = false
) {
  fun toMap(): Map<String, Any?> = mapOf(
    "text" to text,
    "start" to start,
    "end" to end,
    "join" to join
  )
}

/**
 * Formats TinyASR events and maintains committed vs uncommitted dictation state
 * before emitting structured events to React Native.
 */
class RoseEventEmitter(
  private val emitEvent: (name: String, body: Map<String, Any?>) -> Unit
) {
  private val committedWords = mutableListOf<RoseWordData>()
  private var openWords: List<RoseWordData> = emptyList()
  private var tailWords: List<RoseWordData> = emptyList()
  private var activeLanguage: String = ""

  @Synchronized
  fun reset(language: String = "") {
    committedWords.clear()
    openWords = emptyList()
    tailWords = emptyList()
    activeLanguage = language
  }

  @Synchronized
  fun emitRawTinyAsrEvents(jsonArrayStr: String?, isFinal: Boolean = false) {
    if (jsonArrayStr.isNullOrBlank()) return
    val events = JSONArray(jsonArrayStr)
    for (i in 0 until events.length()) {
      val obj = events.optJSONObject(i) ?: continue
      when (obj.optString("type")) {
        "commit" -> {
          val words = parseWords(obj.optJSONArray("words"))
          committedWords.addAll(words)
          openWords = emptyList()
          tailWords = emptyList()
          val committedText = joinWords(committedWords)
          emitEvent(
            "onTranscription",
            mapOf(
              "text" to committedText,
              "committedText" to committedText,
              "partialText" to "",
              "isFinal" to isFinal,
              "phase" to "commit",
              "words" to words.map { it.toMap() },
              "language" to activeLanguage
            )
          )
        }
        "replace" -> {
          val words = parseWords(obj.optJSONArray("words"))
          committedWords.clear()
          committedWords.addAll(words)
          openWords = emptyList()
          tailWords = emptyList()
          val committedText = joinWords(committedWords)
          emitEvent(
            "onTranscription",
            mapOf(
              "text" to committedText,
              "committedText" to committedText,
              "partialText" to "",
              "isFinal" to isFinal,
              "phase" to "replace",
              "words" to words.map { it.toMap() },
              "language" to activeLanguage
            )
          )
        }
        "partial" -> {
          openWords = parseWords(obj.optJSONArray("open"))
          tailWords = parseWords(obj.optJSONArray("tail"))
          val committedText = joinWords(committedWords)
          val combinedOpen = openWords + tailWords
          val partialText = joinWords(combinedOpen)
          emitEvent(
            "onTranscription",
            mapOf(
              "text" to combineTranscript(committedText, partialText),
              "committedText" to committedText,
              "partialText" to partialText,
              "isFinal" to isFinal,
              "phase" to "partial",
              "openWords" to combinedOpen.map { it.toMap() },
              "language" to activeLanguage
            )
          )
        }
        "eou" -> {
          val committedText = joinWords(committedWords)
          val partialText = joinWords(openWords + tailWords)
          emitEvent(
            "onTranscription",
            mapOf(
              "text" to combineTranscript(committedText, partialText),
              "committedText" to committedText,
              "partialText" to partialText,
              "isFinal" to isFinal,
              "phase" to "eou",
              "eouProbability" to obj.optDouble("p", 0.0),
              "timestamp" to obj.optDouble("at", 0.0),
              "language" to activeLanguage
            )
          )
        }
      }
    }
  }

  @Synchronized
  fun emitFinalAndBuildResult(durationMs: Long): Map<String, Any?> {
    openWords = emptyList()
    tailWords = emptyList()
    val committedText = joinWords(committedWords)
    val wordsPayload = committedWords.map { it.toMap() }
    emitEvent(
      "onTranscription",
      mapOf(
        "text" to committedText,
        "committedText" to committedText,
        "partialText" to "",
        "isFinal" to true,
        "phase" to "final",
        "words" to wordsPayload,
        "language" to activeLanguage
      )
    )
    return mapOf(
      "text" to committedText,
      "committedText" to committedText,
      "words" to wordsPayload,
      "language" to activeLanguage,
      "durationMs" to durationMs
    )
  }

  fun emitDownloadProgress(
    modelId: String,
    bytesWritten: Long,
    totalBytes: Long,
    stage: String
  ) {
    val progress = if (totalBytes > 0) {
      (bytesWritten.toDouble() / totalBytes.toDouble()).coerceIn(0.0, 1.0)
    } else {
      -1.0
    }
    emitEvent(
      "onDownloadProgress",
      mapOf(
        "modelId" to modelId,
        "bytesWritten" to bytesWritten,
        "totalBytes" to totalBytes,
        "progress" to progress,
        "stage" to stage
      )
    )
  }

  fun emitFileProgress(progress: Float, positionSeconds: Float) {
    emitEvent(
      "onFileProgress",
      mapOf(
        "progress" to progress.toDouble(),
        "positionSeconds" to positionSeconds.toDouble()
      )
    )
  }

  fun emitStateChange(state: String, language: String? = null) {
    val payload = mutableMapOf<String, Any?>("state" to state)
    if (!language.isNullOrEmpty()) {
      payload["language"] = language
    }
    emitEvent("onStateChange", payload)
  }

  fun emitError(code: String, message: String) {
    emitEvent(
      "onError",
      mapOf(
        "code" to code,
        "message" to message
      )
    )
  }

  companion object {
    fun parseWords(array: JSONArray?): List<RoseWordData> {
      if (array == null) return emptyList()
      val out = ArrayList<RoseWordData>(array.length())
      for (i in 0 until array.length()) {
        val w: JSONObject = array.optJSONObject(i) ?: continue
        out.add(
          RoseWordData(
            text = w.optString("text", ""),
            start = w.optDouble("start", 0.0),
            end = w.optDouble("end", 0.0),
            join = w.optBoolean("join", false)
          )
        )
      }
      return out
    }

    fun joinWords(words: List<RoseWordData>): String {
      val sb = StringBuilder()
      for (w in words) {
        if (w.text.isEmpty()) continue
        val needsSpace = sb.isNotEmpty() && !w.join && !sb.endsWith("\n") && !sb.endsWith(" ")
        if (needsSpace) {
          sb.append(' ')
        }
        sb.append(w.text)
      }
      return sb.toString()
    }

    fun combineTranscript(committedText: String, partialText: String): String {
      if (committedText.isEmpty()) return partialText
      if (partialText.isEmpty()) return committedText
      return if (committedText.endsWith("\n") || committedText.endsWith(" ")) {
        committedText + partialText
      } else {
        "$committedText $partialText"
      }
    }
  }
}
