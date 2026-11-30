/**
 * Versión móvil del puente de texto enriquecido: en iOS/Android los cuadros de
 * texto son TextInput de texto plano, así que el formato no aplica.
 * La implementación completa está en bridge.web.ts.
 */

export const richTextSupported = false;

export interface FormatState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  bullets: boolean;
  numbers: boolean;
  block: string;
  fontName: string;
  fontSizePt: number;
  hasEditor: boolean;
}

const EMPTY: FormatState = { bold: false, italic: false, underline: false, strike: false, bullets: false, numbers: false, block: 'div', fontName: 'Plus Jakarta Sans', fontSizePt: 10.5, hasEditor: false };

export function subscribeFormat(fn: (f: FormatState) => void) {
  fn(EMPTY);
  return () => {};
}
export const setActiveEditor = (_el: unknown) => {};
export const getActiveEditor = (): null => null;
export const releaseEditor = (_el: unknown) => {};
export const restoreSelection = () => false;
export const exec = (_cmd: string, _value?: string) => false;
export const insertHtml = (_html: string) => false;
export const insertText = (_text: string) => false;
export const setFontSize = (_pt: number) => false;
export const insertTag = (_kind: 'todo' | 'star' | 'question') => false;
export const insertTable = (_rows?: number, _cols?: number) => false;
export const insertLink = (_url: string) => false;

export function dateText(kind: 'date' | 'time' | 'datetime'): string {
  const d = new Date();
  const date = d.toLocaleDateString('es', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const time = d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  return kind === 'date' ? date : kind === 'time' ? time : `${date} ${time}`;
}
