import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { CalendarEvent } from '../../data/types';
import {
  addDays,
  addMonths,
  dayTitle,
  longDate,
  monthGridDays,
  monthTitle,
  sameMonth,
  todayISO,
  weekDays,
  weekTitle,
} from '../../lib/dates';
import { errorMessage } from '../../lib/util';
import { usePlanner, type CalendarMode } from '../../state/Planner';
import { useWorkspace } from '../../state/Workspace';
import { accents, colors, font, headingFont, tint } from '../../theme';
import { hv } from '../hover';
import { Icon, type IconName } from '../Icon';
import { DayPanel } from './DayPanel';
import { CompanionCard, DayList, MonthBars, PlannerBar, WeekList, WeekStrip } from './MobileParts';
import { EventDialog, type EventDialogTarget } from './EventDialog';
import { MonthGrid } from './MonthGrid';
import { TimeGrid } from './TimeGrid';

const MODES: { key: CalendarMode; label: string }[] = [
  { key: 'dia', label: 'Día' },
  { key: 'semana', label: 'Semana' },
  { key: 'mes', label: 'Mes' },
];

/** Separador del Planeador que acompaña cada vista. */
const COMPANION: Record<CalendarMode, { label: string; icon: IconName; section: string }> = {
  dia: { label: 'Notas del día', icon: 'notebook-edit-outline', section: 'Agenda' },
  semana: { label: 'Enfoque de la semana', icon: 'bullseye-arrow', section: 'Enfoque de la semana' },
  mes: { label: 'Intención del mes', icon: 'target', section: 'Intención del mes' },
};

function rangeOf(mode: CalendarMode, date: string): [string, string] {
  if (mode === 'mes') {
    const days = monthGridDays(date);
    return [days[0], days[days.length - 1]];
  }
  if (mode === 'semana') {
    const days = weekDays(date);
    return [days[0], days[6]];
  }
  return [date, date];
}

/** Calendario del Planeador: la vista general del mes, la semana o el día. */
export function CalendarView() {
  const ws = useWorkspace();
  const planner = usePlanner();
  const { width } = useWindowDimensions();
  const compact = width < 900;
  const { mode, date, setMode, setDate } = planner;
  // En el celular, el día carga su semana para marcar la franja superior.
  const [from, to] = rangeOf(compact && mode === 'dia' ? 'semana' : mode, date);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [version, setVersion] = useState(0);
  const [dialog, setDialog] = useState<EventDialogTarget | null>(null);

  const { repo, notify } = ws;
  useEffect(() => {
    let alive = true;
    repo
      .listEvents(from, to)
      .then((list) => alive && setEvents(list))
      .catch((e) => notify(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [repo, notify, from, to, version]);

  const reload = () => setVersion((v) => v + 1);
  const step = (dir: -1 | 1) => setDate(mode === 'mes' ? addMonths(date, dir) : addDays(date, dir * (mode === 'semana' ? 7 : 1)));
  const openDay = (d: string) => {
    setDate(d);
    setMode('dia');
  };

  const title = mode === 'mes' ? monthTitle(date) : mode === 'semana' ? weekTitle(date) : dayTitle(date);
  const count = useMemo(
    () => events.filter((e) => e.date >= from && e.date <= to && (mode !== 'mes' || sameMonth(e.date, date))).length,
    [events, from, to, mode, date],
  );
  const countLabel =
    count === 0
      ? mode === 'dia'
        ? 'Nada planeado para este día'
        : mode === 'semana'
          ? 'Nada planeado esta semana'
          : 'Nada planeado este mes'
      : `${count} ${count === 1 ? 'evento' : 'eventos'} ${mode === 'dia' ? 'este día' : mode === 'semana' ? 'esta semana' : 'este mes'}`;

  /** Abre el separador que acompaña la vista; las notas del día son una página por fecha. */
  const openCompanion = async () => {
    const nb = ws.notebookByEcosystem('planeador');
    if (!nb) return;
    try {
      const section = await ws.ensureSection(nb.id, COMPANION[mode].section);
      if (mode === 'dia') {
        const page = await ws.ensurePage(section.id, longDate(date), { position: Number(date.replace(/-/g, '')) });
        await ws.openPageAnywhere(section.id, page.id);
      } else {
        await ws.selectSection(section.id);
      }
    } catch (e) {
      notify(errorMessage(e));
    }
  };

  const isCurrent =
    mode === 'mes' ? sameMonth(date, todayISO()) : mode === 'semana' ? weekDays(date).includes(todayISO()) : date === todayISO();
  // Un evento nuevo cae hoy si hoy está a la vista; si no, en el día de referencia.
  const newEvent = () => setDialog({ event: null, date: isCurrent && mode !== 'dia' ? todayISO() : date, start: '09:00' });

  const navButtons = (
    <View style={styles.navGroup}>
      <Pressable accessibilityLabel="Anterior" onPress={() => step(-1)} style={hv(({ hovered }) => [styles.round, hovered && styles.roundHover])}>
        <Icon name="chevron-left" size={22} color={colors.text} />
      </Pressable>
      <Pressable accessibilityLabel="Siguiente" onPress={() => step(1)} style={hv(({ hovered }) => [styles.round, hovered && styles.roundHover])}>
        <Icon name="chevron-right" size={22} color={colors.text} />
      </Pressable>
    </View>
  );

  const todayButton = (
    <Pressable
      onPress={() => setDate(todayISO())}
      disabled={isCurrent}
      style={hv(({ hovered }) => [styles.pill, hovered && !isCurrent && styles.pillHover, isCurrent && { opacity: 0.55 }])}
    >
      <Text style={styles.pillText}>Hoy</Text>
    </Pressable>
  );

  const modeSwitch = (
    <View style={styles.segment} accessibilityRole="tablist">
      {MODES.map((m) => {
        const on = m.key === mode;
        return (
          <Pressable
            key={m.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => setMode(m.key)}
            style={hv(({ hovered }) => [styles.segmentItem, compact && styles.segmentItemCompact, on && styles.segmentOn, hovered && !on && styles.segmentHover])}
          >
            <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{m.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  const addButton = (
    <Pressable
      accessibilityLabel="Nuevo evento"
      onPress={newEvent}
      style={hv(({ hovered }) => [styles.add, compact && styles.addCompact, hovered && { backgroundColor: colors.brandHover }])}
    >
      <Icon name="plus" size={20} color="#fff" />
      {!compact ? <Text style={styles.addText}>Evento</Text> : null}
    </Pressable>
  );

  const companion = COMPANION[mode];
  const edit = (e: CalendarEvent) => setDialog({ event: e, date: e.date, start: e.start_time });

  // Celular (propuesta B): franja de la semana en el día, semana como planeador y mes con barras.
  if (compact) {
    return (
      <View style={styles.root}>
        {mode === 'dia' ? <PlannerBar /> : null}
        <View style={styles.mTitleRow}>
          <Text style={styles.mTitle} numberOfLines={1}>{mode === 'semana' ? weekTitle(date) : monthTitle(date)}</Text>
          {navButtons}
        </View>
        <View style={styles.toolbarRow}>
          <View style={[styles.segment, styles.segmentFull]} accessibilityRole="tablist">
            {MODES.map((m) => {
              const on = m.key === mode;
              return (
                <Pressable
                  key={m.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  onPress={() => setMode(m.key)}
                  style={[styles.segmentItem, styles.segmentItemFull, on && styles.segmentOn]}
                >
                  <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{m.label}</Text>
                </Pressable>
              );
            })}
          </View>
          {todayButton}
        </View>

        {mode === 'dia' ? (
          <>
            <WeekStrip date={date} events={events} onPick={setDate} />
            <Pressable onPress={() => void openCompanion()} style={styles.notesLink}>
              <Icon name="notebook-edit-outline" size={16} color={accents.violet} />
              <Text style={styles.linkText}>Notas del día</Text>
              <Icon name="chevron-right" size={16} color={accents.violet} />
            </Pressable>
            <TimeGrid
              days={[date]}
              events={events}
              compact
              hideHeader
              onCreate={(d, time) => setDialog({ event: null, date: d, start: time })}
              onEdit={edit}
            />
          </>
        ) : (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.mScroll}>
            {mode === 'semana' ? (
              <>
                <CompanionCard eyebrow="ENFOQUE DE LA SEMANA" text="Tus prioridades y planes de la semana" onPress={() => void openCompanion()} />
                <WeekList date={date} events={events} onOpenDay={openDay} onEdit={edit} />
              </>
            ) : (
              <>
                <CompanionCard eyebrow="INTENCIÓN DEL MES" text="Tu intención y actividades del mes" onPress={() => void openCompanion()} />
                <MonthBars date={date} events={events} onSelect={setDate} />
                <DayList date={date} events={events} onEdit={edit} onOpenDay={() => openDay(date)} />
              </>
            )}
          </ScrollView>
        )}

        <Pressable
          accessibilityLabel="Nuevo evento"
          onPress={() => setDialog({ event: null, date: mode === 'semana' && isCurrent ? todayISO() : date, start: '09:00' })}
          style={styles.fab}
        >
          <Icon name="plus" size={26} color="#fff" />
        </Pressable>

        {dialog ? <EventDialog target={dialog} onClose={() => setDialog(null)} onChanged={reload} /> : null}
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {(
        <View style={styles.toolbar}>
          {todayButton}
          {navButtons}
          <View style={styles.titleBox}>
            <Text style={styles.title} numberOfLines={1}>{title}</Text>
            <View style={styles.subRow}>
              <Text style={styles.count} numberOfLines={1}>{countLabel}</Text>
              <Text style={styles.count}>·</Text>
              <Pressable onPress={() => void openCompanion()} style={hv(({ hovered }) => [styles.inlineLink, hovered && styles.pillHover])}>
                <Icon name={companion.icon} size={14} color={accents.violet} />
                <Text style={styles.inlineLinkText} numberOfLines={1}>{companion.label}</Text>
              </Pressable>
            </View>
          </View>
          {modeSwitch}
          {addButton}
        </View>
      )}

      {mode === 'mes' ? (
        <MonthGrid
          date={date}
          events={events}
          compact={compact}
          onOpenDay={openDay}
          onCreate={(d) => setDialog({ event: null, date: d, start: null })}
          onEdit={(e) => setDialog({ event: e, date: e.date, start: e.start_time })}
        />
      ) : (
        <View style={styles.split}>
          <TimeGrid
            days={mode === 'semana' ? weekDays(date) : [date]}
            events={events}
            compact={compact}
            onOpenDay={mode === 'semana' ? openDay : undefined}
            onCreate={(d, time) => setDialog({ event: null, date: d, start: time })}
            onEdit={(e) => setDialog({ event: e, date: e.date, start: e.start_time })}
          />
          {mode === 'dia' && !compact ? (
            <DayPanel
              events={events.filter((e) => e.date === date)}
              onEdit={(e) => setDialog({ event: e, date: e.date, start: e.start_time })}
              onAdd={newEvent}
              onOpenNotes={() => void openCompanion()}
            />
          ) : null}
        </View>
      )}

      {dialog ? <EventDialog target={dialog} onClose={() => setDialog(null)} onChanged={reload} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, gap: 12 },
  mTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mTitle: { flex: 1, fontFamily: headingFont, fontSize: 24, fontWeight: '700', color: colors.text },
  segmentFull: { flex: 1 },
  segmentItemFull: { flex: 1, alignItems: 'center', paddingVertical: 8 },
  notesLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 36, marginTop: -4, marginBottom: -4 },
  mScroll: { gap: 10, paddingBottom: 84 },
  fab: {
    position: 'absolute',
    right: 4,
    bottom: 8,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: accents.violet,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: accents.violet,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  split: { flex: 1, minHeight: 0, flexDirection: 'row', gap: 16 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  toolbarCompact: { gap: 8 },
  toolbarRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titleBox: { flex: 1, minWidth: 0, paddingHorizontal: 4 },
  title: { fontFamily: headingFont, fontSize: 24, fontWeight: '700', color: colors.text },
  titleCompact: { fontSize: 20 },
  count: { fontFamily: font, fontSize: 12, color: colors.textMuted, marginTop: 1 },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  inlineLink: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, marginLeft: -4 },
  inlineLinkText: { fontFamily: font, fontSize: 12, fontWeight: '700', color: accents.violet },
  navGroup: { flexDirection: 'row', gap: 2 },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  roundHover: { backgroundColor: tint(accents.violet, 0.1) },
  pill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.card,
  },
  pillHover: { backgroundColor: tint(accents.violet, 0.08) },
  pillText: { fontFamily: font, fontSize: 14, fontWeight: '600', color: colors.text },
  segment: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: 999, borderWidth: 1, borderColor: colors.border, padding: 3 },
  segmentItem: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 999 },
  segmentItemCompact: { paddingHorizontal: 11 },
  segmentOn: { backgroundColor: accents.violet },
  segmentHover: { backgroundColor: tint(accents.violet, 0.08) },
  segmentText: { fontFamily: font, fontSize: 13, fontWeight: '600', color: colors.textMuted },
  segmentTextOn: { color: '#fff' },
  add: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: accents.violet, paddingLeft: 14, paddingRight: 18, paddingVertical: 9, borderRadius: 999 },
  addCompact: { width: 40, height: 40, paddingLeft: 0, paddingRight: 0, paddingVertical: 0, justifyContent: 'center' },
  addText: { fontFamily: font, fontSize: 14, fontWeight: '700', color: '#fff' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  linkCompact: { alignSelf: 'flex-start', marginTop: -4, marginBottom: 4 },
  linkText: { fontFamily: font, fontSize: 13, fontWeight: '700', color: accents.violet },
});
