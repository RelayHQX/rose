export type RoseEngineState =
  | 'uninitialized'
  | 'initializing'
  | 'ready'
  | 'recording'
  | 'stopping'
  | 'transcribing_file';

export type RoseTranscriptionPhase = 'partial' | 'commit' | 'replace' | 'final' | 'eou';

export interface RoseWord {
  text: string;
  start: number;
  end: number;
  /** When true, concatenate without a leading space (e.g. newlines, CJK/Khmer units). */
  join?: boolean;
}

export interface RoseTranscriptionEvent {
  /** Combined display transcript (`committedText` + `partialText`). */
  text: string;
  /** Stable words confirmed by TinyASR that will not change (unless `replace` is emitted at finish). */
  committedText: string;
  /** Current uncommitted hypothesis for the open utterance; may change on subsequent events. */
  partialText: string;
  /** True once final recognition pass completes. */
  isFinal: boolean;
  /** Underlying event phase. */
  phase: RoseTranscriptionPhase;
  /** Words newly committed (or replaced) in this event. */
  words?: RoseWord[];
  /** Currently open uncommitted words. */
  openWords?: RoseWord[];
  /** End-of-turn probability emitted at pauses or stop. */
  eouProbability?: number;
  /** Timestamp in seconds for EOU events. */
  timestamp?: number;
  /** Active recognition language code. */
  language?: string;
}

export interface RoseManifestModelEntry {
  id: string;
  name: string;
  defaultLanguage: string;
  languages: string[];
  file: string;
  url: string;
  /** Optional fallback mirror URLs tried sequentially if the primary URL fails. */
  mirrors?: string[];
  compression?: 'gzip' | 'none';
  compressedSha256?: string;
  compressedSize?: number;
  /** Uncompressed SHA-256 hex digest (empty string skips uncompressed hash check when compressedSha256 is verified). */
  sha256: string;
  /** Uncompressed byte size (0 when unknown beforehand; actual size is recorded upon extraction). */
  size: number;
  license?: string;
}

export interface RoseSupportingAssetEntry {
  id: string;
  name: string;
  file: string;
  url: string;
  mirrors?: string[];
  compression?: 'gzip' | 'none';
  compressedSha256?: string;
  compressedSize?: number;
  sha256: string;
  size: number;
  required?: boolean;
  license?: string;
}

export interface RoseManifest {
  version: number;
  supporting?: {
    vad?: RoseSupportingAssetEntry;
    par?: RoseSupportingAssetEntry;
    lid?: RoseSupportingAssetEntry;
  };
  models: RoseManifestModelEntry[];
}

export interface RoseModelInfo extends RoseManifestModelEntry {
  installed: boolean;
  loaded: boolean;
  localPath?: string;
  /** Actual byte size stored on device when installed. */
  installedSize?: number;
}

export interface RoseDownloadProgressEvent {
  modelId: string;
  bytesWritten: number;
  totalBytes: number;
  /** 0..1 fraction, or -1 if totalBytes is unknown. */
  progress: number;
  stage: 'downloading' | 'verifying' | 'extracting' | 'complete';
}

export interface RoseFileProgressEvent {
  progress: number;
  positionSeconds: number;
}

export interface RoseStateChangeEvent {
  state: RoseEngineState;
  language?: string;
}

export interface RoseErrorEvent {
  code: string;
  message: string;
}

export interface RoseContextBiasing {
  /** Highest-priority context text (e.g. contact or recipient name). */
  title?: string;
  /** Secondary context text (e.g. email subject or bio). */
  description?: string;
  /** Media or attachment caption. */
  caption?: string;
  /** Biasing strength (<= 0 uses TinyASR default 1.5). */
  score?: number;
}

export interface RoseInitializeOptions {
  /** Custom model catalogue manifest. Defaults to built-in official TinyASR manifest. */
  manifest?: RoseManifest;
  /** Optional remote manifest JSON URL to fetch and cache locally when reachable. */
  manifestUrl?: string;
  /** Additional custom/private TinyASR-compatible model entries merged into the catalogue. */
  extraModels?: RoseManifestModelEntry[];
  /** Persistent directory override on device for storing downloaded/imported models. */
  modelsDir?: string;
  /** Worker thread count for TinyASR (0 = auto-detect big cores). */
  threads?: number;
  /** Enable TinyPAR paragraph segmentation when tinypar.tpar is installed. */
  enableParagraphSegmentation?: boolean;
}

export interface RoseDownloadOptions {
  /** Override download URL for this model. */
  url?: string;
  /** Fallback mirror URLs tried if primary URL fails. */
  mirrors?: string[];
  /** Override expected uncompressed SHA-256 hex digest. */
  sha256?: string;
  /** Also download optional TinyPAR paragraph segmentation model. */
  includeParagraphModel?: boolean;
  /** Force re-download even if a valid copy is already saved on device. */
  force?: boolean;
}

export interface RoseImportModelOptions {
  /** Expected uncompressed SHA-256 hex digest to verify before saving. */
  sha256?: string;
  /** Optional local Silero VAD `.onnx` path to import alongside the ASR model. */
  vadPath?: string;
}

export interface RoseLoadFromPathOptions {
  /** Absolute local path to an uncompressed `.tzf` model file. */
  asrPath: string;
  /** Absolute local path to `silero_vad.onnx` (falls back to cached VAD in modelsDir if omitted). */
  vadPath?: string;
  /** Optional path to `tinypar.tpar`. */
  paraPath?: string;
  /** Identifier reported by `list()` / `loaded` state. Defaults to file name. */
  modelId?: string;
}

export interface RoseStartOptions {
  /** Single ISO language code to recognize (e.g. 'en', 'bn', 'hi', 'fr'). */
  language: string;
  /** Full-context re-decode beam width (0/default = 4, 1 = greedy fastest). */
  beam?: number;
  /** Reduce CPU usage on low/mid-range devices. */
  lowCpu?: boolean;
  /** Optional domain/contact vocabulary biasing. */
  context?: RoseContextBiasing;
}

export interface RoseStopResult {
  text: string;
  committedText: string;
  words: RoseWord[];
  language: string;
  durationMs: number;
}

export interface RoseTranscribeFileOptions {
  /** Single ISO language code to recognize. */
  language: string;
  /** Beam width (0/default = 4, 1 = greedy). */
  beam?: number;
  /** Optional context biasing. */
  context?: RoseContextBiasing;
}

export interface RoseTranscribeFileResult {
  text: string;
  words: RoseWord[];
  language: string;
  durationSeconds: number;
}

export interface RosePermissionStatus {
  granted: boolean;
  canAskAgain: boolean;
  status: 'granted' | 'denied' | 'undetermined';
}

export interface RoseSubscription {
  remove(): void;
}
