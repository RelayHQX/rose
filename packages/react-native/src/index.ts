export { Rose, DEFAULT_MANIFEST, setRoseNativeModule } from './Rose';
export type { RoseNativeModuleInterface } from './Rose';
export { RoseError, toRoseError } from './Rose.errors';
export type { RoseErrorCode } from './Rose.errors';
export {
  RoseTranscriptAccumulator,
  joinRoseWords,
  combineTranscript,
} from './Rose.events';
export type { RoseEventMap, RoseEventName, RoseRawTinyAsrEvent } from './Rose.events';
export type {
  RoseContextBiasing,
  RoseDownloadOptions,
  RoseDownloadProgressEvent,
  RoseEngineState,
  RoseErrorEvent,
  RoseFileProgressEvent,
  RoseImportModelOptions,
  RoseInitializeOptions,
  RoseLoadFromPathOptions,
  RoseManifest,
  RoseManifestModelEntry,
  RoseModelInfo,
  RosePermissionStatus,
  RoseStartOptions,
  RoseStateChangeEvent,
  RoseStopResult,
  RoseSubscription,
  RoseSupportingAssetEntry,
  RoseTranscribeFileOptions,
  RoseTranscribeFileResult,
  RoseTranscriptionEvent,
  RoseTranscriptionPhase,
  RoseWord,
} from './Rose.types';
