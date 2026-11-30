/**
 * Puente entre la cinta de opciones y el cuadro de texto enriquecido activo (contentEditable).
 * Recuerda la última selección para poder aplicar formato o insertar dictado
 * aunque el foco se haya movido a un botón.
 */

export const richTextSupported = true;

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

const EMPTY: FormatState = {
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  bullets: false,
  numbers: false,
  block: 'div',
  fontName: 'Plus Jakarta Sans',
  fontSizePt: 10.5,
  hasEditor: false,
};

let active: HTMLElement | null = null;
let savedRange: Range | null = null;
let format: FormatState = EMPTY;
const listeners = new Set<(f: FormatState) => void>();
let raf = 0;

function editorOf(node: Node | null): HTMLElement | null {
  const el = node && (node.nodeType === 1 ? (node as Element) : node.parentElement);
  return (el?.closest('.rt-editor') as HTMLElement | null) ?? null;
}

function computeFormat(): FormatState {
  if (!active || !document.contains(active)) return EMPTY;
  const q = (cmd: string) => {
    try {
      return document.queryCommandState(cmd);
    } catch {
      return false;
    }
  };
  let block = 'div';
  try {
    block = String(document.queryCommandValue('formatBlock') || 'div').toLowerCase();
  } catch {
    /* sin soporte */
  }
  let fontName = 'Plus Jakarta Sans';
  let fontSizePt = 10.5;
  const node = document.getSelection()?.anchorNode;
  const el = node && (node.nodeType === 1 ? (node as Element) : node.parentElement);
  if (el && active.contains(el)) {
    const cs = getComputedStyle(el);
    fontName = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim() || fontName;
    fontSizePt = Math.round(parseFloat(cs.fontSize) * 0.75 * 2) / 2;
  }
  return {
    fontName,
    fontSizePt,
    bold: q('bold'),
    italic: q('italic'),
    underline: q('underline'),
    strike: q('strikeThrough'),
    bullets: q('insertUnorderedList'),
    numbers: q('insertOrderedList'),
    block,
    hasEditor: true,
  };
}

function emit() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    format = computeFormat();
    listeners.forEach((l) => l(format));
  });
}

if (typeof document !== 'undefined') {
  document.addEventListener('selectionchange', () => {
    const sel = document.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    const host = editorOf(range.commonAncestorContainer);
    if (host) {
      active = host;
      savedRange = range.cloneRange();
      emit();
    }
  });
}

export function subscribeFormat(fn: (f: FormatState) => void) {
  listeners.add(fn);
  fn(format);
  return () => {
    listeners.delete(fn);
  };
}

export function setActiveEditor(el: HTMLElement | null) {
  active = el;
  if (!el) savedRange = null;
  emit();
}

export function getActiveEditor(): HTMLElement | null {
  return active && document.contains(active) ? active : null;
}

export function releaseEditor(el: HTMLElement) {
  if (active === el) {
    active = null;
    savedRange = null;
    emit();
  }
}

/** Devuelve el foco y la selección al editor activo. */
export function restoreSelection(): boolean {
  const el = getActiveEditor();
  if (!el) return false;
  if (document.activeElement !== el) el.focus({ preventScroll: true });
  const sel = document.getSelection();
  if (sel && savedRange && el.contains(savedRange.commonAncestorContainer)) {
    sel.removeAllRanges();
    sel.addRange(savedRange);
  } else if (sel && !el.contains(sel.anchorNode)) {
    // Sin selección previa: cursor al final.
    const r = document.createRange();
    r.selectNodeContents(el);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);
  }
  return true;
}

function fireInput(el: HTMLElement) {
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

export function exec(cmd: string, value?: string): boolean {
  if (!restoreSelection()) return false;
  document.execCommand('styleWithCSS', false, 'true');
  document.execCommand(cmd, false, value);
  emit();
  return true;
}

export function insertHtml(html: string): boolean {
  if (!restoreSelection()) return false;
  document.execCommand('insertHTML', false, html);
  emit();
  return true;
}

export function insertText(text: string): boolean {
  if (!restoreSelection()) return false;
  const parts = text.split('\n');
  parts.forEach((part, i) => {
    if (i > 0) document.execCommand('insertParagraph');
    if (part) document.execCommand('insertText', false, part);
  });
  emit();
  return true;
}

/** Tamaño de letra en puntos (execCommand solo admite 1..7, así que se reemplaza). */
export function setFontSize(pt: number): boolean {
  if (!exec('fontSize', '7')) return false;
  const el = getActiveEditor();
  if (!el) return false;
  el.querySelectorAll('font[size="7"]').forEach((f) => {
    const span = document.createElement('span');
    span.style.fontSize = `${pt}pt`;
    span.innerHTML = (f as HTMLElement).innerHTML;
    f.replaceWith(span);
  });
  el.querySelectorAll<HTMLElement>('span[style*="xxx-large"], span[style*="-webkit-xxx-large"]').forEach((s) => {
    s.style.fontSize = `${pt}pt`;
  });
  fireInput(el);
  return true;
}

export function insertTag(kind: 'todo' | 'star' | 'question'): boolean {
  const extra = kind === 'todo' ? ' data-checked="false"' : '';
  return insertHtml(`<span class="tag tag-${kind}" contenteditable="false"${extra}></span>&nbsp;`);
}

export function insertTable(rows = 3, cols = 3): boolean {
  const cell = '<td><br></td>';
  const row = `<tr>${cell.repeat(cols)}</tr>`;
  return insertHtml(`<table class="rt-table"><tbody>${row.repeat(rows)}</tbody></table><div><br></div>`);
}

export function insertLink(url: string): boolean {
  const safe = /^(https?:|mailto:)/i.test(url) ? url : `https://${url}`;
  const sel = document.getSelection();
  restoreSelection();
  if (sel && sel.toString().length) return exec('createLink', safe);
  return insertHtml(`<a href="${safe.replace(/"/g, '&quot;')}">${safe.replace(/</g, '&lt;')}</a>&nbsp;`);
}

export function dateText(kind: 'date' | 'time' | 'datetime'): string {
  const d = new Date();
  const date = d.toLocaleDateString('es', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const time = d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  return kind === 'date' ? date : kind === 'time' ? time : `${date} ${time}`;
}
