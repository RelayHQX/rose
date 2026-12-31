export type RoseErrorCode =
  | 'NOT_INITIALIZED'
  | 'ALREADY_INITIALIZED'
  | 'MODEL_NOT_FOUND'
  | 'MODEL_NOT_DOWNLOADED'
  | 'MODEL_NOT_LOADED'
  | 'MODEL_LOAD_FAILED'
  | 'DOWNLOAD_FAILED'
  | 'CHECKSUM_MISMATCH'
  | 'PERMISSION_DENIED'
  | 'RECORDING_IN_PROGRESS'
  | 'NOT_RECORDING'
  | 'INVALID_ARGUMENT'
  | 'AUDIO_ERROR'
  | 'NATIVE_ERROR'
  | 'UNSUPPORTED_PLATFORM';

const KNOWN_ERROR_CODES = new Set<RoseErrorCode>([
  'NOT_INITIALIZED',
  'ALREADY_INITIALIZED',
  'MODEL_NOT_FOUND',
  'MODEL_NOT_DOWNLOADED',
  'MODEL_NOT_LOADED',
  'MODEL_LOAD_FAILED',
  'DOWNLOAD_FAILED',
  'CHECKSUM_MISMATCH',
  'PERMISSION_DENIED',
  'RECORDING_IN_PROGRESS',
  'NOT_RECORDING',
  'INVALID_ARGUMENT',
  'AUDIO_ERROR',
  'NATIVE_ERROR',
  'UNSUPPORTED_PLATFORM',
]);

/**
 * Error thrown by all `@rhq/rose` SDK operations.
 */
export class RoseError extends Error {
  readonly code: RoseErrorCode;
  readonly cause?: unknown;

  constructor(code: RoseErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'RoseError';
    this.code = code;
    this.cause = cause;
    Object.setPrototypeOf(this, RoseError.prototype);
  }
}

/**
 * Normalizes unknown/native errors into a typed `RoseError`.
 * Native errors formatted as `[CODE] message` preserve their exact error code.
 */
export function toRoseError(err: unknown, fallbackCode: RoseErrorCode = 'NATIVE_ERROR'): RoseError {
  if (err instanceof RoseError) {
    return err;
  }

  if (err && typeof err === 'object') {
    const record = err as Record<string, unknown>;
    const rawMessage = typeof record.message === 'string' ? record.message : String(err);
    const prefixed = rawMessage.match(/^\[([A-Z_]+)\]\s*(.*)$/);
    if (prefixed && KNOWN_ERROR_CODES.has(prefixed[1] as RoseErrorCode)) {
      return new RoseError(prefixed[1] as RoseErrorCode, prefixed[2] || rawMessage, err);
    }

    const rawCode = typeof record.code === 'string' ? record.code : '';
    if (KNOWN_ERROR_CODES.has(rawCode as RoseErrorCode)) {
      return new RoseError(rawCode as RoseErrorCode, rawMessage, err);
    }

    return new RoseError(fallbackCode, rawMessage, err);
  }

  const message = typeof err === 'string' ? err : 'Unknown Rose error';
  const prefixed = message.match(/^\[([A-Z_]+)\]\s*(.*)$/);
  if (prefixed && KNOWN_ERROR_CODES.has(prefixed[1] as RoseErrorCode)) {
    return new RoseError(prefixed[1] as RoseErrorCode, prefixed[2] || message);
  }
  return new RoseError(fallbackCode, message);
}
