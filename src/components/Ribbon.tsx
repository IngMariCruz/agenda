import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';

import type { Paper } from '../data/types';
import * as bridge from '../editor/bridge';
import { dictationSupported, dictationUnsupportedMessage } from '../editor/dictation';
import { DICTATION_LANGS, useEditor, type RibbonTab, type Tool } from '../state/Editor';
import { useWorkspace } from '../state/Workspace';
import { accents, colors, font, headingFont, highlightColors, highlighterColors, penColors, textColors } from '../theme';
import { Icon, type IconName } from './Icon';
import { useOverlay } from './Overlay';
import { hv } from './hover';

const TABS: { id: RibbonTab; label: string }[] = [
  { id: 'inicio', label: 'Texto' },
  { id: 'insertar', label: 'Insertar' },
  { id: 'dibujar', label: 'Dibujar' },
  { id: 'vista', label: 'Vista' },
];

const FONTS = ['Plus Jakarta Sans', 'Playfair Display', 'DM Mono', 'Calibri', 'Arial', 'Georgia', 'Times New Roman', 'Courier New'];
const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48];
const STYLES: { tag: string; label: string; sample: object }[] = [
  { tag: 'h1', label: 'Título 1', sample: { fontSize: 18, fontWeight: '700', color: accents.violet, fontFamily: headingFont } },
  { tag: 'h2', label: 'Título 2', sample: { fontSize: 15, fontWeight: '600', color: accents.navy, fontFamily: headingFont } },
  { tag: 'h3', label: 'Título 3', sample: { fontSize: 13, fontWeight: '700', color: accents.teal } },
  { tag: 'p', label: 'Normal', sample: { fontSize: 13 } },
  { tag: 'blockquote', label: 'Cita', sample: { fontSize: 13, fontStyle: 'italic', color: '#595959' } },
  { tag: 'pre', label: 'Código', sample: { fontSize: 12, fontFamily: 'Consolas, monospace' } },
];
const PEN_SIZES = [1, 2, 3, 5, 8, 12];
const HL_SIZES = [8, 12, 16, 24, 32];

/** ¿El cursor está dentro de un cuadro de texto? (solo web) */
function editorFocused() {
  if (Platform.OS !== 'web') return false;
  const el = bridge.getActiveEditor();
  return !!el && document.activeElement === el;
}

type PopupId = 'font' | 'size' | 'color' | 'highlight' | 'styles' | 'lang' | 'table' | 'pen' | 'highlighter';

/** `embedded`: dentro de la hoja de herramientas del celular (sin pantalla completa; los menús abren hacia arriba). */
export function Ribbon({ embedded }: { embedded?: boolean } = {}) {
  const ed = useEditor();
  const ws = useWorkspace();
  const root = useRef<React.ComponentRef<typeof View>>(null);
  const narrow = useWindowDimensions().width < 900;
  const [fmt, setFmt] = useState<bridge.FormatState | null>(null);
  const [popup, setPopup] = useState<{ id: PopupId; x: number } | null>(null);

  useEffect(() => bridge.subscribeFormat(setFmt), []);

  // En web, los clics en la cinta no deben quitar el foco ni la selección del texto.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = root.current as unknown as HTMLElement | null;
    if (!el) return;
    const onDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('input, textarea, select')) e.preventDefault();
    };
    el.addEventListener('mousedown', onDown);
    return () => el.removeEventListener('mousedown', onDown);
  }, []);


  const openPopup = (id: PopupId, e: GestureResponderEvent) => {
    if (popup?.id === id) return setPopup(null);
    const n = e.nativeEvent as unknown as { pageX: number; clientX?: number };
    let left = 0;
    if (Platform.OS === 'web') left = (root.current as unknown as HTMLElement).getBoundingClientRect().left;
    setPopup({ id, x: Math.max(4, (n.clientX ?? n.pageX) - left - 20) });
  };

  const needEditor = (ok: boolean) => {
    if (!ok) ws.notify(bridge.richTextSupported ? 'Haz clic dentro de un cuadro de texto de la página primero.' : 'El formato de texto está disponible en la versión web.');
  };

  return (
    <View ref={root} style={[styles.root, embedded && styles.rootEmbedded]}>
      <View style={[styles.tabsRow, narrow && styles.tabsRowNarrow]}>
      <View style={styles.segment}>
        {TABS.map((t) => {
          const active = ed.ribbonTab === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => {
                ed.setRibbonTab(t.id);
                setPopup(null);
              }}
              style={hv(({ hovered }) => [styles.tab, hovered && !active && { backgroundColor: 'rgba(255,255,255,0.6)' }, active && styles.tabActive])}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {narrow && <View style={{ flex: 1 }} />}
      {!embedded && <Pressable
        accessibilityLabel={ed.focusMode ? 'Salir de pantalla completa' : 'Pantalla completa'}
        onPress={() => {
          setPopup(null);
          ed.setFocusMode(!ed.focusMode);
        }}
        style={hv(({ hovered }) => [styles.expand, ed.focusMode && styles.expandOn, hovered && !ed.focusMode && { backgroundColor: colors.hover }])}
      >
        <Icon name={ed.focusMode ? 'fullscreen-exit' : 'fullscreen'} size={22} color={ed.focusMode ? '#fff' : accents.violet} />
      </Pressable>}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.commandsScroll} contentContainerStyle={styles.commands} keyboardShouldPersistTaps="always">
        {ed.ribbonTab === 'inicio' && <HomeTab fmt={fmt} openPopup={openPopup} needEditor={needEditor} />}
        {ed.ribbonTab === 'insertar' && <InsertTab openPopup={openPopup} needEditor={needEditor} />}
        {ed.ribbonTab === 'dibujar' && <DrawTab openPopup={openPopup} />}
        {ed.ribbonTab === 'vista' && <ViewTab />}
      </ScrollView>
      {popup && (
        <>
          <Pressable style={styles.popupBackdrop} onPress={() => setPopup(null)} />
          <View style={[styles.popup, embedded && styles.popupUp, { left: popup.x }]}>
            <PopupContent id={popup.id} fmt={fmt} close={() => setPopup(null)} needEditor={needEditor} />
          </View>
        </>
      )}
    </View>
  );
}

// ------------------------------------------------------------------- pestañas

type OpenPopup = (id: PopupId, e: GestureResponderEvent) => void;

function HomeTab({ fmt, openPopup, needEditor }: { fmt: bridge.FormatState | null; openPopup: OpenPopup; needEditor(ok: boolean): void }) {
  const ed = useEditor();
  const ws = useWorkspace();
  const run = (cmd: string, value?: string) => needEditor(bridge.exec(cmd, value));
  const styleLabel = STYLES.find((s) => s.tag === fmt?.block)?.label ?? 'Normal';

  return (
    <>
      <Group>
        <Btn icon="undo" label="Deshacer" iconOnly onPress={() => (editorFocused() ? run('undo') : ed.canvas.current?.undo())} />
        <Btn icon="redo" label="Rehacer" iconOnly onPress={() => (editorFocused() ? run('redo') : ed.canvas.current?.redo())} />
      </Group>
      {bridge.richTextSupported && (
        <>
          <Group>
            <Dropdown label={fmt?.fontName ?? 'Plus Jakarta Sans'} width={120} onPress={(e) => openPopup('font', e)} />
            <Dropdown label={String(fmt?.fontSizePt ?? 11)} width={52} onPress={(e) => openPopup('size', e)} />
          </Group>
          <Group>
            <Btn icon="format-bold" label="Negrita (Ctrl+B)" iconOnly active={fmt?.bold} onPress={() => run('bold')} />
            <Btn icon="format-italic" label="Cursiva (Ctrl+I)" iconOnly active={fmt?.italic} onPress={() => run('italic')} />
            <Btn icon="format-underline" label="Subrayado (Ctrl+U)" iconOnly active={fmt?.underline} onPress={() => run('underline')} />
            <Btn icon="format-strikethrough-variant" label="Tachado" iconOnly active={fmt?.strike} onPress={() => run('strikeThrough')} />
            <Btn icon="format-color-highlight" label="Resaltar" iconOnly onPress={(e) => openPopup('highlight', e)} caret />
            <Btn icon="format-color-text" label="Color de fuente" iconOnly onPress={(e) => openPopup('color', e)} caret />
            <Btn icon="format-clear" label="Borrar formato" iconOnly onPress={() => run('removeFormat')} />
          </Group>
          <Group>
            <Btn icon="format-list-bulleted" label="Viñetas (Ctrl+.)" iconOnly active={fmt?.bullets} onPress={() => run('insertUnorderedList')} />
            <Btn icon="format-list-numbered" label="Numeración (Ctrl+/)" iconOnly active={fmt?.numbers} onPress={() => run('insertOrderedList')} />
            <Btn icon="format-indent-decrease" label="Disminuir sangría" iconOnly onPress={() => run('outdent')} />
            <Btn icon="format-indent-increase" label="Aumentar sangría" iconOnly onPress={() => run('indent')} />
            <Btn icon="format-align-left" label="Alinear a la izquierda" iconOnly onPress={() => run('justifyLeft')} />
            <Btn icon="format-align-center" label="Centrar" iconOnly onPress={() => run('justifyCenter')} />
            <Btn icon="format-align-right" label="Alinear a la derecha" iconOnly onPress={() => run('justifyRight')} />
          </Group>
          <Group>
            <Dropdown label={styleLabel} width={110} onPress={(e) => openPopup('styles', e)} icon="format-header-pound" />
          </Group>
          <Group>
            <Btn icon="checkbox-marked-outline" label="Tareas pendientes" onPress={() => needEditor(bridge.insertTag('todo'))} />
            <Btn icon="star" iconColor="#F2B600" label="Importante" onPress={() => needEditor(bridge.insertTag('star'))} />
            <Btn icon="help-circle" iconColor={colors.brand} label="Pregunta" onPress={() => needEditor(bridge.insertTag('question'))} />
          </Group>
        </>
      )}
      <Group last>
        <Btn
          icon={ed.dictating ? 'microphone' : 'microphone-outline'}
          label={ed.dictating ? 'Detener dictado' : 'Dictar'}
          active={ed.dictating}
          iconColor={ed.dictating ? colors.danger : undefined}
          onPress={() => {
            if (!dictationSupported()) return ws.notify(dictationUnsupportedMessage);
            ed.toggleDictation(ws.notify);
          }}
        />
        <Btn icon="translate" label={DICTATION_LANGS.find((l) => l.code === ed.dictationLang)?.label.replace('Español', 'Esp.') ?? ''} onPress={(e) => openPopup('lang', e)} caret />
      </Group>
    </>
  );
}

function InsertTab({ openPopup, needEditor }: { openPopup: OpenPopup; needEditor(ok: boolean): void }) {
  const ed = useEditor();
  const ws = useWorkspace();
  const overlay = useOverlay();

  const pickImage = () => {
    if (Platform.OS !== 'web') return ws.notify('Insertar imágenes está disponible en la versión web.');
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/gif,image/webp';
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) ed.canvas.current?.insertImage(file);
    };
    input.click();
  };

  const insertDate = (kind: 'date' | 'time' | 'datetime') => {
    const text = bridge.dateText(kind);
    if (!bridge.insertText(text + ' ')) ed.canvas.current?.insertDictation(text + ' ');
  };

  return (
    <>
      <Group>
        <Btn icon="file-plus-outline" label="Página" onPress={() => void ws.createPage()} />
        <Btn icon="file-tree-outline" label="Subpágina" onPress={() => ws.selection.pageId && void ws.createPage({ subpageOf: ws.selection.pageId })} />
      </Group>
      <Group>
        <Btn icon="form-textbox" label="Cuadro de texto" onPress={() => ed.canvas.current?.insertTextBlock()} />
        {bridge.richTextSupported && <Btn icon="table" label="Tabla" caret onPress={(e) => openPopup('table', e)} />}
        <Btn icon="image-outline" label="Imagen" onPress={pickImage} />
        {bridge.richTextSupported && (
          <Btn
            icon="link-variant"
            label="Vínculo"
            onPress={async () => {
              if (!bridge.getActiveEditor()) return needEditor(false);
              const url = await overlay.prompt({ title: 'Insertar vínculo', label: 'Dirección', placeholder: 'https://', okLabel: 'Insertar' });
              if (url) needEditor(bridge.insertLink(url.trim()));
            }}
          />
        )}
      </Group>
      <Group last>
        <Btn icon="calendar-today" label="Fecha" onPress={() => insertDate('date')} />
        <Btn icon="clock-outline" label="Hora" onPress={() => insertDate('time')} />
        <Btn icon="calendar-clock" label="Fecha y hora" onPress={() => insertDate('datetime')} />
      </Group>
    </>
  );
}

function DrawTab({ openPopup }: { openPopup: OpenPopup }) {
  const ed = useEditor();
  const ws = useWorkspace();
  const overlay = useOverlay();
  const setTool = (t: Tool) => ed.set('tool', t);

  const penPresets = penColors.slice(0, 4);
  const hlPresets = highlighterColors.slice(0, 2);

  return (
    <>
      <Group>
        <Btn icon="cursor-text" label="Escribir" active={ed.tool === 'type'} onPress={() => setTool('type')} />
        <Btn icon="eraser" label="Borrador" active={ed.tool === 'eraser'} onPress={() => setTool('eraser')} />
      </Group>
      <Group>
        {penPresets.map((c) => {
          const active = ed.tool === 'pen' && ed.penColor === c;
          return (
            <Btn
              key={c}
              icon="pen"
              iconColor={c}
              label=""
              iconOnly
              active={active}
              onPress={(e) => {
                if (active) openPopup('pen', e);
                else {
                  ed.set('penColor', c);
                  setTool('pen');
                }
              }}
            />
          );
        })}
        {hlPresets.map((c) => {
          const active = ed.tool === 'highlighter' && ed.highlighterColor === c;
          return (
            <Btn
              key={c}
              icon="marker"
              iconColor={c === '#FFF200' ? '#E6D800' : c}
              label=""
              iconOnly
              active={active}
              onPress={(e) => {
                if (active) openPopup('highlighter', e);
                else {
                  ed.set('highlighterColor', c);
                  setTool('highlighter');
                }
              }}
            />
          );
        })}
        <Btn icon="palette-outline" label="Color y grosor" caret onPress={(e) => openPopup(ed.tool === 'highlighter' ? 'highlighter' : 'pen', e)} />
      </Group>
      <Group>
        <Btn icon="draw-pen" label="Lápiz dibuja siempre" active={ed.autoPen} onPress={() => ed.set('autoPen', !ed.autoPen)} />
        <Btn icon="gesture-tap" label="Dibujar con el dedo" active={ed.touchDraw} onPress={() => ed.set('touchDraw', !ed.touchDraw)} />
      </Group>
      <Group last>
        <Btn icon="undo" label="Deshacer trazo" iconOnly onPress={() => ed.canvas.current?.undo()} />
        <Btn icon="redo" label="Rehacer trazo" iconOnly onPress={() => ed.canvas.current?.redo()} />
        <Btn
          icon="delete-sweep-outline"
          label="Borrar tinta"
          onPress={async () => {
            const ok = await overlay.confirm({ title: 'Borrar toda la tinta', message: 'Se quitarán todos los trazos de esta página. Puedes deshacerlo con Ctrl+Z.', okLabel: 'Borrar', danger: true });
            if (ok) ed.canvas.current?.clearInk();
          }}
        />
        {!ws.page && <Text style={styles.hint}>Abre una página para dibujar</Text>}
      </Group>
    </>
  );
}

function ViewTab() {
  const ed = useEditor();
  const paper = (p: Paper) => ed.canvas.current?.setPaper(p);
  const zoom = (z: number) => ed.set('zoom', Math.round(Math.max(0.5, Math.min(2, z)) * 10) / 10);
  return (
    <>
      <Group>
        <Btn icon="dock-left" label="Menú lateral" active={ed.navOpen} onPress={() => ed.setNavOpen(!ed.navOpen)} />
      </Group>
      <Group>
        <Btn icon="checkbox-blank-outline" label="Sin líneas" active={ed.paper === 'none'} onPress={() => paper('none')} />
        <Btn icon="format-line-spacing" label="Líneas de regla" active={ed.paper === 'lines'} onPress={() => paper('lines')} />
        <Btn icon="grid" label="Cuadrícula" active={ed.paper === 'grid'} onPress={() => paper('grid')} />
      </Group>
      <Group last>
        <Btn icon="magnify-minus-outline" label="Alejar" iconOnly onPress={() => zoom(ed.zoom - 0.1)} />
        <Btn icon="magnify" label={`${Math.round(ed.zoom * 100)} %`} onPress={() => zoom(1)} />
        <Btn icon="magnify-plus-outline" label="Acercar" iconOnly onPress={() => zoom(ed.zoom + 0.1)} />
      </Group>
    </>
  );
}

// -------------------------------------------------------------- ventanitas

function PopupContent({ id, fmt, close, needEditor }: { id: PopupId; fmt: bridge.FormatState | null; close(): void; needEditor(ok: boolean): void }) {
  const ed = useEditor();
  const [hover, setHover] = useState<[number, number]>([0, 0]);

  if (id === 'font') {
    return (
      <View>
        {FONTS.map((f) => (
          <ListItem key={f} label={f} selected={fmt?.fontName === f} textStyle={{ fontFamily: f }} onPress={() => { needEditor(bridge.exec('fontName', f)); close(); }} />
        ))}
      </View>
    );
  }
  if (id === 'size') {
    return (
      <View style={{ width: 80 }}>
        {SIZES.map((s) => (
          <ListItem key={s} label={String(s)} selected={fmt?.fontSizePt === s} onPress={() => { needEditor(bridge.setFontSize(s)); close(); }} />
        ))}
      </View>
    );
  }
  if (id === 'styles') {
    return (
      <View style={{ width: 200 }}>
        {STYLES.map((s) => (
          <ListItem key={s.tag} label={s.label} textStyle={s.sample} selected={fmt?.block === s.tag} onPress={() => { needEditor(bridge.exec('formatBlock', s.tag)); close(); }} />
        ))}
      </View>
    );
  }
  if (id === 'color' || id === 'highlight') {
    const list = id === 'color' ? textColors : highlightColors;
    return (
      <View style={{ width: 200 }}>
        <Text style={styles.popupTitle}>{id === 'color' ? 'Color de fuente' : 'Color de resaltado'}</Text>
        <Swatches
          colors={list}
          onPick={(c) => {
            needEditor(bridge.exec(id === 'color' ? 'foreColor' : 'hiliteColor', c));
            close();
          }}
        />
      </View>
    );
  }
  if (id === 'lang') {
    return (
      <View style={{ width: 220 }}>
        <Text style={styles.popupTitle}>Idioma del dictado</Text>
        {DICTATION_LANGS.map((l) => (
          <ListItem key={l.code} label={l.label} selected={ed.dictationLang === l.code} onPress={() => { ed.set('dictationLang', l.code); close(); }} />
        ))}
        <Text style={styles.popupNote}>Di «nueva línea», «punto y aparte», «punto y seguido», «dos puntos» o «nuevo párrafo».</Text>
      </View>
    );
  }
  if (id === 'table') {
    const R = 6;
    const C = 8;
    return (
      <View>
        <Text style={styles.popupTitle}>{hover[0] ? `Tabla de ${hover[0]} × ${hover[1]}` : 'Insertar tabla'}</Text>
        {Array.from({ length: R }, (_, r) => (
          <View key={r} style={{ flexDirection: 'row' }}>
            {Array.from({ length: C }, (_, c) => (
              <Pressable
                key={c}
                onHoverIn={() => setHover([r + 1, c + 1])}
                onPress={() => {
                  needEditor(bridge.insertTable(r + 1, c + 1));
                  close();
                }}
                style={[styles.cell, r < hover[0] && c < hover[1] && styles.cellOn]}
              />
            ))}
          </View>
        ))}
      </View>
    );
  }
  // Bolígrafo o resaltador
  const hl = id === 'highlighter';
  return (
    <View style={{ width: 230 }}>
      <Text style={styles.popupTitle}>{hl ? 'Resaltador' : 'Bolígrafo'}: color</Text>
      <Swatches
        colors={hl ? highlighterColors : penColors}
        selected={hl ? ed.highlighterColor : ed.penColor}
        onPick={(c) => {
          ed.set(hl ? 'highlighterColor' : 'penColor', c);
          ed.set('tool', hl ? 'highlighter' : 'pen');
        }}
      />
      <Text style={styles.popupTitle}>Grosor</Text>
      <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 8, paddingBottom: 8 }}>
        {(hl ? HL_SIZES : PEN_SIZES).map((s) => {
          const selected = (hl ? ed.highlighterSize : ed.penSize) === s;
          return (
            <Pressable
              key={s}
              onPress={() => {
                ed.set(hl ? 'highlighterSize' : 'penSize', s);
                ed.set('tool', hl ? 'highlighter' : 'pen');
                close();
              }}
              style={[styles.sizeBtn, selected && styles.sizeBtnOn]}
            >
              <View
                style={{
                  width: Math.min(24, s + 2),
                  height: Math.min(24, s + 2),
                  borderRadius: 20,
                  backgroundColor: hl ? ed.highlighterColor : ed.penColor === '#FFFFFF' ? '#999' : ed.penColor,
                }}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// ------------------------------------------------------------------ piezas

function Group({ children, last }: { children: React.ReactNode; last?: boolean }) {
  return (
    <View style={[styles.group, !last && styles.groupSep]}>
      {children}
    </View>
  );
}

function Btn({
  icon,
  label,
  onPress,
  active,
  iconOnly,
  iconColor,
  caret,
}: {
  icon: IconName;
  label: string;
  onPress(e: GestureResponderEvent): void;
  active?: boolean;
  iconOnly?: boolean;
  iconColor?: string;
  caret?: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      aria-pressed={active}
      onPress={onPress}
      style={hv(({ hovered, pressed }) => [
        styles.btn,
        hovered && styles.btnHover,
        (active || pressed) && styles.btnActive,
      ])}
    >
      <Icon name={icon} size={18} color={iconColor ?? (active ? colors.brand : '#323130')} />
      {!iconOnly && label ? <Text style={styles.btnText}>{label}</Text> : null}
      {caret ? <Icon name="chevron-down" size={12} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

function Dropdown({ label, width, onPress, icon }: { label: string; width: number; onPress(e: GestureResponderEvent): void; icon?: IconName }) {
  return (
    <Pressable
      onPress={onPress}
      style={hv(({ hovered }) => [styles.dropdown, { width }, hovered && { borderColor: colors.textSubtle }])}
    >
      {icon ? <Icon name={icon} size={14} color={colors.textMuted} /> : null}
      <Text style={styles.dropdownText} numberOfLines={1}>{label}</Text>
      <Icon name="chevron-down" size={14} color={colors.textMuted} />
    </Pressable>
  );
}

function ListItem({ label, onPress, selected, textStyle }: { label: string; onPress(): void; selected?: boolean; textStyle?: object }) {
  return (
    <Pressable onPress={onPress} style={hv(({ hovered }) => [styles.listItem, hovered && { backgroundColor: colors.hover }, selected && { backgroundColor: colors.brandLight }])}>
      <Text style={[styles.listText, textStyle]}>{label}</Text>
    </Pressable>
  );
}

function Swatches({ colors: list, onPick, selected }: { colors: string[]; onPick(c: string): void; selected?: string }) {
  return (
    <View style={styles.swatches}>
      {list.map((c) => (
        <Pressable
          key={c}
          accessibilityLabel={c === 'transparent' ? 'Sin color' : `Color ${c}`}
          onPress={() => onPick(c)}
          style={[styles.swatch, { backgroundColor: c }, selected === c && styles.swatchOn]}
        >
          {c === 'transparent' ? <Icon name="cancel" size={16} color={colors.danger} /> : null}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    zIndex: 20,
  },
  rootEmbedded: { backgroundColor: 'transparent', borderBottomWidth: 0, borderRadius: 24 },
  popupUp: { top: undefined, bottom: '100%' },
  segment: { flexDirection: 'row', backgroundColor: colors.background, borderRadius: 999, padding: 3 },
  tabsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tabsRowNarrow: { flexGrow: 1, flexBasis: '100%' },
  expand: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff' },
  expandOn: { backgroundColor: accents.violet, borderColor: accents.violet },
  tab: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, alignItems: 'center' },
  tabActive: { backgroundColor: '#fff', shadowColor: accents.violet, shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  tabText: { fontFamily: font, fontSize: 13, fontWeight: '600', color: colors.textMuted },
  tabTextActive: { color: accents.violet },
  commandsScroll: { flex: 1, minWidth: 220 },
  commands: { flexDirection: 'row', alignItems: 'center', minHeight: 38 },
  group: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 6 },
  groupSep: { borderRightWidth: 1, borderRightColor: colors.border },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, height: 34, borderRadius: 12 },
  btnHover: { backgroundColor: colors.hover },
  btnActive: { backgroundColor: colors.brandLight },
  btnText: { fontFamily: font, fontSize: 13, fontWeight: '500', color: colors.text },
  hint: { fontFamily: font, fontSize: 12, color: colors.textSubtle, marginLeft: 8 },
  dropdown: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 32,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingHorizontal: 6,
    gap: 4,
    marginHorizontal: 2,
  },
  dropdownText: { fontFamily: font, fontSize: 13, color: colors.text, flex: 1 },
  popupBackdrop: { position: 'absolute', top: 0, left: -2000, right: -2000, height: 4000 } as object,
  popup: {
    position: 'absolute',
    top: '100%',
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: accents.violet,
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
    minWidth: 120,
  },
  popupTitle: { fontFamily: font, fontSize: 12, fontWeight: '600', color: colors.textMuted, paddingHorizontal: 10, paddingVertical: 6 },
  popupNote: { fontFamily: font, fontSize: 11, color: colors.textSubtle, paddingHorizontal: 10, paddingVertical: 6, lineHeight: 15 },
  listItem: { paddingHorizontal: 12, paddingVertical: 6 },
  listText: { fontFamily: font, fontSize: 13, color: colors.text },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 10, paddingBottom: 10 },
  swatch: { width: 24, height: 24, borderRadius: 3, borderWidth: 1, borderColor: 'rgba(0,0,0,0.2)', alignItems: 'center', justifyContent: 'center' },
  swatchOn: { borderWidth: 2, borderColor: colors.text },
  cell: { width: 18, height: 18, margin: 1, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: '#fff' },
  cellOn: { backgroundColor: colors.brandLight, borderColor: colors.brand },
  sizeBtn: { width: 34, height: 34, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  sizeBtnOn: { backgroundColor: colors.brandLight },
});
