import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Notebook } from '../data/types';
import { ecosystemByKey } from '../state/ecosystems';
import { useWorkspace } from '../state/Workspace';
import { accents, colors, font } from '../theme';
import { hv } from './hover';
import { Icon, type IconName } from './Icon';
import { InlineRename, useSectionMenu } from './menus';
import { anchorOf, useOverlay } from './Overlay';

/** Vista principal propia de algunos blocs (sin separador seleccionado). */
export const HOME_TABS: Record<string, { label: string; icon: IconName }> = {
  inicio: { label: 'Resumen', icon: 'view-dashboard-outline' },
  descarga: { label: 'Vaciar mente', icon: 'brain' },
  planeador: { label: 'Calendario', icon: 'calendar-month-outline' },
};

/** Separadores del bloc como píldoras. */
export function SectionChips({ notebook }: { notebook: Notebook }) {
  const ws = useWorkspace();
  const overlay = useOverlay();
  const menu = useSectionMenu('tabs');
  const sections = ws.sectionsOf(notebook.id);
  const accent = ecosystemByKey(notebook.ecosystem)?.accent ?? notebook.color;
  const home = notebook.ecosystem ? HOME_TABS[notebook.ecosystem] : undefined;
  const onHome = !!home && !ws.selection.sectionId;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} style={styles.scroll}>
      {home && (
        <Pressable
          onPress={() => void ws.openNotebookHome(notebook.id)}
          style={hv(({ hovered }) => [styles.chip, hovered && !onHome && styles.chipHover, onHome && [styles.chipActive, { backgroundColor: accent }]])}
        >
          <Icon name={home.icon} size={15} color={onHome ? '#fff' : accent} />
          <Text style={[styles.chipText, onHome && styles.chipTextActive]}>{home.label}</Text>
        </Pressable>
      )}
      {sections.map((s) => {
        const active = s.id === ws.selection.sectionId;
        return (
          <Pressable
            key={s.id}
            onPress={() => void ws.selectSection(s.id)}
            onLongPress={(e) => overlay.showMenu(anchorOf(e), menu(s))}
            {...({ onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); overlay.showMenu(anchorOf(e), menu(s)); } } as object)}
            style={hv(({ hovered }) => [styles.chip, hovered && !active && styles.chipHover, active && [styles.chipActive, { backgroundColor: accent }]])}
          >
            <View style={[styles.dot, { backgroundColor: s.color }, active && styles.dotActive]} />
            {ws.renaming?.kind === 'section' && ws.renaming.id === s.id && ws.renaming.where === 'tabs' ? (
              <View style={{ width: 160, flexDirection: 'row' }}>
                <InlineRename initial={s.name} onDone={(v) => { ws.setRenaming(null); if (v) void ws.renameSection(s.id, v); }} />
              </View>
            ) : (
              <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>{s.name}</Text>
            )}
          </Pressable>
        );
      })}
      <Pressable
        accessibilityLabel="Nuevo separador"
        onPress={() => void ws.createSection(notebook.id)}
        style={hv(({ hovered }) => [styles.add, hovered && styles.chipHover])}
      >
        <Icon name="plus" size={18} color={accents.violet} />
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    maxWidth: 240,
  },
  chipHover: { backgroundColor: '#F7EEF8', borderColor: '#DCC9E2' },
  chipActive: { borderColor: 'transparent', shadowColor: accents.violet, shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  chipText: { fontFamily: font, fontSize: 13, fontWeight: '600', color: colors.textMuted },
  chipTextActive: { color: '#fff' },
  dot: { width: 9, height: 9, borderRadius: 5 },
  dotActive: { borderWidth: 1.5, borderColor: '#fff' },
  add: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong },
});
