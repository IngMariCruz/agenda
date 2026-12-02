import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { CalendarEvent, DescargaItem, PageMeta } from '../data/types';
import { addDays, shortDate, timeRange, todayISO } from '../lib/dates';
import { formatShortDate } from '../lib/util';
import { eventColor } from './calendar/shared';
import { ECOSYSTEMS, ecosystemByKey } from '../state/ecosystems';
import { usePlanner } from '../state/Planner';
import { useWorkspace } from '../state/Workspace';
import { accents, cardShadow, colors, font, headingFont, monoFont, tint } from '../theme';
import { hv } from './hover';
import { Icon, type IconName } from './Icon';

const PROPOSITO: { name: string; icon: IconName; hint: string }[] = [
  { name: 'Hoy me propongo', icon: 'target', hint: 'Tres prioridades para hoy' },
  { name: 'Mi día', icon: 'checkbox-marked-circle-outline', hint: 'Tareas y notas del día' },
  { name: 'Mi semana', icon: 'calendar-week', hint: 'Enfoque y ánimo de la semana' },
];

/** Resumen de Inicio: tu día, accesos rápidos, lo que falta agendar y lo último que escribiste. */
export function InicioView() {
  const ws = useWorkspace();
  const planner = usePlanner();
  const { width } = useWindowDimensions();
  const twoCols = width >= 1100;
  const [recent, setRecent] = useState<PageMeta[]>([]);
  const [pending, setPending] = useState<DescargaItem[]>([]);
  const [upcoming, setUpcoming] = useState<CalendarEvent[]>([]);
  const todayIso = todayISO();

  useEffect(() => {
    let alive = true;
    const start = todayISO();
    ws.flush()
      .then(() => Promise.all([ws.repo.listRecentPages(6), ws.repo.listPendingDescarga(), ws.repo.listEvents(start, addDays(start, 6))]))
      .then(([r, p, ev]) => {
        if (!alive) return;
        setRecent(r);
        setPending(p);
        setUpcoming(ev);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.repo]);

  const inicio = ws.notebookByEcosystem('inicio');
  const descarga = ws.notebookByEcosystem('descarga');
  const today = new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });

  const openSection = (name: string) => {
    const s = inicio && ws.sectionsOf(inicio.id).find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (s) void ws.selectSection(s.id);
    else if (inicio) void ws.createSection(inicio.id);
  };

  const where = (sectionId: string) => {
    const s = ws.sections.find((x) => x.id === sectionId);
    const nb = s && ws.notebooks.find((n) => n.id === s.notebook_id);
    return { label: s ? `${nb?.name ?? ''} › ${s.name}` : '', accent: ecosystemByKey(nb?.ecosystem)?.accent ?? accents.violet, icon: ecosystemByKey(nb?.ecosystem)?.icon ?? 'notebook-outline' };
  };

  const cards = [
    // Tu día
    <View key="dia" style={styles.card}>
      <Text style={styles.eyebrow}>{today}</Text>
      <Text style={styles.cardTitle}>Tu día</Text>
      <View style={{ gap: 8, marginTop: 6 }}>
        {PROPOSITO.map((p) => (
          <Pressable key={p.name} onPress={() => openSection(p.name)} style={hv(({ hovered }) => [styles.row, hovered && { backgroundColor: colors.hover }])}>
            <View style={[styles.rowIcon, { backgroundColor: tint(accents.violet, 0.12) }]}>
              <Icon name={p.icon} size={18} color={accents.violet} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{p.name}</Text>
              <Text style={styles.rowMeta}>{p.hint}</Text>
            </View>
            <Icon name="chevron-right" size={18} color={colors.textSubtle} />
          </Pressable>
        ))}
      </View>
    </View>,

    // Descarga
    <LinearGradient key="descarga" colors={[accents.lila, accents.violet, accents.magenta]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.card, styles.cta]}>
      <Text style={[styles.eyebrow, { color: 'rgba(255,255,255,0.8)' }]}>DESCARGA MENTAL</Text>
      <Text style={[styles.cardTitle, { color: '#fff' }]}>¿Algo dando vueltas en tu cabeza?</Text>
      <Text style={styles.ctaText}>Escríbelo o díctalo sin orden. La app lo lleva a Finanzas, Recetas, el Planeador o donde corresponda.</Text>
      <Pressable
        disabled={!descarga}
        onPress={() => descarga && void ws.selectNotebook(descarga.id)}
        style={hv(({ hovered }) => [styles.ctaBtn, hovered && { backgroundColor: '#fff' }])}
      >
        <Icon name="brain" size={18} color={accents.violet} />
        <Text style={styles.ctaBtnText}>Vaciar mi mente</Text>
      </Pressable>
    </LinearGradient>,

    // Agenda: hoy y los próximos días
    <View key="agenda" style={styles.card}>
      <View style={styles.cardHead}>
        <Text style={[styles.cardTitle, { flex: 1 }]}>Tu agenda</Text>
        <Pressable onPress={() => void planner.openCalendar(todayIso)} style={hv(({ hovered }) => [styles.linkBtn, hovered && { backgroundColor: colors.hover }])}>
          <Icon name="calendar-month-outline" size={16} color={accents.violet} />
          <Text style={styles.linkText}>Calendario</Text>
        </Pressable>
      </View>
      {upcoming.length === 0 ? (
        <Text style={styles.empty}>Nada planeado para los próximos 7 días. Lo que tenga fecha en tu Descarga aparecerá aquí.</Text>
      ) : (
        upcoming.slice(0, 6).map((e) => {
          const color = eventColor(e);
          const day = e.date === todayIso ? 'Hoy' : e.date === addDays(todayIso, 1) ? 'Mañana' : shortDate(e.date);
          return (
            <Pressable key={e.id} onPress={() => void planner.openCalendar(e.date, 'dia')} style={hv(({ hovered }) => [styles.row, hovered && { backgroundColor: colors.hover }])}>
              <View style={[styles.eventBar, { backgroundColor: color }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>{e.title}</Text>
                <Text style={styles.rowMeta} numberOfLines={1}>{day} · {timeRange(e.start_time, e.end_time)}</Text>
              </View>
            </Pressable>
          );
        })
      )}
      {upcoming.length > 6 ? <Text style={styles.rowMeta}>y {upcoming.length - 6} más esta semana</Text> : null}
    </View>,

    // Por agendar
    <View key="agendar" style={styles.card}>
      <View style={styles.cardHead}>
        <Text style={styles.cardTitle}>Por agendar</Text>
        <Text style={styles.badge}>{pending.length}</Text>
      </View>
      {pending.length === 0 ? (
        <Text style={styles.empty}>Nada pendiente de fecha. Lo que la Descarga deje sin agendar aparecerá aquí.</Text>
      ) : (
        pending.slice(0, 5).map((p) => {
          const eco = ecosystemByKey(p.ecosystem);
          return (
            <Pressable key={p.id} onPress={() => descarga && void ws.selectNotebook(descarga.id)} style={hv(({ hovered }) => [styles.row, hovered && { backgroundColor: colors.hover }])}>
              <View style={[styles.rowIcon, { backgroundColor: tint(eco?.accent ?? accents.magenta, 0.14) }]}>
                <Icon name={eco?.icon ?? 'calendar-question'} size={18} color={eco?.accent ?? accents.magenta} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>{p.title}</Text>
                <Text style={styles.rowMeta}>{eco?.name ?? p.ecosystem} · ponle fecha en Descarga</Text>
              </View>
            </Pressable>
          );
        })
      )}
    </View>,

    // Accesos rápidos
    <View key="accesos" style={styles.card}>
      <Text style={styles.cardTitle}>Accesos rápidos</Text>
      <View style={styles.tiles}>
        {ECOSYSTEMS.filter((e) => e.key !== 'inicio')
          .sort((a, b) => Number(b.key === 'descarga') - Number(a.key === 'descarga'))
          .map((e) => {
          const nb = ws.notebookByEcosystem(e.key);
          if (!nb) return null;
          return (
            <Pressable key={e.key} onPress={() => void ws.selectNotebook(nb.id)} style={hv(({ hovered }) => [styles.tile, hovered && { backgroundColor: colors.hover }])}>
              <View style={[styles.tileIcon, { backgroundColor: tint(e.accent, 0.14) }]}>
                <Icon name={e.icon} size={20} color={e.accent} />
              </View>
              <Text style={styles.tileText} numberOfLines={1}>{nb.name}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>,

    // Recientes
    <View key="recientes" style={styles.card}>
      <Text style={styles.cardTitle}>Lo último que escribiste</Text>
      {recent.length === 0 ? (
        <Text style={styles.empty}>Aún no hay páginas. Abre un ecosistema y empieza a escribir.</Text>
      ) : (
        recent.map((p) => {
          const w = where(p.section_id);
          return (
            <Pressable key={p.id} onPress={() => void ws.openPageAnywhere(p.section_id, p.id)} style={hv(({ hovered }) => [styles.row, hovered && { backgroundColor: colors.hover }])}>
              <View style={[styles.rowIcon, { backgroundColor: tint(w.accent, 0.14) }]}>
                <Icon name={w.icon} size={18} color={w.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>{p.title || 'Sin título'}</Text>
                <Text style={styles.rowMeta} numberOfLines={1}>{w.label}</Text>
              </View>
              <Text style={styles.date}>{formatShortDate(p.updated_at)}</Text>
            </Pressable>
          );
        })
      )}
    </View>,
  ];

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content}>
      {cards[1]}
      {twoCols ? (
        <View style={styles.cols}>
          <View style={styles.col}>{[cards[0], cards[2], cards[3]]}</View>
          <View style={styles.col}>{[cards[4], cards[5]]}</View>
        </View>
      ) : (
        [cards[0], cards[2], cards[3], cards[4], cards[5]]
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 32, gap: 16 },
  cols: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  col: { flex: 1, gap: 16 },
  card: { backgroundColor: colors.card, borderRadius: 24, borderWidth: 1, borderColor: colors.border, padding: 20, gap: 4, ...cardShadow },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eyebrow: { fontFamily: font, fontSize: 11, fontWeight: '600', letterSpacing: 1.2, color: colors.textSubtle, textTransform: 'uppercase' },
  cardTitle: { fontFamily: headingFont, fontSize: 20, fontWeight: '700', color: colors.text },
  badge: { fontFamily: monoFont, fontSize: 12, color: '#fff', backgroundColor: accents.magenta, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  empty: { fontFamily: font, fontSize: 13, color: colors.textMuted, lineHeight: 19, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 8, borderRadius: 16 },
  rowIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: font, fontSize: 14, fontWeight: '600', color: colors.text },
  rowMeta: { fontFamily: font, fontSize: 12, color: colors.textSubtle, marginTop: 1 },
  date: { fontFamily: monoFont, fontSize: 11, color: colors.textSubtle },
  eventBar: { width: 4, alignSelf: 'stretch', borderRadius: 2, marginLeft: 4 },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  linkText: { fontFamily: font, fontSize: 13, fontWeight: '700', color: accents.violet },
  cta: { borderWidth: 0, gap: 8 },
  ctaText: { fontFamily: font, fontSize: 14, color: 'rgba(255,255,255,0.9)', lineHeight: 20 },
  ctaBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.92)', paddingHorizontal: 18, paddingVertical: 11, borderRadius: 999, marginTop: 6 },
  ctaBtnText: { fontFamily: font, fontSize: 14, fontWeight: '700', color: accents.violet },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  tile: { width: 96, alignItems: 'center', gap: 6, paddingVertical: 10, borderRadius: 16 },
  tileIcon: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tileText: { fontFamily: font, fontSize: 12, fontWeight: '600', color: colors.text },
});
