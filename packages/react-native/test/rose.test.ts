import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_MANIFEST,
  Rose,
  RoseError,
  RoseTranscriptAccumulator,
  combineTranscript,
  joinRoseWords,
  setRoseNativeModule,
  toRoseError,
  type RoseEventMap,
  type RoseEventName,
  type RoseManifestModelEntry,
  type RoseModelInfo,
  type RoseNativeModuleInterface,
} from '../build/index.js';

function createMockNativeModule() {
  const calls: Array<{ method: string; args: unknown[] }> = [];
  const listeners = new Map<RoseEventName, Set<(event: unknown) => void>>();
  let loadedModel: string | null = null;
  let models: RoseManifestModelEntry[] = [...DEFAULT_MANIFEST.models];
  const downloaded = new Map<string, string>();
  let downloadHits = 0;

  const emit = <K extends RoseEventName>(name: K, payload: RoseEventMap[K]) => {
    const set = listeners.get(name);
    if (!set) return;
    for (const fn of set) {
      fn(payload);
    }
  };

  const toInfo = (m: RoseManifestModelEntry): RoseModelInfo => ({
    ...m,
    installed: downloaded.has(m.id),
    loaded: loadedModel === m.id,
    localPath: downloaded.get(m.id),
    installedSize: downloaded.has(m.id) ? m.size : undefined,
  });

  const mock: RoseNativeModuleInterface = {
    async initialize(options) {
      calls.push({ method: 'initialize', args: [options] });
      const parsed = JSON.parse(options.manifestJson) as { models: RoseManifestModelEntry[] };
      models = parsed.models;
    },
    async listModels(): Promise<RoseModelInfo[]> {
      calls.push({ method: 'listModels', args: [] });
      return models.map(toInfo);
    },
    async isModelInstalled(modelId) {
      calls.push({ method: 'isModelInstalled', args: [modelId] });
      return downloaded.has(modelId);
    },
    async getModelPath(modelId) {
      calls.push({ method: 'getModelPath', args: [modelId] });
      return downloaded.get(modelId) ?? null;
    },
    async verifyModel(modelId) {
      calls.push({ method: 'verifyModel', args: [modelId] });
      return downloaded.has(modelId);
    },
    async registerModels(modelsJson) {
      calls.push({ method: 'registerModels', args: [modelsJson] });
      const extra = JSON.parse(modelsJson) as RoseManifestModelEntry[];
      for (const item of extra) {
        const idx = models.findIndex((m) => m.id === item.id);
        if (idx >= 0) models[idx] = item;
        else models.push(item);
      }
      return models.map(toInfo);
    },
    async downloadModel(modelId, options) {
      calls.push({ method: 'downloadModel', args: [modelId, options] });
      const entry = models.find(
        (m) => m.id === modelId || m.languages.includes(modelId)
      );
      if (!entry) {
        throw new Error(`[MODEL_NOT_FOUND] Unknown model ${modelId}`);
      }
      if (!downloaded.has(entry.id) || options.force) {
        downloadHits++;
        downloaded.set(entry.id, `/data/rose/${entry.file}`);
      }
      emit('onDownloadProgress', {
        modelId: entry.id,
        bytesWritten: entry.size,
        totalBytes: entry.size,
        progress: 1,
        stage: 'complete',
      });
      return toInfo(entry);
    },
    async importModel(modelId, sourceUriOrPath, options) {
      calls.push({ method: 'importModel', args: [modelId, sourceUriOrPath, options] });
      const entry = models.find((m) => m.id === modelId);
      if (!entry) {
        throw new Error(`[MODEL_NOT_FOUND] Unknown model ${modelId}`);
      }
      downloaded.set(entry.id, `/data/rose/${entry.file}`);
      return toInfo(entry);
    },
    async deleteModel(modelId) {
      calls.push({ method: 'deleteModel', args: [modelId] });
      downloaded.delete(modelId);
    },
    async loadModel(modelId) {
      calls.push({ method: 'loadModel', args: [modelId] });
      if (!downloaded.has(modelId)) {
        throw new Error(`[MODEL_NOT_DOWNLOADED] Model ${modelId} missing`);
      }
      loadedModel = modelId;
      const entry = models.find((m) => m.id === modelId);
      return entry ? entry.languages : [modelId];
    },
    async loadModelFromPath(options) {
      calls.push({ method: 'loadModelFromPath', args: [options] });
      loadedModel = options.modelId ?? 'custom';
      return ['en'];
    },
    async unloadModel() {
      calls.push({ method: 'unloadModel', args: [] });
      loadedModel = null;
    },
    async start(options) {
      calls.push({ method: 'start', args: [options] });
      if (!loadedModel) {
        throw new Error('[MODEL_NOT_LOADED] Load a model first');
      }
      emit('onStateChange', { state: 'recording', language: options.language });
      emit('onTranscription', {
        text: 'Hello world',
        committedText: 'Hello',
        partialText: 'world',
        isFinal: false,
        phase: 'partial',
        language: options.language,
      });
    },
    async stop() {
      calls.push({ method: 'stop', args: [] });
      const res = {
        text: 'Hello world.',
        committedText: 'Hello world.',
        words: [
          { text: 'Hello', start: 0.1, end: 0.4 },
          { text: 'world.', start: 0.45, end: 0.9 },
        ],
        language: 'en',
        durationMs: 900,
      };
      emit('onTranscription', {
        text: res.text,
        committedText: res.committedText,
        partialText: '',
        isFinal: true,
        phase: 'final',
        words: res.words,
        language: 'en',
      });
      return res;
    },
    async cancel() {
      calls.push({ method: 'cancel', args: [] });
      emit('onStateChange', { state: 'ready' });
    },
    async transcribeFile(filePath, options) {
      calls.push({ method: 'transcribeFile', args: [filePath, options] });
      return {
        text: 'File transcript.',
        words: [
          { text: 'File', start: 0.0, end: 0.3 },
          { text: 'transcript.', start: 0.35, end: 0.9 },
        ],
        language: options.language,
        durationSeconds: 1.0,
      };
    },
    async getPermissions() {
      return { granted: true, canAskAgain: true, status: 'granted' };
    },
    async requestPermissions() {
      return { granted: true, canAskAgain: true, status: 'granted' };
    },
    async release() {
      calls.push({ method: 'release', args: [] });
      loadedModel = null;
    },
    addListener(eventName, listener) {
      let set = listeners.get(eventName);
      if (!set) {
        set = new Set();
        listeners.set(eventName, set);
      }
      set.add(listener as (event: unknown) => void);
      return {
        remove() {
          set?.delete(listener as (event: unknown) => void);
        },
      };
    },
    removeAllListeners(eventName) {
      listeners.delete(eventName);
    },
  };

  return { mock, calls, emit, getDownloadHits: () => downloadHits };
}

test('DEFAULT_MANIFEST includes all TinyASR models with fallback mirrors', () => {
  assert.equal(DEFAULT_MANIFEST.models.length, 38);
  for (const model of DEFAULT_MANIFEST.models) {
    assert.ok(model.url.startsWith('https://huggingface.co/TelegramMessenger/TinyASR/'));
    assert.ok(Array.isArray(model.mirrors) && model.mirrors.length >= 1);
    assert.ok(model.compressedSha256 && model.compressedSha256.length === 64);
  }
});

test('joinRoseWords handles spaces, join=true, and newlines', () => {
  assert.equal(
    joinRoseWords([
      { text: 'Hello,', start: 0.1, end: 0.4 },
      { text: 'world.', start: 0.5, end: 0.8 },
      { text: '\n\n', start: 0.8, end: 0.8, join: true },
      { text: 'Next', start: 1.0, end: 1.3 },
      { text: 'line', start: 1.35, end: 1.6 },
    ]),
    'Hello, world.\n\nNext line'
  );

  assert.equal(
    joinRoseWords([
      { text: '你', start: 0.1, end: 0.2, join: true },
      { text: '好', start: 0.2, end: 0.3, join: true },
    ]),
    '你好'
  );
});

test('combineTranscript cleanly joins committed and partial segments', () => {
  assert.equal(combineTranscript('', 'hello'), 'hello');
  assert.equal(combineTranscript('Hello', ''), 'Hello');
  assert.equal(combineTranscript('Hello', 'world'), 'Hello world');
  assert.equal(combineTranscript('Hello\n\n', 'world'), 'Hello\n\nworld');
});

test('RoseTranscriptAccumulator preserves committed words across partial revisions and replace', () => {
  const acc = new RoseTranscriptAccumulator('en');

  const firstPartial = acc.applyRawEvents([
    { type: 'partial', open: [{ text: 'testing', start: 0.1, end: 0.4 }] },
  ]);
  assert.equal(firstPartial[0].text, 'testing');
  assert.equal(firstPartial[0].committedText, '');
  assert.equal(firstPartial[0].partialText, 'testing');

  const revisedPartial = acc.applyRawEvents([
    { type: 'partial', open: [{ text: 'Testing', start: 0.1, end: 0.4 }], tail: [{ text: 'one', start: 0.45, end: 0.7 }] },
  ]);
  assert.equal(revisedPartial[0].text, 'Testing one');

  const committed = acc.applyRawEvents([
    { type: 'commit', words: [{ text: 'Testing', start: 0.1, end: 0.4 }, { text: 'one.', start: 0.45, end: 0.7 }] },
    { type: 'partial', open: [{ text: 'two', start: 0.9, end: 1.2 }] },
  ]);
  assert.equal(committed[0].committedText, 'Testing one.');
  assert.equal(committed[1].committedText, 'Testing one.');
  assert.equal(committed[1].partialText, 'two');
  assert.equal(committed[1].text, 'Testing one. two');

  const replaced = acc.applyRawEvents([
    {
      type: 'replace',
      words: [
        { text: 'Testing', start: 0.1, end: 0.4 },
        { text: 'one.', start: 0.45, end: 0.7 },
        { text: '\n\n', start: 0.7, end: 0.7, join: true },
        { text: 'Two.', start: 0.9, end: 1.2 },
      ],
    },
  ], true);
  assert.equal(replaced[0].text, 'Testing one.\n\nTwo.');
  assert.equal(acc.finalize().text, 'Testing one.\n\nTwo.');
});

test('toRoseError extracts bracketed native error codes', () => {
  const err = toRoseError(new Error('[CHECKSUM_MISMATCH] SHA-256 mismatch'));
  assert.ok(err instanceof RoseError);
  assert.equal(err.code, 'CHECKSUM_MISMATCH');
  assert.equal(err.message, 'SHA-256 mismatch');
});

test('Rose SDK persistent storage, importFile, extraModels, and dictation lifecycle', async () => {
  const { mock, calls, getDownloadHits } = createMockNativeModule();
  setRoseNativeModule(mock);

  try {
    const customModel: RoseManifestModelEntry = {
      id: 'en-custom',
      name: 'Custom English',
      defaultLanguage: 'en',
      languages: ['en'],
      file: 'en-custom.tzf',
      url: 'https://cdn.example.com/en-custom.tzf.gz',
      compression: 'gzip',
      sha256: '',
      size: 0,
    };

    await Rose.initialize({ extraModels: [customModel] });
    assert.equal(await Rose.models.isInstalled('en'), false);
    assert.equal(await Rose.models.getPath('en'), null);

    // Download once -> saved persistently; second call skips download
    await Rose.models.download('en');
    await Rose.models.download('en');
    assert.equal(getDownloadHits(), 1);
    assert.equal(await Rose.models.isInstalled('en'), true);
    assert.equal(await Rose.models.getPath('en'), '/data/rose/en-es-it-pt.tzf');
    assert.equal(await Rose.models.verify('en'), true);

    // Force download re-fetches explicitly
    await Rose.models.download('en', { force: true });
    assert.equal(getDownloadHits(), 2);

    // Register extra source & import local file
    const registered = await Rose.models.register({
      id: 'bn-local',
      name: 'Bengali Local',
      defaultLanguage: 'bn',
      languages: ['bn'],
      file: 'bn-local.tzf',
      url: 'https://cdn.example.com/bn.tzf.gz',
      sha256: '',
      size: 0,
    });
    assert.ok(registered.some((m) => m.id === 'bn-local'));
    assert.ok(registered.some((m) => m.id === 'en-custom'));

    const imported = await Rose.models.importFile('bn-local', 'file:///sdcard/Download/bn.tzf');
    assert.equal(imported.installed, true);

    const langs = await Rose.models.load('en');
    assert.deepEqual(langs, ['en', 'es', 'it', 'pt']);

    const seenEvents: string[] = [];
    const sub = Rose.addListener('onTranscription', (ev) => {
      seenEvents.push(`${ev.phase}:${ev.text}:${ev.isFinal}`);
    });

    await Rose.start({ language: 'en' });
    const stopRes = await Rose.stop();
    assert.equal(stopRes.text, 'Hello world.');
    assert.deepEqual(seenEvents, [
      'partial:Hello world:false',
      'final:Hello world.:true',
    ]);

    await Rose.models.loadFromPath({ asrPath: '/sdcard/Download/custom.tzf' });
    const fileRes = await Rose.transcribeFile('/tmp/sample.wav', { language: 'en' });
    assert.equal(fileRes.text, 'File transcript.');

    sub.remove();
    await Rose.models.unload();
    await Rose.release();
    assert.ok(calls.some((c) => c.method === 'release'));
  } finally {
    setRoseNativeModule(null);
  }
});

test('Rose SDK rejects invalid arguments cleanly', async () => {
  const { mock } = createMockNativeModule();
  setRoseNativeModule(mock);

  try {
    await assert.rejects(
      () => Rose.start({ language: 'en,es' }),
      (err: unknown) => err instanceof RoseError && err.code === 'INVALID_ARGUMENT'
    );

    await assert.rejects(
      () => Rose.models.download('   '),
      (err: unknown) => err instanceof RoseError && err.code === 'INVALID_ARGUMENT'
    );

    await assert.rejects(
      () => Rose.models.download('xx-nonexistent'),
      (err: unknown) => err instanceof RoseError && err.code === 'MODEL_NOT_FOUND'
    );
  } finally {
    setRoseNativeModule(null);
  }
});
