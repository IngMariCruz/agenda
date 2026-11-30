import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Section } from '../data/types';
import { formatShortDate } from '../lib/util';
import { useWorkspace } from '../state/Workspace';
import { accents, cardShadow, colors, font, headingFont, monoFont, tint } from '../theme';
import { hv } from './hover';
import { Icon } from './Icon';
import { usePageMenu } from './menus';
import { anchorOf, useOverlay } from './Overlay';

/** Lista de páginas del separador: tarjeta lateral en escritorio, píldoras en el móvil. */
export function PagesPanel({ section, horizontal, accent }: { section: Section; horizontal?: boolean; accent: string }) {
  const ws = useWorkspace();
  const overlay = useOverlay();
  const menu = usePageMenu();
  const pages = ws.pagesBySection[section.id];

  const openMenu = (p: NonNullable<typeof pages>[number], e: Parameters<typeof anchorOf>[0]) =>
    overlay.showMenu(anchorOf(e), menu(p, anchorOf(e)));

  if (horizontal) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hStrip} style={{ flexGrow: 0 }}>
        {pages?.map((p) => {
          const active = ws.selection.pageId === p.id;
          return (
            <Pressable
              key={p.id}
              onPress={() => void ws.selectPage(p.id)}
              onLongPress={(e) => openMenu(p, e)}
              style={[styles.hPill, active && { backgroundColor: tint(accent, 0.16), borderColor: accent }]}
            >
              <Icon name="file-document-outline" size={14} color={active ? accent : colors.textSubtle} />
              <Text style={[styles.hText, active && { color: colors.text }]} numberOfLines={1}>{p.title || 'Sin título'}</Text>
            </Pressable>
          );
        })}
        <Pressable onPress={() => void ws.createPage({ sectionId: section.id })} style={[styles.hPill, styles.hAdd]}>
          <Icon name="plus" size={14} color={accents.violet} />
          <Text style={[styles.hText, { color: accents.violet }]}>Página</Text>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>Páginas</Text>
        <Text style={styles.count}>{pages?.length ?? 0}</Text>
        <View style={{ flex: 1 }} />
        <Pressable
          accessibilityLabel="Nueva página"
          onPress={() => void ws.createPage({ sectionId: section.id })}
          style={hv(({ hovered }) => [styles.addBtn, hovered && { backgroundColor: colors.brandHover }])}
        >
          <Icon name="plus" size={18} color="#fff" />
        </Pressable>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.list}>
        {pages === undefined && <Text style={styles.empty}>Cargando…</Text>}
        {pages?.length === 0 && <Text style={styles.empty}>Todavía no hay páginas. Crea la primera con el botón +.</Text>}
        {pages?.map((p) => {
          const active = ws.selection.pageId === p.id;
          return (
            <Pressable
              key={p.id}
              onPress={() => void ws.selectPage(p.id)}
              onLongPress={(e) => openMenu(p, e)}
              {...({ onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); openMenu(p, e); } } as object)}
              style={hv(({ hovered }) => [
                styles.item,
                { marginLeft: p.level * 14 },
                hovered && !active && { backgroundColor: colors.hover },
                active && { backgroundColor: tint(accent, 0.14) },
              ])}
            >
              <View style={[styles.bar, { backgroundColor: active ? accent : 'transparent' }]} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.itemTitle, !p.title && styles.untitled, active && { color: colors.text }]} numberOfLines={1}>
                  {p.title || 'Sin título'}
                </Text>
                <Text style={styles.itemDate}>{formatShortDate(p.updated_at || p.created_at)}</Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: 250, backgroundColor: colors.card, borderRadius: 24, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', ...cardShadow },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 10 },
  title: { fontFamily: headingFont, fontSize: 18, fontWeight: '700', color: colors.text },
  count: { fontFamily: monoFont, fontSize: 12, color: colors.textSubtle, marginTop: 3 },
  addBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: accents.violet, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: 10, paddingBottom: 14, gap: 2 },
  empty: { fontFamily: font, fontSize: 13, color: colors.textSubtle, padding: 10, lineHeight: 19 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingRight: 10, borderRadius: 14, overflow: 'hidden' },
  bar: { width: 4, alignSelf: 'stretch', borderRadius: 4, marginLeft: 2 },
  itemTitle: { fontFamily: font, fontSize: 13, fontWeight: '600', color: colors.textMuted },
  untitled: { color: colors.textSubtle, fontStyle: 'italic', fontWeight: '500' },
  itemDate: { fontFamily: monoFont, fontSize: 11, color: colors.textSubtle, marginTop: 2 },
  hStrip: { flexDirection: 'row', gap: 6, paddingVertical: 2 },
  hPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    maxWidth: 200,
  },
  hText: { fontFamily: font, fontSize: 12, fontWeight: '600', color: colors.textMuted },
  hAdd: { borderStyle: 'dashed', borderColor: colors.borderStrong },
});
