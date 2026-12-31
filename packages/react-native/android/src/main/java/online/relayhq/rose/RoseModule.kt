package online.relayhq.rose

import android.Manifest
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat
import expo.modules.interfaces.permissions.Permissions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class RoseModule : Module() {
  private val emitter = RoseEventEmitter { name, body ->
    sendEvent(name, body)
  }

  private var modelManager: RoseModelManager? = null
  private var engine: RoseEngine? = null
  private var threads: Int = 0
  private var enableParagraphSegmentation: Boolean = false

  override fun definition() = ModuleDefinition {
    Name("Rose")

    Events(
      "onTranscription",
      "onDownloadProgress",
      "onFileProgress",
      "onStateChange",
      "onError"
    )

    AsyncFunction("initialize") { options: Map<String, Any?> ->
      val manifestJson = options["manifestJson"] as? String
        ?: throw CodedException("INVALID_ARGUMENT", "[INVALID_ARGUMENT] manifestJson is required.", null)

      val context = appContext.reactContext
        ?: throw CodedException("NOT_INITIALIZED", "[NOT_INITIALIZED] Android ReactContext is unavailable.", null)

      val customDir = (options["modelsDir"] as? String)?.takeIf { it.isNotBlank() }
      val modelsDir = if (customDir != null) File(customDir) else File(context.filesDir, "rose-models")
      val manifestUrl = (options["manifestUrl"] as? String)?.takeIf { it.isNotBlank() }

      threads = (options["threads"] as? Number)?.toInt() ?: 0
      enableParagraphSegmentation = (options["enableParagraphSegmentation"] as? Boolean) ?: false

      emitter.emitStateChange("initializing")
      modelManager = RoseModelManager(modelsDir, manifestJson, emitter, context, manifestUrl)
      if (engine == null) {
        engine = RoseEngine(emitter)
      }
      emitter.emitStateChange("ready")
    }

    AsyncFunction("listModels") {
      val mgr = requireManager()
      mgr.listModels(engine?.loadedModelId)
    }

    AsyncFunction("isModelInstalled") { modelId: String ->
      requireManager().isModelInstalled(modelId)
    }

    AsyncFunction("getModelPath") { modelId: String ->
      requireManager().getModelPath(modelId)
    }

    AsyncFunction("verifyModel") { modelId: String ->
      requireManager().verifyModel(modelId)
    }

    AsyncFunction("registerModels") { modelsJson: String ->
      val mgr = requireManager()
      mgr.registerModels(modelsJson, engine?.loadedModelId)
    }

    AsyncFunction("downloadModel") { modelId: String, options: Map<String, Any?> ->
      val mgr = requireManager()
      val overrideUrl = options["url"] as? String
      val rawMirrors = options["mirrors"] as? List<*>
      val overrideMirrors = rawMirrors?.mapNotNull { it as? String } ?: emptyList()
      val overrideSha256 = options["sha256"] as? String
      val includePara = (options["includeParagraphModel"] as? Boolean) ?: false
      val force = (options["force"] as? Boolean) ?: false
      mgr.downloadModel(
        modelIdOrLanguage = modelId,
        overrideUrl = overrideUrl,
        overrideMirrors = overrideMirrors,
        overrideSha256 = overrideSha256,
        includeParagraphModel = includePara,
        force = force,
        loadedModelId = engine?.loadedModelId
      )
    }

    AsyncFunction("importModel") { modelId: String, sourceUriOrPath: String, options: Map<String, Any?> ->
      val mgr = requireManager()
      val expectedSha = options["sha256"] as? String
      val vadPath = options["vadPath"] as? String
      mgr.importModel(
        modelIdOrLanguage = modelId,
        sourceUriOrPath = sourceUriOrPath,
        expectedSha256 = expectedSha,
        vadSourceUriOrPath = vadPath,
        loadedModelId = engine?.loadedModelId
      )
    }

    AsyncFunction("deleteModel") { modelId: String ->
      val mgr = requireManager()
      if (engine?.loadedModelId?.equals(modelId, ignoreCase = true) == true) {
        engine?.unloadModel()
      }
      mgr.deleteModel(modelId)
    }

    AsyncFunction("loadModel") { modelId: String ->
      val mgr = requireManager()
      val eng = requireEngine()
      val paths = mgr.resolveLoadPaths(modelId, enableParagraphSegmentation)
      eng.loadModel(paths.modelId, paths.asrPath, paths.vadPath, paths.paraPath, threads)
    }

    AsyncFunction("loadModelFromPath") { options: Map<String, Any?> ->
      val mgr = requireManager()
      val eng = requireEngine()
      val asrPath = (options["asrPath"] as? String)?.trim()
      if (asrPath.isNullOrEmpty()) {
        throw CodedException("INVALID_ARGUMENT", "[INVALID_ARGUMENT] options.asrPath is required.", null)
      }
      val vadPath = options["vadPath"] as? String
      val paraPath = options["paraPath"] as? String
      val modelId = options["modelId"] as? String
      val paths = mgr.resolveCustomLoadPaths(asrPath, vadPath, paraPath, modelId, enableParagraphSegmentation)
      eng.loadModel(paths.modelId, paths.asrPath, paths.vadPath, paths.paraPath, threads)
    }

    AsyncFunction("unloadModel") {
      engine?.unloadModel()
    }

    AsyncFunction("start") { options: Map<String, Any?> ->
      val eng = requireEngine()
      ensureRecordAudioPermission()

      val language = (options["language"] as? String)?.trim()
      if (language.isNullOrEmpty()) {
        throw CodedException("INVALID_ARGUMENT", "[INVALID_ARGUMENT] options.language is required.", null)
      }
      val beam = (options["beam"] as? Number)?.toInt() ?: 0
      val lowCpu = (options["lowCpu"] as? Boolean) ?: false
      val ctx = options["context"] as? Map<*, *>

      eng.start(
        language = language,
        beam = beam,
        lowCpu = lowCpu,
        contextTitle = ctx?.get("title") as? String,
        contextDescription = ctx?.get("description") as? String,
        contextCaption = ctx?.get("caption") as? String,
        contextScore = ((ctx?.get("score") as? Number)?.toFloat()) ?: 0.0f
      )
    }

    AsyncFunction("stop") {
      val eng = requireEngine()
      eng.stop()
    }

    AsyncFunction("cancel") {
      engine?.cancel()
    }

    AsyncFunction("transcribeFile") { filePath: String, options: Map<String, Any?> ->
      val eng = requireEngine()
      val language = (options["language"] as? String)?.trim()
      if (language.isNullOrEmpty()) {
        throw CodedException("INVALID_ARGUMENT", "[INVALID_ARGUMENT] options.language is required.", null)
      }
      val beam = (options["beam"] as? Number)?.toInt() ?: 0
      val ctx = options["context"] as? Map<*, *>

      eng.transcribeFile(
        rawPath = filePath,
        language = language,
        beam = beam,
        contextTitle = ctx?.get("title") as? String,
        contextDescription = ctx?.get("description") as? String,
        contextCaption = ctx?.get("caption") as? String,
        contextScore = ((ctx?.get("score") as? Number)?.toFloat()) ?: 0.0f
      )
    }

    AsyncFunction("getPermissions") { promise: Promise ->
      Permissions.getPermissionsWithPermissionsManager(
        appContext.permissions,
        promise,
        Manifest.permission.RECORD_AUDIO
      )
    }

    AsyncFunction("requestPermissions") { promise: Promise ->
      Permissions.askForPermissionsWithPermissionsManager(
        appContext.permissions,
        promise,
        Manifest.permission.RECORD_AUDIO
      )
    }

    AsyncFunction("release") {
      engine?.release()
      modelManager = null
    }

    OnDestroy {
      engine?.release()
      engine = null
      modelManager = null
    }
  }

  private fun requireManager(): RoseModelManager {
    return modelManager
      ?: throw CodedException("NOT_INITIALIZED", "[NOT_INITIALIZED] Rose is not initialized. Call Rose.initialize() first.", null)
  }

  private fun requireEngine(): RoseEngine {
    return engine
      ?: throw CodedException("NOT_INITIALIZED", "[NOT_INITIALIZED] Rose is not initialized. Call Rose.initialize() first.", null)
  }

  private fun ensureRecordAudioPermission() {
    val context = appContext.reactContext
      ?: throw CodedException("NOT_INITIALIZED", "[NOT_INITIALIZED] Android ReactContext is unavailable.", null)
    val granted = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
      PackageManager.PERMISSION_GRANTED
    if (!granted) {
      throw CodedException(
        "PERMISSION_DENIED",
        "[PERMISSION_DENIED] RECORD_AUDIO permission is required. Call Rose.requestPermissions() first.",
        null
      )
    }
  }
}
