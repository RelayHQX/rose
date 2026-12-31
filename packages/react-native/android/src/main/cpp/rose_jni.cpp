#include <jni.h>
#include <time.h>
#include <cstdio>
#include <cstring>
#include <string>
#include <vector>

#if defined(__linux__) || defined(__ANDROID__)
#include <sched.h>
#endif

#include "tinyasr.h"

namespace {

static double monotonic_clock_seconds() {
  struct timespec ts {};
  clock_gettime(CLOCK_MONOTONIC, &ts);
  return static_cast<double>(ts.tv_sec) + static_cast<double>(ts.tv_nsec) * 1e-9;
}

static void throw_illegal_state(JNIEnv *env, const char *message) {
  jclass ex_cls = env->FindClass("java/lang/IllegalStateException");
  if (ex_cls != nullptr) {
    env->ThrowNew(ex_cls, message ? message : "Unknown native TinyASR error");
  }
}

static int pin_to_big_cores() {
#if defined(__linux__) || defined(__ANDROID__)
  int cap[CPU_SETSIZE] = {0};
  int n = 0;
  int max_cap = 0;
  int big = 0;

  for (; n < CPU_SETSIZE; n++) {
    char path[64];
    std::snprintf(path, sizeof(path), "/sys/devices/system/cpu/cpu%d/cpu_capacity", n);
    FILE *f = std::fopen(path, "r");
    if (f == nullptr) {
      break;
    }
    if (std::fscanf(f, "%d", &cap[n]) != 1) {
      cap[n] = 0;
    }
    std::fclose(f);
    if (cap[n] > max_cap) {
      max_cap = cap[n];
    }
  }

  cpu_set_t set;
  CPU_ZERO(&set);
  for (int i = 0; i < n; i++) {
    if (max_cap > 0 && cap[i] * 10 >= max_cap * 9) {
      CPU_SET(i, &set);
      big++;
    }
  }
  if (big > 0) {
    sched_setaffinity(0, sizeof(set), &set);
  }
  return big;
#else
  return 0;
#endif
}

class JStringUtf {
 public:
  JStringUtf(JNIEnv *env, jstring str) : env_(env), str_(str), ptr_(nullptr) {
    if (str_ != nullptr) {
      ptr_ = env_->GetStringUTFChars(str_, nullptr);
    }
  }
  ~JStringUtf() {
    if (str_ != nullptr && ptr_ != nullptr) {
      env_->ReleaseStringUTFChars(str_, ptr_);
    }
  }
  const char *c_str() const { return ptr_; }

 private:
  JNIEnv *env_;
  jstring str_;
  const char *ptr_;
};

}  // namespace

extern "C" {

JNIEXPORT jint JNICALL
Java_online_relayhq_rose_RoseEngine_nativeVersion(JNIEnv *, jclass) {
  return static_cast<jint>(tinyasr_version());
}

JNIEXPORT jint JNICALL
Java_online_relayhq_rose_RoseEngine_nativePinBigCores(JNIEnv *, jclass) {
  return static_cast<jint>(pin_to_big_cores());
}

JNIEXPORT jlong JNICALL
Java_online_relayhq_rose_RoseEngine_nativeLoadModel(
    JNIEnv *env,
    jclass,
    jstring asrPath,
    jstring vadPath,
    jstring paraPath,
    jint threads) {
  JStringUtf asr(env, asrPath);
  JStringUtf vad(env, vadPath);
  JStringUtf para(env, paraPath);

  if (asr.c_str() == nullptr || vad.c_str() == nullptr) {
    throw_illegal_state(env, "ASR and VAD file paths must not be null");
    return 0;
  }

  char err[512] = {0};
  tinyasr_models *models = tinyasr_load_file(asr.c_str(), vad.c_str(), err, sizeof(err));
  if (models == nullptr) {
    throw_illegal_state(env, err[0] ? err : "Failed to load TinyASR model");
    return 0;
  }

  if (para.c_str() != nullptr && para.c_str()[0] != '\0') {
    char para_err[512] = {0};
    if (tinyasr_set_para_file(models, para.c_str(), para_err, sizeof(para_err)) != 1) {
      tinyasr_free(models);
      throw_illegal_state(env, para_err[0] ? para_err : "Failed to load TinyPAR model");
      return 0;
    }
  }

  int chosen_threads = static_cast<int>(threads);
  if (chosen_threads <= 0) {
    int big = pin_to_big_cores();
    chosen_threads = big > 0 ? big : 1;
  }
  tinyasr_set_threads(models, static_cast<uint32_t>(chosen_threads));

  return reinterpret_cast<jlong>(models);
}

JNIEXPORT void JNICALL
Java_online_relayhq_rose_RoseEngine_nativeFreeModel(JNIEnv *, jclass, jlong modelHandle) {
  if (modelHandle != 0) {
    tinyasr_free(reinterpret_cast<tinyasr_models *>(modelHandle));
  }
}

JNIEXPORT jint JNICALL
Java_online_relayhq_rose_RoseEngine_nativeGetChunkMs(JNIEnv *, jclass, jlong modelHandle) {
  if (modelHandle == 0) {
    return 0;
  }
  return static_cast<jint>(tinyasr_chunk_ms(reinterpret_cast<const tinyasr_models *>(modelHandle)));
}

JNIEXPORT jobjectArray JNICALL
Java_online_relayhq_rose_RoseEngine_nativeGetModelLanguages(JNIEnv *env, jclass, jlong modelHandle) {
  jclass str_cls = env->FindClass("java/lang/String");
  if (modelHandle == 0) {
    return env->NewObjectArray(0, str_cls, nullptr);
  }
  auto *models = reinterpret_cast<const tinyasr_models *>(modelHandle);
  uint32_t count = tinyasr_lang_count(models);
  jobjectArray out = env->NewObjectArray(static_cast<jsize>(count), str_cls, nullptr);
  for (uint32_t i = 0; i < count; i++) {
    const char *lang = tinyasr_lang(models, i);
    jstring jlang = env->NewStringUTF(lang ? lang : "");
    env->SetObjectArrayElement(out, static_cast<jsize>(i), jlang);
    env->DeleteLocalRef(jlang);
  }
  return out;
}

JNIEXPORT jlong JNICALL
Java_online_relayhq_rose_RoseEngine_nativeSessionNew(
    JNIEnv *env,
    jclass,
    jlong modelHandle,
    jstring language,
    jint beam,
    jboolean lowCpu) {
  if (modelHandle == 0) {
    throw_illegal_state(env, "No TinyASR model loaded");
    return 0;
  }
  JStringUtf lang(env, language);
  char err[512] = {0};
  tinyasr_session *session = tinyasr_session_new(
      reinterpret_cast<const tinyasr_models *>(modelHandle),
      lang.c_str(),
      monotonic_clock_seconds,
      static_cast<uint32_t>(beam > 0 ? beam : 0),
      lowCpu ? 1 : 0,
      err,
      sizeof(err));
  if (session == nullptr) {
    throw_illegal_state(env, err[0] ? err : "Failed to create TinyASR session");
    return 0;
  }
  return reinterpret_cast<jlong>(session);
}

JNIEXPORT void JNICALL
Java_online_relayhq_rose_RoseEngine_nativeSessionSetContext(
    JNIEnv *env,
    jclass,
    jlong sessionHandle,
    jstring title,
    jstring description,
    jstring caption,
    jfloat score) {
  if (sessionHandle == 0) {
    return;
  }
  JStringUtf t(env, title);
  JStringUtf d(env, description);
  JStringUtf c(env, caption);
  tinyasr_session_set_context(
      reinterpret_cast<tinyasr_session *>(sessionHandle),
      t.c_str(),
      d.c_str(),
      c.c_str(),
      score);
}

JNIEXPORT jstring JNICALL
Java_online_relayhq_rose_RoseEngine_nativeSessionPush(
    JNIEnv *env,
    jclass,
    jlong sessionHandle,
    jfloatArray pcm,
    jint count) {
  if (sessionHandle == 0 || pcm == nullptr || count <= 0) {
    return nullptr;
  }
  jsize arr_len = env->GetArrayLength(pcm);
  jsize safe_count = count < arr_len ? count : arr_len;
  if (safe_count <= 0) {
    return nullptr;
  }
  jfloat *samples = env->GetFloatArrayElements(pcm, nullptr);
  if (samples == nullptr) {
    return nullptr;
  }
  const char *json = tinyasr_session_push(
      reinterpret_cast<tinyasr_session *>(sessionHandle),
      samples,
      static_cast<size_t>(safe_count));
  env->ReleaseFloatArrayElements(pcm, samples, JNI_ABORT);
  return json ? env->NewStringUTF(json) : nullptr;
}

JNIEXPORT jstring JNICALL
Java_online_relayhq_rose_RoseEngine_nativeSessionFinish(
    JNIEnv *env,
    jclass,
    jlong sessionHandle) {
  if (sessionHandle == 0) {
    return nullptr;
  }
  const char *json = tinyasr_session_finish(reinterpret_cast<tinyasr_session *>(sessionHandle));
  return json ? env->NewStringUTF(json) : nullptr;
}

JNIEXPORT void JNICALL
Java_online_relayhq_rose_RoseEngine_nativeSessionFree(JNIEnv *, jclass, jlong sessionHandle) {
  if (sessionHandle != 0) {
    tinyasr_session_free(reinterpret_cast<tinyasr_session *>(sessionHandle));
  }
}

JNIEXPORT jlong JNICALL
Java_online_relayhq_rose_RoseEngine_nativeFileNew(
    JNIEnv *env,
    jclass,
    jlong modelHandle,
    jstring language,
    jint beam) {
  if (modelHandle == 0) {
    throw_illegal_state(env, "No TinyASR model loaded");
    return 0;
  }
  JStringUtf lang(env, language);
  char err[512] = {0};
  tinyasr_file *file = tinyasr_file_new(
      reinterpret_cast<const tinyasr_models *>(modelHandle),
      lang.c_str(),
      static_cast<uint32_t>(beam > 0 ? beam : 0),
      err,
      sizeof(err));
  if (file == nullptr) {
    throw_illegal_state(env, err[0] ? err : "Failed to create TinyASR file transcription");
    return 0;
  }
  return reinterpret_cast<jlong>(file);
}

JNIEXPORT void JNICALL
Java_online_relayhq_rose_RoseEngine_nativeFileSetContext(
    JNIEnv *env,
    jclass,
    jlong fileHandle,
    jstring title,
    jstring description,
    jstring caption,
    jfloat score) {
  if (fileHandle == 0) {
    return;
  }
  JStringUtf t(env, title);
  JStringUtf d(env, description);
  JStringUtf c(env, caption);
  tinyasr_file_set_context(
      reinterpret_cast<tinyasr_file *>(fileHandle),
      t.c_str(),
      d.c_str(),
      c.c_str(),
      score);
}

JNIEXPORT void JNICALL
Java_online_relayhq_rose_RoseEngine_nativeFilePush(
    JNIEnv *env,
    jclass,
    jlong fileHandle,
    jfloatArray pcm,
    jint count) {
  if (fileHandle == 0 || pcm == nullptr || count <= 0) {
    return;
  }
  jsize arr_len = env->GetArrayLength(pcm);
  jsize safe_count = count < arr_len ? count : arr_len;
  if (safe_count <= 0) {
    return;
  }
  jfloat *samples = env->GetFloatArrayElements(pcm, nullptr);
  if (samples == nullptr) {
    return;
  }
  tinyasr_file_push(
      reinterpret_cast<tinyasr_file *>(fileHandle),
      samples,
      static_cast<size_t>(safe_count));
  env->ReleaseFloatArrayElements(pcm, samples, JNI_ABORT);
}

JNIEXPORT void JNICALL
Java_online_relayhq_rose_RoseEngine_nativeFileFinish(JNIEnv *, jclass, jlong fileHandle) {
  if (fileHandle != 0) {
    tinyasr_file_finish(reinterpret_cast<tinyasr_file *>(fileHandle));
  }
}

JNIEXPORT jstring JNICALL
Java_online_relayhq_rose_RoseEngine_nativeFileNext(JNIEnv *env, jclass, jlong fileHandle) {
  if (fileHandle == 0) {
    return nullptr;
  }
  const char *json = tinyasr_file_next(reinterpret_cast<tinyasr_file *>(fileHandle));
  return json ? env->NewStringUTF(json) : nullptr;
}

JNIEXPORT jfloat JNICALL
Java_online_relayhq_rose_RoseEngine_nativeFileProgress(JNIEnv *, jclass, jlong fileHandle) {
  if (fileHandle == 0) {
    return -1.0f;
  }
  return tinyasr_file_progress(reinterpret_cast<const tinyasr_file *>(fileHandle));
}

JNIEXPORT jfloat JNICALL
Java_online_relayhq_rose_RoseEngine_nativeFilePosition(JNIEnv *, jclass, jlong fileHandle) {
  if (fileHandle == 0) {
    return -1.0f;
  }
  return tinyasr_file_position(reinterpret_cast<const tinyasr_file *>(fileHandle));
}

JNIEXPORT void JNICALL
Java_online_relayhq_rose_RoseEngine_nativeFileFree(JNIEnv *, jclass, jlong fileHandle) {
  if (fileHandle != 0) {
    tinyasr_file_free(reinterpret_cast<tinyasr_file *>(fileHandle));
  }
}

}  // extern "C"
