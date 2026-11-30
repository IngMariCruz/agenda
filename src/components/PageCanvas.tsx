/**
 * Lienzo de página para iOS y Android. La versión web (PageCanvas.web.tsx) tiene
 * texto enriquecido; aquí los cuadros de texto son de texto plano, la tinta se
 * dibuja con el dedo o el lápiz y el dictado usa el micrófono del teclado.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View, type GestureResponderEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { Page, PageContent, Paper, Stroke, TextBlock } from '../data/types';
import { hitsStroke, inkExtent, roundPoint, strokePath } from '../editor/ink';
import { escapeHtml, formatPageDate, htmlToText, textToHtml, uid } from '../lib/util';
import { useEditor, type CanvasApi } from '../state/Editor';
import { useWorkspace } from '../state/Workspace';
import { colors, pageFont } from '../theme';
import { EmptyPage } from './EmptyPage';

const TITLE_X = 24;
const CONTENT_TOP = 120;

export function PageCanvas() {
  const ws = useWorkspace();
  if (!ws.page) return <EmptyPage />;
  return <NativeSurface key={`${ws.page.id}:${ws.reloadKey}`} page={ws.page} />;
}

function NativeSurface({ page }: { page: Page }) {
  const ws = useWorkspace();
  const ed = useEditor();
  const [content, setContent] = useState<PageContent>(() => ws.latestContent(page.id) ?? page.content);
  const contentRef = useRef(content);
  const [title, setTitle] = useState(page.title);
  const [live, setLive] = useState<Stroke | null>(null);
  const history = useRef<Stroke[][]>([]);
  const redoStack = useRef<Stroke[][]>([]);
  const first = useRef(true);
  const edRef = useRef(ed);
  useLayoutEffect(() => {
    edRef.current = ed;
  });

  const update = useCallback((fn: (c: PageContent) => PageContent) => {
    setContent((c) => {
      const next = fn(c);
      contentRef.current = next;
      return next;
    });
  }, []);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const plain = content.blocks.map((b) => (b.type === 'text' ? htmlToText(b.html) : '')).filter(Boolean).join('\n');
    ws.updatePageContent(page.id, content, plain);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content]);

  const { setPaperState } = ed;
  useEffect(() => setPaperState(content.paper), [content.paper, setPaperState]);

  const addBlock = useCallback(
    (x: number, y: number, text = '') => {
      const b: TextBlock = { id: uid(), type: 'text', x, y, w: 300, html: text ? textToHtml(text) : '' };
      update((c) => ({ ...c, blocks: [...c.blocks, b] }));
    },
    [update],
  );

  const { registerCanvas } = ed;
  const { notify } = ws;
  useEffect(() => {
    const api: CanvasApi = {
      insertImage: () => notify('Insertar imágenes está disponible en la versión web.'),
      insertDictation: (text: string) => addBlock(TITLE_X, CONTENT_TOP + contentRef.current.blocks.length * 80, text),
      insertTextBlock: () => addBlock(TITLE_X, CONTENT_TOP + contentRef.current.blocks.length * 80),
      undo: () => {
        const prev = history.current.pop();
        if (!prev) return;
        redoStack.current.push(contentRef.current.strokes);
        update((c) => ({ ...c, strokes: prev }));
      },
      redo: () => {
        const next = redoStack.current.pop();
        if (!next) return;
        history.current.push(contentRef.current.strokes);
        update((c) => ({ ...c, strokes: next }));
      },
      clearInk: () => {
        history.current.push(contentRef.current.strokes);
        update((c) => ({ ...c, strokes: [] }));
      },
      setPaper: (p: Paper) => update((c) => ({ ...c, paper: p })),
    };
    return registerCanvas(api);
  }, [registerCanvas, addBlock, update, notify]);

  const drawing = ed.tool !== 'type';
  const strokeRef = useRef<Stroke | null>(null);
  // Tinta con el sistema de respuesta táctil de React Native.
  const onGrant = (e: GestureResponderEvent) => {
    const s = edRef.current;
    const { locationX: x, locationY: y } = e.nativeEvent;
    if (s.tool === 'eraser') {
      history.current.push(contentRef.current.strokes);
      update((c) => ({ ...c, strokes: c.strokes.filter((st) => !hitsStroke(st, x, y, s.eraserSize)) }));
      return;
    }
    const hl = s.tool === 'highlighter';
    strokeRef.current = {
      id: uid(),
      tool: hl ? 'highlighter' : 'pen',
      color: hl ? s.highlighterColor : s.penColor,
      size: hl ? s.highlighterSize : s.penSize * 1.3 + 1,
      simulate: true,
      points: [roundPoint(x, y, 0.5)],
    };
    setLive(strokeRef.current);
  };
  const onMove = (e: GestureResponderEvent) => {
    const s = edRef.current;
    const { locationX: x, locationY: y } = e.nativeEvent;
    if (s.tool === 'eraser') {
      update((c) => ({ ...c, strokes: c.strokes.filter((st) => !hitsStroke(st, x, y, s.eraserSize)) }));
      return;
    }
    const st = strokeRef.current;
    if (!st) return;
    st.points.push(roundPoint(x, y, 0.5));
    setLive({ ...st, points: st.points.slice() });
  };
  const onRelease = () => {
    const st = strokeRef.current;
    if (st) {
      history.current.push(contentRef.current.strokes);
      redoStack.current = [];
      update((c) => ({ ...c, strokes: [...c.strokes, st] }));
    }
    strokeRef.current = null;
    setLive(null);
  };

  const extent = useMemo(() => {
    const ink = inkExtent(content.strokes);
    let bottom = 900;
    content.blocks.forEach((b) => (bottom = Math.max(bottom, b.y + 300)));
    return { w: Math.max(900, ink.right + 200), h: Math.max(bottom, ink.bottom + 400) };
  }, [content]);

  const { date, time } = formatPageDate(page.created_at);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.page }} scrollEnabled={!drawing}>
      <ScrollView horizontal scrollEnabled={!drawing}>
        <View style={{ width: extent.w, height: extent.h }}>
          <View style={{ position: 'absolute', left: TITLE_X, top: 28 }}>
            <TextInput
              value={title}
              placeholder="Título de la página"
              onChangeText={(v) => {
                setTitle(v);
                ws.updatePageTitle(page.id, v);
              }}
              style={styles.title}
            />
            <Text style={styles.date}>{date}   {time}</Text>
          </View>
          {content.blocks.map((b) =>
            b.type === 'text' ? (
              <TextInput
                key={b.id}
                multiline
                defaultValue={htmlToText(b.html)}
                onChangeText={(v) =>
                  update((c) => ({
                    ...c,
                    blocks: c.blocks.map((x) => (x.id === b.id ? { ...x, html: v.split('\n').map((l) => `<div>${l ? escapeHtml(l) : '<br>'}</div>`).join('') } : x)),
                  }))
                }
                style={[styles.block, { left: b.x, top: b.y, width: b.w || 300 }]}
              />
            ) : (
              <View key={b.id} style={[styles.imagePlaceholder, { left: b.x, top: b.y, width: b.w, height: b.h }]}>
                <Text style={styles.date}>Imagen (visible en la versión web)</Text>
              </View>
            ),
          )}
          <View
            style={StyleSheet.absoluteFill}
            pointerEvents={drawing ? 'auto' : 'box-none'}
            onStartShouldSetResponder={() => drawing}
            onMoveShouldSetResponder={() => drawing}
            onResponderGrant={onGrant}
            onResponderMove={onMove}
            onResponderRelease={onRelease}
            onResponderTerminate={onRelease}
          >
            <Svg width={extent.w} height={extent.h} pointerEvents="none">
              {content.strokes.map((s) => (
                <Path key={s.id} d={strokePath(s)} fill={s.color} fillOpacity={s.tool === 'highlighter' ? 0.45 : 1} />
              ))}
              {live && <Path d={strokePath(live, false)} fill={live.color} fillOpacity={live.tool === 'highlighter' ? 0.45 : 1} />}
            </Svg>
          </View>
          {!drawing && (
            <Text onPress={() => addBlock(TITLE_X, CONTENT_TOP + content.blocks.length * 80)} style={[styles.add, { top: 96 }]}>
              + Agregar texto
            </Text>
          )}
        </View>
      </ScrollView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: pageFont, fontSize: 24, minWidth: 260, borderBottomWidth: 1, borderBottomColor: colors.borderStrong, paddingVertical: 4, color: colors.text },
  date: { fontSize: 12, color: colors.textMuted, marginTop: 6 },
  block: { position: 'absolute', fontSize: 15, color: colors.text, padding: 6, borderWidth: 1, borderColor: 'transparent' },
  imagePlaceholder: { position: 'absolute', borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  add: { position: 'absolute', left: TITLE_X + 300, color: colors.brand, fontSize: 13 },
});
