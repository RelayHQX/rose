import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_MANIFEST,
  setRoseNativeModule,
  type RoseEventMap,
  type RoseEventName,
  type RoseManifestModelEntry,
  type RoseNativeModuleInterface,
} from '@rhq/rose';
import { RoseDemoController } from '../src/roseController.ts';

function createHarnessNativeModule() {
  const listeners = new Map<RoseEventName, Set<(ev: unknown) => void>>();
  let loaded: string | null = null;
  let models: RoseManifestModelEntry[] = [...DEFAULT_MANIFEST.models];
  const installed = new Set<string>();

  const emit = <K extends RoseEventName>(name: K, payload: RoseEventMap[K]) => {
    for (const fn of listeners.get(name) ?? []) {
      fn(payload);
    }
  };

  const toInfo = (m: RoseManifestModelEntry) => ({
    ...m,
    installed: installed.has(m.id),
    loaded: loaded === m.id,
    localPath: installed.has(m.id) ? `/data/rose/${m.file}` : undefined,
  });

  const nativeMod: RoseNativeModuleInterface = {
    async initialize() {},
    async listModels() {
      return models.map(toInfo);
    },
    async isModelInstalled(modelId) {
      return installed.has(modelId);
    },
    async getModelPath(modelId) {
      return installed.has(modelId) ? `/data/rose/${modelId}.tzf` : null;
    },
    async verifyModel(modelId) {
      return installed.has(modelId);
    },
    async registerModels(modelsJson) {
      const extra = JSON.parse(modelsJson) as RoseManifestModelEntry[];
      models = [...models, ...extra];
      return models.map(toInfo);
    },
    async downloadModel(modelId) {
      emit('onDownloadProgress', {
        modelId,
        bytesWritten: 100,
        totalBytes: 200,
        progress: 0.5,
        stage: 'downloading',
      });
      installed.add(modelId);
      emit('onDownloadProgress', {
        modelId,
        bytesWritten: 200,
        totalBytes: 200,
        progress: 1,
        stage: 'complete',
      });
      return toInfo(models.find((m) => m.id === modelId)!);
    },
    async importModel(modelId) {
      installed.add(modelId);
      return toInfo(models.find((m) => m.id === modelId)!);
    },
    async deleteModel(modelId) {
      installed.delete(modelId);
    },
    async loadModel(modelId) {
      loaded = modelId;
      return ['en'];
    },
    async loadModelFromPath() {
      loaded = 'custom';
      return ['en'];
    },
    async unloadModel() {
      loaded = null;
    },
    async start(options) {
      emit('onStateChange', { state: 'recording', language: options.language });
      emit('onTranscription', {
        text: 'Relay mail',
        committedText: '',
        partialText: 'Relay mail',
        isFinal: false,
        phase: 'partial',
      });
      emit('onTranscription', {
        text: 'Relay Mail is',
        committedText: 'Relay Mail',
        partialText: 'is',
        isFinal: false,
        phase: 'partial',
      });
    },
    async stop() {
      emit('onStateChange', { state: 'ready' });
      return {
        text: 'Relay Mail is ready.',
        committedText: 'Relay Mail is ready.',
        words: [],
        language: 'en',
        durationMs: 1200,
      };
    },
    async cancel() {
      emit('onStateChange', { state: 'ready' });
    },
    async transcribeFile(_path, options) {
      return {
        text: 'Recorded voice memo.',
        words: [],
        language: options.language,
        durationSeconds: 2.5,
      };
    },
    async getPermissions() {
      return { granted: true, canAskAgain: true, status: 'granted' };
    },
    async requestPermissions() {
      return { granted: true, canAskAgain: true, status: 'granted' };
    },
    async release() {
      loaded = null;
    },
    addListener(name, fn) {
      let set = listeners.get(name);
      if (!set) {
        set = new Set();
        listeners.set(name, set);
      }
      set.add(fn as (ev: unknown) => void);
      return { remove: () => set?.delete(fn as (ev: unknown) => void) };
    },
    removeAllListeners(name) {
      listeners.delete(name);
    },
  };

  return nativeMod;
}

test('RoseDemoController drives persistent models, import, extra sources, live dictation, and file transcription', async () => {
  setRoseNativeModule(createHarnessNativeModule());
  const controller = new RoseDemoController();

  try {
    await controller.init();
    assert.equal(controller.getSnapshot().initialized, true);
    assert.equal(controller.getSnapshot().engineState, 'ready');

    await controller.downloadAndLoad('en');
    const enModel = controller.getSnapshot().models.find((m) => m.id === 'en');
    assert.equal(enModel?.installed, true);
    assert.equal(enModel?.loaded, true);

    await controller.registerExtraModel({
      id: 'en-extra',
      name: 'English Extra',
      defaultLanguage: 'en',
      languages: ['en'],
      file: 'en-extra.tzf',
      url: 'https://cdn.example.com/en-extra.tzf.gz',
      sha256: '',
      size: 0,
    });
    assert.ok(controller.getSnapshot().models.some((m) => m.id === 'en-extra'));

    await controller.importLocalModel('en-extra', 'file:///sdcard/Download/en-extra.tzf');
    assert.equal(controller.getSnapshot().models.find((m) => m.id === 'en-extra')?.installed, true);

    await controller.startDictation('en');
    assert.equal(controller.getSnapshot().engineState, 'recording');
    assert.equal(controller.getSnapshot().committedText, 'Relay Mail');
    assert.equal(controller.getSnapshot().partialText, 'is');

    await controller.stopDictation();
    assert.equal(controller.getSnapshot().committedText, 'Relay Mail is ready.');
    assert.equal(controller.getSnapshot().partialText, '');
    assert.equal(controller.getSnapshot().lastDurationMs, 1200);

    await controller.transcribeFile('/data/user/0/sample.wav', 'en');
    assert.equal(controller.getSnapshot().committedText, 'Recorded voice memo.');
    assert.equal(controller.getSnapshot().lastDurationMs, 2500);

    await controller.dispose();
    assert.equal(controller.getSnapshot().initialized, false);
  } finally {
    setRoseNativeModule(null);
  }
});
