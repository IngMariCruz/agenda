import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { CalendarEvent } from '../../data/types';
import { dayOfMonth, formatTime, hhmm, hourLabel, longDate, minutesOf, nowMinutes, timeRange, todayISO, weekdayShort } from '../../lib/dates';
import { accents, cardShadow, colors, font, monoFont, tint } from '../../theme';
import { hv } from '../hover';
import { eventColor, groupByDay, layoutDay } from './shared';

/** Alto de una hora en la cuadrícula. */
export const HOUR = 48;
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const LINE = '#EEE3EF';

interface Props {
  days: string[];
  events: CalendarEvent[];
  compact: boolean;
  /** En la semana, tocar el encabezado de un día abre ese día. */
  onOpenDay?(d: string): void;
  /** Sin la fila de días (el celular ya muestra la franja de la semana). */
  hideHeader?: boolean;
  onCreate(d: string, time: string | null): void;
  onEdit(e: CalendarEvent): void;
}

/** Vista de semana o de día: franjas por hora con los eventos a su hora. */
export function TimeGrid({ days, events, compact, onOpenDay, hideHeader, onCreate, onEdit }: Props) {
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [now, setNow] = useState(nowMinutes);
  const [today, setToday] = useState(todayISO);
  const byDay = useMemo(() => groupByDay(events), [events]);
  const gutter = compact ? 38 : 60;
  const single = days.length === 1;

  // La línea de «ahora» avanza cada minuto.
  useEffect(() => {
    const t = setInterval(() => {
      setNow(nowMinutes());
      setToday(todayISO());
    }, 60_000);
    return () => clearInterval(t);
  }, []);

  // Al abrir, la vista empieza en la mañana (o cerca de la hora actual si es más tarde).
  const rangeKey = days.join(',');
  const viewHeight = useRef(0);
  const baseTop = useRef(7 * 60);
  const adjustedFor = useRef<string | null>(null);
  useEffect(() => {
    const showsToday = rangeKey.split(',').includes(todayISO());
    const hour = showsToday ? Math.min(Math.max(nowMinutes() / 60 - 2, 7), 16) : 7;
    baseTop.current = hour * 60;
    adjustedFor.current = null;
    const t = setTimeout(() => scroll.current?.scrollTo({ y: hour * HOUR - 8, animated: false }), 0);
    return () => clearTimeout(t);
  }, [rangeKey]);

  // Cuando llegan los eventos: si ninguno quedó a la vista, baja (o sube) hasta el primero.
  const starts = useMemo(() => {
    const inView = new Set(rangeKey.split(','));
    return events.filter((e) => e.start_time && inView.has(e.date)).map((e) => minutesOf(e.start_time!));
  }, [events, rangeKey]);
  useEffect(() => {
    if (!starts.length || adjustedFor.current === rangeKey) return;
    adjustedFor.current = rangeKey;
    const span = ((viewHeight.current || 400) / HOUR) * 60;
    const top = baseTop.current;
    if (starts.some((m) => m >= top && m <= top + span - 30)) return;
    const y = Math.max(0, ((Math.min(...starts) - 30) / 60) * HOUR);
    const t = setTimeout(() => scroll.current?.scrollTo({ y, animated: true }), 0);
    return () => clearTimeout(t);
  }, [starts, rangeKey]);

  const allDay = days.map((d) => (byDay.get(d) ?? []).filter((e) => !e.start_time));
  const hasAllDay = allDay.some((l) => l.length);

  return (
    <View style={styles.card}>
      <View style={[styles.headRow, hideHeader && { display: 'none' }]}>
        <View style={{ width: gutter }} />
        {days.map((d) => {
          const isToday = d === today;
          return (
            <Pressable
              key={d}
              disabled={!onOpenDay}
              accessibilityLabel={`Ver ${longDate(d)}`}
              onPress={onOpenDay ? () => onOpenDay(d) : undefined}
              style={hv(({ hovered }) => [styles.headCell, single && styles.headCellSingle, hovered && !!onOpenDay && styles.headHover])}
            >
              <Text style={[styles.headWeekday, isToday && styles.headWeekdayToday]}>{weekdayShort(d)}</Text>
              <View style={[styles.headNum, compact && styles.headNumCompact, isToday && styles.headNumToday]}>
                <Text style={[styles.headNumText, compact && styles.headNumTextCompact, isToday && styles.headNumTextToday]}>{dayOfMonth(d)}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.allDayRow, !hasAllDay && styles.allDayRowEmpty]}>
        <View style={[styles.allDayGutter, { width: gutter }]}>
          {!compact ? <Text style={styles.allDayLabel}>Todo el día</Text> : null}
        </View>
        {days.map((d, i) => (
          <Pressable
            key={d}
            accessibilityLabel={`Nuevo evento de todo el día, ${longDate(d)}`}
            onPress={() => onCreate(d, null)}
            style={hv(({ hovered }) => [styles.allDayCell, hovered && styles.slotHover])}
          >
            {allDay[i].map((e) => {
              const color = eventColor(e);
              return (
                <Pressable
                  key={e.id}
                  accessibilityLabel={e.title}
                  onPress={() => onEdit(e)}
                  style={hv(({ hovered }) => [styles.allDayChip, { backgroundColor: tint(color, hovered ? 0.32 : 0.2), borderLeftColor: color }])}
                >
                  <Text numberOfLines={1} style={[styles.eventTitle, compact && styles.eventTitleCompact]}>
                    {e.title}
                  </Text>
                </Pressable>
              );
            })}
          </Pressable>
        ))}
      </View>

      <ScrollView ref={scroll} style={styles.scroll} onLayout={(e) => (viewHeight.current = e.nativeEvent.layout.height)}>
        <View style={styles.hoursRow}>
          <View style={{ width: gutter }}>
            {HOURS.slice(1).map((h) => (
              <Text key={h} style={[styles.hourLabel, compact && styles.hourLabelCompact, { top: h * HOUR - 7 }]}>
                {compact ? formatTime(hhmm(h * 60)) : hourLabel(h)}
              </Text>
            ))}
          </View>
          {days.map((d) => (
            <DayColumn
              key={d}
              date={d}
              events={byDay.get(d) ?? []}
              nowAt={d === today ? now : null}
              compact={compact}
              single={single}
              onCreate={onCreate}
              onEdit={onEdit}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

function DayColumn({
  date,
  events,
  nowAt,
  compact,
  single,
  onCreate,
  onEdit,
}: {
  date: string;
  events: CalendarEvent[];
  nowAt: number | null;
  compact: boolean;
  single: boolean;
  onCreate(d: string, time: string | null): void;
  onEdit(e: CalendarEvent): void;
}) {
  const placed = useMemo(() => layoutDay(events), [events]);
  return (
    <View style={styles.col}>
      {HOURS.map((h) => (
        <Pressable
          key={h}
          accessibilityLabel={`Nuevo evento a las ${hourLabel(h)}`}
          // Media hora según dónde se toque dentro de la franja.
          onPress={(ev) => onCreate(date, hhmm(h * 60 + ((ev.nativeEvent.locationY ?? 0) > HOUR / 2 ? 30 : 0)))}
          style={hv(({ hovered }) => [styles.slot, h === 0 && styles.slotFirst, hovered && styles.slotHover])}
        />
      ))}

      {placed.map(({ e, start, end, col, cols }) => {
        const color = eventColor(e);
        const height = ((end - start) / 60) * HOUR - 2;
        const short = height < 38;
        return (
          <Pressable
            key={e.id}
            accessibilityLabel={`${e.title}, ${timeRange(e.start_time, e.end_time)}`}
            onPress={() => onEdit(e)}
            style={hv(({ hovered }) => [
              styles.event,
              {
                top: (start / 60) * HOUR + 1,
                height,
                left: `${(col / cols) * 100}%`,
                width: `${100 / cols}%`,
                backgroundColor: hovered ? tint(color, 0.34) : tint(color, 0.2),
                borderLeftColor: color,
              },
              compact && !single && styles.eventCompact,
            ])}
          >
            <Text numberOfLines={short ? 1 : Math.max(1, Math.floor((height - 18) / 15))} style={[styles.eventTitle, compact && !single && styles.eventTitleCompact]}>
              {e.title}
              {short && !compact ? <Text style={styles.eventTime}>{`, ${formatTime(e.start_time!)}`}</Text> : null}
            </Text>
            {!short && !(compact && !single) ? <Text style={styles.eventTime} numberOfLines={1}>{timeRange(e.start_time, e.end_time)}</Text> : null}
          </Pressable>
        );
      })}

      {nowAt !== null ? (
        <View pointerEvents="none" style={[styles.nowLine, { top: (nowAt / 60) * HOUR }]}>
          <View style={styles.nowDot} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minHeight: 0,
    backgroundColor: colors.page,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...cardShadow,
  },
  headRow: { flexDirection: 'row', backgroundColor: colors.card, paddingTop: 8 },
  headCell: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2, paddingBottom: 6, borderRadius: 12 },
  headCellSingle: { alignItems: 'flex-start', paddingLeft: 10 },
  headHover: { backgroundColor: tint(accents.violet, 0.06) },
  headWeekday: { fontFamily: font, fontSize: 11, fontWeight: '700', letterSpacing: 0.8, color: colors.textMuted },
  headWeekdayToday: { color: accents.violet },
  headNum: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headNumCompact: { width: 30, height: 30, borderRadius: 15 },
  headNumToday: { backgroundColor: accents.violet },
  headNumText: { fontFamily: monoFont, fontSize: 20, color: colors.text },
  headNumTextCompact: { fontSize: 15 },
  headNumTextToday: { color: '#fff' },
  allDayRow: { flexDirection: 'row', backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border, minHeight: 30 },
  allDayRowEmpty: { minHeight: 14 },
  allDayGutter: { justifyContent: 'center', alignItems: 'flex-end', paddingRight: 8 },
  allDayLabel: { fontFamily: font, fontSize: 10, color: colors.textSubtle },
  allDayCell: { flex: 1, minWidth: 0, borderLeftWidth: 1, borderLeftColor: LINE, padding: 2, gap: 2 },
  allDayChip: { borderLeftWidth: 3, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 2 },
  scroll: { flex: 1 },
  hoursRow: { flexDirection: 'row', height: 24 * HOUR },
  hourLabel: { position: 'absolute', right: 8, fontFamily: font, fontSize: 10.5, color: colors.textSubtle },
  hourLabelCompact: { right: 4, fontSize: 9.5 },
  col: { flex: 1, minWidth: 0, borderLeftWidth: 1, borderLeftColor: LINE },
  slot: { height: HOUR, borderTopWidth: 1, borderTopColor: LINE },
  slotFirst: { borderTopWidth: 0 },
  slotHover: { backgroundColor: tint(accents.lila, 0.14) },
  event: {
    position: 'absolute',
    borderLeftWidth: 3,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 3,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.page,
  },
  eventCompact: { paddingHorizontal: 2, borderLeftWidth: 2, borderRadius: 4 },
  eventTitle: { fontFamily: font, fontSize: 12, fontWeight: '700', color: colors.text },
  eventTitleCompact: { fontSize: 9.5 },
  eventTime: { fontFamily: monoFont, fontSize: 11, fontWeight: '400', color: colors.textMuted },
  nowLine: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: colors.danger, zIndex: 5 },
  nowDot: { position: 'absolute', left: -5, top: -4, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger },
});
