package online.relayhq.rose

import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.zip.GZIPInputStream

data class RoseAssetSpec(
  val id: String,
  val name: String,
  val file: String,
  val url: String,
  val compression: String,
  val compressedSha256: String?,
  val compressedSize: Long,
  val sha256: String,
  val size: Long,
  val license: String?,
  val defaultLanguage: String = "",
  val languages: List<String> = emptyList()
)

data class ResolvedLoadPaths(
  val modelId: String,
  val asrPath: String,
  val vadPath: String,
  val paraPath: String?
)

/**
 * Manages the Rose model catalogue, downloads, SHA-256 checksum verification,
 * gzip decompression, and local disk storage.
 */
class RoseModelManager(
  private val modelsDir: File,
  manifestJson: String,
  private val emitter: RoseEventEmitter
) {
  private val supporting = mutableMapOf<String, RoseAssetSpec>()
  private val models = mutableListOf<RoseAssetSpec>()

  init {
    if (!modelsDir.exists()) {
      modelsDir.mkdirs()
    }
    parseManifest(manifestJson)
  }

  private fun parseManifest(manifestJson: String) {
    val root = JSONObject(manifestJson)
    val supObj = root.optJSONObject("supporting")
    if (supObj != null) {
      for (key in supObj.keys()) {
        val item = supObj.optJSONObject(key) ?: continue
        supporting[key] = parseAssetSpec(item)
      }
    }
    val modelsArr = root.optJSONArray("models") ?: JSONArray()
    for (i in 0 until modelsArr.length()) {
      val item = modelsArr.optJSONObject(i) ?: continue
      val langsArr = item.optJSONArray("languages") ?: JSONArray()
      val langs = mutableListOf<String>()
      for (j in 0 until langsArr.length()) {
        val code = langsArr.optString(j)
        if (code.isNotEmpty()) langs.add(code)
      }
      models.add(
        parseAssetSpec(item).copy(
          defaultLanguage = item.optString("defaultLanguage", item.optString("id")),
          languages = langs
        )
      )
    }
  }

  private fun parseAssetSpec(obj: JSONObject): RoseAssetSpec {
    return RoseAssetSpec(
      id = obj.getString("id"),
      name = obj.optString("name", obj.getString("id")),
      file = obj.getString("file"),
      url = obj.getString("url"),
      compression = obj.optString("compression", "none"),
      compressedSha256 = obj.optString("compressedSha256", "").ifEmpty { null },
      compressedSize = obj.optLong("compressedSize", -1L),
      sha256 = obj.getString("sha256"),
      size = obj.getLong("size"),
      license = obj.optString("license", "").ifEmpty { null }
    )
  }

  fun findModel(idOrLanguage: String): RoseAssetSpec? {
    val needle = idOrLanguage.trim().lowercase()
    return models.firstOrNull { m ->
      m.id.lowercase() == needle || m.languages.any { it.lowercase() == needle }
    }
  }

  fun listModels(loadedModelId: String?): List<Map<String, Any?>> {
    return models.map { m ->
      val file = File(modelsDir, m.file)
      val installed = isAssetValid(file, m.sha256, m.size)
      mapOf(
        "id" to m.id,
        "name" to m.name,
        "defaultLanguage" to m.defaultLanguage,
        "languages" to m.languages,
        "file" to m.file,
        "url" to m.url,
        "compression" to m.compression,
        "compressedSha256" to m.compressedSha256,
        "compressedSize" to (if (m.compressedSize >= 0) m.compressedSize else null),
        "sha256" to m.sha256,
        "size" to m.size,
        "license" to m.license,
        "installed" to installed,
        "loaded" to (loadedModelId != null && loadedModelId.equals(m.id, ignoreCase = true)),
        "localPath" to (if (installed) file.absolutePath else null)
      )
    }
  }

  fun downloadModel(
    modelIdOrLanguage: String,
    overrideUrl: String? = null,
    overrideSha256: String? = null,
    includeParagraphModel: Boolean = false,
    loadedModelId: String? = null
  ): Map<String, Any?> {
    val target = findModel(modelIdOrLanguage)
      ?: throw IllegalArgumentException("[MODEL_NOT_FOUND] Model '$modelIdOrLanguage' not found in Rose manifest.")

    val vad = supporting["vad"]
      ?: throw IllegalStateException("[MODEL_NOT_FOUND] Required Silero VAD entry missing from manifest.")

    ensureAssetDownloaded(vad, null, null)

    if (includeParagraphModel) {
      supporting["par"]?.let { ensureAssetDownloaded(it, null, null) }
    }

    val effectiveSpec = target.copy(
      url = overrideUrl?.takeIf { it.isNotBlank() } ?: target.url,
      sha256 = overrideSha256?.takeIf { it.isNotBlank() } ?: target.sha256,
      compressedSha256 = if (!overrideUrl.isNullOrBlank() || !overrideSha256.isNullOrBlank()) null else target.compressedSha256
    )

    ensureAssetDownloaded(effectiveSpec, null, null)

    return listModels(loadedModelId).first { it["id"] == target.id }
  }

  fun resolveLoadPaths(modelIdOrLanguage: String, enableParagraphSegmentation: Boolean): ResolvedLoadPaths {
    val target = findModel(modelIdOrLanguage)
      ?: throw IllegalArgumentException("[MODEL_NOT_FOUND] Model '$modelIdOrLanguage' not found in Rose manifest.")

    val vad = supporting["vad"]
      ?: throw IllegalStateException("[MODEL_NOT_FOUND] Required Silero VAD entry missing from manifest.")

    val asrFile = File(modelsDir, target.file)
    val vadFile = File(modelsDir, vad.file)

    if (!isAssetValid(asrFile, target.sha256, target.size)) {
      throw IllegalStateException("[MODEL_NOT_DOWNLOADED] Model '${target.id}' is not downloaded or failed verification. Call Rose.models.download('${target.id}') first.")
    }
    if (!isAssetValid(vadFile, vad.sha256, vad.size)) {
      throw IllegalStateException("[MODEL_NOT_DOWNLOADED] Silero VAD model is not downloaded or failed verification.")
    }

    var paraPath: String? = null
    if (enableParagraphSegmentation) {
      val par = supporting["par"]
      if (par != null) {
        val parFile = File(modelsDir, par.file)
        if (isAssetValid(parFile, par.sha256, par.size)) {
          paraPath = parFile.absolutePath
        }
      }
    }

    return ResolvedLoadPaths(
      modelId = target.id,
      asrPath = asrFile.absolutePath,
      vadPath = vadFile.absolutePath,
      paraPath = paraPath
    )
  }

  fun deleteModel(modelIdOrLanguage: String) {
    val target = findModel(modelIdOrLanguage)
      ?: throw IllegalArgumentException("[MODEL_NOT_FOUND] Model '$modelIdOrLanguage' not found in Rose manifest.")
    val file = File(modelsDir, target.file)
    if (file.exists()) {
      file.delete()
    }
  }

  private fun ensureAssetDownloaded(
    spec: RoseAssetSpec,
    unused1: String?,
    unused2: String?
  ) {
    val destFile = File(modelsDir, spec.file)
    if (isAssetValid(destFile, spec.sha256, spec.size)) {
      emitter.emitDownloadProgress(spec.id, spec.size, spec.size, "complete")
      return
    }

    val downloadFile = File(modelsDir, "${spec.file}.download.tmp")
    val extractFile = File(modelsDir, "${spec.file}.extract.tmp")

    try {
      downloadToFile(spec.id, spec.url, downloadFile, spec.compressedSize)

      if (!spec.compressedSha256.isNullOrBlank()) {
        emitter.emitDownloadProgress(spec.id, downloadFile.length(), downloadFile.length(), "verifying")
        val gotCompressed = sha256Hex(downloadFile)
        if (!gotCompressed.equals(spec.compressedSha256, ignoreCase = true)) {
          throw IllegalStateException(
            "[CHECKSUM_MISMATCH] Compressed SHA-256 mismatch for ${spec.file}: expected ${spec.compressedSha256}, got $gotCompressed"
          )
        }
      }

      if (spec.compression.equals("gzip", ignoreCase = true)) {
        emitter.emitDownloadProgress(spec.id, 0, spec.size, "extracting")
        gunzip(downloadFile, extractFile)
        downloadFile.delete()
      } else {
        if (!downloadFile.renameTo(extractFile)) {
          downloadFile.copyTo(extractFile, overwrite = true)
          downloadFile.delete()
        }
      }

      emitter.emitDownloadProgress(spec.id, extractFile.length(), spec.size, "verifying")
      val gotSha = sha256Hex(extractFile)
      if (!gotSha.equals(spec.sha256, ignoreCase = true)) {
        throw IllegalStateException(
          "[CHECKSUM_MISMATCH] SHA-256 mismatch for ${spec.file}: expected ${spec.sha256}, got $gotSha"
        )
      }
      if (spec.size > 0 && extractFile.length() != spec.size) {
        throw IllegalStateException(
          "[CHECKSUM_MISMATCH] File size mismatch for ${spec.file}: expected ${spec.size}, got ${extractFile.length()}"
        )
      }

      if (destFile.exists()) {
        destFile.delete()
      }
      if (!extractFile.renameTo(destFile)) {
        extractFile.copyTo(destFile, overwrite = true)
        extractFile.delete()
      }

      emitter.emitDownloadProgress(spec.id, destFile.length(), destFile.length(), "complete")
    } finally {
      if (downloadFile.exists()) downloadFile.delete()
      if (extractFile.exists()) extractFile.delete()
    }
  }

  private fun downloadToFile(
    modelId: String,
    urlStr: String,
    outFile: File,
    expectedSizeHint: Long
  ) {
    var currentUrl = urlStr
    var redirects = 0
    var connection: HttpURLConnection? = null

    try {
      while (redirects < 6) {
        val url = URL(currentUrl)
        val conn = (url.openConnection() as HttpURLConnection).apply {
          connectTimeout = 20_000
          readTimeout = 60_000
          instanceFollowRedirects = false
          setRequestProperty("User-Agent", "RoseSDK/0.1.0")
        }
        conn.connect()
        val code = conn.responseCode
        if (code in 300..399) {
          val location = conn.getHeaderField("Location")
          conn.disconnect()
          if (location.isNullOrBlank()) {
            throw IllegalStateException("[DOWNLOAD_FAILED] Redirect without Location header from $currentUrl")
          }
          currentUrl = URL(url, location).toString()
          redirects++
          continue
        }
        if (code !in 200..299) {
          conn.disconnect()
          throw IllegalStateException("[DOWNLOAD_FAILED] HTTP $code while downloading $currentUrl")
        }
        connection = conn
        break
      }

      val conn = connection
        ?: throw IllegalStateException("[DOWNLOAD_FAILED] Too many redirects downloading $urlStr")

      val contentLength = conn.contentLengthLong.let { if (it > 0) it else expectedSizeHint }
      var written = 0L
      var lastEmitBytes = 0L
      val buf = ByteArray(64 * 1024)

      BufferedInputStream(conn.inputStream).use { input ->
        FileOutputStream(outFile).use { output ->
          while (true) {
            val read = input.read(buf)
            if (read <= 0) break
            output.write(buf, 0, read)
            written += read
            if (written - lastEmitBytes >= 256 * 1024) {
              lastEmitBytes = written
              emitter.emitDownloadProgress(modelId, written, contentLength, "downloading")
            }
          }
        }
      }
      emitter.emitDownloadProgress(modelId, written, contentLength, "downloading")
    } catch (e: Exception) {
      if (e is IllegalStateException && e.message?.startsWith("[") == true) throw e
      throw IllegalStateException("[DOWNLOAD_FAILED] Failed to download $urlStr: ${e.message}", e)
    } finally {
      connection?.disconnect()
    }
  }

  private fun gunzip(src: File, dst: File) {
    val buf = ByteArray(64 * 1024)
    GZIPInputStream(BufferedInputStream(FileInputStream(src))).use { gz ->
      FileOutputStream(dst).use { out ->
        while (true) {
          val n = gz.read(buf)
          if (n <= 0) break
          out.write(buf, 0, n)
        }
      }
    }
  }

  private fun isAssetValid(file: File, expectedSha256: String, expectedSize: Long): Boolean {
    if (!file.exists() || !file.isFile) return false
    if (expectedSize > 0 && file.length() != expectedSize) return false
    if (expectedSha256.isBlank()) return true
    return sha256Hex(file).equals(expectedSha256, ignoreCase = true)
  }

  private fun sha256Hex(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    val buf = ByteArray(128 * 1024)
    FileInputStream(file).use { input ->
      while (true) {
        val n = input.read(buf)
        if (n <= 0) break
        digest.update(buf, 0, n)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }
}
