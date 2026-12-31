import type {
  RoseDownloadProgressEvent,
  RoseErrorEvent,
  RoseFileProgressEvent,
  RoseStateChangeEvent,
  RoseTranscriptionEvent,
  RoseWord,
} from './Rose.types';

export interface RoseEventMap {
  onTranscription: RoseTranscriptionEvent;
  onDownloadProgress: RoseDownloadProgressEvent;
  onFileProgress: RoseFileProgressEvent;
  onStateChange: RoseStateChangeEvent;
  onError: RoseErrorEvent;
}

export type RoseEventName = keyof RoseEventMap;

export type RoseRawTinyAsrEvent =
  | { type: 'commit'; words: RoseWord[] }
  | { type: 'replace'; words: RoseWord[] }
  | { type: 'partial'; open: RoseWord[]; tail?: RoseWord[] }
  | { type: 'eou'; at: number; p: number };

/**
 * Joins TinyASR word tokens into display text, respecting `join: true` (no leading space)
 * and avoiding extra spaces immediately after newline tokens.
 */
export function joinRoseWords(words: readonly RoseWord[]): string {
  let out = '';
  for (const word of words) {
    if (!word.text) {
      continue;
    }
    const needsSpace =
      out.length > 0 &&
      !word.join &&
      !out.endsWith('\n') &&
      !out.endsWith(' ');
    if (needsSpace) {
      out += ' ';
    }
    out += word.text;
  }
  return out;
}

/**
 * Combines committed text and uncommitted partial text cleanly.
 */
export function combineTranscript(committedText: string, partialText: string): string {
  if (!committedText) {
    return partialText;
  }
  if (!partialText) {
    return committedText;
  }
  if (committedText.endsWith('\n') || committedText.endsWith(' ')) {
    return committedText + partialText;
  }
  return `${committedText} ${partialText}`;
}

/**
 * Maintains committed vs uncommitted live dictation state across TinyASR streaming events.
 * Preserves committed words and replaces only the open partial segment until `replace` or `finish`.
 */
export class RoseTranscriptAccumulator {
  private committedWords: RoseWord[] = [];
  private openWords: RoseWord[] = [];
  private tailWords: RoseWord[] = [];
  private readonly language?: string;

  constructor(language?: string) {
    this.language = language;
  }

  reset(): void {
    this.committedWords = [];
    this.openWords = [];
    this.tailWords = [];
  }

  getCommittedWords(): RoseWord[] {
    return [...this.committedWords];
  }

  getCommittedText(): string {
    return joinRoseWords(this.committedWords);
  }

  getPartialText(): string {
    return joinRoseWords([...this.openWords, ...this.tailWords]);
  }

  getFullText(): string {
    return combineTranscript(this.getCommittedText(), this.getPartialText());
  }

  applyRawEvents(rawEvents: readonly RoseRawTinyAsrEvent[], isFinal = false): RoseTranscriptionEvent[] {
    const emitted: RoseTranscriptionEvent[] = [];

    for (const ev of rawEvents) {
      if (ev.type === 'commit') {
        this.committedWords.push(...ev.words);
        this.openWords = [];
        this.tailWords = [];
        const committedText = this.getCommittedText();
        emitted.push({
          text: committedText,
          committedText,
          partialText: '',
          isFinal,
          phase: 'commit',
          words: ev.words,
          language: this.language,
        });
      } else if (ev.type === 'replace') {
        this.committedWords = [...ev.words];
        this.openWords = [];
        this.tailWords = [];
        const committedText = this.getCommittedText();
        emitted.push({
          text: committedText,
          committedText,
          partialText: '',
          isFinal,
          phase: 'replace',
          words: ev.words,
          language: this.language,
        });
      } else if (ev.type === 'partial') {
        this.openWords = ev.open ?? [];
        this.tailWords = ev.tail ?? [];
        const committedText = this.getCommittedText();
        const partialText = this.getPartialText();
        emitted.push({
          text: combineTranscript(committedText, partialText),
          committedText,
          partialText,
          isFinal,
          phase: 'partial',
          openWords: [...this.openWords, ...this.tailWords],
          language: this.language,
        });
      } else if (ev.type === 'eou') {
        const committedText = this.getCommittedText();
        const partialText = this.getPartialText();
        emitted.push({
          text: combineTranscript(committedText, partialText),
          committedText,
          partialText,
          isFinal,
          phase: 'eou',
          eouProbability: ev.p,
          timestamp: ev.at,
          language: this.language,
        });
      }
    }

    return emitted;
  }

  finalize(): RoseTranscriptionEvent {
    this.openWords = [];
    this.tailWords = [];
    const committedText = this.getCommittedText();
    return {
      text: committedText,
      committedText,
      partialText: '',
      isFinal: true,
      phase: 'final',
      words: this.getCommittedWords(),
      language: this.language,
    };
  }
}
