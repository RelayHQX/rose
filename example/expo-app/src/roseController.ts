import {
  Rose,
  type RoseDownloadProgressEvent,
  type RoseEngineState,
  type RoseManifestModelEntry,
  type RoseModelInfo,
  type RoseTranscriptionEvent,
} from '@rhq/rose';

export interface RoseControllerSnapshot {
  initialized: boolean;
  engineState: RoseEngineState;
  models: RoseModelInfo[];
  selectedLanguage: string;
  committedText: string;
  partialText: string;
  downloadProgress: RoseDownloadProgressEvent | null;
  error: string | null;
  lastDurationMs: number | null;
  eouProbability: number | null;
}

export type SnapshotListener = (snapshot: RoseControllerSnapshot) => void;

/**
 * Framework-agnostic controller backing the Expo example app.
 * Manages initialization, persistent model storage, local import, custom sources,
 * live committed vs partial transcript state, and file transcription.
 */
export class RoseDemoController {
  private snapshot: RoseControllerSnapshot = {
    initialized: false,
    engineState: 'uninitialized',
    models: [],
    selectedLanguage: 'en',
    committedText: '',
    partialText: '',
    downloadProgress: null,
    error: null,
    lastDurationMs: null,
    eouProbability: null,
  };

  private listeners = new Set<SnapshotListener>();
  private unsubscribes: Array<() => void> = [];

  getSnapshot(): RoseControllerSnapshot {
    return this.snapshot;
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private update(patch: Partial<RoseControllerSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const fn of this.listeners) {
      fn(this.snapshot);
    }
  }

  async init(): Promise<void> {
    this.update({ error: null });
    this.attachEvents();
    await Rose.initialize({ enableParagraphSegmentation: true });
    const models = await Rose.models.list();
    this.update({
      initialized: true,
      engineState: 'ready',
      models,
    });
  }

  private attachEvents(): void {
    this.detachEvents();
    const s1 = Rose.addListener('onTranscription', (ev: RoseTranscriptionEvent) => {
      this.update({
        committedText: ev.committedText,
        partialText: ev.partialText,
        eouProbability: ev.eouProbability ?? this.snapshot.eouProbability,
      });
    });
    const s2 = Rose.addListener('onDownloadProgress', (ev) => {
      this.update({
        downloadProgress: ev.stage === 'complete' ? null : ev,
      });
    });
    const s3 = Rose.addListener('onStateChange', (ev) => {
      this.update({ engineState: ev.state });
    });
    const s4 = Rose.addListener('onError', (ev) => {
      this.update({ error: `${ev.code}: ${ev.message}` });
    });

    this.unsubscribes = [
      () => s1.remove(),
      () => s2.remove(),
      () => s3.remove(),
      () => s4.remove(),
    ];
  }

  private detachEvents(): void {
    for (const unsub of this.unsubscribes) {
      unsub();
    }
    this.unsubscribes = [];
  }

  async refreshModels(): Promise<void> {
    const models = await Rose.models.list();
    this.update({ models });
  }

  setLanguage(language: string): void {
    this.update({ selectedLanguage: language });
  }

  async downloadAndLoad(modelId: string): Promise<void> {
    this.update({ error: null });
    const alreadySaved = await Rose.models.isInstalled(modelId);
    if (!alreadySaved) {
      await Rose.models.download(modelId, { includeParagraphModel: true });
    }
    await Rose.models.load(modelId);
    await this.refreshModels();
    const target = this.snapshot.models.find((m) => m.id === modelId);
    this.update({
      selectedLanguage: target?.defaultLanguage ?? modelId,
    });
  }

  async loadModel(modelId: string): Promise<void> {
    this.update({ error: null });
    await Rose.models.load(modelId);
    await this.refreshModels();
    const target = this.snapshot.models.find((m) => m.id === modelId);
    this.update({
      selectedLanguage: target?.defaultLanguage ?? modelId,
    });
  }

  async importLocalModel(modelId: string, sourceUri: string): Promise<void> {
    this.update({ error: null });
    await Rose.models.importFile(modelId, sourceUri);
    await Rose.models.load(modelId);
    await this.refreshModels();
  }

  async deleteModel(modelId: string): Promise<void> {
    this.update({ error: null });
    await Rose.models.remove(modelId);
    await this.refreshModels();
  }

  async registerExtraModel(entry: RoseManifestModelEntry): Promise<void> {
    this.update({ error: null });
    const models = await Rose.models.register(entry);
    this.update({ models });
  }

  async startDictation(language = this.snapshot.selectedLanguage): Promise<void> {
    this.update({
      error: null,
      committedText: '',
      partialText: '',
      lastDurationMs: null,
      eouProbability: null,
    });
    const perms = await Rose.requestPermissions();
    if (!perms.granted) {
      const msg = 'Microphone permission is required for live dictation.';
      this.update({ error: msg });
      throw new Error(msg);
    }
    await Rose.start({ language });
  }

  async stopDictation(): Promise<void> {
    const result = await Rose.stop();
    this.update({
      committedText: result.text,
      partialText: '',
      lastDurationMs: result.durationMs,
    });
  }

  async cancelDictation(): Promise<void> {
    await Rose.cancel();
    this.update({
      committedText: '',
      partialText: '',
      eouProbability: null,
    });
  }

  async transcribeFile(uri: string, language = this.snapshot.selectedLanguage): Promise<void> {
    this.update({ error: null, committedText: '', partialText: '' });
    const res = await Rose.transcribeFile(uri, { language });
    this.update({
      committedText: res.text,
      partialText: '',
      lastDurationMs: Math.round(res.durationSeconds * 1000),
    });
  }

  async dispose(): Promise<void> {
    this.detachEvents();
    await Rose.release();
    this.update({ initialized: false, engineState: 'uninitialized' });
  }
}
