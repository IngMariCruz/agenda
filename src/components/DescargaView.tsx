import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { aiAvailable, classifyDump, findRecipe } from '../data/ai';
import type { DescargaItem } from '../data/types';
import { dictationSupported, dictationUnsupportedMessage } from '../editor/dictation';
import { errorMessage } from '../lib/util';
import { fillRecipe, markRecipeFailed, routeDump, scheduleItem, shortWhen, type Destination, type RoutedItem } from '../state/descargaRouter';
import { useEditor } from '../state/Editor';
import { ECOSYSTEMS, ecosystemByKey } from '../state/ecosystems';
import { usePlanner } from '../state/Planner';
import { useWorkspace } from '../state/Workspace';
import { accents, colors, font, headingFont, monoFont, tint } from '../theme';
import { DateTimeInput } from './DateTimeInput';
import { hv } from './hover';
import { Icon, type IconName } from './Icon';

const DRAFT_KEY = 'agenda:descarga:borrador';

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

type Phase = 'idle' | 'clasificando' | 'ubicando';

const joinText = (prev: string, add: string) => (prev && !/\s$/.test(prev) ? `${prev} ${add}` : prev + add);

export function DescargaView() {
  const ws = useWorkspace();
  const ed = useEditor();
  const planner = usePlanner();
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ routed: RoutedItem[]; resumen: string; diary: Destination | null } | null>(null);
  const [pending, setPending] = useState<DescargaItem[]>([]);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  /** Agrega texto al final y deja el cursor listo para seguir escribiendo. */
  const appendAndFocus = (add: string) => {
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

  // Borrador: no se pierde al cambiar de bloc.
  useEffect(() => {
    AsyncStorage.getItem(DRAFT_KEY)
      .then((v) => v && setText((t) => t || v))
      .catch(() => {});
  }, []);
  useEffect(() => {
    const t = setTimeout(() => AsyncStorage.setItem(DRAFT_KEY, text).catch(() => {}), 400);
    return () => clearTimeout(t);
  }, [text]);

  // El dictado (botón de esta vista o de la cinta) escribe en el cuadro de la Descarga.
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
    [registerCanvas, notify],
  );

  const refreshPending = useCallback(() => {
    ws.repo
      .listPendingDescarga()
      .then(setPending)
      .catch(() => {});
  }, [ws.repo]);
  useEffect(refreshPending, [refreshPending]);

  /** Ecosistemas que existen en la cuenta, con los separadores que ya tiene cada bloc. */
  const ecosystemsForAi = useMemo(
    () =>
      ECOSYSTEMS.filter((e) => e.key !== 'inicio').flatMap((e) => {
        const nb = ws.notebookByEcosystem(e.key);
        if (!nb) return [];
        const own = ws.sections.filter((s) => s.notebook_id === nb.id).map((s) => s.name);
        return [{ ...e, name: nb.name, separators: Array.from(new Set([...e.separators, ...own])).slice(0, 40) }];
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ws.notebooks, ws.sections],
  );

  const updateRouted = (id: string, patch: Partial<RoutedItem>) =>
    setResult((r) => (r ? { ...r, routed: r.routed.map((x) => (x.id === id ? { ...x, ...patch } : x)) } : r));

  const process = async () => {
    const input = text.trim();
    if (!input || phase !== 'idle') return;
    if (ed.dictating) ed.toggleDictation(ws.notify);
    setError(null);
    setPhase('clasificando');
    try {
      const c = await classifyDump(input, ecosystemsForAi);
      if (!c.items.length) {
        setError('No encontré pendientes ni ideas para ordenar. Cuéntame un poco más.');
        return;
      }
      setPhase('ubicando');
      const { routed, diary } = await routeDump(ws, input, c.items, c.resumen);
      setResult({ routed, resumen: c.resumen, diary });
      setText('');
      refreshPending();

      // Las recetas se buscan en internet en paralelo y se escriben al llegar.
      for (const r of routed.filter((x) => x.recipe && x.item.receta)) {
        findRecipe(r.item.receta!)
          .then(async (recipe) => {
            await fillRecipe(ws, r, recipe);
            updateRouted(r.id, { recipe: { ...r.recipe!, state: 'lista' } });
          })
          .catch(async (e) => {
            const message = errorMessage(e);
            await markRecipeFailed(ws, r, message).catch(() => {});
            updateRouted(r.id, { recipe: { ...r.recipe!, state: 'error', message } });
          });
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPhase('idle');
    }
  };

  const grouped = useMemo(() => {
    const map = new Map<string, RoutedItem[]>();
    for (const r of result?.routed ?? []) {
      const key = r.ecosystem?.key ?? r.item.ecosistema;
      map.set(key, [...(map.get(key) ?? []), r]);
    }
    return [...map.entries()];
  }, [result]);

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
          onChangeText={setText}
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
            onPress={process}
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
                    onOpen={(d) => void ws.openPageAnywhere(d.sectionId, d.pageId)}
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
            <PendingRow key={p.id} item={p} onDone={refreshPending} />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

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

function PendingRow({ item, onDone }: { item: DescargaItem; onDone(): void }) {
  const ws = useWorkspace();
  const [fecha, setFecha] = useState('');
  const [hora, setHora] = useState('');
  const [busy, setBusy] = useState(false);
  const eco = ecosystemByKey(item.ecosystem);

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
