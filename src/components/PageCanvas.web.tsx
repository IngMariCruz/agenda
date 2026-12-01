import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import type { Block, ImageBlock, Page, PageContent, Paper, Stroke, TextBlock } from '../data/types';
import * as bridge from '../editor/bridge';
import { prepareImage } from '../editor/image.web';
import { hitsStroke, inkExtent, roundPoint, strokePath } from '../editor/ink';
import { sanitizeHtml } from '../editor/sanitize.web';
import { errorMessage, escapeHtml, formatPageDate, htmlToText, uid } from '../lib/util';
import { useEditor, type CanvasApi } from '../state/Editor';
import { useWorkspace } from '../state/Workspace';
import { EmptyPage } from './EmptyPage';

const TITLE_X = 48;
/** Los trazos guardados no cambian, así que su contorno se calcula una sola vez. */
const pathCache = new WeakMap<Stroke, string>();
function pathFor(s: Stroke) {
  let d = pathCache.get(s);
  if (d === undefined) {
    d = strokePath(s);
    pathCache.set(s, d);
  }
  return d;
}

const CONTENT_TOP = 140;
let penNoticeShown = false;

export function PageCanvas() {
  const ws = useWorkspace();
  if (!ws.page) return <EmptyPage />;
  return <PageSurface key={`${ws.page.id}:${ws.reloadKey}`} page={ws.page} />;
}

function PageSurface({ page }: { page: Page }) {
  const ws = useWorkspace();
  const ed = useEditor();
  const [content, setContent] = useState<PageContent>(() => ws.latestContent(page.id) ?? page.content);
  const contentRef = useRef(content);
  const [title, setTitle] = useState(page.title);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [live, setLive] = useState<Stroke | null>(null);
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const scrollRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const history = useRef<{ undo: Stroke[][]; redo: Stroke[][] }>({ undo: [], redo: [] });
  const edRef = useRef(ed);
  const wsRef = useRef(ws);
  useLayoutEffect(() => {
    edRef.current = ed;
    wsRef.current = ws;
  });
  const firstRender = useRef(true);

  const update = useCallback((fn: (c: PageContent) => PageContent) => {
    setContent((c) => {
      const next = fn(c);
      contentRef.current = next;
      return next;
    });
  }, []);

  // Guardado automático (el almacén agrupa los cambios).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const plain = content.blocks
      .map((b) => (b.type === 'text' ? htmlToText(b.html) : ''))
      .filter(Boolean)
      .join('\n');
    wsRef.current.updatePageContent(page.id, content, plain);
  }, [content, page.id]);

  const { setPaperState } = ed;
  useEffect(() => setPaperState(content.paper), [content.paper, setPaperState]);

  const clearFocus = useCallback(() => setFocusId(null), []);

  useEffect(() => {
    if (ed.tool !== 'type') blurEditing();
  }, [ed.tool]);

  // Tamaño visible del área de la página.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewport({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const toPage = useCallback((clientX: number, clientY: number): [number, number] => {
    const r = surfaceRef.current!.getBoundingClientRect();
    const z = edRef.current.zoom;
    return [(clientX - r.left) / z, (clientY - r.top) / z];
  }, []);

  // ------------------------------------------------------------- bloques

  const updateBlock = useCallback(
    (id: string, patch: Partial<TextBlock> | Partial<ImageBlock>) =>
      update((c) => ({ ...c, blocks: c.blocks.map((b) => (b.id === id ? ({ ...b, ...patch } as Block) : b)) })),
    [update],
  );

  const removeBlock = useCallback((id: string) => update((c) => ({ ...c, blocks: c.blocks.filter((b) => b.id !== id) })), [update]);

  const addTextBlock = useCallback(
    (x: number, y: number, html = '') => {
      const block: TextBlock = { id: uid(), type: 'text', x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)), w: 0, html };
      update((c) => ({ ...c, blocks: [...c.blocks, block] }));
      setFocusId(block.id);
      return block.id;
    },
    [update],
  );

  const visibleSpot = useCallback(() => {
    const el = scrollRef.current;
    const z = edRef.current.zoom;
    const x = (el?.scrollLeft ?? 0) / z + TITLE_X;
    const y = Math.max(CONTENT_TOP, (el?.scrollTop ?? 0) / z + 40);
    return { x, y };
  }, []);

  const lowestBottom = useCallback(() => {
    let bottom = CONTENT_TOP - 20;
    surfaceRef.current?.querySelectorAll<HTMLElement>('.tb, .ib').forEach((n) => {
      bottom = Math.max(bottom, n.offsetTop + n.offsetHeight);
    });
    return bottom;
  }, []);

  const insertImage = useCallback(
    async (file: Blob, at?: { x: number; y: number }) => {
      try {
        wsRef.current.notify('Insertando imagen…');
        const { blob, mime, width, height } = await prepareImage(file);
        const ref = await wsRef.current.repo.uploadImage(blob, mime);
        const scale = Math.min(1, 560 / width);
        const pos = at ?? visibleSpot();
        const block: ImageBlock = { id: uid(), type: 'image', x: Math.round(pos.x), y: Math.round(pos.y), w: Math.round(width * scale), h: Math.round(height * scale), src: ref };
        update((c) => ({ ...c, blocks: [...c.blocks, block] }));
        setSelectedImage(block.id);
        wsRef.current.notify('Imagen insertada');
      } catch (e) {
        wsRef.current.notify(errorMessage(e));
      }
    },
    [update, visibleSpot],
  );

  // ----------------------------------------------------------------- tinta

  const setStrokes = useCallback(
    (strokes: Stroke[], record = true) => {
      if (record) {
        history.current.undo.push(contentRef.current.strokes);
        if (history.current.undo.length > 100) history.current.undo.shift();
        history.current.redo = [];
      }
      update((c) => ({ ...c, strokes }));
    },
    [update],
  );

  const undo = useCallback(() => {
    const prev = history.current.undo.pop();
    if (!prev) return;
    history.current.redo.push(contentRef.current.strokes);
    update((c) => ({ ...c, strokes: prev }));
  }, [update]);

  const redo = useCallback(() => {
    const next = history.current.redo.pop();
    if (!next) return;
    history.current.undo.push(contentRef.current.strokes);
    update((c) => ({ ...c, strokes: next }));
  }, [update]);

  // Acciones disponibles para la cinta de opciones.
  const { registerCanvas } = ed;
  useEffect(() => {
    const api: CanvasApi = {
      insertImage: (file: Blob) => void insertImage(file),
      insertDictation: (text: string) => {
        const active = bridge.getActiveEditor();
        if (active && surfaceRef.current?.contains(active)) {
          bridge.insertText(text);
          return;
        }
        const html = escapeHtml(text).replace(/ $/, '&nbsp;').replace(/\n/g, '<br>');
        addTextBlock(TITLE_X, lowestBottom() + 20, `<div>${html}</div>`);
      },
      insertTextBlock: () => {
        const { x, y } = visibleSpot();
        addTextBlock(x, y);
      },
      undo,
      redo,
      clearInk: () => {
        if (contentRef.current.strokes.length) setStrokes([]);
      },
      setPaper: (p: Paper) => update((c) => ({ ...c, paper: p })),
    };
    return registerCanvas(api);
  }, [registerCanvas, insertImage, addTextBlock, lowestBottom, visibleSpot, undo, redo, setStrokes, update]);

  // Lápiz, dedo y ratón sobre la página.
  useEffect(() => {
    const el = surfaceRef.current;
    const scroller = scrollRef.current;
    if (!el || !scroller) return;
    const st = {
      pointer: null as number | null,
      mode: null as null | 'draw' | 'erase' | 'pan' | 'click',
      stroke: null as Stroke | null,
      before: [] as Stroke[],
      erased: false,
      start: [0, 0] as [number, number],
      scroll: [0, 0] as [number, number],
      raf: 0,
    };

    const eraseAt = (x: number, y: number) => {
      const r = edRef.current.eraserSize;
      const strokes = contentRef.current.strokes;
      const rest = strokes.filter((s) => !hitsStroke(s, x, y, r));
      if (rest.length !== strokes.length) {
        st.erased = true;
        update((c) => ({ ...c, strokes: rest }));
      }
    };

    const down = (e: PointerEvent) => {
      const s = edRef.current;
      const target = e.target as HTMLElement;
      if (st.pointer !== null) {
        // Rechazo de palma: mientras se dibuja, se ignora cualquier otro contacto.
        if (st.mode === 'draw' || st.mode === 'erase') {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      if (!target.closest('.ib')) setSelectedImage(null);

      const penEraser = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) !== 0);
      const drawTool = s.tool === 'pen' || s.tool === 'highlighter';
      const autoPen = s.tool === 'type' && s.autoPen && e.pointerType === 'pen' && !target.closest('.pc-title, .tb-handle, .tb-resize, .ib');
      const erasing = s.tool === 'eraser' || penEraser;

      if (e.pointerType === 'pen' && !penNoticeShown && s.touchDraw) {
        penNoticeShown = true;
        s.set('touchDraw', false);
        wsRef.current.notify('Lápiz detectado: ahora el dedo desplaza la página. Cámbialo en Dibujar › Dibujar con el dedo.');
      }

      // Con "Dibujar con el dedo" apagado, el dedo desplaza la página.
      if ((drawTool || s.tool === 'eraser') && e.pointerType === 'touch' && !s.touchDraw) {
        st.pointer = e.pointerId;
        st.mode = 'pan';
        st.start = [e.clientX, e.clientY];
        st.scroll = [scroller.scrollLeft, scroller.scrollTop];
        capture(el, e.pointerId);
        e.preventDefault();
        return;
      }

      if (drawTool || erasing || autoPen) {
        e.preventDefault();
        e.stopPropagation();
        blurEditing();
        capture(el, e.pointerId);
        st.pointer = e.pointerId;
        const [x, y] = toPage(e.clientX, e.clientY);
        if (erasing) {
          st.mode = 'erase';
          st.before = contentRef.current.strokes;
          st.erased = false;
          eraseAt(x, y);
        } else {
          st.mode = 'draw';
          const hl = s.tool === 'highlighter';
          const hasPressure = e.pointerType === 'pen' && e.pressure > 0;
          st.stroke = {
            id: uid(),
            tool: hl ? 'highlighter' : 'pen',
            color: hl ? s.highlighterColor : s.penColor,
            size: hl ? s.highlighterSize : s.penSize * 1.3 + 1,
            simulate: !hasPressure,
            points: [roundPoint(x, y, hasPressure ? e.pressure : 0.5)],
          };
          setLive({ ...st.stroke });
        }
        return;
      }

      if (s.tool === 'type' && e.button === 0 && (target === el || target.closest('.pc-ink'))) {
        st.pointer = e.pointerId;
        st.mode = 'click';
        st.start = [e.clientX, e.clientY];
      }
    };

    const move = (e: PointerEvent) => {
      if (e.pointerId !== st.pointer) return;
      if (st.mode === 'draw' && st.stroke) {
        e.preventDefault();
        const events = e.getCoalescedEvents?.() ?? [];
        for (const ce of events.length ? events : [e]) {
          const [x, y] = toPage(ce.clientX, ce.clientY);
          st.stroke.points.push(roundPoint(x, y, st.stroke.simulate ? 0.5 : ce.pressure || 0.5));
        }
        if (!st.raf) {
          st.raf = requestAnimationFrame(() => {
            st.raf = 0;
            if (st.stroke) setLive({ ...st.stroke, points: st.stroke.points.slice() });
          });
        }
      } else if (st.mode === 'erase') {
        e.preventDefault();
        const [x, y] = toPage(e.clientX, e.clientY);
        eraseAt(x, y);
      } else if (st.mode === 'pan') {
        scroller.scrollLeft = st.scroll[0] - (e.clientX - st.start[0]);
        scroller.scrollTop = st.scroll[1] - (e.clientY - st.start[1]);
      }
    };

    const end = (e: PointerEvent) => {
      if (e.pointerId !== st.pointer) return;
      if (st.mode === 'draw' && st.stroke) {
        cancelAnimationFrame(st.raf);
        st.raf = 0;
        const stroke = st.stroke;
        setStrokes([...contentRef.current.strokes, stroke]);
        setLive(null);
      } else if (st.mode === 'erase' && st.erased) {
        history.current.undo.push(st.before);
        history.current.redo = [];
      } else if (st.mode === 'click' && e.type === 'pointerup') {
        const moved = Math.hypot(e.clientX - st.start[0], e.clientY - st.start[1]);
        if (moved < 6) {
          const [x, y] = toPage(e.clientX, e.clientY);
          addTextBlock(x - 4, y - 12);
        }
      }
      st.pointer = null;
      st.mode = null;
      st.stroke = null;
    };

    el.addEventListener('pointerdown', down, { capture: true });
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    return () => {
      el.removeEventListener('pointerdown', down, { capture: true });
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
    };
  }, [toPage, update, setStrokes, addTextBlock]);

  // Atajos fuera de los cuadros de texto.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
      const mod = e.ctrlKey || e.metaKey;
      if (typing) return;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (mod && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        redo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedImage) {
        e.preventDefault();
        removeBlock(selectedImage);
        setSelectedImage(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, removeBlock, selectedImage]);

  // ------------------------------------------------------------- render

  const extent = useMemo(() => {
    let right = 1000;
    let bottom = 800;
    for (const b of content.blocks) {
      right = Math.max(right, b.x + (b.w || 640));
      bottom = Math.max(bottom, b.y + (b.type === 'image' ? b.h : 300));
    }
    const ink = inkExtent(content.strokes);
    return { w: Math.max(right, ink.right) + 500, h: Math.max(bottom, ink.bottom) + 700 };
  }, [content.blocks, content.strokes]);

  const z = ed.zoom;
  const W = Math.max(extent.w, viewport.w / z);
  const H = Math.max(extent.h, viewport.h / z);
  const { date, time } = formatPageDate(page.created_at);
  const section = ws.sections.find((s) => s.id === page.section_id);
  const drawing = ed.tool !== 'type';

  return (
    <div
      ref={scrollRef}
      className="pc-scroll"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
        if (!files.length) return;
        e.preventDefault();
        const [x, y] = toPage(e.clientX, e.clientY);
        files.forEach((f, i) => void insertImage(f, { x: x + i * 24, y: y + i * 24 }));
      }}
    >
      <div style={{ width: W * z, height: H * z, position: 'relative' }}>
        <div
          ref={surfaceRef}
          className={`pc-surface paper-${content.paper} tool-${ed.tool}${drawing ? ' is-drawing' : ''}`}
          style={{ width: W, height: H, transform: `scale(${z})`, ['--section-color' as string]: section?.color ?? '#7719AA' }}
        >
          <div className="pc-title" style={{ left: TITLE_X, top: 36 }}>
            <input
              className="pc-title-input"
              value={title}
              placeholder="Título de la página"
              style={{ width: `${Math.max(16, title.length + 2)}ch` }}
              onChange={(e) => {
                setTitle(e.target.value);
                ws.updatePageTitle(page.id, e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const first = surfaceRef.current?.querySelector<HTMLElement>('.rt-editor');
                  if (first) first.focus();
                  else addTextBlock(TITLE_X, CONTENT_TOP);
                }
              }}
            />
            <div className="pc-date">
              <span>{date}</span>
              <span>{time}</span>
            </div>
          </div>

          {content.blocks.map((b) =>
            b.type === 'text' ? (
              <TextBlockView
                key={b.id}
                block={b}
                autoFocus={focusId === b.id}
                onFocused={clearFocus}
                onChange={updateBlock}
                onRemove={removeBlock}
                onImage={insertImage}
                zoomRef={edRef}
              />
            ) : (
              <ImageBlockView
                key={b.id}
                block={b}
                selected={selectedImage === b.id}
                onSelect={setSelectedImage}
                onChange={updateBlock}
                onRemove={removeBlock}
                zoomRef={edRef}
              />
            ),
          )}

          <svg className="pc-ink" width={W} height={H}>
            {content.strokes.map((s) => (
              <path key={s.id} d={pathFor(s)} fill={s.color} className={s.tool === 'highlighter' ? 'ink-hl' : undefined} />
            ))}
            {live && <path d={strokePath(live, false)} fill={live.color} className={live.tool === 'highlighter' ? 'ink-hl' : undefined} />}
          </svg>
        </div>
      </div>
      {ws.pageLoading && <div className="pc-loading">Cargando…</div>}
    </div>
  );
}

// ------------------------------------------------------------------ texto

function capture(el: Element, pointerId: number) {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    /* el puntero ya no está activo */
  }
}

/** Quita el foco del texto para que Ctrl+Z deshaga la tinta y no lo escrito. */
function blurEditing() {
  const el = document.activeElement as HTMLElement | null;
  if (el && (el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) el.blur();
}

type ZoomRef = React.MutableRefObject<{ zoom: number }>;

function isEmptyEditor(el: HTMLElement) {
  return !el.textContent?.trim() && !el.querySelector('.tag, table, hr');
}

function useDrag(zoomRef: ZoomRef, onDelta: (dx: number, dy: number, phase: 'start' | 'move' | 'end') => void) {
  return (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget as HTMLElement;
    capture(target, e.pointerId);
    const sx = e.clientX;
    const sy = e.clientY;
    onDelta(0, 0, 'start');
    const move = (ev: PointerEvent) => onDelta((ev.clientX - sx) / zoomRef.current.zoom, (ev.clientY - sy) / zoomRef.current.zoom, 'move');
    const up = (ev: PointerEvent) => {
      onDelta((ev.clientX - sx) / zoomRef.current.zoom, (ev.clientY - sy) / zoomRef.current.zoom, 'end');
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };
}

const TextBlockView = memo(function TextBlockView({
  block,
  autoFocus,
  onFocused,
  onChange,
  onRemove,
  onImage,
  zoomRef,
}: {
  block: TextBlock;
  autoFocus: boolean;
  onFocused(): void;
  onChange(id: string, patch: Partial<TextBlock>): void;
  onRemove(id: string): void;
  onImage(file: File, at: { x: number; y: number }): void;
  zoomRef: ZoomRef;
}) {
  const box = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const origin = useRef({ x: 0, y: 0, w: 0 });
  const [focused, setFocused] = useState(false);

  useLayoutEffect(() => {
    const el = editor.current;
    if (el && el.innerHTML !== block.html && document.activeElement !== el) el.innerHTML = sanitizeHtml(block.html);
  }, [block.html]);

  useEffect(() => {
    const el = editor.current;
    if (!autoFocus || !el) return;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    const sel = document.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    bridge.setActiveEditor(el);
    onFocused();
  }, [autoFocus, onFocused]);

  useEffect(() => {
    const el = editor.current;
    return () => {
      if (el) bridge.releaseEditor(el);
    };
  }, []);

  const emit = () => editor.current && onChange(block.id, { html: editor.current.innerHTML });

  const startDrag = useDrag(zoomRef, (dx, dy, phase) => {
    if (phase === 'start') origin.current = { x: block.x, y: block.y, w: 0 };
    else onChange(block.id, { x: Math.max(0, Math.round(origin.current.x + dx)), y: Math.max(0, Math.round(origin.current.y + dy)) });
  });

  const startResize = useDrag(zoomRef, (dx, _dy, phase) => {
    if (phase === 'start') origin.current = { x: block.x, y: block.y, w: box.current?.offsetWidth ?? 300 };
    else onChange(block.id, { w: Math.max(120, Math.round(origin.current.w + dx)) });
  });

  return (
    <div
      ref={box}
      className={`tb${focused ? ' tb-focus' : ''}${block.w ? ' tb-fixed' : ''}`}
      style={{ left: block.x, top: block.y, width: block.w || undefined }}
    >
      {/* Con el dedo, el cuadro solo se mueve si antes se tocó para editarlo; así desplazarse no lo arrastra. */}
      <div className="tb-handle" onPointerDown={(e) => (e.pointerType !== 'touch' || focused) && startDrag(e)} title="Arrastra para mover">
        <span />
      </div>
      <div
        ref={editor}
        className="rt-editor"
        contentEditable
        suppressContentEditableWarning
        spellCheck
        lang="es"
        onInput={emit}
        onFocus={() => {
          setFocused(true);
          if (editor.current) bridge.setActiveEditor(editor.current);
        }}
        onBlur={() => {
          setFocused(false);
          const el = editor.current;
          if (el && isEmptyEditor(el)) onRemove(block.id);
        }}
        onClick={(e) => {
          const t = e.target as HTMLElement;
          const tag = t.closest('.tag-todo') as HTMLElement | null;
          if (tag) {
            tag.dataset.checked = tag.dataset.checked === 'true' ? 'false' : 'true';
            emit();
            return;
          }
          const link = t.closest('a') as HTMLAnchorElement | null;
          if (link && (e.ctrlKey || e.metaKey) && /^(https?:|mailto:)/i.test(link.href)) {
            window.open(link.href, '_blank', 'noopener,noreferrer');
          }
        }}
        onKeyDown={(e) => {
          const mod = e.ctrlKey || e.metaKey;
          if (e.key === 'Tab') {
            e.preventDefault();
            bridge.exec(e.shiftKey ? 'outdent' : 'indent');
          } else if (mod && e.key === '.') {
            e.preventDefault();
            bridge.exec('insertUnorderedList');
          } else if (mod && e.key === '/') {
            e.preventDefault();
            bridge.exec('insertOrderedList');
          } else if (e.altKey && e.shiftKey && ['d', 't', 'f'].includes(e.key.toLowerCase())) {
            e.preventDefault();
            const kind = e.key.toLowerCase() === 'd' ? 'date' : e.key.toLowerCase() === 't' ? 'time' : 'datetime';
            bridge.insertText(bridge.dateText(kind) + ' ');
          } else if (e.key === 'Escape') {
            editor.current?.blur();
          }
        }}
        onPaste={(e) => {
          const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith('image/'));
          if (files.length) {
            e.preventDefault();
            files.forEach((f, i) => onImage(f, { x: block.x + 40 + i * 24, y: block.y + 40 + i * 24 }));
            return;
          }
          const html = e.clipboardData.getData('text/html');
          if (html) {
            e.preventDefault();
            document.execCommand('insertHTML', false, sanitizeHtml(html));
          }
        }}
      />
      <div className="tb-resize" onPointerDown={(e) => (e.pointerType !== 'touch' || focused) && startResize(e)} title="Arrastra para cambiar el ancho" />
    </div>
  );
});

// ---------------------------------------------------------------- imágenes

const ImageBlockView = memo(function ImageBlockView({
  block,
  selected,
  onSelect,
  onChange,
  onRemove,
  zoomRef,
}: {
  block: ImageBlock;
  selected: boolean;
  onSelect(id: string | null): void;
  onChange(id: string, patch: Partial<ImageBlock>): void;
  onRemove(id: string): void;
  zoomRef: ZoomRef;
}) {
  const ws = useWorkspace();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const origin = useRef({ x: 0, y: 0, w: 0, h: 0 });

  useEffect(() => {
    let alive = true;
    ws.repo
      .resolveImage(block.src)
      .then((u) => alive && setUrl(u))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [block.src, ws.repo]);

  const startDrag = useDrag(zoomRef, (dx, dy, phase) => {
    if (phase === 'start') {
      origin.current = { x: block.x, y: block.y, w: block.w, h: block.h };
      onSelect(block.id);
    } else onChange(block.id, { x: Math.max(0, Math.round(origin.current.x + dx)), y: Math.max(0, Math.round(origin.current.y + dy)) });
  });

  const startResize = useDrag(zoomRef, (dx, _dy, phase) => {
    if (phase === 'start') origin.current = { x: block.x, y: block.y, w: block.w, h: block.h };
    else {
      const w = Math.max(40, Math.round(origin.current.w + dx));
      onChange(block.id, { w, h: Math.round((w * origin.current.h) / origin.current.w) });
    }
  });

  return (
    <div
      className={`ib${selected ? ' ib-sel' : ''}`}
      style={{ left: block.x, top: block.y, width: block.w, height: block.h }}
      onPointerDown={(e) => {
        // Con el dedo, el primer toque solo selecciona la imagen; el segundo ya la mueve.
        if (e.pointerType === 'touch' && !selected) onSelect(block.id);
        else startDrag(e);
      }}
    >
      {url ? <img src={url} alt="" draggable={false} /> : <div className="ib-loading">{failed ? 'No se pudo cargar la imagen' : 'Cargando imagen…'}</div>}
      {selected && (
        <>
          <div className="ib-resize" onPointerDown={startResize} />
          <button
            className="ib-delete"
            title="Eliminar imagen"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onRemove(block.id)}
          >
            ×
          </button>
        </>
      )}
    </div>
  );
});
