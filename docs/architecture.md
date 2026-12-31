# Rose Architecture

Rose separates product/developer ergonomics (`@rhq/rose`), model distribution (`RoseModelManager`), Android platform audio/lifecycle (`RoseModule` + `RoseRecorder`), and C/Rust inference (`rose_jni.cpp` + `libtinyasr.a`).

## Layer Responsibilities

| Layer | File(s) | Responsibility |
| --- | --- | --- |
| TypeScript SDK | `packages/react-native/src/Rose*.ts` | Public API, typed errors, event accumulation, Expo bridge |
| Kotlin Expo Module | `RoseModule.kt`, `RoseEngine.kt` | Permissions, dedicated single-thread worker, WAV/MediaCodec decode |
| Android Audio | `RoseRecorder.kt` | 16 kHz mono PCM-16 `AudioRecord` capture converted to float `[-1, 1]` |
| Model Manager | `RoseModelManager.kt` | Manifest parsing, HTTP download, gzip extraction, SHA-256 verification |
| Event Emitter | `RoseEventEmitter.kt` | Translates TinyASR `commit` / `partial` / `replace` / `eou` JSON into JS events |
| JNI / C++ | `rose_jni.cpp`, `CMakeLists.txt` | Bridges JVM calls to `tinyasr.h`, pins big cores, monotonic clock |
| Rust Engine | `native/tinyasr/` | Quantized INT4 Zipformer ASR, Silero VAD, TinyPAR, TinyLID |

## Live Dictation Pipeline

1. `RoseRecorder` captures 16 kHz mono audio in ~100 ms frames (`1600` samples) normalized to `Float32` `[-1.0, 1.0]`.
2. Frames are queued onto `RoseEngine`'s single-thread worker (`RoseTinyAsrWorker`), ensuring TinyASR session state is never accessed concurrently.
3. `tinyasr_session_push` returns JSON events:
   - `partial` (`open` + `tail`): live hypothesis for the uncommitted utterance; the UI replaces only `partialText`.
   - `commit`: stable words finalized by TinyASR; appended to `committedText`.
   - `eou`: end-of-turn probability at speech pauses.
   - `replace`: emitted at `finish` when TinyPAR inserts paragraph breaks.
4. `Rose.stop()` stops `AudioRecord`, drains pending audio chunks, calls `tinyasr_session_finish`, and returns the final transcript.
