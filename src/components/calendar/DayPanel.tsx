import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { CalendarEvent } from '../../data/types';
import { timeRange } from '../../lib/dates';
import { ecosystemByKey } from '../../state/ecosystems';
import { accents, cardShadow, colors, font, headingFont, tint } from '../../theme';
import { hv } from '../hover';
import { Icon } from '../Icon';
import { eventColor } from './shared';

/** Lista del día al lado de la cuadrícula: lo planeado en orden y el acceso a las notas. */
export function DayPanel({
  events,
  onEdit,
  onAdd,
  onOpenNotes,
}: {
  events: CalendarEvent[];
  onEdit(e: CalendarEvent): void;
  onAdd(): void;
  onOpenNotes(): void;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Agenda del día</Text>
      <ScrollView style={styles.list} contentContainerStyle={{ gap: 6 }}>
        {events.length === 0 ? (
          <Text style={styles.empty}>Día libre. Toca una hora en la cuadrícula o usa «Agregar» para planear algo.</Text>
        ) : (
          events.map((e) => {
            const color = eventColor(e);
            const eco = e.ecosystem && e.ecosystem !== 'planeador' ? ecosystemByKey(e.ecosystem) : null;
            return (
              <Pressable key={e.id} onPress={() => onEdit(e)} style={hv(({ hovered }) => [styles.row, hovered && { backgroundColor: tint(color, 0.1) }])}>
                <View style={[styles.bar, { backgroundColor: color }]} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.time}>{timeRange(e.start_time, e.end_time)}</Text>
                  <Text style={styles.rowTitle} numberOfLines={2}>{e.title}</Text>
                  {e.notes ? <Text style={styles.notes} numberOfLines={2}>{e.notes}</Text> : null}
                  {eco ? (
                    <View style={styles.source}>
                      <Icon name={eco.icon} size={12} color={eco.accent} />
                      <Text style={styles.sourceText}>{eco.name}</Text>
                    </View>
                  ) : null}
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
      <View style={styles.actions}>
        <Pressable onPress={onAdd} style={hv(({ hovered }) => [styles.action, hovered && styles.actionHover])}>
          <Icon name="plus" size={16} color={accents.violet} />
          <Text style={styles.actionText}>Agregar</Text>
        </Pressable>
        <Pressable onPress={onOpenNotes} style={hv(({ hovered }) => [styles.action, hovered && styles.actionHover])}>
          <Icon name="notebook-edit-outline" size={16} color={accents.violet} />
          <Text style={styles.actionText}>Notas del día</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 300,
    backgroundColor: colors.card,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 10,
    ...cardShadow,
  },
  title: { fontFamily: headingFont, fontSize: 19, fontWeight: '700', color: colors.text },
  list: { flex: 1 },
  empty: { fontFamily: font, fontSize: 13, lineHeight: 19, color: colors.textMuted },
  row: { flexDirection: 'row', gap: 10, padding: 8, borderRadius: 14 },
  bar: { width: 4, borderRadius: 2, alignSelf: 'stretch' },
  time: { fontFamily: font, fontSize: 12, fontWeight: '600', color: colors.textMuted },
  rowTitle: { fontFamily: font, fontSize: 14, fontWeight: '700', color: colors.text, marginTop: 1 },
  notes: { fontFamily: font, fontSize: 12, color: colors.textMuted, marginTop: 2 },
  source: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  sourceText: { fontFamily: font, fontSize: 11, color: colors.textSubtle },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999 },
  actionHover: { backgroundColor: tint(accents.violet, 0.08) },
  actionText: { fontFamily: font, fontSize: 13, fontWeight: '700', color: accents.violet },
});
