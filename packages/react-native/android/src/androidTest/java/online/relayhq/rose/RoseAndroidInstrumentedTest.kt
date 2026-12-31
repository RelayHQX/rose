package online.relayhq.rose

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

@RunWith(AndroidJUnit4::class)
class RoseAndroidInstrumentedTest {
  @Test
  fun nativeVersionAndModelLifecycleWorkOnAndroid() {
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
            "sha256": "93d31b5893148bc52012611ad0075fd84d1b51eee5b32bac8fca39fa1c8afdf3",
            "size": 36923569
          }
        ]
      }
    """.trimIndent()

    val modelsDir = File(ctx.filesDir, "rose-test-models")
    val mgr = RoseModelManager(modelsDir, manifestJson, emitter)
    val list = mgr.listModels(null)
    assertEquals(1, list.size)
    assertEquals("en", list[0]["id"])

    // If models + WAV were pushed to /data/local/tmp/rose-test for full device inference test, verify them!
    val tmpDir = File("/data/local/tmp/rose-test")
    val asrFile = File(tmpDir, "en-es-it-pt.tzf")
    val vadFile = File(tmpDir, "silero_vad.onnx")
    val wavFile = File(tmpDir, "sample_16k.wav")
    if (asrFile.exists() && vadFile.exists() && wavFile.exists()) {
      val engine = RoseEngine(emitter)
      try {
        val langs = engine.loadModel("en", asrFile.absolutePath, vadFile.absolutePath, null, 2)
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
