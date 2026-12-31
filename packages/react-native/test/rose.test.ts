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
  type RoseModelInfo,
  type RoseNativeModuleInterface,
} from '../build/index.js';

function createMockNativeModule() {
  const calls: Array<{ method: string; args: unknown[] }> = [];
  const listeners = new Map<RoseEventName, Set<(event: unknown) => void>>();
  let loadedModel: string | null = null;
  const downloaded = new Set<string>();

  const emit = <K extends RoseEventName>(name: K, payload: RoseEventMap[K]) => {
    const set = listeners.get(name);
    if (!set) return;
    for (const fn of set) {
      fn(payload);
    }
  };

  const mock: RoseNativeModuleInterface = {
    async initialize(options) {
      calls.push({ method: 'initialize', args: [options] });
    },
    async listModels(): Promise<RoseModelInfo[]> {
      calls.push({ method: 'listModels', args: [] });
      return DEFAULT_MANIFEST.models.map((m) => ({
        ...m,
        installed: downloaded.has(m.id),
        loaded: loadedModel === m.id,
        localPath: downloaded.has(m.id) ? `/data/rose/${m.file}` : undefined,
      }));
    },
    async downloadModel(modelId, options) {
      calls.push({ method: 'downloadModel', args: [modelId, options] });
      const entry = DEFAULT_MANIFEST.models.find(
        (m) => m.id === modelId || m.languages.includes(modelId)
      );
      if (!entry) {
        throw new Error(`[MODEL_NOT_FOUND] Unknown model ${modelId}`);
      }
      downloaded.add(entry.id);
      emit('onDownloadProgress', {
        modelId: entry.id,
        bytesWritten: entry.size,
        totalBytes: entry.size,
        progress: 1,
        stage: 'complete',
      });
      return {
        ...entry,
        installed: true,
        loaded: loadedModel === entry.id,
        localPath: `/data/rose/${entry.file}`,
      };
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
      const entry = DEFAULT_MANIFEST.models.find((m) => m.id === modelId);
      return entry ? entry.languages : [modelId];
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

  return { mock, calls, emit };
}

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

test('Rose SDK full dictation and file transcription lifecycle', async () => {
  const { mock, calls } = createMockNativeModule();
  setRoseNativeModule(mock);

  try {
    await Rose.initialize();
    const modelsBefore = await Rose.models.list();
    assert.ok(modelsBefore.some((m) => m.id === 'en' && !m.installed));

    const downloaded = await Rose.models.download('en');
    assert.equal(downloaded.installed, true);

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
