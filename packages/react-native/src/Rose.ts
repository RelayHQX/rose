import { RoseError, toRoseError } from './Rose.errors';
import type { RoseEventMap, RoseEventName } from './Rose.events';
import type {
  RoseDownloadOptions,
  RoseInitializeOptions,
  RoseManifest,
  RoseModelInfo,
  RosePermissionStatus,
  RoseStartOptions,
  RoseStopResult,
  RoseSubscription,
  RoseTranscribeFileOptions,
  RoseTranscribeFileResult,
} from './Rose.types';

/**
 * Default model catalogue matching `models/manifest.json`.
 */
export const DEFAULT_MANIFEST: RoseManifest = {
  version: 1,
  supporting: {
    vad: {
      id: 'silero_vad',
      name: 'Silero VAD',
      file: 'silero_vad.onnx',
      url: 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/silero_vad.onnx.gz',
      compression: 'gzip',
      compressedSha256: '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13',
      compressedSize: 1936861,
      sha256: 'f6f4407b41e05e277e7f5cfd9b9ae957b1dfe763c6076a934734c0b448e09b31',
      size: 2204103,
      required: true,
      license: 'MIT',
    },
    par: {
      id: 'tinypar',
      name: 'TinyPAR Paragraph Segmentation',
      file: 'tinypar.tpar',
      url: 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/tinypar.tpar.gz',
      compression: 'gzip',
      compressedSha256: 'cc84c450dd4e4fd84932e09f1e4154cced22ce2026a2e949d26ceeca072a4d50',
      compressedSize: 714826,
      sha256: '0a1d94dd4580a67ba3a38946ff66681e2640bf02e411604410a12b6103896ac9',
      size: 809036,
      required: false,
      license: 'Apache-2.0',
    },
    lid: {
      id: 'tinylid',
      name: 'TinyLID Spoken Language Identification',
      file: 'tinylid.bin',
      url: 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/tinylid.bin.gz',
      compression: 'gzip',
      compressedSha256: '40237963d6012b31ac8a62a3efe887f0a1a1a07ed6dd99bf0b3e48b739029876',
      compressedSize: 3877996,
      sha256: 'fd4535843d26625a3267b5ca269e145007c62188da718672930bb409653e64bc',
      size: 4443098,
      required: false,
      license: 'Apache-2.0',
    },
  },
  models: [
    {
      id: 'en',
      name: 'English (with ES/IT/PT)',
      defaultLanguage: 'en',
      languages: ['en', 'es', 'it', 'pt'],
      file: 'en-es-it-pt.tzf',
      url: 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/en-es-it-pt.tzf.gz',
      compression: 'gzip',
      compressedSha256: '7f2dcfcf16abd076769291aff538afa48ae08697c1ec69b90c7b9896f28b2e20',
      compressedSize: 32201841,
      sha256: '93d31b5893148bc52012611ad0075fd84d1b51eee5b32bac8fca39fa1c8afdf3',
      size: 36923569,
      license: 'Apache-2.0',
    },
    {
      id: 'bn',
      name: 'Bengali',
      defaultLanguage: 'bn',
      languages: ['bn'],
      file: 'bn.tzf',
      url: 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/bn.tzf.gz',
      compression: 'gzip',
      compressedSha256: 'acf676cdf33b97072f83224a5af7af105f1a4d86d7e448b6a4afc5d387cba791',
      compressedSize: 35834382,
      sha256: '4ffebaba81f6b29ea4a17e36c7027469b582ef53bd813c640176db3418bb8d04',
      size: 40115488,
      license: 'Apache-2.0',
    },
    {
      id: 'hi',
      name: 'Hindi (with MR/UR)',
      defaultLanguage: 'hi',
      languages: ['hi', 'mr', 'ur'],
      file: 'hi-mr-ur.tzf',
      url: 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/hi-mr-ur.tzf.gz',
      compression: 'gzip',
      compressedSha256: 'e3e961db0dfb0fc7508b70015280a1e7aae97d5a458840ca08b7d475e59a94ed',
      compressedSize: 31845582,
      sha256: '8b936c34c4aa1857425c016e5e304db87419129d3509835fd539ade5ddd4a133',
      size: 42916681,
      license: 'Apache-2.0',
    },
  ],
};

/**
 * Contract implemented by the native Expo module (`RoseModule.kt`).
 */
export interface RoseNativeModuleInterface {
  initialize(options: {
    manifestJson: string;
    modelsDir?: string;
    threads?: number;
    enableParagraphSegmentation?: boolean;
  }): Promise<void>;
  listModels(): Promise<RoseModelInfo[]>;
  downloadModel(modelId: string, options: RoseDownloadOptions): Promise<RoseModelInfo>;
  deleteModel(modelId: string): Promise<void>;
  loadModel(modelId: string): Promise<string[]>;
  unloadModel(): Promise<void>;
  start(options: RoseStartOptions): Promise<void>;
  stop(): Promise<RoseStopResult>;
  cancel(): Promise<void>;
  transcribeFile(filePath: string, options: RoseTranscribeFileOptions): Promise<RoseTranscribeFileResult>;
  getPermissions(): Promise<RosePermissionStatus>;
  requestPermissions(): Promise<RosePermissionStatus>;
  release(): Promise<void>;
  addListener<K extends RoseEventName>(
    eventName: K,
    listener: (event: RoseEventMap[K]) => void
  ): RoseSubscription;
  removeAllListeners(eventName: RoseEventName): void;
}

let customNativeModule: RoseNativeModuleInterface | null = null;
let cachedExpoModule: RoseNativeModuleInterface | null = null;

/**
 * Overrides the underlying native module (primarily for unit tests).
 */
export function setRoseNativeModule(nativeModule: RoseNativeModuleInterface | null): void {
  customNativeModule = nativeModule;
}

function getNativeModule(): RoseNativeModuleInterface {
  if (customNativeModule) {
    return customNativeModule;
  }
  if (cachedExpoModule) {
    return cachedExpoModule;
  }

  try {
    // Dynamic require so TypeScript unit tests in Node don't require React Native runtime.
    // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
    const expoModulesCore = require('expo-modules-core') as {
      requireOptionalNativeModule?: <T>(name: string) => T | null;
      requireNativeModule?: <T>(name: string) => T;
    };
    const mod =
      expoModulesCore.requireOptionalNativeModule?.<RoseNativeModuleInterface>('Rose') ??
      expoModulesCore.requireNativeModule?.<RoseNativeModuleInterface>('Rose');
    if (!mod) {
      throw new RoseError(
        'UNSUPPORTED_PLATFORM',
        'Rose native module is not available on this platform. Ensure @rhq/rose is built in an Android Expo/React Native binary.'
      );
    }
    cachedExpoModule = mod;
    return mod;
  } catch (err) {
    if (err instanceof RoseError) {
      throw err;
    }
    throw new RoseError(
      'UNSUPPORTED_PLATFORM',
      'Failed to load Rose native module via expo-modules-core.',
      err
    );
  }
}

async function invokeNative<T>(fn: () => Promise<T>, fallbackCode: RoseError['code'] = 'NATIVE_ERROR'): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    throw toRoseError(err, fallbackCode);
  }
}

function assertNonEmptyString(value: string, fieldName: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new RoseError('INVALID_ARGUMENT', `${fieldName} must be a non-empty string.`);
  }
  return value.trim();
}

const ALL_EVENT_NAMES: readonly RoseEventName[] = [
  'onTranscription',
  'onDownloadProgress',
  'onFileProgress',
  'onStateChange',
  'onError',
];

/**
 * Public Rose Speech-to-Text SDK (`@rhq/rose`).
 */
export const Rose = {
  /**
   * Initializes the native Rose runtime and model manager.
   */
  async initialize(options: RoseInitializeOptions = {}): Promise<void> {
    const manifest = options.manifest ?? DEFAULT_MANIFEST;
    const mod = getNativeModule();
    await invokeNative(() =>
      mod.initialize({
        manifestJson: JSON.stringify(manifest),
        modelsDir: options.modelsDir,
        threads: options.threads ?? 0,
        enableParagraphSegmentation: options.enableParagraphSegmentation ?? false,
      })
    );
  },

  /**
   * Model catalogue, downloading, checksum verification, and loading APIs.
   */
  models: {
    async list(): Promise<RoseModelInfo[]> {
      const mod = getNativeModule();
      return invokeNative(() => mod.listModels());
    },

    async download(modelId: string, options: RoseDownloadOptions = {}): Promise<RoseModelInfo> {
      const id = assertNonEmptyString(modelId, 'modelId');
      const mod = getNativeModule();
      return invokeNative(() => mod.downloadModel(id, options), 'DOWNLOAD_FAILED');
    },

    async load(modelId: string): Promise<string[]> {
      const id = assertNonEmptyString(modelId, 'modelId');
      const mod = getNativeModule();
      return invokeNative(() => mod.loadModel(id), 'MODEL_LOAD_FAILED');
    },

    async unload(): Promise<void> {
      const mod = getNativeModule();
      await invokeNative(() => mod.unloadModel());
    },

    async remove(modelId: string): Promise<void> {
      const id = assertNonEmptyString(modelId, 'modelId');
      const mod = getNativeModule();
      await invokeNative(() => mod.deleteModel(id));
    },
  },

  /**
   * Starts microphone capture and streaming on-device recognition.
   */
  async start(options: RoseStartOptions): Promise<void> {
    if (!options || typeof options !== 'object') {
      throw new RoseError('INVALID_ARGUMENT', 'Rose.start(options) requires an options object.');
    }
    const language = assertNonEmptyString(options.language, 'options.language');
    if (language.includes(',')) {
      throw new RoseError(
        'INVALID_ARGUMENT',
        'Rose.start expects a single language code (e.g. "en"), not a comma-separated list.'
      );
    }
    const mod = getNativeModule();
    await invokeNative(() =>
      mod.start({
        ...options,
        language,
      })
    );
  },

  /**
   * Stops recording, runs final full-context recognition pass, and returns the final transcript.
   */
  async stop(): Promise<RoseStopResult> {
    const mod = getNativeModule();
    return invokeNative(() => mod.stop());
  },

  /**
   * Cancels an active dictation session and discards buffered audio.
   */
  async cancel(): Promise<void> {
    const mod = getNativeModule();
    await invokeNative(() => mod.cancel());
  },

  /**
   * Transcribes an audio file on-device using TinyASR's bounded-memory chunked pipeline.
   */
  async transcribeFile(
    filePath: string,
    options: RoseTranscribeFileOptions
  ): Promise<RoseTranscribeFileResult> {
    const path = assertNonEmptyString(filePath, 'filePath');
    if (!options || typeof options !== 'object') {
      throw new RoseError('INVALID_ARGUMENT', 'Rose.transcribeFile requires an options object.');
    }
    const language = assertNonEmptyString(options.language, 'options.language');
    const mod = getNativeModule();
    return invokeNative(() =>
      mod.transcribeFile(path, {
        ...options,
        language,
      })
    );
  },

  /**
   * Checks microphone permission status.
   */
  async getPermissions(): Promise<RosePermissionStatus> {
    const mod = getNativeModule();
    return invokeNative(() => mod.getPermissions(), 'PERMISSION_DENIED');
  },

  /**
   * Requests microphone permission from the user.
   */
  async requestPermissions(): Promise<RosePermissionStatus> {
    const mod = getNativeModule();
    return invokeNative(() => mod.requestPermissions(), 'PERMISSION_DENIED');
  },

  /**
   * Subscribes to Rose SDK events (`onTranscription`, `onDownloadProgress`, etc.).
   */
  addListener<K extends RoseEventName>(
    eventName: K,
    listener: (event: RoseEventMap[K]) => void
  ): RoseSubscription {
    const mod = getNativeModule();
    return mod.addListener(eventName, listener);
  },

  /**
   * Removes all listeners for a specific event or for all events when omitted.
   */
  removeAllListeners(eventName?: RoseEventName): void {
    const mod = getNativeModule();
    if (eventName) {
      mod.removeAllListeners(eventName);
      return;
    }
    for (const name of ALL_EVENT_NAMES) {
      mod.removeAllListeners(name);
    }
  },

  /**
   * Releases all native models, sessions, and audio resources.
   */
  async release(): Promise<void> {
    const mod = getNativeModule();
    await invokeNative(() => mod.release());
  },
};
