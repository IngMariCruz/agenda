import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { aiAvailable } from '../../data/ai';
import type { CalendarEvent } from '../../data/types';
import { dictationSupported, dictationUnsupportedMessage } from '../../editor/dictation';
import { dayTitle, formatTime, minutesOf, nowMinutes, todayISO } from '../../lib/dates';
import { useAuth } from '../../state/Auth';
import { useDescarga } from '../../state/Descarga';
import { useEditor } from '../../state/Editor';
import { usePlanner } from '../../state/Planner';
import { useWorkspace } from '../../state/Workspace';
import { accents, cardShadow, colors, font, headingFont, monoFont } from '../../theme';
import { eventColor } from '../calendar/shared';
import { useDescargaDictation } from '../DescargaView';
import { Icon } from '../Icon';
import { useAccountMenu } from '../TopBar';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Buenos días';
  if (h < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

/** Hoy (celular): vaciar la mente ahí mismo, el día con la hora actual y lo que falta agendar. */
export function HoyView() {
  const ws = useWorkspace();
  const ed = useEditor();
  const auth = useAuth();
  const planner = usePlanner();
  const d = useDescarga();
  const accountMenu = useAccountMenu();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const today = todayISO();
  useDescargaDictation();

  const { repo } = ws;
  useEffect(() => {
    let alive = true;
    repo
      .listEvents(today, today)
      .then((list) => alive && setEvents(list))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [repo, today]);

  const openDescarga = (sheet?: boolean) => {
    const nb = ws.notebookByEcosystem('descarga');
    if (sheet) d.setSheetOpen(true);
    if (nb) void ws.openNotebookHome(nb.id);
  };

  const order = () => {
    void d.process();
    openDescarga();
  };

  const busy = d.phase !== 'idle';
  const canOrder = !!d.text.trim() && !busy && aiAvailable();
  const now = nowMinutes();
  const allDay = events.filter((e) => !e.start_time);
  const timed = events.filter((e) => e.start_time);
  const nowIndex = timed.findIndex((e) => minutesOf(e.start_time!) > now);
  const nowAt = nowIndex < 0 ? timed.length : nowIndex;
  const nowLabel = `${String(Math.floor(now / 60)).padStart(2, '0')}:${String(now % 60).padStart(2, '0')}`;

  const eventRow = (e: CalendarEvent, past: boolean) => (
    <Pressable key={e.id} onPress={() => void planner.openCalendar(today, 'dia')} style={styles.eventRow}>
      <Text style={[styles.eventTime, past && styles.past]}>{e.start_time ? formatTime(e.start_time) : 'Todo el día'}</Text>
      <View style={[styles.dot, { backgroundColor: eventColor(e) }, past && { opacity: 0.45 }]} />
      <Text style={[styles.eventTitle, past && styles.past]} numberOfLines={1}>{e.title}</Text>
    </Pressable>
  );

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <LinearGradient colors={[accents.violet, accents.magenta]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.logo}>
          <Icon name="notebook-heart-outline" size={20} color="#fff" />
        </LinearGradient>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.greeting} numberOfLines={1}>
            {greeting()} · {dayTitle(today).split(',')[0]}
          </Text>
          <Text style={styles.date} numberOfLines={1}>{dayTitle(today).split(', ')[1] ?? dayTitle(today)}</Text>
        </View>
        <Pressable
          accessibilityLabel="Tu cuenta"
          onPress={(e) => {
            const n = e.nativeEvent as unknown as { pageX: number; pageY: number };
            accountMenu({ x: n.pageX - 220, y: n.pageY + 24 });
          }}
        >
          <LinearGradient colors={[accents.lila, accents.magenta]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.avatar}>
            <Text style={styles.avatarText}>{(auth.email ?? 'T').charAt(0).toUpperCase()}</Text>
          </LinearGradient>
        </Pressable>
      </View>

      <LinearGradient colors={[accents.violet, '#8A3C9E', accents.magenta]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.dump}>
        <View style={styles.blob} />
        <Image source={require('../../../assets/modules/descarga.png')} style={styles.sticker} resizeMode="contain" />
        <View style={{ paddingRight: 84, gap: 2 }}>
          <Text style={styles.eyebrow}>DESCARGA MENTAL</Text>
          <Text style={styles.dumpTitle}>¿Qué tienes en la cabeza?</Text>
        </View>
        <TextInput
          value={d.text}
          onChangeText={d.setText}
          multiline
          editable={!busy}
          placeholder="Pendientes, deudas, antojos, reuniones…"
          placeholderTextColor={colors.textSubtle}
          accessibilityLabel="Escribe lo que tengas en la cabeza"
          style={styles.dumpInput}
          textAlignVertical="top"
          maxLength={8000}
        />
        {ed.dictating ? <Text style={styles.interim} numberOfLines={2}>{ed.interim || 'Escuchando…'}</Text> : null}
        <View style={styles.dumpActions}>
          <Pressable
            accessibilityLabel={ed.dictating ? 'Detener dictado' : 'Dictar'}
            onPress={() => (dictationSupported() ? ed.toggleDictation(ws.notify) : ws.notify(dictationUnsupportedMessage))}
            style={[styles.dumpMic, ed.dictating && { backgroundColor: accents.magenta }]}
          >
            <Icon name={ed.dictating ? 'stop' : 'microphone'} size={22} color="#fff" />
          </Pressable>
          <Pressable onPress={order} disabled={!canOrder} style={[styles.dumpOrder, !canOrder && { opacity: 0.6 }]}>
            <Icon name="auto-fix" size={17} color={accents.violet} />
            <Text style={styles.dumpOrderText}>{busy ? 'Ordenando…' : 'Ordenar'}</Text>
          </Pressable>
        </View>
      </LinearGradient>

      <View style={styles.card}>
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>Tu día</Text>
          <Pressable onPress={() => void planner.openCalendar(today, 'dia')} style={styles.link}>
            <Text style={styles.linkText}>Calendario</Text>
            <Icon name="chevron-right" size={18} color={accents.violet} />
          </Pressable>
        </View>
        {events.length === 0 ? (
          <Text style={styles.empty}>Nada planeado para hoy. Lo que tenga fecha en tu Descarga aparecerá aquí.</Text>
        ) : (
          <>
            {allDay.map((e) => eventRow(e, false))}
            {timed.slice(0, nowAt).map((e) => eventRow(e, true))}
            <View accessibilityLabel={`Ahora, ${nowLabel}`} style={styles.nowRow}>
              <Text style={styles.nowText}>{nowLabel}</Text>
              <View style={styles.nowLine} />
            </View>
            {timed.slice(nowAt).map((e) => eventRow(e, false))}
          </>
        )}
      </View>

      {d.pending.length > 0 ? (
        <View style={[styles.card, styles.pendingCard]}>
          <View style={styles.pendingIcon}>
            <Icon name="calendar-question" size={22} color={accents.magenta} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.pendingTitle}>
              {d.pending.length} {d.pending.length === 1 ? 'cosa' : 'cosas'} sin fecha
            </Text>
            <Text style={styles.pendingMeta} numberOfLines={1}>
              {d.pending.slice(0, 2).map((p) => p.title).join(', ')}
            </Text>
          </View>
          <Pressable onPress={() => openDescarga(true)} style={styles.pendingBtn}>
            <Text style={styles.pendingBtnText}>Agendar</Text>
          </Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 14, paddingBottom: 24 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 6 },
  logo: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  greeting: { fontFamily: font, fontSize: 13, fontWeight: '500', color: colors.textMuted },
  date: { fontFamily: headingFont, fontSize: 23, fontWeight: '700', color: colors.text },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: headingFont, fontSize: 16, fontWeight: '700', color: '#fff' },
  dump: { borderRadius: 24, padding: 16, paddingTop: 18, gap: 12, overflow: 'hidden', ...cardShadow },
  blob: { position: 'absolute', right: -40, top: -50, width: 170, height: 170, borderRadius: 85, backgroundColor: 'rgba(207,178,214,0.35)' },
  sticker: { position: 'absolute', right: 8, top: 6, width: 76, height: 78 },
  eyebrow: { fontFamily: font, fontSize: 11, fontWeight: '700', letterSpacing: 1.2, color: '#fff' },
  dumpTitle: { fontFamily: headingFont, fontSize: 22, lineHeight: 27, fontWeight: '700', color: '#fff' },
  dumpInput: {
    minHeight: 84,
    maxHeight: 180,
    borderRadius: 18,
    backgroundColor: 'rgba(255,253,255,0.96)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: font,
    fontSize: 16,
    lineHeight: 23,
    color: colors.text,
    outlineStyle: 'none',
  } as object,
  interim: { fontFamily: font, fontSize: 13, fontStyle: 'italic', color: '#fff' },
  dumpActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dumpMic: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  dumpOrder: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, paddingHorizontal: 20, borderRadius: 999, backgroundColor: '#fff' },
  dumpOrderText: { fontFamily: font, fontSize: 15, fontWeight: '700', color: accents.violet },
  card: { backgroundColor: colors.card, borderRadius: 24, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 16, paddingVertical: 12, ...cardShadow },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitle: { fontFamily: headingFont, fontSize: 20, fontWeight: '700', color: colors.text },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 44 },
  linkText: { fontFamily: font, fontSize: 14, fontWeight: '700', color: accents.violet },
  empty: { fontFamily: font, fontSize: 14, lineHeight: 20, color: colors.textMuted, paddingBottom: 6 },
  eventRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  eventTime: { width: 92, fontFamily: monoFont, fontSize: 12, color: colors.textMuted },
  dot: { width: 8, height: 8, borderRadius: 4 },
  eventTitle: { flex: 1, fontFamily: font, fontSize: 15, fontWeight: '600', color: colors.text },
  past: { color: colors.textMuted, fontWeight: '500' },
  nowRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 2 },
  nowText: { fontFamily: monoFont, fontSize: 11, color: colors.danger },
  nowLine: { flex: 1, height: 2, borderRadius: 1, backgroundColor: colors.danger },
  pendingCard: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  pendingIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#F6DFEA', alignItems: 'center', justifyContent: 'center' },
  pendingTitle: { fontFamily: font, fontSize: 15, fontWeight: '700', color: colors.text },
  pendingMeta: { fontFamily: font, fontSize: 13, color: colors.textMuted, marginTop: 1 },
  pendingBtn: { height: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: colors.brandLight, justifyContent: 'center' },
  pendingBtnText: { fontFamily: font, fontSize: 14, fontWeight: '700', color: accents.violet },
});
