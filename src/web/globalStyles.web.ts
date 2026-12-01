import { accents, colors, font, headingFont, monoFont, pageFont } from '../theme';

const css = `
html, body, #root { height: 100%; margin: 0; overflow: hidden; background: ${colors.background}; }
body { font-family: ${font}; -webkit-font-smoothing: antialiased; }
input, textarea { outline: none; }
::-webkit-scrollbar { width: 12px; height: 12px; }
::-webkit-scrollbar-thumb { background: #D8C7DD; border-radius: 6px; border: 3px solid transparent; background-clip: content-box; }
::-webkit-scrollbar-thumb:hover { background-color: #BCA3C6; }
::selection { background: rgba(99, 49, 167, 0.18); }
::-webkit-scrollbar-track { background: transparent; }

/* ---------- lienzo de página ---------- */
.pc-scroll { flex: 1; position: relative; overflow: auto; background: ${colors.page}; min-height: 0; }
.pc-surface { position: absolute; left: 0; top: 0; transform-origin: 0 0; background-color: ${colors.page}; }
.pc-surface.paper-lines {
  background-image: linear-gradient(to bottom, transparent 23px, #EADCEE 23px, #EADCEE 24px);
  background-size: 100% 24px;
  background-position: 0 12px;
}
.pc-surface.paper-grid {
  background-image:
    linear-gradient(to right, #F0E5F2 1px, transparent 1px),
    linear-gradient(to bottom, #F0E5F2 1px, transparent 1px);
  background-size: 24px 24px;
}
.pc-surface.tool-type { cursor: text; }
.pc-surface.tool-pen, .pc-surface.tool-highlighter { cursor: crosshair; }
.pc-surface.tool-eraser { cursor: cell; }
.pc-surface.is-drawing { touch-action: none; user-select: none; -webkit-user-select: none; }
.pc-surface.is-drawing .tb, .pc-surface.is-drawing .ib, .pc-surface.is-drawing .pc-title { pointer-events: none; }

.pc-title { position: absolute; z-index: 1; cursor: auto; }
.pc-title-input {
  font-family: ${headingFont};
  font-size: 26px; font-weight: 700; color: ${colors.text}; border: 0; background: transparent;
  border-bottom: 2px solid ${colors.border}; padding: 2px 2px 6px; min-width: 320px; max-width: 900px;
}
.pc-title-input::placeholder { color: #CDBFD3; font-weight: 400; }
.pc-title-input:focus { border-bottom-color: ${accents.violet}; }
.pc-date { display: flex; gap: 20px; margin-top: 8px; font-family: ${monoFont}; font-size: 12px; color: ${colors.textMuted}; padding-left: 2px; text-transform: lowercase; }

.pc-ink { position: absolute; left: 0; top: 0; pointer-events: none; z-index: 3; overflow: visible; }
.pc-ink .ink-hl { opacity: 0.45; mix-blend-mode: multiply; }
.pc-loading { position: absolute; top: 12px; right: 16px; font-size: 12px; color: ${colors.textMuted}; background: #fff; padding: 4px 10px; border-radius: 12px; box-shadow: 0 1px 4px rgba(0,0,0,.15); }

/* ---------- cuadros de texto (contenedores de notas) ---------- */
.tb { position: absolute; z-index: 2; min-width: 120px; max-width: 640px; padding: 0 8px 6px 8px; border: 1px solid transparent; border-radius: 12px; box-sizing: border-box; }
.tb:not(.tb-fixed) { width: max-content; }
.tb.tb-fixed { max-width: none; }
.tb:hover { border-color: #EADCEE; }
.tb.tb-focus { border-color: #D9C5E6; background: rgba(253, 248, 253, 0.6); box-shadow: 0 6px 18px rgba(99, 49, 167, 0.06); }
.tb-handle { height: 12px; margin: 0 -8px 2px; background: transparent; cursor: move; display: flex; justify-content: center; align-items: center; touch-action: pan-x pan-y; border-radius: 12px 12px 0 0; }
.tb:hover .tb-handle, .tb.tb-focus .tb-handle { background: #F3E6F3; }
.tb-handle span { width: 28px; height: 4px; border-radius: 4px; background: transparent; }
.tb:hover .tb-handle span, .tb.tb-focus .tb-handle span { background: #CFB2D6; }
.tb-resize { position: absolute; right: -4px; top: 12px; bottom: 0; width: 8px; cursor: ew-resize; touch-action: pan-x pan-y; }
.tb.tb-focus .tb-handle, .tb.tb-focus .tb-resize { touch-action: none; }
.tb:hover .tb-resize::after, .tb.tb-focus .tb-resize::after { content: ''; position: absolute; right: 3px; top: 30%; bottom: 30%; width: 3px; border-radius: 3px; background: #CFB2D6; }

.rt-editor { outline: none; min-height: 1.4em; font-family: ${pageFont}; font-size: 14px; line-height: 1.6; color: ${colors.text}; word-wrap: break-word; cursor: text; }
.rt-editor h1 { font-family: ${headingFont}; font-size: 22px; color: ${accents.violet}; font-weight: 700; margin: 6px 0 4px; }
.rt-editor h2 { font-family: ${headingFont}; font-size: 18px; color: ${accents.navy}; font-weight: 600; margin: 6px 0 2px; }
.rt-editor h3 { font-size: 15px; color: ${accents.teal}; font-weight: 700; margin: 4px 0; }
.rt-editor p { margin: 0; }
.rt-editor ul, .rt-editor ol { margin: 0; padding-left: 24px; }
.rt-editor li::marker { color: ${accents.violet}; }
.rt-editor blockquote { margin: 4px 0 4px 8px; padding-left: 12px; border-left: 3px solid ${accents.lila}; color: ${colors.textMuted}; font-style: italic; }
.rt-editor pre { font-family: ${monoFont}; font-size: 13px; background: #F7EFF8; border-radius: 10px; padding: 8px 10px; margin: 4px 0; white-space: pre-wrap; }
.rt-editor a { color: ${accents.teal}; text-decoration: underline; cursor: pointer; }
.rt-editor table.rt-table { border-collapse: collapse; margin: 6px 0; }
.rt-editor table.rt-table td, .rt-editor table.rt-table th { border: 1px solid #E1D2E5; min-width: 80px; padding: 4px 8px; vertical-align: top; }

.rt-editor .tag { display: inline-block; width: 16px; height: 16px; margin-right: 6px; vertical-align: -3px; user-select: none; position: relative; }
.rt-editor .tag-todo { border: 2px solid ${accents.lila}; border-radius: 5px; background: #fff; cursor: pointer; box-sizing: border-box; transition: background .15s; }
.rt-editor .tag-todo[data-checked="true"] { background: ${accents.violet}; border-color: ${accents.violet}; }
.rt-editor .tag-todo[data-checked="true"]::after { content: '✓'; position: absolute; left: 1px; top: -3px; font-size: 12px; font-weight: bold; color: #fff; }
.rt-editor .tag-star::before { content: '★'; color: ${accents.sun}; font-size: 16px; position: absolute; top: -3px; }
.rt-editor .tag-question::before { content: '?'; position: absolute; inset: 0; border-radius: 50%; background: ${accents.magenta}; color: #fff; font: bold 11px/16px ${font}; text-align: center; }

/* ---------- imágenes ---------- */
.ib { position: absolute; z-index: 2; cursor: move; touch-action: pan-x pan-y; }
.ib.ib-sel { touch-action: none; }
.ib img { width: 100%; height: 100%; display: block; border-radius: 14px; user-select: none; -webkit-user-drag: none; }
.ib.ib-sel { outline: 2px solid ${accents.violet}; outline-offset: 2px; border-radius: 14px; }
.ib-loading { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; border-radius: 14px; background: #F3E6F3; color: ${colors.textMuted}; font-size: 12px; }
.ib-resize { position: absolute; right: -7px; bottom: -7px; width: 14px; height: 14px; border-radius: 7px; background: #fff; border: 2px solid ${accents.violet}; cursor: nwse-resize; }
.ib-delete { position: absolute; top: -12px; right: -12px; width: 26px; height: 26px; border-radius: 13px; border: 1px solid ${colors.border}; background: #fff; color: ${colors.danger}; font-size: 16px; line-height: 22px; cursor: pointer; box-shadow: 0 2px 8px rgba(99,49,167,.15); }
/* ---------- celular: letra más grande y renglones que caben en la pantalla ---------- */
@media (max-width: 899px) {
  .rt-editor { font-size: 16px; line-height: 1.55; }
  .rt-editor h1 { font-size: 24px; }
  .rt-editor h2 { font-size: 20px; }
  .rt-editor h3 { font-size: 17px; }
  .rt-editor .tag { width: 18px; height: 18px; vertical-align: -4px; }
  .tb, .tb.tb-fixed { max-width: calc(100vw - 64px); }
  .tb { padding: 0 6px 6px 6px; }
  .tb-handle { height: 16px; }
  .pc-title-input { font-size: 24px; min-width: 200px; max-width: calc(100vw - 64px); }
}
`;

let injected = false;

export function injectGlobalStyles() {
  if (injected || typeof document === 'undefined') return;
  injected = true;
  // Fuentes de THEMIS: Playfair Display (títulos), Plus Jakarta Sans (texto) y DM Mono (números).
  const fonts = document.createElement('link');
  fonts.rel = 'stylesheet';
  fonts.href =
    'https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Playfair+Display:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap';
  document.head.appendChild(fonts);
  const style = document.createElement('style');
  style.setAttribute('data-agenda', '');
  style.textContent = css;
  document.head.appendChild(style);
  document.documentElement.lang = 'es';
  let viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!viewport) {
    viewport = document.createElement('meta');
    viewport.name = 'viewport';
    document.head.appendChild(viewport);
  }
  viewport.content = 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover';
}
