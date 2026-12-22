/**
 * Live Lyrics Extractor using Browser Web Speech API (SpeechRecognition)
 * Captures sung or spoken lyrics from microphone/room audio in real time
 * and streams them straight into the cosmic floating lyrics overlay.
 */

export interface LiveLyricsCallbacks {
  onTranscript: (line: string, isFinal: boolean) => void;
  onStatusChange?: (active: boolean, message?: string) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isLiveLyricsExtractionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export class LiveLyricsExtractor {
  private recognition: SpeechRecognitionLike | null = null;
  private isRunning = false;
  private shouldRestart = false;
  private callbacks: LiveLyricsCallbacks | null = null;

  public start(lang = 'pt-BR', callbacks: LiveLyricsCallbacks): boolean {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      callbacks.onStatusChange?.(false, 'Extração ao vivo indisponível neste navegador (use Chrome/Edge).');
      return false;
    }

    this.stop();
    this.callbacks = callbacks;
    this.shouldRestart = true;

    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = lang;

      rec.onresult = (ev) => {
        let interim = '';
        let finalText = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i];
          const text = res?.[0]?.transcript?.trim() || '';
          if (!text) continue;
          if (res.isFinal) finalText += (finalText ? ' ' : '') + text;
          else interim += (interim ? ' ' : '') + text;
        }
        if (finalText) {
          this.callbacks?.onTranscript(finalText, true);
        } else if (interim) {
          this.callbacks?.onTranscript(interim, false);
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          this.shouldRestart = false;
          this.isRunning = false;
          this.callbacks?.onStatusChange?.(false, 'Permissão de microfone negada para extração ao vivo.');
        }
      };

      rec.onend = () => {
        if (this.shouldRestart) {
          try {
            rec.start();
          } catch {
            this.isRunning = false;
            this.shouldRestart = false;
            this.callbacks?.onStatusChange?.(false, 'Extração ao vivo pausada.');
          }
        } else {
          this.isRunning = false;
          this.callbacks?.onStatusChange?.(false, 'Extração ao vivo encerrada.');
        }
      };

      this.recognition = rec;
      rec.start();
      this.isRunning = true;
      callbacks.onStatusChange?.(true, 'Ouvindo música ao vivo e extraindo legendas...');
      return true;
    } catch {
      this.shouldRestart = false;
      this.isRunning = false;
      callbacks.onStatusChange?.(false, 'Não foi possível iniciar o reconhecimento de voz.');
      return false;
    }
  }

  public stop(): void {
    this.shouldRestart = false;
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // ignore stop errors
      }
      this.recognition = null;
    }
    this.isRunning = false;
  }

  public getIsRunning(): boolean {
    return this.isRunning;
  }
}
