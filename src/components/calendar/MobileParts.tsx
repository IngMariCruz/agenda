import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { CalendarEvent } from '../../data/types';
import { dayOfMonth, dayTitle, formatTime, monthGridDays, sameMonth, todayISO, weekdayShort, weekDays } from '../../lib/dates';
import { accents, cardShadow, colors, font, headingFont, monoFont, tint } from '../../theme';
import { Icon } from '../Icon';
import { eventColor, groupByDay } from './shared';

/** Franja de la semana: tocar un día lo abre. */
export function WeekStrip({ date, events, onPick }: { date: string; events: CalendarEvent[]; onPick(d: string): void }) {
  const today = todayISO();
  const byDay = groupByDay(events);
  return (
    <View style={styles.strip} accessibilityRole="tablist">
      {weekDays(date).map((d) => {
        const selected = d === date;
        const isToday = d === today;
        const list = byDay.get(d) ?? [];
        return (
          <Pressable
            key={d}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={dayTitle(d)}
            onPress={() => onPick(d)}
            style={styles.stripDay}
          >
            <Text style={[styles.stripWeekday, isToday && { color: accents.violet }]}>{weekdayShort(d)}</Text>
            <View style={[styles.stripNum, selected && styles.stripNumOn]}>
              <Text style={[styles.stripNumText, selected && { color: '#fff' }, !selected && isToday && { color: accents.violet }]}>{dayOfMonth(d)}</Text>
            </View>
            <View style={styles.stripDots}>
              {list.slice(0, 3).map((e) => (
                <View key={e.id} style={[styles.stripDot, { backgroundColor: eventColor(e) }]} />
              ))}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Semana como planeador de papel: un renglón por día con lo planeado. */
export function WeekList({
  date,
  events,
  onOpenDay,
  onEdit,
}: {
  date: string;
  events: CalendarEvent[];
  onOpenDay(d: string): void;
  onEdit(e: CalendarEvent): void;
}) {
  const today = todayISO();
  const byDay = groupByDay(events);
  return (
    <View style={{ gap: 8 }}>
      {weekDays(date).map((d) => {
        const list = byDay.get(d) ?? [];
        const isToday = d === today;
        return (
          <Pressable key={d} onPress={() => onOpenDay(d)} style={[styles.weekRow, isToday && styles.weekRowToday]} accessibilityLabel={`Abrir ${dayTitle(d)}`}>
            <View style={styles.weekDay}>
              <Text style={[styles.weekDayName, isToday && { color: accents.violet }]}>{weekdayShort(d)}</Text>
              {isToday ? (
                <View style={styles.todayCircle}>
                  <Text style={[styles.weekDayNum, { color: '#fff' }]}>{dayOfMonth(d)}</Text>
                </View>
              ) : (
                <Text style={styles.weekDayNum}>{dayOfMonth(d)}</Text>
              )}
            </View>
            <View style={styles.weekEvents}>
              {list.length === 0 ? <Text style={styles.free}>Día libre</Text> : null}
              {list.map((e) => {
                const color = eventColor(e);
                return (
                  <Pressable key={e.id} accessibilityLabel={e.title} onPress={() => onEdit(e)} style={[styles.chip, { backgroundColor: tint(color, 0.18) }]}>
                    <Text style={styles.chipTime}>{e.start_time ? formatTime(e.start_time) : 'Todo el día'}</Text>
                    <Text style={styles.chipTitle} numberOfLines={1}>{e.title}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Mes del celular: números y barras de color; tocar un día lo elige. */
export function MonthBars({ date, events, onSelect }: { date: string; events: CalendarEvent[]; onSelect(d: string): void }) {
  const today = todayISO();
  const byDay = groupByDay(events);
  const days = monthGridDays(date);
  const weeks = [0, 1, 2, 3, 4, 5].map((w) => days.slice(w * 7, w * 7 + 7));
  return (
    <View style={styles.month}>
      <View style={styles.monthHead}>
        {days.slice(0, 7).map((d) => (
          <Text key={d} style={styles.monthHeadText}>{weekdayShort(d).charAt(0)}</Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]} style={styles.monthWeek}>
          {week.map((d) => {
            const isToday = d === today;
            const selected = d === date;
            const inMonth = sameMonth(d, date);
            const list = byDay.get(d) ?? [];
            return (
              <Pressable
                key={d}
                accessibilityLabel={dayTitle(d)}
                accessibilityState={{ selected }}
                onPress={() => onSelect(d)}
                style={[styles.monthCell, selected && !isToday && styles.monthCellSelected]}
              >
                <View style={[styles.monthNum, isToday && styles.monthNumToday]}>
                  <Text style={[styles.monthNumText, !inMonth && styles.monthOut, isToday && { color: '#fff' }]}>{dayOfMonth(d)}</Text>
                </View>
                {list.slice(0, 3).map((e) => (
                  <View key={e.id} style={[styles.monthBar, { backgroundColor: eventColor(e) }, !inMonth && { opacity: 0.4 }]} />
                ))}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Lo planeado en el día elegido (debajo del mes). */
export function DayList({ date, events, onEdit, onOpenDay }: { date: string; events: CalendarEvent[]; onEdit(e: CalendarEvent): void; onOpenDay(): void }) {
  const list = events.filter((e) => e.date === date);
  return (
    <View style={styles.dayList}>
      <View style={styles.dayListHead}>
        <Text style={styles.dayListTitle}>{dayTitle(date)}</Text>
        <Pressable onPress={onOpenDay} style={styles.linkBtn}>
          <Text style={styles.linkText}>Ver el día</Text>
          <Icon name="chevron-right" size={18} color={accents.violet} />
        </Pressable>
      </View>
      {list.length === 0 ? <Text style={styles.free}>Nada planeado. Toca + para agregar algo.</Text> : null}
      {list.map((e) => (
        <Pressable key={e.id} onPress={() => onEdit(e)} style={styles.dayRow}>
          <View style={[styles.dot, { backgroundColor: eventColor(e) }]} />
          <Text style={styles.dayRowTime}>{e.start_time ? formatTime(e.start_time) : 'Todo el día'}</Text>
          <Text style={styles.dayRowTitle} numberOfLines={1}>{e.title}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Tarjeta que lleva al separador que acompaña la vista (enfoque de la semana, intención del mes). */
export function CompanionCard({ eyebrow, text, onPress }: { eyebrow: string; text: string; onPress(): void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <LinearGradient colors={[accents.violet, accents.violet, '#A27BC4']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.companion}>
        <Image source={require('../../../assets/modules/planeador.png')} style={styles.companionSticker} resizeMode="contain" />
        <Text style={styles.companionEyebrow}>{eyebrow}</Text>
        <Text style={styles.companionText} numberOfLines={2}>{text}</Text>
      </LinearGradient>
    </Pressable>
  );
}

/** Encabezado delgado del Planeador en el celular. */
export function PlannerBar() {
  return (
    <LinearGradient colors={[accents.violet, accents.violet, accents.lila]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.bar}>
      <Icon name="calendar-month-outline" size={20} color="#fff" />
      <Text style={styles.barTitle}>Planeador</Text>
      <Image source={require('../../../assets/modules/planeador.png')} style={styles.barSticker} resizeMode="contain" />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.border, paddingVertical: 8, paddingHorizontal: 4 },
  stripDay: { flex: 1, alignItems: 'center', gap: 3 },
  stripWeekday: { fontFamily: font, fontSize: 11, fontWeight: '700', letterSpacing: 0.6, color: colors.textMuted },
  stripNum: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  stripNumOn: { backgroundColor: accents.violet },
  stripNumText: { fontFamily: monoFont, fontSize: 15, color: colors.text },
  stripDots: { flexDirection: 'row', gap: 2, height: 5 },
  stripDot: { width: 5, height: 5, borderRadius: 3 },
  weekRow: { flexDirection: 'row', gap: 12, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  weekRowToday: { borderWidth: 2, borderColor: accents.violet, ...cardShadow },
  weekDay: { width: 40, alignItems: 'center', gap: 2 },
  weekDayName: { fontFamily: font, fontSize: 11, fontWeight: '700', color: colors.textMuted },
  weekDayNum: { fontFamily: monoFont, fontSize: 17, color: colors.text },
  todayCircle: { width: 30, height: 30, borderRadius: 15, backgroundColor: accents.violet, alignItems: 'center', justifyContent: 'center' },
  weekEvents: { flex: 1, minWidth: 0, gap: 6, justifyContent: 'center' },
  free: { fontFamily: font, fontSize: 14, color: colors.textMuted },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 34, paddingHorizontal: 10, borderRadius: 12 },
  chipTime: { fontFamily: monoFont, fontSize: 12, color: colors.text },
  chipTitle: { flex: 1, fontFamily: font, fontSize: 13, fontWeight: '700', color: colors.text },
  month: { backgroundColor: colors.page, borderRadius: 22, borderWidth: 1, borderColor: colors.border, padding: 6 },
  monthHead: { flexDirection: 'row', paddingVertical: 4 },
  monthHeadText: { flex: 1, textAlign: 'center', fontFamily: font, fontSize: 11, fontWeight: '700', color: colors.textMuted },
  monthWeek: { flexDirection: 'row' },
  monthCell: { flex: 1, minWidth: 0, height: 54, padding: 3, gap: 3, borderRadius: 12 },
  monthCellSelected: { backgroundColor: colors.hover, borderWidth: 2, borderColor: accents.navy },
  monthNum: { alignSelf: 'flex-start', minWidth: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  monthNumToday: { backgroundColor: accents.violet },
  monthNumText: { fontFamily: monoFont, fontSize: 13, color: colors.text },
  monthOut: { color: colors.textSubtle },
  monthBar: { height: 4, borderRadius: 2 },
  dayList: { backgroundColor: colors.card, borderRadius: 22, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 16, paddingVertical: 10 },
  dayListHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dayListTitle: { fontFamily: headingFont, fontSize: 17, fontWeight: '700', color: colors.text },
  linkBtn: { flexDirection: 'row', alignItems: 'center', height: 44 },
  linkText: { fontFamily: font, fontSize: 14, fontWeight: '700', color: accents.violet },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dayRowTime: { width: 90, fontFamily: monoFont, fontSize: 12, color: colors.textMuted },
  dayRowTitle: { flex: 1, fontFamily: font, fontSize: 14, fontWeight: '600', color: colors.text },
  companion: { borderRadius: 22, paddingHorizontal: 16, paddingVertical: 14, overflow: 'hidden', minHeight: 72, justifyContent: 'center' },
  companionSticker: { position: 'absolute', right: 8, top: 4, width: 70, height: 57 },
  companionEyebrow: { fontFamily: font, fontSize: 11, fontWeight: '700', letterSpacing: 1.2, color: '#fff' },
  companionText: { fontFamily: headingFont, fontSize: 17, fontWeight: '700', color: '#fff', paddingRight: 76, marginTop: 2 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, borderRadius: 18, paddingHorizontal: 16, overflow: 'hidden' },
  barTitle: { flex: 1, fontFamily: headingFont, fontSize: 19, fontWeight: '700', color: '#fff' },
  barSticker: { width: 60, height: 48, marginRight: -6 },
});
