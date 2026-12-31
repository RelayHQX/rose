package online.relayhq.rose

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

@RunWith(AndroidJUnit4::class)
class RoseAndroidInstrumentedTest {
  @Test
  fun persistentImportStorageAndModelLifecycleWorkOnAndroid() {
    val version = RoseEngine.nativeVersion()
    assertTrue("Expected TinyASR version >= 8, got $version", version >= 8)

    val ctx = InstrumentationRegistry.getInstrumentation().targetContext
    val emitter = RoseEventEmitter { _, _ -> }
    val manifestJson = """
      {
        "version": 1,
        "supporting": {
          "vad": {
            "id": "silero_vad",
            "name": "Silero VAD",
            "file": "silero_vad.onnx",
            "url": "https://example.com/silero_vad.onnx.gz",
            "sha256": "f6f4407b41e05e277e7f5cfd9b9ae957b1dfe763c6076a934734c0b448e09b31",
            "size": 2204103
          }
        },
        "models": [
          {
            "id": "en",
            "name": "English",
            "defaultLanguage": "en",
            "languages": ["en", "es", "it", "pt"],
            "file": "en-es-it-pt.tzf",
            "url": "https://example.com/en-es-it-pt.tzf.gz",
            "mirrors": ["https://mirror.example.com/en-es-it-pt.tzf.gz"],
            "sha256": "93d31b5893148bc52012611ad0075fd84d1b51eee5b32bac8fca39fa1c8afdf3",
            "size": 36923569
          }
        ]
      }
    """.trimIndent()

    val modelsDir = File(ctx.filesDir, "rose-test-models")
    modelsDir.deleteRecursively()

    val mgr = RoseModelManager(modelsDir, manifestJson, emitter, ctx)
    assertFalse(mgr.isModelInstalled("en"))

    // Register extra TinyASR model source at runtime & verify persistence across re-instantiation
    val registered = mgr.registerModels(
      """[{"id":"fr-de","name":"French, German","defaultLanguage":"fr","languages":["fr","de"],"file":"fr-de.tzf","url":"https://example.com/fr-de.tzf.gz","sha256":"","size":0}]""",
      null
    )
    assertEquals(2, registered.size)

    val mgrReloaded = RoseModelManager(modelsDir, manifestJson, emitter, ctx)
    assertEquals(2, mgrReloaded.listModels(null).size)

    // Verify local import into persistent device storage + offline reload without re-downloading
    val tmpDir = File("/data/local/tmp/rose-test")
    val asrFile = File(tmpDir, "en-es-it-pt.tzf")
    val vadFile = File(tmpDir, "silero_vad.onnx")
    val wavFile = File(tmpDir, "sample_16k.wav")
    if (asrFile.exists() && vadFile.exists() && wavFile.exists()) {
      val importedInfo = mgrReloaded.importModel("en", asrFile.absolutePath, null, vadFile.absolutePath, null)
      assertEquals(true, importedInfo["installed"])
      assertTrue(mgrReloaded.isModelInstalled("en"))
      assertNotNull(mgrReloaded.getModelPath("en"))
      assertTrue(mgrReloaded.verifyModel("en"))

      // Re-instantiate RoseModelManager (simulating app restart): model stays saved on device!
      val mgrAfterRestart = RoseModelManager(modelsDir, manifestJson, emitter, ctx)
      assertTrue(mgrAfterRestart.isModelInstalled("en"))

      // Calling downloadModel when already saved must NOT hit network (even with invalid URL)
      val cachedInfo = mgrAfterRestart.downloadModel("en", force = false)
      assertEquals(true, cachedInfo["installed"])

      val paths = mgrAfterRestart.resolveLoadPaths("en", enableParagraphSegmentation = false)
      val engine = RoseEngine(emitter)
      try {
        val langs = engine.loadModel(paths.modelId, paths.asrPath, paths.vadPath, paths.paraPath, 2)
        assertTrue("Loaded model must include 'en'", langs.contains("en"))
        val res = engine.transcribeFile(wavFile.absolutePath, "en", 4, "Rose", null, null, 0.0f)
        val text = (res["text"] as? String).orEmpty()
        assertTrue("Expected transcribed speech text, got '$text'", text.isNotEmpty())
      } finally {
        engine.release()
      }
    }
  }

  @Test
  fun eventEmitterFormatsCommittedAndPartialWords() {
    val events = mutableListOf<Pair<String, Map<String, Any?>>>()
    val emitter = RoseEventEmitter { name, body -> events.add(name to body) }
    emitter.reset("en")
    emitter.emitRawTinyAsrEvents(
      """[{"type":"partial","open":[{"text":"Hello","start":0.1,"end":0.4}]},{"type":"commit","words":[{"text":"Hello,","start":0.1,"end":0.4}]}]"""
    )
    val finalRes = emitter.emitFinalAndBuildResult(500)
    assertEquals("Hello,", finalRes["text"])
    assertEquals(3, events.size)
  }
}
