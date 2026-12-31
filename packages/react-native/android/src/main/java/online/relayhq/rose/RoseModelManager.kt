package online.relayhq.rose

import android.content.Context
import android.net.Uri
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.zip.GZIPInputStream

data class RoseAssetSpec(
  val id: String,
  val name: String,
  val file: String,
  val url: String,
  val mirrors: List<String> = emptyList(),
  val compression: String = "none",
  val compressedSha256: String? = null,
  val compressedSize: Long = -1L,
  val sha256: String = "",
  val size: Long = 0L,
  val license: String? = null,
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
 * Manages the Rose model catalogue, persistent on-device model storage, mirror fallbacks,
 * local model import, SHA-256 checksum verification, and custom model sources.
 */
class RoseModelManager(
  private val modelsDir: File,
  manifestJson: String,
  private val emitter: RoseEventEmitter,
  private val appContext: Context? = null,
  manifestUrl: String? = null
) {
  private val supporting = mutableMapOf<String, RoseAssetSpec>()
  private val models = mutableListOf<RoseAssetSpec>()

  init {
    if (!modelsDir.exists()) {
      modelsDir.mkdirs()
    }
    val effectiveJson = resolveManifestJson(manifestJson, manifestUrl)
    parseManifest(effectiveJson)
    loadPersistedCustomModels()
  }

  private fun resolveManifestJson(fallbackJson: String, manifestUrl: String?): String {
    if (manifestUrl.isNullOrBlank()) {
      return fallbackJson
    }
    val cacheFile = File(modelsDir, "manifest.cache.json")
    return try {
      val fetched = fetchUrlText(manifestUrl)
      JSONObject(fetched) // validate JSON before caching
      cacheFile.writeText(fetched, Charsets.UTF_8)
      fetched
    } catch (_: Throwable) {
      if (cacheFile.exists()) cacheFile.readText(Charsets.UTF_8) else fallbackJson
    }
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
      upsertModelSpec(parseModelEntry(item))
    }
  }

  private fun parseModelEntry(item: JSONObject): RoseAssetSpec {
    val langsArr = item.optJSONArray("languages") ?: JSONArray()
    val langs = mutableListOf<String>()
    for (j in 0 until langsArr.length()) {
      val code = langsArr.optString(j)
      if (code.isNotEmpty()) langs.add(code)
    }
    return parseAssetSpec(item).copy(
      defaultLanguage = item.optString("defaultLanguage", item.optString("id")),
      languages = langs
    )
  }

  private fun parseAssetSpec(obj: JSONObject): RoseAssetSpec {
    val mirrorsArr = obj.optJSONArray("mirrors") ?: JSONArray()
    val mirrors = mutableListOf<String>()
    for (i in 0 until mirrorsArr.length()) {
      val u = mirrorsArr.optString(i)
      if (u.isNotBlank()) mirrors.add(u)
    }
    return RoseAssetSpec(
      id = obj.getString("id"),
      name = obj.optString("name", obj.getString("id")),
      file = obj.getString("file"),
      url = obj.getString("url"),
      mirrors = mirrors,
      compression = obj.optString("compression", "none"),
      compressedSha256 = obj.optString("compressedSha256", "").ifEmpty { null },
      compressedSize = obj.optLong("compressedSize", -1L),
      sha256 = obj.optString("sha256", ""),
      size = obj.optLong("size", 0L),
      license = obj.optString("license", "").ifEmpty { null }
    )
  }

  private fun upsertModelSpec(spec: RoseAssetSpec) {
    val idx = models.indexOfFirst { it.id.equals(spec.id, ignoreCase = true) }
    if (idx >= 0) {
      models[idx] = spec
    } else {
      models.add(spec)
    }
  }

  private fun loadPersistedCustomModels() {
    val customFile = File(modelsDir, "custom-models.json")
    if (!customFile.exists()) return
    runCatching {
      val arr = JSONArray(customFile.readText(Charsets.UTF_8))
      for (i in 0 until arr.length()) {
        val obj = arr.optJSONObject(i) ?: continue
        upsertModelSpec(parseModelEntry(obj))
      }
    }
  }

  @Synchronized
  fun registerModels(modelsJson: String, loadedModelId: String?): List<Map<String, Any?>> {
    val arr = JSONArray(modelsJson)
    val customFile = File(modelsDir, "custom-models.json")
    val existingCustom = if (customFile.exists()) {
      runCatching { JSONArray(customFile.readText(Charsets.UTF_8)) }.getOrElse { JSONArray() }
    } else {
      JSONArray()
    }

    val customById = LinkedHashMap<String, JSONObject>()
    for (i in 0 until existingCustom.length()) {
      val obj = existingCustom.optJSONObject(i) ?: continue
      customById[obj.optString("id").lowercase()] = obj
    }

    for (i in 0 until arr.length()) {
      val obj = arr.optJSONObject(i) ?: continue
      val spec = parseModelEntry(obj)
      upsertModelSpec(spec)
      customById[spec.id.lowercase()] = obj
    }

    val merged = JSONArray()
    for (obj in customById.values) {
      merged.put(obj)
    }
    customFile.writeText(merged.toString(2), Charsets.UTF_8)
    return listModels(loadedModelId)
  }

  fun findModel(idOrLanguage: String): RoseAssetSpec? {
    val needle = idOrLanguage.trim().lowercase()
    return models.firstOrNull { it.id.lowercase() == needle }
      ?: models.firstOrNull { m -> m.languages.any { it.lowercase() == needle } }
  }

  @Synchronized
  fun listModels(loadedModelId: String?): List<Map<String, Any?>> {
    return models.map { m -> modelToMap(m, loadedModelId) }
  }

  private fun modelToMap(m: RoseAssetSpec, loadedModelId: String?): Map<String, Any?> {
    val file = File(modelsDir, m.file)
    val installed = isAssetFastValid(file, m.sha256, m.size)
    return mapOf(
      "id" to m.id,
      "name" to m.name,
      "defaultLanguage" to m.defaultLanguage,
      "languages" to m.languages,
      "file" to m.file,
      "url" to m.url,
      "mirrors" to m.mirrors,
      "compression" to m.compression,
      "compressedSha256" to m.compressedSha256,
      "compressedSize" to (if (m.compressedSize >= 0) m.compressedSize else null),
      "sha256" to m.sha256,
      "size" to m.size,
      "license" to m.license,
      "installed" to installed,
      "loaded" to (loadedModelId != null && loadedModelId.equals(m.id, ignoreCase = true)),
      "localPath" to (if (installed) file.absolutePath else null),
      "installedSize" to (if (installed) file.length() else null)
    )
  }

  fun isModelInstalled(modelIdOrLanguage: String): Boolean {
    val target = findModel(modelIdOrLanguage) ?: return false
    val vad = supporting["vad"] ?: return false
    return isAssetFastValid(File(modelsDir, target.file), target.sha256, target.size) &&
      isAssetFastValid(File(modelsDir, vad.file), vad.sha256, vad.size)
  }

  fun getModelPath(modelIdOrLanguage: String): String? {
    val target = findModel(modelIdOrLanguage) ?: return null
    val file = File(modelsDir, target.file)
    return if (isAssetFastValid(file, target.sha256, target.size)) file.absolutePath else null
  }

  fun verifyModel(modelIdOrLanguage: String): Boolean {
    val target = findModel(modelIdOrLanguage)
      ?: throw IllegalArgumentException("[MODEL_NOT_FOUND] Model '$modelIdOrLanguage' not found in Rose manifest.")
    val file = File(modelsDir, target.file)
    if (!file.exists() || !file.isFile) return false
    if (target.size > 0 && file.length() != target.size) return false

    val actualSha = sha256Hex(file)
    if (target.sha256.isNotBlank() && !actualSha.equals(target.sha256, ignoreCase = true)) {
      return false
    }
    val meta = readMeta(file)
    val metaSha = meta?.optString("sha256", "")
    if (!metaSha.isNullOrBlank() && !actualSha.equals(metaSha, ignoreCase = true)) {
      return false
    }
    writeMeta(file, target.id, actualSha)
    return true
  }

  fun downloadModel(
    modelIdOrLanguage: String,
    overrideUrl: String? = null,
    overrideMirrors: List<String> = emptyList(),
    overrideSha256: String? = null,
    includeParagraphModel: Boolean = false,
    force: Boolean = false,
    loadedModelId: String? = null
  ): Map<String, Any?> {
    val target = findModel(modelIdOrLanguage)
      ?: throw IllegalArgumentException("[MODEL_NOT_FOUND] Model '$modelIdOrLanguage' not found in Rose manifest.")

    val vad = supporting["vad"]
      ?: throw IllegalStateException("[MODEL_NOT_FOUND] Required Silero VAD entry missing from manifest.")

    ensureAssetDownloaded(vad, force)

    if (includeParagraphModel) {
      supporting["par"]?.let { ensureAssetDownloaded(it, force) }
    }

    val effectiveSpec = target.copy(
      url = overrideUrl?.takeIf { it.isNotBlank() } ?: target.url,
      mirrors = if (overrideMirrors.isNotEmpty()) overrideMirrors else target.mirrors,
      sha256 = overrideSha256?.takeIf { it.isNotBlank() } ?: target.sha256,
      compressedSha256 = if (!overrideUrl.isNullOrBlank() || !overrideSha256.isNullOrBlank()) null else target.compressedSha256
    )

    ensureAssetDownloaded(effectiveSpec, force)
    return modelToMap(target, loadedModelId)
  }

  fun importModel(
    modelIdOrLanguage: String,
    sourceUriOrPath: String,
    expectedSha256: String? = null,
    vadSourceUriOrPath: String? = null,
    loadedModelId: String? = null
  ): Map<String, Any?> {
    val target = findModel(modelIdOrLanguage)
      ?: throw IllegalArgumentException("[MODEL_NOT_FOUND] Model '$modelIdOrLanguage' not found in Rose manifest.")

    if (!vadSourceUriOrPath.isNullOrBlank()) {
      val vad = supporting["vad"]
        ?: throw IllegalStateException("[MODEL_NOT_FOUND] Required Silero VAD entry missing from manifest.")
      importSingleAsset(vad, vadSourceUriOrPath, vad.sha256.ifBlank { null })
    } else {
      supporting["vad"]?.let { vad ->
        if (!isAssetFastValid(File(modelsDir, vad.file), vad.sha256, vad.size)) {
          ensureAssetDownloaded(vad, force = false)
        }
      }
    }

    val expected = expectedSha256?.takeIf { it.isNotBlank() } ?: target.sha256.ifBlank { null }
    importSingleAsset(target, sourceUriOrPath, expected)
    return modelToMap(target, loadedModelId)
  }

  private fun importSingleAsset(spec: RoseAssetSpec, sourceUriOrPath: String, expectedSha256: String?) {
    val destFile = File(modelsDir, spec.file)
    val copyTmp = File(modelsDir, "${spec.file}.import.tmp")
    val extractTmp = File(modelsDir, "${spec.file}.extract.tmp")

    try {
      openLocalSourceStream(sourceUriOrPath).use { input ->
        FileOutputStream(copyTmp).use { output ->
          val buf = ByteArray(64 * 1024)
          while (true) {
            val n = input.read(buf)
            if (n <= 0) break
            output.write(buf, 0, n)
          }
        }
      }

      val isGzip = isGzipFile(copyTmp) || sourceUriOrPath.lowercase().endsWith(".gz")
      if (isGzip) {
        emitter.emitDownloadProgress(spec.id, 0, spec.size, "extracting")
        gunzip(copyTmp, extractTmp)
        copyTmp.delete()
      } else {
        if (!copyTmp.renameTo(extractTmp)) {
          copyTmp.copyTo(extractTmp, overwrite = true)
          copyTmp.delete()
        }
      }

      val actualSha = sha256Hex(extractTmp)
      if (!expectedSha256.isNullOrBlank() && !actualSha.equals(expectedSha256, ignoreCase = true)) {
        throw IllegalStateException(
          "[CHECKSUM_MISMATCH] Imported SHA-256 mismatch for ${spec.file}: expected $expectedSha256, got $actualSha"
        )
      }
      if (spec.size > 0 && extractTmp.length() != spec.size) {
        throw IllegalStateException(
          "[CHECKSUM_MISMATCH] Imported file size mismatch for ${spec.file}: expected ${spec.size}, got ${extractTmp.length()}"
        )
      }

      if (destFile.exists()) destFile.delete()
      if (!extractTmp.renameTo(destFile)) {
        extractTmp.copyTo(destFile, overwrite = true)
        extractTmp.delete()
      }
      writeMeta(destFile, spec.id, actualSha)
      emitter.emitDownloadProgress(spec.id, destFile.length(), destFile.length(), "complete")
    } finally {
      if (copyTmp.exists()) copyTmp.delete()
      if (extractTmp.exists()) extractTmp.delete()
    }
  }

  fun resolveLoadPaths(modelIdOrLanguage: String, enableParagraphSegmentation: Boolean): ResolvedLoadPaths {
    val target = findModel(modelIdOrLanguage)
      ?: throw IllegalArgumentException("[MODEL_NOT_FOUND] Model '$modelIdOrLanguage' not found in Rose manifest.")

    val vad = supporting["vad"]
      ?: throw IllegalStateException("[MODEL_NOT_FOUND] Required Silero VAD entry missing from manifest.")

    val asrFile = File(modelsDir, target.file)
    val vadFile = File(modelsDir, vad.file)

    if (!isAssetFastValid(asrFile, target.sha256, target.size)) {
      throw IllegalStateException("[MODEL_NOT_DOWNLOADED] Model '${target.id}' is not saved on device. Call Rose.models.download('${target.id}') or Rose.models.importFile(...) first.")
    }
    if (!isAssetFastValid(vadFile, vad.sha256, vad.size)) {
      throw IllegalStateException("[MODEL_NOT_DOWNLOADED] Silero VAD model is not saved on device.")
    }

    val paraPath = resolveOptionalParaPath(null, enableParagraphSegmentation)
    return ResolvedLoadPaths(
      modelId = target.id,
      asrPath = asrFile.absolutePath,
      vadPath = vadFile.absolutePath,
      paraPath = paraPath
    )
  }

  fun resolveCustomLoadPaths(
    asrPath: String,
    vadPath: String?,
    paraPath: String?,
    modelId: String?,
    enableParagraphSegmentation: Boolean
  ): ResolvedLoadPaths {
    val asrFile = File(asrPath.removePrefix("file://"))
    if (!asrFile.exists() || !asrFile.isFile) {
      throw IllegalArgumentException("[MODEL_NOT_FOUND] Local ASR file not found: $asrPath")
    }
    val resolvedVad = if (!vadPath.isNullOrBlank()) {
      val f = File(vadPath.removePrefix("file://"))
      if (!f.exists() || !f.isFile) {
        throw IllegalArgumentException("[MODEL_NOT_FOUND] Local VAD file not found: $vadPath")
      }
      f.absolutePath
    } else {
      val vad = supporting["vad"]
        ?: throw IllegalStateException("[MODEL_NOT_FOUND] Silero VAD path not provided and missing from manifest.")
      val f = File(modelsDir, vad.file)
      if (!isAssetFastValid(f, vad.sha256, vad.size)) {
        throw IllegalStateException("[MODEL_NOT_DOWNLOADED] Silero VAD is not installed; pass vadPath or download a model first.")
      }
      f.absolutePath
    }

    return ResolvedLoadPaths(
      modelId = modelId?.takeIf { it.isNotBlank() } ?: asrFile.nameWithoutExtension,
      asrPath = asrFile.absolutePath,
      vadPath = resolvedVad,
      paraPath = resolveOptionalParaPath(paraPath, enableParagraphSegmentation)
    )
  }

  private fun resolveOptionalParaPath(explicitParaPath: String?, enableParagraphSegmentation: Boolean): String? {
    if (!explicitParaPath.isNullOrBlank()) {
      val f = File(explicitParaPath.removePrefix("file://"))
      return if (f.exists() && f.isFile) f.absolutePath else null
    }
    if (!enableParagraphSegmentation) return null
    val par = supporting["par"] ?: return null
    val parFile = File(modelsDir, par.file)
    return if (isAssetFastValid(parFile, par.sha256, par.size)) parFile.absolutePath else null
  }

  fun deleteModel(modelIdOrLanguage: String) {
    val target = findModel(modelIdOrLanguage)
      ?: throw IllegalArgumentException("[MODEL_NOT_FOUND] Model '$modelIdOrLanguage' not found in Rose manifest.")
    val file = File(modelsDir, target.file)
    if (file.exists()) file.delete()
    val meta = metaFileFor(file)
    if (meta.exists()) meta.delete()
  }

  private fun ensureAssetDownloaded(spec: RoseAssetSpec, force: Boolean) {
    val destFile = File(modelsDir, spec.file)
    if (!force && isAssetFastValid(destFile, spec.sha256, spec.size)) {
      emitter.emitDownloadProgress(spec.id, destFile.length(), destFile.length(), "complete")
      return
    }

    val downloadFile = File(modelsDir, "${spec.file}.download.tmp")
    val extractFile = File(modelsDir, "${spec.file}.extract.tmp")

    try {
      val candidates = listOf(spec.url) + spec.mirrors
      downloadFromCandidates(spec.id, candidates, downloadFile, spec.compressedSize)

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

      emitter.emitDownloadProgress(spec.id, extractFile.length(), maxOf(spec.size, extractFile.length()), "verifying")
      val gotSha = sha256Hex(extractFile)
      if (spec.sha256.isNotBlank() && !gotSha.equals(spec.sha256, ignoreCase = true)) {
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

      writeMeta(destFile, spec.id, gotSha)
      emitter.emitDownloadProgress(spec.id, destFile.length(), destFile.length(), "complete")
    } finally {
      if (downloadFile.exists()) downloadFile.delete()
      if (extractFile.exists()) extractFile.delete()
    }
  }

  private fun downloadFromCandidates(
    modelId: String,
    urls: List<String>,
    outFile: File,
    expectedSizeHint: Long
  ) {
    var lastError: Exception? = null
    for (candidate in urls.distinct().filter { it.isNotBlank() }) {
      try {
        downloadToFile(modelId, candidate, outFile, expectedSizeHint)
        return
      } catch (e: Exception) {
        lastError = e
        if (outFile.exists()) outFile.delete()
      }
    }
    throw (lastError ?: IllegalStateException("[DOWNLOAD_FAILED] No valid download URLs for $modelId"))
  }

  private fun openLocalSourceStream(sourceUriOrPath: String): InputStream {
    if (sourceUriOrPath.startsWith("content://")) {
      val ctx = appContext
        ?: throw IllegalStateException("[NOT_INITIALIZED] Android Context unavailable for reading content:// URI.")
      return ctx.contentResolver.openInputStream(Uri.parse(sourceUriOrPath))
        ?: throw IllegalStateException("[INVALID_ARGUMENT] Unable to open content URI: $sourceUriOrPath")
    }
    val localPath = if (sourceUriOrPath.startsWith("file://")) {
      Uri.parse(sourceUriOrPath).path ?: sourceUriOrPath.removePrefix("file://")
    } else {
      sourceUriOrPath
    }
    val file = File(localPath)
    if (!file.exists() || !file.isFile) {
      throw IllegalArgumentException("[INVALID_ARGUMENT] Source model file not found: $localPath")
    }
    return FileInputStream(file)
  }

  private fun isGzipFile(file: File): Boolean {
    if (file.length() < 2) return false
    val magic = ByteArray(2)
    FileInputStream(file).use { it.read(magic) }
    return (magic[0].toInt() and 0xFF) == 0x1F && (magic[1].toInt() and 0xFF) == 0x8B
  }

  private fun fetchUrlText(urlStr: String): String {
    val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
      connectTimeout = 10_000
      readTimeout = 15_000
      instanceFollowRedirects = true
      setRequestProperty("User-Agent", "RoseSDK/0.1.0")
    }
    return try {
      val code = conn.responseCode
      if (code !in 200..299) {
        throw IllegalStateException("HTTP $code fetching $urlStr")
      }
      conn.inputStream.bufferedReader(Charsets.UTF_8).readText()
    } finally {
      conn.disconnect()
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

  private fun metaFileFor(file: File): File = File(file.parentFile, "${file.name}.meta.json")

  private fun readMeta(file: File): JSONObject? {
    val metaFile = metaFileFor(file)
    if (!metaFile.exists()) return null
    return runCatching { JSONObject(metaFile.readText(Charsets.UTF_8)) }.getOrNull()
  }

  private fun writeMeta(file: File, modelId: String, sha256: String) {
    val meta = JSONObject()
      .put("id", modelId)
      .put("file", file.name)
      .put("size", file.length())
      .put("sha256", sha256)
      .put("savedAtMs", System.currentTimeMillis())
    metaFileFor(file).writeText(meta.toString(), Charsets.UTF_8)
  }

  private fun isAssetFastValid(file: File, expectedSha256: String, expectedSize: Long): Boolean {
    if (!file.exists() || !file.isFile || file.length() <= 0) return false
    if (expectedSize > 0 && file.length() != expectedSize) return false

    val meta = readMeta(file)
    if (meta != null && meta.optLong("size", -1L) == file.length()) {
      val metaSha = meta.optString("sha256", "")
      if (expectedSha256.isBlank() || metaSha.equals(expectedSha256, ignoreCase = true)) {
        return true
      }
    }

    if (expectedSha256.isNotBlank()) {
      val actualSha = sha256Hex(file)
      if (!actualSha.equals(expectedSha256, ignoreCase = true)) return false
      writeMeta(file, file.nameWithoutExtension, actualSha)
      return true
    }

    return meta != null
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
