import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { aiAvailable } from '../data/ai';
import type { DescargaItem } from '../data/types';
import { dictationSupported, dictationUnsupportedMessage } from '../editor/dictation';
import { addDays, todayISO } from '../lib/dates';
import { errorMessage } from '../lib/util';
import { useDescarga } from '../state/Descarga';
import { scheduleItem, shortWhen, type Destination, type RoutedItem } from '../state/descargaRouter';
import { useEditor } from '../state/Editor';
import { ecosystemByKey } from '../state/ecosystems';
import { usePlanner } from '../state/Planner';
import { useWorkspace } from '../state/Workspace';
import { accents, colors, font, headingFont, monoFont, tint } from '../theme';
import { DateTimeInput } from './DateTimeInput';
import { hv } from './hover';
import { Icon, type IconName } from './Icon';

const PROMPTS = ['Hoy me preocupa…', 'Hoy agradezco…', 'Necesito soltar…', 'Tengo pendiente…', 'No quiero olvidar…'];

const EXAMPLES = [
  'Le debo 20.000 a mi mamá',
  'Quiero hacer un cheesecake de limón',
  'Tengo que reunirme para definir precios de diciembre',
];

const KIND_ICON: Record<string, IconName> = {
  receta: 'chef-hat',
  deuda_por_pagar: 'cash-minus',
  deuda_por_cobrar: 'cash-plus',
  pago: 'cash-fast',
  gasto: 'cash-minus',
  ingreso: 'cash-plus',
  ahorro: 'piggy-bank-outline',
  cita: 'calendar-clock',
  por_agendar: 'calendar-question',
  compra: 'cart-outline',
  habito: 'repeat',
  meta: 'target',
  evento: 'party-popper',
  idea: 'lightbulb-outline',
  nota: 'note-text-outline',
  emocion: 'heart-outline',
  sintoma: 'thermometer',
};

const joinText = (prev: string, add: string) => (prev && !/\s$/.test(prev) ? `${prev} ${add}` : prev + add);

/** El dictado (botón propio o de la cinta) escribe en el cuadro de la Descarga. */
export function useDescargaDictation() {
  const ed = useEditor();
  const ws = useWorkspace();
  const { setText } = useDescarga();
  const { registerCanvas } = ed;
  const { notify } = ws;
  useEffect(
    () =>
      registerCanvas({
        insertDictation: (t) => setText((prev) => joinText(prev, t)),
        insertImage: () => notify('En la Descarga solo se escribe o se dicta.'),
        insertTextBlock: () => {},
        undo: () => {},
        redo: () => {},
        clearInk: () => {},
        setPaper: () => {},
      }),
    [registerCanvas, notify, setText],
  );
}

/** Agrega texto al final del cuadro y deja el cursor listo para seguir escribiendo. */
function useAppendAndFocus(inputRef: React.RefObject<React.ComponentRef<typeof TextInput> | null>) {
  const { setText } = useDescarga();
  return (add: string) => {
    setText((t) => (t ? `${t}\n${add}` : add));
    setTimeout(() => {
      const el = inputRef.current as unknown as (HTMLTextAreaElement & { focus(): void }) | null;
      el?.focus();
      if (Platform.OS === 'web' && el && typeof el.setSelectionRange === 'function') {
        const end = el.value.length;
        el.setSelectionRange(end, end);
      }
    }, 0);
  };
}

function groupRouted(routed: RoutedItem[]) {
  const map = new Map<string, RoutedItem[]>();
  for (const r of routed) {
    const key = r.ecosystem?.key ?? r.item.ecosistema;
    map.set(key, [...(map.get(key) ?? []), r]);
  }
  return [...map.entries()];
}

export function DescargaView() {
  const { width } = useWindowDimensions();
  useDescargaDictation();
  return width < 900 ? <DescargaMobile /> : <DescargaDesktop />;
}

// ------------------------------------------------------------------ escritorio

function DescargaDesktop() {
  const ws = useWorkspace();
  const ed = useEditor();
  const planner = usePlanner();
  const d = useDescarga();
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const appendAndFocus = useAppendAndFocus(inputRef);
  const { text, phase, error, result, pending } = d;
  const grouped = useMemo(() => groupRouted(result?.routed ?? []), [result]);
  const busy = phase !== 'idle';
  const canUseAi = aiAvailable();

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.promptsBlock}>
        <Text style={styles.blockTitle}>Prompts de hoy</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.prompts}>
          {PROMPTS.map((p) => (
            <Pressable
              key={p}
              onPress={() => appendAndFocus(`${p} `)}
              style={hv(({ hovered }) => [styles.prompt, hovered && { backgroundColor: tint(accents.violet, 0.16) }])}
            >
              <Text style={styles.promptText}>{p}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {!canUseAi && (
        <View style={styles.warning}>
          <Icon name="cloud-off-outline" size={18} color={colors.danger} />
          <Text style={styles.warningText}>La Descarga inteligente necesita Supabase. Configúralo en .env.local para usarla.</Text>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.blockTitle}>Vaciar mente</Text>
        <Text style={styles.summary}>Escribe o dicta sin estructura, sin filtro. La app lo ordena en tus ecosistemas.</Text>
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={d.setText}
          multiline
          editable={!busy}
          placeholder="Escribe o dicta lo que tengas en la cabeza: pendientes, deudas, antojos, reuniones, preocupaciones…"
          placeholderTextColor={colors.textSubtle}
          style={styles.input}
          textAlignVertical="top"
          maxLength={8000}
        />
        {ed.dictating ? <Text style={styles.interim}>{ed.interim || 'Escuchando… habla con calma.'}</Text> : null}
        <View style={styles.toolbar}>
          <Pressable
            accessibilityLabel={ed.dictating ? 'Detener dictado' : 'Dictar'}
            onPress={() => (dictationSupported() ? ed.toggleDictation(ws.notify) : ws.notify(dictationUnsupportedMessage))}
            style={hv(({ hovered }) => [styles.mic, ed.dictating && styles.micOn, hovered && !ed.dictating && { backgroundColor: colors.navHover }])}
          >
            <Icon name={ed.dictating ? 'stop' : 'microphone'} size={22} color={ed.dictating ? '#fff' : colors.brand} />
          </Pressable>
          <Text style={styles.count} numberOfLines={1}>{text.length ? `${text.length} / 8000` : ed.dictating ? '' : 'Pulsa el micrófono para dictar'}</Text>
          <Pressable
            onPress={() => void d.process()}
            disabled={!text.trim() || busy || !canUseAi}
            style={hv(({ hovered }) => [styles.primary, hovered && { backgroundColor: colors.brandHover }, (!text.trim() || busy || !canUseAi) && { opacity: 0.5 }])}
          >
            {busy ? <ActivityIndicator color="#fff" size="small" /> : <Icon name="auto-fix" size={18} color="#fff" />}
            <Text style={styles.primaryText}>
              {phase === 'clasificando' ? 'Entendiendo…' : phase === 'ubicando' ? 'Ordenando…' : 'Ordenar mi descarga'}
            </Text>
          </Pressable>
        </View>
      </View>

      {!text && !result && (
        <View style={styles.examples}>
          <Text style={styles.examplesLabel}>Por ejemplo:</Text>
          {EXAMPLES.map((ex) => (
            <Pressable key={ex} onPress={() => appendAndFocus(ex)} style={hv(({ hovered }) => [styles.chip, hovered && { backgroundColor: colors.navHover }])}>
              <Text style={styles.chipText}>{ex}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {error ? (
        <View style={styles.warning}>
          <Icon name="alert-circle-outline" size={18} color={colors.danger} />
          <Text style={styles.warningText}>{error}</Text>
        </View>
      ) : null}

      {result && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Así quedó organizado</Text>
          {result.resumen ? <Text style={styles.summary}>{result.resumen}</Text> : null}
          {grouped.map(([key, items]) => {
            const eco = ecosystemByKey(key);
            return (
              <View key={key} style={styles.group}>
                <View style={styles.groupHeader}>
                  <Icon name={eco?.icon ?? 'notebook-outline'} size={18} color={colors.brand} />
                  <Text style={styles.groupTitle}>{items[0].destination?.notebookName ?? eco?.name ?? key}</Text>
                </View>
                {items.map((r) => (
                  <RoutedRow
                    key={r.id}
                    routed={r}
                    onOpen={(dest) => void ws.openPageAnywhere(dest.sectionId, dest.pageId)}
                    onOpenDay={(day) => void planner.openCalendar(day, 'dia')}
                  />
                ))}
              </View>
            );
          })}
          {result.diary ? (
            <Pressable onPress={() => void ws.openPageAnywhere(result.diary!.sectionId, result.diary!.pageId)}>
              <Text style={styles.link}>Ver el texto completo en Descarga › Diario</Text>
            </Pressable>
          ) : null}
        </View>
      )}

      {pending.length > 0 && (
        <View style={styles.card}>
          <View style={styles.groupHeader}>
            <Icon name="calendar-question" size={18} color={colors.danger} />
            <Text style={styles.sectionTitle}>Por agendar ({pending.length})</Text>
          </View>
          <Text style={styles.summary}>Cuando tengas fecha y hora, agéndalo y aparecerá en el calendario del Planeador.</Text>
          {pending.map((p) => (
            <PendingRow key={p.id} item={p} onDone={d.refreshPending} />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

// ------------------------------------------------------------------ celular

/** Celular: escribir a pantalla completa; el resultado sube en una hoja. */
function DescargaMobile() {
  const ws = useWorkspace();
  const ed = useEditor();
  const planner = usePlanner();
  const d = useDescarga();
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const appendAndFocus = useAppendAndFocus(inputRef);
  const { text, phase, error, result, pending } = d;
  const busy = phase !== 'idle';
  const canUseAi = aiAvailable();
  const grouped = useMemo(() => groupRouted(result?.routed ?? []), [result]);

  const descarga = ws.notebookByEcosystem('descarga');
  const diario = descarga ? ws.sectionsOf(descarga.id).find((s) => s.name.toLowerCase() === 'diario') : undefined;

  const close = () => {
    const inicio = ws.notebookByEcosystem('inicio');
    if (inicio) void ws.openNotebookHome(inicio.id);
  };

  const go = (fn: () => void) => {
    d.setSheetOpen(false);
    fn();
  };

  const sheetVisible = d.sheetOpen && (!!result || pending.length > 0);

  return (
    <View style={m.root}>
      <LinearGradient colors={[accents.violet, '#8A3C9E', accents.magenta]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={m.header}>
        <View style={m.blob} />
        <Image source={require('../../assets/modules/descarga.png')} style={m.sticker} resizeMode="contain" />
        <View style={m.headerRow}>
          <Pressable accessibilityLabel="Cerrar" onPress={close} style={m.roundLight}>
            <Icon name="close" size={20} color="#fff" />
          </Pressable>
          {diario ? (
            <Pressable onPress={() => void ws.selectSection(diario.id)} style={m.pillLight}>
              <Icon name="book-open-page-variant-outline" size={15} color="#fff" />
              <Text style={m.pillLightText}>Diario</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={m.eyebrow}>DESCARGA MENTAL</Text>
        <Text style={m.title}>Vacía tu mente</Text>
      </LinearGradient>

      <View style={m.prompts}>
        {PROMPTS.slice(0, 3).map((p) => (
          <Pressable key={p} onPress={() => appendAndFocus(`${p} `)} style={m.prompt}>
            <Text style={m.promptText}>{p}</Text>
          </Pressable>
        ))}
      </View>

      {!canUseAi ? (
        <View style={styles.warning}>
          <Icon name="cloud-off-outline" size={18} color={colors.danger} />
          <Text style={styles.warningText}>La Descarga inteligente necesita Supabase.</Text>
        </View>
      ) : null}

      <View style={m.writeCard}>
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={d.setText}
          multiline
          editable={!busy}
          placeholder="Escribe o dicta todo lo que tengas en la cabeza: pendientes, deudas, antojos, reuniones…"
          placeholderTextColor={colors.textSubtle}
          style={m.input}
          textAlignVertical="top"
          maxLength={8000}
        />
        {ed.dictating ? <Text style={styles.interim}>{ed.interim || 'Escuchando… habla con calma.'}</Text> : null}
      </View>

      {error ? (
        <View style={styles.warning}>
          <Icon name="alert-circle-outline" size={18} color={colors.danger} />
          <Text style={styles.warningText}>{error}</Text>
        </View>
      ) : null}

      {!sheetVisible && (result || pending.length > 0) ? (
        <Pressable onPress={() => d.setSheetOpen(true)} style={m.pendingPill}>
          <Icon name={result ? 'check-circle-outline' : 'calendar-question'} size={18} color={result ? accents.teal : accents.magenta} />
          <Text style={m.pendingText} numberOfLines={1}>
            {result ? 'Ver cómo quedó organizado' : `Tienes ${pending.length} por agendar`}
          </Text>
          <Icon name="chevron-up" size={18} color={colors.textMuted} />
        </Pressable>
      ) : null}

      <View style={m.footer}>
        <Text style={m.count}>{text.length ? `${text.length} / 8000` : ''}</Text>
        <Pressable
          accessibilityLabel={ed.dictating ? 'Detener dictado' : 'Dictar'}
          onPress={() => (dictationSupported() ? ed.toggleDictation(ws.notify) : ws.notify(dictationUnsupportedMessage))}
        >
          <LinearGradient
            colors={ed.dictating ? [accents.magenta, accents.magenta] : [accents.lila, accents.violet, accents.magenta]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={m.mic}
          >
            <Icon name={ed.dictating ? 'stop' : 'microphone'} size={30} color="#fff" />
          </LinearGradient>
        </Pressable>
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          <Pressable
            onPress={() => void d.process()}
            disabled={!text.trim() || busy || !canUseAi}
            style={[m.order, (!text.trim() || busy || !canUseAi) && { opacity: 0.5 }]}
          >
            {busy ? <ActivityIndicator color="#fff" size="small" /> : <Icon name="auto-fix" size={17} color="#fff" />}
            <Text style={m.orderText}>{phase === 'clasificando' ? 'Entendiendo…' : phase === 'ubicando' ? 'Ordenando…' : 'Ordenar'}</Text>
          </Pressable>
        </View>
      </View>

      <Modal transparent animationType="slide" visible={sheetVisible} onRequestClose={() => d.setSheetOpen(false)}>
        <View style={m.sheetLayer}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => d.setSheetOpen(false)} accessibilityLabel="Cerrar" />
          <View style={m.sheet}>
            <View style={m.grabber} />
            <ScrollView contentContainerStyle={m.sheetContent} keyboardShouldPersistTaps="handled">
              {result ? (
                <>
                  <Text style={m.sheetTitle}>Así quedó organizado</Text>
                  {result.resumen ? <Text style={styles.summary}>{result.resumen}</Text> : null}
                  {grouped.map(([key, items]) => {
                    const eco = ecosystemByKey(key);
                    return (
                      <View key={key} style={m.resultCard}>
                        <View style={styles.groupHeader}>
                          <View style={[m.ecoIcon, { backgroundColor: tint(eco?.accent ?? accents.violet, 0.16) }]}>
                            <Icon name={eco?.icon ?? 'notebook-outline'} size={16} color={eco?.accent ?? accents.violet} />
                          </View>
                          <Text style={m.ecoName}>{items[0].destination?.notebookName ?? eco?.name ?? key}</Text>
                        </View>
                        {items.map((r) => (
                          <RoutedRow
                            key={r.id}
                            routed={r}
                            onOpen={(dest) => go(() => void ws.openPageAnywhere(dest.sectionId, dest.pageId))}
                            onOpenDay={(day) => go(() => void planner.openCalendar(day, 'dia'))}
                          />
                        ))}
                      </View>
                    );
                  })}
                  {result.diary ? (
                    <Pressable onPress={() => go(() => void ws.openPageAnywhere(result.diary!.sectionId, result.diary!.pageId))}>
                      <Text style={styles.link}>Ver el texto completo en Descarga › Diario</Text>
                    </Pressable>
                  ) : null}
                </>
              ) : null}

              {pending.length > 0 ? (
                <View style={[m.resultCard, m.pendingCard]}>
                  <View style={styles.groupHeader}>
                    <View style={m.badge}>
                      <Text style={m.badgeText}>Por agendar</Text>
                    </View>
                    <Text style={styles.summary}>{pending.length}</Text>
                  </View>
                  <Text style={styles.summary}>Ponle fecha y aparecerá en tu calendario.</Text>
                  {pending.map((p) => (
                    <PendingRow key={p.id} item={p} onDone={d.refreshPending} compact />
                  ))}
                </View>
              ) : null}
            </ScrollView>
            <Pressable onPress={() => d.setSheetOpen(false)} style={m.done}>
              <Text style={m.doneText}>Listo</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ------------------------------------------------------------------ filas

function RoutedRow({ routed, onOpen, onOpenDay }: { routed: RoutedItem; onOpen(d: Destination): void; onOpenDay(day: string): void }) {
  const { item, destination, calendar, recipe } = routed;
  const when = calendar ? `Calendario, ${shortWhen(calendar.date, calendar.time)}` : null;
  return (
    <View style={styles.row}>
      <Icon name={KIND_ICON[item.tipo] ?? 'checkbox-blank-outline'} size={18} color={colors.textMuted} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{item.titulo}</Text>
        {destination || calendar ? (
          <Text style={styles.rowMeta}>
            → {destination ? `${destination.notebookName} › ${destination.sectionName}` : when}
            {destination && when ? `  ·  también en el ${when.charAt(0).toLowerCase()}${when.slice(1)}` : ''}
          </Text>
        ) : (
          <Text style={[styles.rowMeta, { color: colors.danger }]}>{routed.error ?? 'No se pudo ubicar'}</Text>
        )}
        {routed.status === 'por_agendar' ? <Text style={[styles.badge, styles.badgeWarn]}>Por agendar ↓</Text> : null}
        {recipe?.state === 'buscando' ? <Text style={styles.badge}>Buscando receta en internet…</Text> : null}
        {recipe?.state === 'lista' ? <Text style={[styles.badge, styles.badgeOk]}>Receta agregada</Text> : null}
        {recipe?.state === 'error' ? <Text style={[styles.badge, styles.badgeWarn]}>{recipe.message ?? 'No se encontró la receta'}</Text> : null}
      </View>
      {calendar ? (
        <Pressable
          accessibilityLabel="Ver en el calendario"
          onPress={() => onOpenDay(calendar.date)}
          style={hv(({ hovered }) => [styles.small, styles.smallIcon, hovered && { backgroundColor: colors.navHover }])}
        >
          <Icon name="calendar-arrow-right" size={18} color={accents.violet} />
          {!destination ? <Text style={styles.smallText}>Ver</Text> : null}
        </Pressable>
      ) : null}
      {destination ? (
        <Pressable onPress={() => onOpen(destination)} style={hv(({ hovered }) => [styles.small, hovered && { backgroundColor: colors.navHover }])}>
          <Text style={styles.smallText}>Ver</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function PendingRow({ item, onDone, compact }: { item: DescargaItem; onDone(): void; compact?: boolean }) {
  const ws = useWorkspace();
  const [fecha, setFecha] = useState('');
  const [hora, setHora] = useState('');
  const [busy, setBusy] = useState(false);
  const eco = ecosystemByKey(item.ecosystem);
  const today = todayISO();
  const quick = [
    { label: 'Hoy', date: today },
    { label: 'Mañana', date: addDays(today, 1) },
  ];

  const schedule = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return ws.notify('Elige la fecha (y la hora si la sabes).');
    setBusy(true);
    try {
      const placed = await scheduleItem(ws, item, fecha, /^\d{2}:\d{2}$/.test(hora) ? hora : null);
      ws.notify(`Agendado en el calendario: ${shortWhen(placed.date, placed.time)}`);
      onDone();
    } catch (e) {
      ws.notify(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const dismiss = async () => {
    await ws.repo.updateDescargaItem(item.id, { status: 'descartado' }).catch((e) => ws.notify(errorMessage(e)));
    onDone();
  };

  return (
    <View style={[styles.row, styles.pendingRow]}>
      <Icon name={eco?.icon ?? 'calendar-question'} size={18} color={colors.textMuted} style={{ marginTop: 6 }} />
      <View style={{ flex: 1, minWidth: 200 }}>
        <Text style={styles.rowTitle}>{item.title}</Text>
        <Text style={styles.rowMeta}>{eco?.name ?? item.ecosystem}</Text>
      </View>
      {compact ? (
        <>
          <View style={m.quick}>
            {quick.map((q) => (
              <Pressable key={q.label} onPress={() => setFecha(q.date)} style={[m.quickChip, fecha === q.date && m.quickChipOn]}>
                <Text style={[m.quickText, fecha === q.date && { color: '#fff' }]}>{q.label}</Text>
              </Pressable>
            ))}
            <DateTimeInput kind="date" value={fecha} onChange={setFecha} grow />
          </View>
          <View style={m.quick}>
            <DateTimeInput kind="time" value={hora} onChange={setHora} grow />
            <Pressable onPress={schedule} disabled={busy} style={[styles.smallPrimary, m.scheduleBtn, busy && { opacity: 0.5 }]}>
              <Text style={styles.smallPrimaryText}>Agendar</Text>
            </Pressable>
            <Pressable accessibilityLabel="Descartar" onPress={dismiss} style={[styles.small, m.scheduleBtn]}>
              <Icon name="close" size={18} color={colors.textMuted} />
            </Pressable>
          </View>
        </>
      ) : (
      <View style={styles.scheduleControls}>
        <DateTimeInput kind="date" value={fecha} onChange={setFecha} />
        <DateTimeInput kind="time" value={hora} onChange={setHora} />
        <Pressable onPress={schedule} disabled={busy} style={hv(({ hovered }) => [styles.smallPrimary, hovered && { backgroundColor: colors.brandHover }, busy && { opacity: 0.5 }])}>
          <Text style={styles.smallPrimaryText}>Agendar</Text>
        </Pressable>
        <Pressable accessibilityLabel="Descartar" onPress={dismiss} style={hv(({ hovered }) => [styles.small, hovered && { backgroundColor: colors.navHover }])}>
          <Icon name="close" size={16} color={colors.textMuted} />
        </Pressable>
      </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingBottom: 48, width: '100%', maxWidth: 920, alignSelf: 'center', gap: 16 },
  promptsBlock: { gap: 8 },
  blockTitle: { fontFamily: headingFont, fontSize: 19, fontWeight: '700', color: colors.text },
  prompts: { flexDirection: 'row', gap: 8 },
  prompt: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: tint(accents.violet, 0.3), backgroundColor: tint(accents.violet, 0.08) },
  promptText: { fontFamily: font, fontSize: 13, fontWeight: '600', color: accents.violet },
  card: {
    backgroundColor: colors.card,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#6E2BB0',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    gap: 8,
  },
  input: {
    fontFamily: font,
    fontSize: 16,
    lineHeight: 25,
    color: colors.text,
    minHeight: 200,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    outlineStyle: 'none',
  } as object,
  interim: { fontFamily: font, fontSize: 14, color: colors.brand, fontStyle: 'italic' },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 6 },
  mic: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: tint(accents.violet, 0.1) },
  micOn: { backgroundColor: accents.magenta },
  count: { fontFamily: monoFont, fontSize: 12, color: colors.textSubtle, flex: 1, minWidth: 0 },
  primary: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: accents.violet, paddingHorizontal: 20, paddingVertical: 13, borderRadius: 999 },
  primaryText: { fontFamily: font, color: '#fff', fontWeight: '700', fontSize: 14 },
  examples: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  examplesLabel: { fontFamily: font, fontSize: 13, color: colors.textMuted },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  chipText: { fontFamily: font, fontSize: 13, color: colors.navText },
  warning: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FBE6EF', borderRadius: 16, padding: 14 },
  warningText: { fontFamily: font, fontSize: 13, color: colors.danger, flex: 1 },
  sectionTitle: { fontFamily: headingFont, fontSize: 19, fontWeight: '700', color: colors.text },
  summary: { fontFamily: font, fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  group: { marginTop: 8, gap: 4 },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  groupTitle: { fontFamily: font, fontSize: 14, fontWeight: '700', color: accents.violet },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 10, paddingLeft: 4, borderBottomWidth: 1, borderBottomColor: '#F3EAF5' },
  pendingRow: { flexWrap: 'wrap', alignItems: 'center' },
  rowTitle: { fontFamily: font, fontSize: 14, color: colors.text, fontWeight: '600' },
  rowMeta: { fontFamily: font, fontSize: 12, color: colors.textSubtle, marginTop: 2 },
  badge: { fontFamily: font, fontSize: 11, fontWeight: '600', color: accents.violet, marginTop: 4 },
  badgeWarn: { color: accents.magenta },
  badgeOk: { color: accents.teal },
  small: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  smallText: { fontFamily: font, fontSize: 13, color: accents.violet, fontWeight: '700' },
  smallIcon: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8 },
  smallPrimary: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: accents.violet },
  smallPrimaryText: { fontFamily: font, fontSize: 13, color: '#fff', fontWeight: '600' },
  scheduleControls: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  link: { fontFamily: font, fontSize: 13, color: accents.violet, marginTop: 8, fontWeight: '700' },
});

const m = StyleSheet.create({
  root: { flex: 1, minHeight: 0, gap: 12 },
  header: { borderRadius: 26, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 18, overflow: 'hidden', minHeight: 132 },
  blob: { position: 'absolute', right: -40, top: -60, width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(207,178,214,0.35)' },
  sticker: { position: 'absolute', right: 12, bottom: 4, width: 104, height: 106 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginLeft: -6, marginBottom: 6, paddingRight: 104 },
  roundLight: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  pillLight: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.22)' },
  pillLightText: { fontFamily: font, fontSize: 13, fontWeight: '700', color: '#fff' },
  eyebrow: { fontFamily: font, fontSize: 11, fontWeight: '700', letterSpacing: 1.2, color: '#fff' },
  title: { fontFamily: headingFont, fontSize: 26, fontWeight: '700', color: '#fff' },
  prompts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  prompt: { height: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: '#D9C8EC', backgroundColor: '#EFE6F8' },
  promptText: { fontFamily: font, fontSize: 13, fontWeight: '600', color: accents.violet },
  writeCard: {
    flex: 1,
    minHeight: 160,
    borderRadius: 24,
    backgroundColor: colors.page,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 8,
    shadowColor: accents.violet,
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
  },
  input: { flex: 1, fontFamily: font, fontSize: 18, lineHeight: 28, color: colors.text, outlineStyle: 'none' } as object,
  pendingPill: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 16, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  pendingText: { flex: 1, fontFamily: font, fontSize: 14, fontWeight: '600', color: colors.text },
  footer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingBottom: 8 },
  count: { flex: 1, fontFamily: monoFont, fontSize: 12, color: colors.textMuted },
  mic: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: accents.violet,
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  order: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 48, paddingHorizontal: 18, borderRadius: 999, backgroundColor: accents.violet },
  orderText: { fontFamily: font, fontSize: 15, fontWeight: '700', color: '#fff' },
  sheetLayer: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(50,39,72,0.45)' },
  sheet: { maxHeight: '90%', backgroundColor: colors.background, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, marginBottom: 10 },
  sheetContent: { gap: 12, paddingBottom: 12 },
  sheetTitle: { fontFamily: headingFont, fontSize: 25, fontWeight: '700', color: colors.text },
  resultCard: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 4 },
  pendingCard: { borderColor: accents.magenta, borderWidth: 1.5 },
  ecoIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  ecoName: { fontFamily: font, fontSize: 14, fontWeight: '700', color: colors.text },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: accents.magenta },
  badgeText: { fontFamily: font, fontSize: 11, fontWeight: '700', color: '#fff' },
  quick: { flexDirection: 'row', alignItems: 'center', gap: 6, width: '100%', paddingLeft: 28 },
  scheduleBtn: { height: 40, justifyContent: 'center' },
  quickChip: { height: 36, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.page },
  quickChipOn: { backgroundColor: accents.violet, borderColor: accents.violet },
  quickText: { fontFamily: font, fontSize: 13, fontWeight: '600', color: colors.text },
  done: { height: 54, borderRadius: 999, backgroundColor: accents.violet, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  doneText: { fontFamily: font, fontSize: 16, fontWeight: '700', color: '#fff' },
});
