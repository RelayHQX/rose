import { RoseError, toRoseError } from './Rose.errors';
import type { RoseEventMap, RoseEventName } from './Rose.events';
import { DEFAULT_MANIFEST } from './Rose.manifest';
import type {
  RoseDownloadOptions,
  RoseImportModelOptions,
  RoseInitializeOptions,
  RoseLoadFromPathOptions,
  RoseManifest,
  RoseManifestModelEntry,
  RoseModelInfo,
  RosePermissionStatus,
  RoseStartOptions,
  RoseStopResult,
  RoseSubscription,
  RoseTranscribeFileOptions,
  RoseTranscribeFileResult,
} from './Rose.types';

export { DEFAULT_MANIFEST };

/**
 * Contract implemented by the native Expo module (`RoseModule.kt`).
 */
export interface RoseNativeModuleInterface {
  initialize(options: {
    manifestJson: string;
    manifestUrl?: string;
    modelsDir?: string;
    threads?: number;
    enableParagraphSegmentation?: boolean;
  }): Promise<void>;
  listModels(): Promise<RoseModelInfo[]>;
  isModelInstalled(modelId: string): Promise<boolean>;
  getModelPath(modelId: string): Promise<string | null>;
  verifyModel(modelId: string): Promise<boolean>;
  registerModels(modelsJson: string): Promise<RoseModelInfo[]>;
  downloadModel(modelId: string, options: RoseDownloadOptions): Promise<RoseModelInfo>;
  importModel(
    modelId: string,
    sourceUriOrPath: string,
    options: RoseImportModelOptions
  ): Promise<RoseModelInfo>;
  deleteModel(modelId: string): Promise<void>;
  loadModel(modelId: string): Promise<string[]>;
  loadModelFromPath(options: RoseLoadFromPathOptions): Promise<string[]>;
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

function mergeManifest(base: RoseManifest, extraModels?: readonly RoseManifestModelEntry[]): RoseManifest {
  if (!extraModels || extraModels.length === 0) {
    return base;
  }
  const merged = new Map<string, RoseManifestModelEntry>();
  for (const m of base.models) {
    merged.set(m.id.toLowerCase(), m);
  }
  for (const m of extraModels) {
    merged.set(m.id.toLowerCase(), m);
  }
  return {
    ...base,
    models: Array.from(merged.values()),
  };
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
   * Initializes the native Rose runtime, persistent storage directory, and model catalogue.
   */
  async initialize(options: RoseInitializeOptions = {}): Promise<void> {
    const manifest = mergeManifest(options.manifest ?? DEFAULT_MANIFEST, options.extraModels);
    const mod = getNativeModule();
    await invokeNative(() =>
      mod.initialize({
        manifestJson: JSON.stringify(manifest),
        manifestUrl: options.manifestUrl,
        modelsDir: options.modelsDir,
        threads: options.threads ?? 0,
        enableParagraphSegmentation: options.enableParagraphSegmentation ?? false,
      })
    );
  },

  /**
   * Model catalogue, persistent on-device storage, checksum verification, local import, and loading APIs.
   */
  models: {
    async list(): Promise<RoseModelInfo[]> {
      const mod = getNativeModule();
      return invokeNative(() => mod.listModels());
    },

    /**
     * Returns true if the model (and required Silero VAD) is already saved and verified on device.
     */
    async isInstalled(modelId: string): Promise<boolean> {
      const id = assertNonEmptyString(modelId, 'modelId');
      const mod = getNativeModule();
      return invokeNative(() => mod.isModelInstalled(id));
    },

    /**
     * Returns the persistent local path of an installed model on device, or null if not saved yet.
     */
    async getPath(modelId: string): Promise<string | null> {
      const id = assertNonEmptyString(modelId, 'modelId');
      const mod = getNativeModule();
      return invokeNative(() => mod.getModelPath(id));
    },

    /**
     * Verifies the integrity (SHA-256 & size) of a stored model on device.
     */
    async verify(modelId: string): Promise<boolean> {
      const id = assertNonEmptyString(modelId, 'modelId');
      const mod = getNativeModule();
      return invokeNative(() => mod.verifyModel(id));
    },

    /**
     * Registers one or more extra TinyASR-compatible model sources at runtime.
     */
    async register(models: RoseManifestModelEntry | RoseManifestModelEntry[]): Promise<RoseModelInfo[]> {
      const list = Array.isArray(models) ? models : [models];
      if (list.length === 0) {
        throw new RoseError('INVALID_ARGUMENT', 'At least one model entry must be provided to register.');
      }
      for (const entry of list) {
        assertNonEmptyString(entry.id, 'model.id');
        assertNonEmptyString(entry.file, 'model.file');
        assertNonEmptyString(entry.url, 'model.url');
      }
      const mod = getNativeModule();
      return invokeNative(() => mod.registerModels(JSON.stringify(list)));
    },

    /**
     * Downloads and saves a model persistently on device.
     * Subsequent calls skip downloading when a valid copy is already stored (unless `options.force` is true).
     */
    async download(modelId: string, options: RoseDownloadOptions = {}): Promise<RoseModelInfo> {
      const id = assertNonEmptyString(modelId, 'modelId');
      const mod = getNativeModule();
      return invokeNative(() => mod.downloadModel(id, options), 'DOWNLOAD_FAILED');
    },

    /**
     * Imports a local `.tzf` or `.tzf.gz` model file from device storage (e.g. DocumentPicker or Downloads)
     * into Rose's persistent store so it never needs to be downloaded from the network.
     */
    async importFile(
      modelId: string,
      sourceUriOrPath: string,
      options: RoseImportModelOptions = {}
    ): Promise<RoseModelInfo> {
      const id = assertNonEmptyString(modelId, 'modelId');
      const src = assertNonEmptyString(sourceUriOrPath, 'sourceUriOrPath');
      const mod = getNativeModule();
      return invokeNative(() => mod.importModel(id, src, options), 'MODEL_LOAD_FAILED');
    },

    /**
     * Loads a downloaded or imported model from persistent on-device storage into memory.
     */
    async load(modelId: string): Promise<string[]> {
      const id = assertNonEmptyString(modelId, 'modelId');
      const mod = getNativeModule();
      return invokeNative(() => mod.loadModel(id), 'MODEL_LOAD_FAILED');
    },

    /**
     * Directly loads an arbitrary local `.tzf` model file path (without copying or downloading).
     */
    async loadFromPath(options: RoseLoadFromPathOptions): Promise<string[]> {
      if (!options || typeof options !== 'object') {
        throw new RoseError('INVALID_ARGUMENT', 'loadFromPath(options) requires an options object.');
      }
      const asrPath = assertNonEmptyString(options.asrPath, 'options.asrPath');
      const mod = getNativeModule();
      return invokeNative(
        () => mod.loadModelFromPath({ ...options, asrPath }),
        'MODEL_LOAD_FAILED'
      );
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
