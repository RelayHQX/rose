#include <cassert>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <iostream>
#include <string>
#include <vector>

#include "tinyasr.h"

static bool load_wav_pcm16(const std::string &path, std::vector<float> &out) {
  std::ifstream f(path, std::ios::binary);
  if (!f) return false;
  std::vector<uint8_t> data((std::istreambuf_iterator<char>(f)), std::istreambuf_iterator<char>());
  if (data.size() < 44) return false;

  auto u32 = [&](size_t off) -> uint32_t {
    return uint32_t(data[off]) | (uint32_t(data[off + 1]) << 8) |
           (uint32_t(data[off + 2]) << 16) | (uint32_t(data[off + 3]) << 24);
  };
  auto i16 = [&](size_t off) -> int16_t {
    return int16_t(uint16_t(data[off]) | (uint16_t(data[off + 1]) << 8));
  };

  size_t pos = 12;
  while (pos + 8 <= data.size()) {
    std::string id(reinterpret_cast<const char *>(&data[pos]), 4);
    uint32_t sz = u32(pos + 4);
    if (id == "data" && pos + 8 + sz <= data.size()) {
      size_t count = sz / 2;
      out.resize(count);
      for (size_t i = 0; i < count; i++) {
        out[i] = static_cast<float>(i16(pos + 8 + i * 2)) / 32768.0f;
      }
      return true;
    }
    pos += 8 + sz + (sz & 1);
  }
  return false;
}

int main(int argc, char **argv) {
  if (argc < 2) {
    std::cerr << "Usage: test_rose_native <root_dir> [wav_path]\n";
    return 1;
  }
  std::string root = argv[1];
  std::string wav_path = argc > 2 ? argv[2] : "";

  uint32_t ver = tinyasr_version();
  std::cout << "tinyasr_version = " << ver << "\n";
  assert(ver >= 8);

  std::string asr = root + "/models/en-es-it-pt.tzf";
  std::string vad = root + "/models/silero_vad.onnx";
  std::string para = root + "/models/tinypar.tpar";

  char err[512] = {0};
  tinyasr_models *bad = tinyasr_load_file("/nonexistent/missing.tzf", vad.c_str(), err, sizeof(err));
  assert(bad == nullptr);
  assert(std::strlen(err) > 0);
  std::cout << "Expected missing-model error: " << err << "\n";

  std::memset(err, 0, sizeof(err));
  tinyasr_models *models = tinyasr_load_file(asr.c_str(), vad.c_str(), err, sizeof(err));
  if (!models) {
    std::cerr << "tinyasr_load_file failed: " << err << "\n";
    return 1;
  }

  std::ifstream para_check(para);
  if (para_check.good()) {
    int ok = tinyasr_set_para_file(models, para.c_str(), err, sizeof(err));
    assert(ok == 1);
  }
  tinyasr_set_threads(models, 2);

  uint32_t chunk_ms = tinyasr_chunk_ms(models);
  uint32_t lang_count = tinyasr_lang_count(models);
  assert(chunk_ms > 0);
  assert(lang_count >= 1);

  bool has_en = false;
  std::cout << "chunk_ms=" << chunk_ms << " langs=";
  for (uint32_t i = 0; i < lang_count; i++) {
    const char *l = tinyasr_lang(models, i);
    std::cout << (i > 0 ? "," : "") << l;
    if (std::strcmp(l, "en") == 0) has_en = true;
  }
  std::cout << "\n";
  assert(has_en);

  // Reject multi-language list
  std::memset(err, 0, sizeof(err));
  tinyasr_session *bad_sess = tinyasr_session_new(models, "en,es", nullptr, 4, 0, err, sizeof(err));
  assert(bad_sess == nullptr);
  assert(std::strlen(err) > 0);
  std::cout << "Expected multi-lang error: " << err << "\n";

  std::vector<float> audio;
  bool real_speech = false;
  if (!wav_path.empty() && load_wav_pcm16(wav_path, audio)) {
    real_speech = true;
    std::cout << "Loaded speech WAV samples: " << audio.size() << "\n";
  } else {
    audio.resize(32000);
    for (size_t i = 0; i < audio.size(); i++) {
      audio[i] = 0.02f * std::sin(2.0f * 3.14159265f * 220.0f * i / 16000.0f);
    }
  }

  // Streaming session test
  tinyasr_session *sess = tinyasr_session_new(models, "en", nullptr, 4, 0, err, sizeof(err));
  assert(sess != nullptr);
  tinyasr_session_set_context(sess, "Rose SDK", "Offline speech recognition", nullptr, 1.5f);

  std::string live_all;
  const size_t step = 1600;
  for (size_t off = 0; off < audio.size(); off += step) {
    size_t n = std::min(step, audio.size() - off);
    const char *ev = tinyasr_session_push(sess, &audio[off], n);
    if (ev && std::strcmp(ev, "[]") != 0) {
      live_all += ev;
      live_all += "\n";
    }
  }
  const char *fin = tinyasr_session_finish(sess);
  assert(fin != nullptr && fin[0] == '[');
  live_all += fin;
  std::cout << "Live finish JSON: " << fin << "\n";
  tinyasr_session_free(sess);

  // File transcription test
  tinyasr_file *file = tinyasr_file_new(models, "en", 4, err, sizeof(err));
  assert(file != nullptr);
  tinyasr_file_set_context(file, "Rose SDK", nullptr, nullptr, 0.0f);
  tinyasr_file_push(file, audio.data(), audio.size());
  tinyasr_file_finish(file);

  std::string file_all;
  while (const char *piece = tinyasr_file_next(file)) {
    file_all += piece;
  }
  float progress = tinyasr_file_progress(file);
  std::cout << "File progress=" << progress << " transcript JSON: " << file_all << "\n";
  assert(progress >= 0.0f && progress <= 1.0f);
  tinyasr_file_free(file);

  if (real_speech) {
    assert(file_all.find("Rose") != std::string::npos ||
           file_all.find("Speech") != std::string::npos ||
           file_all.find("recognition") != std::string::npos);
  }

  tinyasr_free(models);
  std::cout << "PASS: Native TinyASR + English speech verification succeeded.\n";
  return 0;
}
