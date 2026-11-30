/**
 * En iOS y Android se usa el micrófono del teclado del sistema, que ya dicta en
 * cualquier cuadro de texto. La versión web (dictation.web.ts) usa la Web Speech API.
 */

export const dictationSupported = () => false;

export const dictationUnsupportedMessage =
  'En el móvil usa el micrófono del teclado para dictar dentro de un cuadro de texto.';

export const applyVoiceCommands = (text: string) => text;

export interface DictationHandlers {
  lang: string;
  onFinal(text: string): void;
  onInterim(text: string): void;
  onEnd(): void;
  onError(message: string): void;
}

export function startDictation(h: DictationHandlers): { stop(): void } | null {
  h.onError(dictationUnsupportedMessage);
  return null;
}
