import type { RoseManifest } from './Rose.types';

/**
 * Built-in TinyASR model catalogue matching `models/manifest.json`.
 */
export const DEFAULT_MANIFEST: RoseManifest = {
  "version": 1,
  "supporting": {
    "vad": {
      "id": "silero_vad",
      "name": "Silero VAD",
      "file": "silero_vad.onnx",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/silero_vad.onnx.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/silero_vad.onnx.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13",
      "compressedSize": 1936861,
      "sha256": "f6f4407b41e05e277e7f5cfd9b9ae957b1dfe763c6076a934734c0b448e09b31",
      "size": 2204103,
      "required": true,
      "license": "MIT"
    },
    "par": {
      "id": "tinypar",
      "name": "TinyPAR Paragraph Segmentation",
      "file": "tinypar.tpar",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/tinypar.tpar.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/tinypar.tpar.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "cc84c450dd4e4fd84932e09f1e4154cced22ce2026a2e949d26ceeca072a4d50",
      "compressedSize": 714826,
      "sha256": "0a1d94dd4580a67ba3a38946ff66681e2640bf02e411604410a12b6103896ac9",
      "size": 809036,
      "required": false,
      "license": "Apache-2.0"
    },
    "lid": {
      "id": "tinylid",
      "name": "TinyLID Spoken Language Identification",
      "file": "tinylid.bin",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/tinylid.bin.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/tinylid.bin.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "40237963d6012b31ac8a62a3efe887f0a1a1a07ed6dd99bf0b3e48b739029876",
      "compressedSize": 3877996,
      "sha256": "fd4535843d26625a3267b5ca269e145007c62188da718672930bb409653e64bc",
      "size": 4443098,
      "required": false,
      "license": "Apache-2.0"
    }
  },
  "models": [
    {
      "id": "en",
      "name": "English (with ES/IT/PT)",
      "defaultLanguage": "en",
      "languages": [
        "en",
        "es",
        "it",
        "pt"
      ],
      "file": "en-es-it-pt.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/en-es-it-pt.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/en-es-it-pt.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "7f2dcfcf16abd076769291aff538afa48ae08697c1ec69b90c7b9896f28b2e20",
      "compressedSize": 32201841,
      "sha256": "93d31b5893148bc52012611ad0075fd84d1b51eee5b32bac8fca39fa1c8afdf3",
      "size": 36923569,
      "license": "Apache-2.0"
    },
    {
      "id": "bn",
      "name": "Bengali",
      "defaultLanguage": "bn",
      "languages": [
        "bn"
      ],
      "file": "bn.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/bn.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/bn.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "acf676cdf33b97072f83224a5af7af105f1a4d86d7e448b6a4afc5d387cba791",
      "compressedSize": 35834382,
      "sha256": "4ffebaba81f6b29ea4a17e36c7027469b582ef53bd813c640176db3418bb8d04",
      "size": 40115488,
      "license": "Apache-2.0"
    },
    {
      "id": "hi",
      "name": "Hindi (with MR/UR)",
      "defaultLanguage": "hi",
      "languages": [
        "hi",
        "hi-Deva",
        "mr",
        "mr-Deva",
        "ur"
      ],
      "file": "hi-mr-ur.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/hi-mr-ur.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/hi-mr-ur.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "e3e961db0dfb0fc7508b70015280a1e7aae97d5a458840ca08b7d475e59a94ed",
      "compressedSize": 31845582,
      "sha256": "8b936c34c4aa1857425c016e5e304db87419129d3509835fd539ade5ddd4a133",
      "size": 42916681,
      "license": "Apache-2.0"
    },
    {
      "id": "en-ru-uk",
      "name": "English, Russian, Ukrainian",
      "defaultLanguage": "ru",
      "languages": [
        "en",
        "ru",
        "uk"
      ],
      "file": "en-ru-uk.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/en-ru-uk.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/en-ru-uk.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53",
      "compressedSize": 33400935,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "fr-de",
      "name": "French, German",
      "defaultLanguage": "fr",
      "languages": [
        "fr",
        "de"
      ],
      "file": "fr-de.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/fr-de.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/fr-de.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "bad824503ae2250abab9004e36e863746e540209e01200a2294314e185a6b226",
      "compressedSize": 32274593,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "ar",
      "name": "Arabic (Standard + Dialects)",
      "defaultLanguage": "ar",
      "languages": [
        "ar",
        "ar-EG",
        "ar-Levantine",
        "ar-Gulf",
        "ar-IQ",
        "ar-MA",
        "ar-DZ",
        "ar-TN",
        "ar-LY",
        "ar-SD",
        "ar-YE",
        "ar-MR"
      ],
      "file": "ar.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/ar.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/ar.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "ab77dcb6a17fd2b4b0d0ecf1534f6b1147ab28dbabcd6e5a4c4340bdd5eeb4e3",
      "compressedSize": 31288180,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "zh",
      "name": "Chinese (Simplified, Traditional)",
      "defaultLanguage": "zh-Hans",
      "languages": [
        "zh-Hans",
        "zh-Hant"
      ],
      "file": "zh.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/zh.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/zh.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "533cd1ccf30fc6f4e0308dfa81f80f0323bacc51a927c1850a24e7a8e176bb59",
      "compressedSize": 37248428,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "ja",
      "name": "Japanese (Standard, Hiragana, Katakana)",
      "defaultLanguage": "ja",
      "languages": [
        "ja",
        "ja-Hira",
        "ja-Kana"
      ],
      "file": "ja.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/ja.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/ja.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "a45ae9ceefd835f445129186d305162ee40a2c7603b2c8bd762e4a51cbb303d7",
      "compressedSize": 38764152,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "ko",
      "name": "Korean",
      "defaultLanguage": "ko",
      "languages": [
        "ko"
      ],
      "file": "ko.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/ko.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/ko.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "90628502ceb88b0d06f7d47a0d01f2a2c5be7ff5df940050c8a58837396a24f0",
      "compressedSize": 37771646,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "vi",
      "name": "Vietnamese",
      "defaultLanguage": "vi",
      "languages": [
        "vi"
      ],
      "file": "vi.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/vi.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/vi.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "57435cb0ccc03aabd571b15fe550dcb5474f7abc75d4e7f541aaa7d5cf6d25fe",
      "compressedSize": 36794068,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "id-ms",
      "name": "Indonesian, Malay",
      "defaultLanguage": "id",
      "languages": [
        "id",
        "ms"
      ],
      "file": "id-ms.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/id-ms.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/id-ms.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "5f4dc3a9a59b4ffbac3dfcef3cbd487c1859cb3967f38c1400e7a85230ae7eac",
      "compressedSize": 31307736,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "tr-az",
      "name": "Turkish, Azerbaijani",
      "defaultLanguage": "tr",
      "languages": [
        "tr",
        "az"
      ],
      "file": "tr-az.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/tr-az.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/tr-az.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "8c24de3262e4615cb0734a32be7ebf9e48eaddf60d9a9bfd4f95d16bb0691a78",
      "compressedSize": 31313496,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "pl-cs-sk",
      "name": "Polish, Czech, Slovak",
      "defaultLanguage": "pl",
      "languages": [
        "pl",
        "cs",
        "sk"
      ],
      "file": "pl-cs-sk.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/pl-cs-sk.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/pl-cs-sk.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "66ecf9a7b787e9dc77e8b1eb56357e38f309101ea8c531825b34961f8da891fd",
      "compressedSize": 31813763,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "nl-sv-no-da-is-af",
      "name": "Dutch, Swedish, Norwegian, Danish, Icelandic, Afrikaans",
      "defaultLanguage": "nl",
      "languages": [
        "nl",
        "sv",
        "no-Bokm\u00e5l",
        "no-Nynorsk",
        "da",
        "is",
        "af"
      ],
      "file": "nl-sv-no-da-is-af.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/nl-sv-no-da-is-af.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/nl-sv-no-da-is-af.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "f3953e13b986071c11fc333ae6d9ca973fc0a67e9364fb5203e4ac7082e8d234",
      "compressedSize": 38278216,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "bg-sr-hr-bs-sl-mk",
      "name": "Bulgarian, Serbian, Croatian, Bosnian, Slovenian, Macedonian",
      "defaultLanguage": "bg",
      "languages": [
        "bg",
        "sr",
        "sr_latn",
        "hr",
        "bs",
        "sl",
        "mk"
      ],
      "file": "bg-sr-hr-bs-sl-mk.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/bg-sr-hr-bs-sl-mk.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/bg-sr-hr-bs-sl-mk.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "5a0818f88129b4ca15a6e5684901329a056661d9b8b8025d69ac8bb242d9d189",
      "compressedSize": 36792910,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "ta-te-kn-ml",
      "name": "Tamil, Telugu, Kannada, Malayalam",
      "defaultLanguage": "ta",
      "languages": [
        "ta",
        "te",
        "kn",
        "ml"
      ],
      "file": "ta-te-kn-ml.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/ta-te-kn-ml.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/ta-te-kn-ml.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "650a602c38c3472f0edc7aed79419fa059dc1b8887dc2e49e2333503add04853",
      "compressedSize": 38749394,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "gu-bn-pa-si-or-as",
      "name": "Gujarati, Bengali, Punjabi, Sinhala, Odia, Assamese",
      "defaultLanguage": "gu",
      "languages": [
        "gu",
        "bn",
        "pa",
        "si",
        "or",
        "as"
      ],
      "file": "gu-bn-pa-si-or-as.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/gu-bn-pa-si-or-as.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/gu-bn-pa-si-or-as.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "5199fb8981ed019731d7baa1b078043607814b9c10ee76f0ef741a4583d9c83d",
      "compressedSize": 38290793,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "hu-fi-et",
      "name": "Hungarian, Finnish, Estonian",
      "defaultLanguage": "hu",
      "languages": [
        "hu",
        "fi",
        "et"
      ],
      "file": "hu-fi-et.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/hu-fi-et.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/hu-fi-et.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "1a9748a89206e1dd0d34111d36e9c26e6ce81118da9258287601adcaaebca353",
      "compressedSize": 37774766,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "ro-sq",
      "name": "Romanian, Albanian",
      "defaultLanguage": "ro",
      "languages": [
        "ro",
        "sq"
      ],
      "file": "ro-sq.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/ro-sq.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/ro-sq.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "3ded1e7a2330cf38ebabbf1521d90f91ab6f3c32fbf01be009910fc190546d91",
      "compressedSize": 36809390,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "el",
      "name": "Greek",
      "defaultLanguage": "el",
      "languages": [
        "el"
      ],
      "file": "el.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/el.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/el.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "d3f8672c1908d2bcc34c92ee33b32ea89deea0c0e94559b923d5b4a7f3cc2361",
      "compressedSize": 35845004,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "he",
      "name": "Hebrew",
      "defaultLanguage": "he",
      "languages": [
        "he"
      ],
      "file": "he.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/he.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/he.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "dcda824d137c690816796803af6dfccaab82beb3a1d9387e446803b12aa2d365",
      "compressedSize": 37799563,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "fa",
      "name": "Persian",
      "defaultLanguage": "fa",
      "languages": [
        "fa"
      ],
      "file": "fa.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/fa.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/fa.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "88dce8f9af55e337f325834222808017fe5764a35e5a8ac52375b4779808e71f",
      "compressedSize": 35815690,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "en-fa",
      "name": "English, Persian",
      "defaultLanguage": "fa",
      "languages": [
        "en",
        "fa"
      ],
      "file": "en-fa.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/en-fa.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/en-fa.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "026ec5da9f9eede7619f2c18e1fe2766a389dd6368f998572d2edc7cb9e36411",
      "compressedSize": 30111631,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "km",
      "name": "English, Khmer",
      "defaultLanguage": "km",
      "languages": [
        "en",
        "km"
      ],
      "file": "en-km.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/en-km.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/en-km.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "3c967ecf85208ef859f8610084df306b844f01a82f072aeda1413f960774d590",
      "compressedSize": 30127841,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "th-lo",
      "name": "Thai, Lao",
      "defaultLanguage": "th",
      "languages": [
        "th",
        "lo"
      ],
      "file": "th-lo.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/th-lo.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/th-lo.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "0293cfe94a3a344c308365e348570427d6436f7bcc737da961d69eedc4c2b7d8",
      "compressedSize": 36804870,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "my",
      "name": "Burmese",
      "defaultLanguage": "my",
      "languages": [
        "my"
      ],
      "file": "my.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/my.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/my.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "d0deec7b8c745e5f66424c3b98e745d300b0c5f881372a040216dfcbdffda7ce",
      "compressedSize": 35838550,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "uz",
      "name": "Uzbek",
      "defaultLanguage": "uz-Latn",
      "languages": [
        "uz-Latn",
        "uz-Latin-Russian",
        "uz-Cyrl"
      ],
      "file": "uz.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/uz.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/uz.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "28593eb4d94907077162a508c3953913e25ee1ae7e1c49888812e86e4a955546",
      "compressedSize": 34192838,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "kk-ky",
      "name": "Kazakh, Kyrgyz",
      "defaultLanguage": "kk",
      "languages": [
        "kk",
        "ky"
      ],
      "file": "kk-ky.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/kk-ky.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/kk-ky.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "9af0bc3bb49824d7c5e02a9f81118b19d5d8984af75479a8ab18e8e0ccc7bd12",
      "compressedSize": 37766858,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "ka-hy",
      "name": "Georgian, Armenian",
      "defaultLanguage": "ka",
      "languages": [
        "ka",
        "hy"
      ],
      "file": "ka-hy.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/ka-hy.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/ka-hy.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "28977ea8f4dae34968e1bc8f717dc8c34773fdbad97e5991c4fa369e22e5d73b",
      "compressedSize": 36813389,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "yue",
      "name": "Cantonese",
      "defaultLanguage": "yue",
      "languages": [
        "yue"
      ],
      "file": "yue.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/yue.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/yue.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "8e7cce5aed5c546930259bb7f0eb5073b72194c2a403775b5b30e00c32fec29e",
      "compressedSize": 39728127,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "lt-lv",
      "name": "Lithuanian, Latvian",
      "defaultLanguage": "lt",
      "languages": [
        "lt",
        "lv"
      ],
      "file": "lt-lv.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/lt-lv.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/lt-lv.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "908d833e27a77289c20ff114b9567e45836d33eb7b79af037df649906b7d6991",
      "compressedSize": 36807639,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "ku",
      "name": "Kurdish (Kurmanji, Sorani)",
      "defaultLanguage": "ku-Kurmanji",
      "languages": [
        "ku-Kurmanji",
        "ku-Sorani"
      ],
      "file": "ku.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/ku.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/ku.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "142e1985f19571e75761fecd7d40d27d67f6c21090e4245cdebbb28205b08ae8",
      "compressedSize": 36787158,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "tt-ba",
      "name": "Tatar, Bashkir",
      "defaultLanguage": "tt",
      "languages": [
        "tt",
        "ba"
      ],
      "file": "tt-ba.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/tt-ba.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/tt-ba.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "3417ec872ce7cd9fff0935534a01d788d05b66d5c3e1b6c84f2b46d020442052",
      "compressedSize": 37754681,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "mn",
      "name": "Mongolian",
      "defaultLanguage": "mn",
      "languages": [
        "mn"
      ],
      "file": "mn.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/mn.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/mn.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "4ad0c074a4996f2e7de27a96504b5967fb53dc218b1c701c7c7b34d87f50f295",
      "compressedSize": 36715471,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "tg",
      "name": "Tajik",
      "defaultLanguage": "tg",
      "languages": [
        "tg"
      ],
      "file": "tg.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/tg.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/tg.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "362f72d70df36b7c7dfeb78b440165d2c3035468dcb39eed0997aa371ebe2f69",
      "compressedSize": 36742394,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "tk",
      "name": "Turkmen",
      "defaultLanguage": "tk",
      "languages": [
        "tk"
      ],
      "file": "tk.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/tk.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/tk.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "17c8a03f92f6a80f3d20536fea81b685b8fe801f7b2226c767cf0f27fb27c967",
      "compressedSize": 36778359,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "am",
      "name": "Amharic",
      "defaultLanguage": "am",
      "languages": [
        "am"
      ],
      "file": "am.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/am.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/am.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "51a75b6df8bdc1b1d220015c5a9849499dfe63b8e1c59b7e9d4fa5777f6bb827",
      "compressedSize": 36730123,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    },
    {
      "id": "be",
      "name": "Belarusian",
      "defaultLanguage": "be",
      "languages": [
        "be"
      ],
      "file": "be.tzf",
      "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/be.tzf.gz",
      "mirrors": [
        "https://github.com/dkaraush/tinyasr/raw/main/models/be.tzf.gz"
      ],
      "compression": "gzip",
      "compressedSha256": "550c75a2e67f7d9a8f9a294a30d174ea3d4e6823035ce7905581f034c406f744",
      "compressedSize": 36771925,
      "sha256": "",
      "size": 0,
      "license": "Apache-2.0"
    }
  ]
};
