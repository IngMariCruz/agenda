import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { CalendarEvent } from '../../data/types';
import { dayOfMonth, formatTime, longDate, monthGridDays, parseISODate, sameMonth, todayISO, weekdayShort } from '../../lib/dates';
import { accents, cardShadow, colors, font, monoFont, tint } from '../../theme';
import { hv } from '../hover';
import { eventColor, groupByDay } from './shared';

interface Props {
  date: string;
  events: CalendarEvent[];
  compact: boolean;
  onOpenDay(d: string): void;
  onCreate(d: string): void;
  onEdit(e: CalendarEvent): void;
}

const monthShort = (iso: string) => parseISODate(iso).toLocaleDateString('es', { month: 'short' }).replace('.', '');

/** Vista de mes: seis semanas en cuadros, con lo planeado en cada día. */
export function MonthGrid({ date, events, compact, onOpenDay, onCreate, onEdit }: Props) {
  const days = useMemo(() => monthGridDays(date), [date]);
  const byDay = useMemo(() => groupByDay(events), [events]);
  const today = todayISO();
  const weeks = [0, 1, 2, 3, 4, 5].map((w) => days.slice(w * 7, w * 7 + 7));
  const max = 3;

  return (
    <View style={styles.card}>
      <View style={styles.headRow}>
        {days.slice(0, 7).map((d) => (
          <Text key={d} style={styles.headText}>
            {compact ? weekdayShort(d).charAt(0) : weekdayShort(d)}
          </Text>
        ))}
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
        {weeks.map((week, wi) => (
          <View key={week[0]} style={[styles.week, compact && styles.weekCompact, wi === 5 && styles.weekLast]}>
            {week.map((d, di) => {
              const list = byDay.get(d) ?? [];
              const inMonth = sameMonth(d, date);
              const isToday = d === today;
              const shown = list.length > max ? list.slice(0, max - 1) : list;
              const more = list.length - shown.length;
              return (
                <Pressable
                  key={d}
                  accessibilityLabel={`Nuevo evento el ${longDate(d)}`}
                  onPress={() => onCreate(d)}
                  style={hv(({ hovered }) => [
                    styles.cell,
                    compact && styles.cellCompact,
                    di === 6 && styles.cellLast,
                    !inMonth && styles.cellOut,
                    hovered && styles.cellHover,
                  ])}
                >
                  <Pressable
                    accessibilityLabel={`Ver ${longDate(d)}`}
                    onPress={() => onOpenDay(d)}
                    style={hv(({ hovered }) => [
                      styles.dayNum,
                      compact && styles.dayNumCompact,
                      hovered && !isToday && styles.dayNumHover,
                      isToday && styles.dayNumToday,
                    ])}
                  >
                    <Text style={[styles.dayText, compact && styles.dayTextCompact, !inMonth && styles.dayTextOut, isToday && styles.dayTextToday]}>
                      {dayOfMonth(d) === 1 && !compact ? `1 ${monthShort(d)}` : dayOfMonth(d)}
                    </Text>
                  </Pressable>
                  {shown.map((e) => (
                    <MonthChip key={e.id} e={e} compact={compact} onPress={() => onEdit(e)} />
                  ))}
                  {more > 0 ? (
                    <Pressable onPress={() => onOpenDay(d)} style={hv(({ hovered }) => [styles.more, hovered && styles.moreHover])}>
                      <Text style={[styles.moreText, compact && styles.chipTextCompact]} numberOfLines={1}>
                        {compact ? `+${more}` : `${more} más`}
                      </Text>
                    </Pressable>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function MonthChip({ e, compact, onPress }: { e: CalendarEvent; compact: boolean; onPress(): void }) {
  const color = eventColor(e);
  // Todo el día (y todo en el celular): barra de color. Con hora: punto, hora y título.
  if (!e.start_time || compact) {
    return (
      <Pressable
        accessibilityLabel={e.title}
        onPress={onPress}
        style={hv(({ hovered }) => [styles.bar, compact && styles.barCompact, { backgroundColor: tint(color, hovered ? 0.3 : 0.18), borderLeftColor: color }])}
      >
        <Text numberOfLines={1} style={[styles.chipText, compact && styles.chipTextCompact]}>
          {e.title}
        </Text>
      </Pressable>
    );
  }
  return (
    <Pressable accessibilityLabel={e.title} onPress={onPress} style={hv(({ hovered }) => [styles.timed, hovered && { backgroundColor: tint(color, 0.12) }])}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text numberOfLines={1} style={styles.chipText}>
        <Text style={styles.chipTime}>{formatTime(e.start_time)} </Text>
        {e.title}
      </Text>
    </Pressable>
  );
}

const LINE = '#EEE3EF';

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
  headRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: LINE, backgroundColor: colors.card },
  headText: {
    flex: 1,
    textAlign: 'center',
    paddingVertical: 9,
    fontFamily: font,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: colors.textMuted,
  },
  scroll: { flex: 1 },
  body: { flexGrow: 1 },
  week: { flex: 1, flexDirection: 'row', minHeight: 96, borderBottomWidth: 1, borderBottomColor: LINE },
  weekCompact: { minHeight: 74 },
  weekLast: { borderBottomWidth: 0 },
  cell: { flex: 1, minWidth: 0, paddingHorizontal: 5, paddingTop: 4, paddingBottom: 6, gap: 2, borderRightWidth: 1, borderRightColor: LINE },
  cellCompact: { paddingHorizontal: 2, paddingTop: 3 },
  cellLast: { borderRightWidth: 0 },
  cellOut: { backgroundColor: '#FBF6FB' },
  cellHover: { backgroundColor: tint(accents.lila, 0.14) },
  dayNum: { alignSelf: 'center', minWidth: 26, height: 26, paddingHorizontal: 6, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  dayNumCompact: { minWidth: 22, height: 22, paddingHorizontal: 4, borderRadius: 11 },
  dayNumHover: { backgroundColor: tint(accents.violet, 0.1) },
  dayNumToday: { backgroundColor: accents.violet },
  dayText: { fontFamily: monoFont, fontSize: 13, fontWeight: '600', color: colors.text },
  dayTextCompact: { fontSize: 11 },
  dayTextOut: { color: colors.textSubtle },
  dayTextToday: { color: '#fff' },
  bar: { borderLeftWidth: 3, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  barCompact: { borderLeftWidth: 2, borderRadius: 4, paddingHorizontal: 2, paddingVertical: 1 },
  timed: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 6, paddingHorizontal: 4, paddingVertical: 2 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  chipText: { flexShrink: 1, fontFamily: font, fontSize: 12, color: colors.text, fontWeight: '600' },
  chipTextCompact: { fontSize: 9.5, fontWeight: '600' },
  chipTime: { fontFamily: monoFont, fontSize: 11, color: colors.textMuted, fontWeight: '400' },
  more: { borderRadius: 6, paddingHorizontal: 4, paddingVertical: 1 },
  moreHover: { backgroundColor: tint(accents.violet, 0.1) },
  moreText: { fontFamily: font, fontSize: 11, fontWeight: '700', color: accents.violet },
});
