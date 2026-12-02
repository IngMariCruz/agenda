import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import type { CalendarEvent, SearchHit } from '../../data/types';
import { shortDate, timeRange } from '../../lib/dates';
import { errorMessage, formatShortDate } from '../../lib/util';
import { ecosystemByKey } from '../../state/ecosystems';
import { useMobileNav } from '../../state/MobileNav';
import { usePlanner } from '../../state/Planner';
import { useWorkspace } from '../../state/Workspace';
import { accents, colors, font, headingFont, monoFont, tint } from '../../theme';
import { eventColor } from '../calendar/shared';
import { Icon } from '../Icon';
import { notebookIcon } from '../menus';

type Filter = 'todo' | 'paginas' | 'eventos';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'todo', label: 'Todo' },
  { key: 'paginas', label: 'Páginas' },
  { key: 'eventos', label: 'Eventos' },
];

/** Búsqueda a pantalla completa: páginas y eventos. */
export function SearchView() {
  const ws = useWorkspace();
  const planner = usePlanner();
  const { setTab } = useMobileNav();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('todo');
  const [pages, setPages] = useState<SearchHit[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [busy, setBusy] = useState(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    const t = setTimeout(() => input.current?.focus(), 80);
    return () => clearTimeout(t);
  }, []);

  const changeQuery = (v: string) => {
    setQ(v);
    setBusy(!!v.trim());
    if (!v.trim()) {
      setPages([]);
      setEvents([]);
    }
  };

  const { repo, flush, notify } = ws;
  useEffect(() => {
    if (!q.trim()) return;
    let alive = true;
    const t = setTimeout(async () => {
      try {
        await flush();
        const [p, e] = await Promise.all([repo.searchPages(q), repo.searchEvents(q)]);
        if (!alive) return;
        setPages(p);
        setEvents(e);
      } catch (e) {
        notify(errorMessage(e));
      } finally {
        if (alive) setBusy(false);
      }
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, repo, flush, notify]);

  const where = (sectionId: string) => {
    const s = ws.sections.find((x) => x.id === sectionId);
    const nb = s && ws.notebooks.find((n) => n.id === s.notebook_id);
    return { label: s ? `${nb?.name ?? ''} › ${s.name}` : '', nb };
  };

  const showPages = filter !== 'eventos';
  const showEvents = filter !== 'paginas';
  const empty = !!q.trim() && !busy && (!showPages || !pages.length) && (!showEvents || !events.length);

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.field}>
          <Icon name="magnify" size={20} color={colors.textMuted} />
          <TextInput
            ref={input}
            value={q}
            onChangeText={changeQuery}
            placeholder="Buscar en tus notas y eventos"
            placeholderTextColor={colors.textSubtle}
            accessibilityLabel="Buscar"
            returnKeyType="search"
            style={styles.input}
          />
          {q ? (
            <Pressable accessibilityLabel="Borrar búsqueda" onPress={() => changeQuery('')} hitSlop={10}>
              <Icon name="close-circle" size={18} color={colors.textSubtle} />
            </Pressable>
          ) : null}
        </View>
        <Pressable onPress={() => setTab(null)} style={styles.cancel}>
          <Text style={styles.cancelText}>Cancelar</Text>
        </Pressable>
      </View>

      <View style={styles.filters} accessibilityRole="tablist">
        {FILTERS.map((f) => {
          const on = f.key === filter;
          return (
            <Pressable
              key={f.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => setFilter(f.key)}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{f.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.results} keyboardShouldPersistTaps="handled">
        {!q.trim() ? (
          <View style={styles.placeholder}>
            <Icon name="text-search" size={40} color={accents.lila} />
            <Text style={styles.placeholderTitle}>¿Qué estás buscando?</Text>
            <Text style={styles.placeholderText}>Escribe una palabra y busco en todas tus páginas y en tu calendario.</Text>
          </View>
        ) : null}
        {busy ? <ActivityIndicator color={accents.violet} style={{ marginTop: 24 }} /> : null}
        {empty ? <Text style={styles.empty}>Nada coincide con «{q.trim()}».</Text> : null}

        {!busy && showPages
          ? pages.map((h) => {
              const w = where(h.section_id);
              const eco = ecosystemByKey(w.nb?.ecosystem);
              const accent = eco?.accent ?? w.nb?.color ?? accents.violet;
              return (
                <Pressable
                  key={h.id}
                  onPress={() => {
                    setTab(null);
                    void ws.openSearchHit(h);
                  }}
                  style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
                >
                  <View style={[styles.cardIcon, { backgroundColor: tint(accent, 0.16) }]}>
                    <Icon name={w.nb ? notebookIcon(w.nb) : 'file-document-outline'} size={20} color={accent} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.cardTitle} numberOfLines={1}>{h.title || 'Sin título'}</Text>
                    {h.snippet ? <Text style={styles.cardSnippet} numberOfLines={2}>{h.snippet}</Text> : null}
                    <Text style={styles.cardMeta} numberOfLines={1}>
                      {w.label} · <Text style={{ fontFamily: monoFont }}>{formatShortDate(h.updated_at)}</Text>
                    </Text>
                  </View>
                </Pressable>
              );
            })
          : null}

        {!busy && showEvents
          ? events.map((e) => {
              const color = eventColor(e);
              return (
                <Pressable
                  key={e.id}
                  onPress={() => {
                    setTab(null);
                    void planner.openCalendar(e.date, 'dia');
                  }}
                  style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
                >
                  <View style={[styles.cardIcon, { backgroundColor: tint(color, 0.16) }]}>
                    <Icon name="calendar-blank-outline" size={20} color={color} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.cardTitle} numberOfLines={1}>{e.title}</Text>
                    <Text style={[styles.cardMeta, { fontFamily: monoFont }]}>
                      {shortDate(e.date)} · {timeRange(e.start_time, e.end_time)}
                    </Text>
                  </View>
                </Pressable>
              );
            })
          : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4 },
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: colors.page,
    borderWidth: 2,
    borderColor: accents.violet,
  },
  input: { flex: 1, minWidth: 0, fontFamily: font, fontSize: 16, color: colors.text, outlineStyle: 'none' } as object,
  cancel: { height: 44, justifyContent: 'center', paddingHorizontal: 4 },
  cancelText: { fontFamily: font, fontSize: 15, fontWeight: '600', color: accents.violet },
  filters: { flexDirection: 'row', gap: 8 },
  chip: { height: 40, paddingHorizontal: 16, borderRadius: 999, justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  chipOn: { backgroundColor: accents.violet, borderColor: accents.violet },
  chipText: { fontFamily: font, fontSize: 13, fontWeight: '600', color: colors.text },
  chipTextOn: { color: '#fff', fontWeight: '700' },
  results: { gap: 10, paddingBottom: 24 },
  placeholder: { alignItems: 'center', gap: 8, paddingTop: 48, paddingHorizontal: 24 },
  placeholderTitle: { fontFamily: headingFont, fontSize: 21, fontWeight: '700', color: colors.text },
  placeholderText: { fontFamily: font, fontSize: 14, lineHeight: 20, color: colors.textMuted, textAlign: 'center' },
  empty: { fontFamily: font, fontSize: 14, color: colors.textMuted, textAlign: 'center', marginTop: 24 },
  card: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 20, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  cardIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontFamily: font, fontSize: 15, fontWeight: '700', color: colors.text },
  cardSnippet: { fontFamily: font, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 2 },
  cardMeta: { fontFamily: font, fontSize: 12, color: colors.textMuted, marginTop: 3 },
});
