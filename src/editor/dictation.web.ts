/** Dictado por voz con la Web Speech API (Chrome, Edge y Safari). */

interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

type RecognitionCtor = new () => Recognition;

function getCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const dictationSupported = () => getCtor() !== null;

export const dictationUnsupportedMessage =
  'Tu navegador no admite dictado por voz. Usa Google Chrome o Microsoft Edge, o el micrófono del teclado del sistema (Win + H).';

/** Comandos de voz en español que se convierten en puntuación o saltos de línea. */
const COMMANDS: [RegExp, string][] = [
  [/\s*\bnuevo p[aá]rrafo\b\s*/gi, '\n\n'],
  [/\s*\bnueva l[ií]nea\b\s*/gi, '\n'],
  [/\s*\bpunto y aparte\b\s*/gi, '.\n'],
  [/\s*\bpunto y seguido\b\s*/gi, '. '],
  [/\s*\bpunto y coma\b\s*/gi, '; '],
  [/\s*\bdos puntos\b\s*/gi, ': '],
  [/\s*\babrir interrogaci[oó]n\b\s*/gi, ' ¿'],
  [/\s*\bcerrar interrogaci[oó]n\b\s*/gi, '? '],
];

export function applyVoiceCommands(text: string): string {
  let out = text;
  for (const [re, rep] of COMMANDS) out = out.replace(re, rep);
  return out;
}

export interface DictationHandlers {
  lang: string;
  onFinal(text: string): void;
  onInterim(text: string): void;
  onEnd(): void;
  onError(message: string): void;
}

const ERRORS: Record<string, string> = {
  'not-allowed': 'Permiso de micrófono denegado. Habilítalo en el candado de la barra de direcciones.',
  'service-not-allowed': 'El navegador no permite el servicio de dictado.',
  'audio-capture': 'No se encontró un micrófono.',
  network: 'El dictado necesita conexión a internet.',
};

export function startDictation(h: DictationHandlers): { stop(): void } | null {
  const Ctor = getCtor();
  if (!Ctor) {
    h.onError(dictationUnsupportedMessage);
    return null;
  }
  const rec = new Ctor();
  rec.lang = h.lang;
  rec.continuous = true;
  rec.interimResults = true;
  let stopped = false;
  let first = true;

  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      const t = r[0].transcript;
      if (r.isFinal) {
        let text = applyVoiceCommands(t.trim());
        if (!text) continue;
        // Mayúscula inicial y espacio entre frases.
        if (first) text = text.replace(/^(\s*[¿¡]?)(\p{Ll})/u, (_m, p: string, c: string) => p + c.toUpperCase());
        text = text.replace(/([.!?]\s+|\n+)([¿¡]?)(\p{Ll})/gu, (_m, p: string, q: string, c: string) => p + q + c.toUpperCase());
        first = /[.!?]\s*$|\n$/.test(text);
        h.onFinal(/\n$/.test(text) ? text : text + ' ');
      } else {
        interim += t;
      }
    }
    h.onInterim(interim);
  };
  rec.onerror = (e) => {
    if (e.error === 'no-speech' || e.error === 'aborted') return;
    h.onError(ERRORS[e.error] ?? `Error de dictado: ${e.error}`);
  };
  rec.onend = () => {
    // Chrome corta el reconocimiento tras silencios largos: se reanuda.
    if (!stopped) {
      try {
        rec.start();
        return;
      } catch {
        /* no se pudo reanudar */
      }
    }
    h.onEnd();
  };
  try {
    rec.start();
  } catch (e) {
    h.onError(String(e));
    return null;
  }
  return {
    stop() {
      stopped = true;
      rec.stop();
    },
  };
}
