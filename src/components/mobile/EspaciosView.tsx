import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Notebook } from '../../data/types';
import { ecosystemByKey } from '../../state/ecosystems';
import { useMobileNav } from '../../state/MobileNav';
import { usePlanner } from '../../state/Planner';
import { useWorkspace } from '../../state/Workspace';
import { accents, cardShadow, colors, font, headingFont, tint } from '../../theme';
import { Icon } from '../Icon';
import { InlineRename, notebookIcon, useNotebookMenu } from '../menus';
import { anchorOf, useOverlay } from '../Overlay';

/** Todos los ecosistemas en tarjetas, con la Descarga destacada arriba. */
export function EspaciosView() {
  const ws = useWorkspace();
  const planner = usePlanner();
  const overlay = useOverlay();
  const menu = useNotebookMenu();
  const { setTab } = useMobileNav();
  const descarga = ws.notebookByEcosystem('descarga');
  const others = ws.notebooks.filter((n) => n.id !== descarga?.id);

  const open = (nb: Notebook) => {
    setTab(null);
    if (nb.ecosystem === 'planeador') void planner.openCalendar();
    else void ws.openNotebookHome(nb.id);
  };

  const create = async () => {
    const name = await overlay.prompt({ title: 'Nuevo ecosistema', label: 'Nombre', okLabel: 'Crear', placeholder: 'Por ejemplo: Viajes' });
    if (name === null) return;
    setTab(null);
    await ws.createNotebook(name);
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>Tus ecosistemas</Text>
        <Text style={styles.subtitle}>{ws.notebooks.length} espacios para cada área de tu vida</Text>
      </View>

      {descarga ? (
        <Pressable accessibilityRole="button" onPress={() => open(descarga)}>
          <LinearGradient colors={[accents.violet, '#8A3C9E', accents.magenta]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.featured}>
            <View style={styles.blob} />
            <View style={styles.featuredIcon}>
              <Icon name="brain" size={22} color={accents.violet} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.featuredTitle}>{descarga.name}</Text>
              <Text style={styles.featuredSub}>Vacía tu mente</Text>
            </View>
            <Icon name="chevron-right" size={22} color="#fff" />
          </LinearGradient>
        </Pressable>
      ) : null}

      <View style={styles.grid}>
        {others.map((nb) => {
          const eco = ecosystemByKey(nb.ecosystem);
          const accent = eco?.accent ?? nb.color;
          const renaming = ws.renaming?.kind === 'notebook' && ws.renaming.id === nb.id;
          return (
            <Pressable
              key={nb.id}
              accessibilityRole="button"
              accessibilityLabel={nb.name}
              onPress={() => open(nb)}
              onLongPress={(e) => overlay.showMenu(anchorOf(e), menu(nb))}
              {...({ onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); overlay.showMenu(anchorOf(e), menu(nb)); } } as object)}
              style={({ pressed }) => [styles.tile, pressed && { opacity: 0.85 }]}
            >
              <View style={[styles.tileIcon, { backgroundColor: tint(accent, 0.16) }]}>
                <Icon name={notebookIcon(nb)} size={21} color={accent} />
              </View>
              {renaming ? (
                <InlineRename initial={nb.name} onDone={(v) => { ws.setRenaming(null); if (v) void ws.renameNotebook(nb.id, v); }} />
              ) : (
                <View>
                  <Text style={styles.tileName} numberOfLines={1}>{nb.name}</Text>
                  <Text style={styles.tileMeta} numberOfLines={1}>{eco?.header.title ?? 'Bloc de notas'}</Text>
                </View>
              )}
            </Pressable>
          );
        })}
        <Pressable accessibilityRole="button" onPress={() => void create()} style={[styles.tile, styles.tileNew]}>
          <Icon name="plus" size={24} color={accents.violet} />
          <Text style={styles.newText}>Nuevo ecosistema</Text>
        </Pressable>
      </View>
      <Text style={styles.hint}>Mantén presionado un ecosistema para cambiarle el nombre, el ícono o el color.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingBottom: 24, gap: 14 },
  header: { paddingTop: 8, paddingHorizontal: 4, gap: 2 },
  title: { fontFamily: headingFont, fontSize: 30, fontWeight: '700', color: colors.text },
  subtitle: { fontFamily: font, fontSize: 14, color: colors.textMuted },
  featured: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 14, overflow: 'hidden', ...cardShadow },
  blob: { position: 'absolute', right: -30, top: -40, width: 120, height: 120, borderRadius: 60, backgroundColor: 'rgba(207,178,214,0.35)' },
  featuredIcon: { width: 44, height: 44, borderRadius: 15, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  featuredTitle: { fontFamily: headingFont, fontSize: 19, fontWeight: '700', color: '#fff' },
  featuredSub: { fontFamily: font, fontSize: 13, color: '#fff' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    width: '47.5%',
    flexGrow: 1,
    height: 112,
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 22,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tileIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tileName: { fontFamily: font, fontSize: 15, fontWeight: '700', color: colors.text },
  tileMeta: { fontFamily: font, fontSize: 12, color: colors.textMuted, marginTop: 1 },
  tileNew: { alignItems: 'center', justifyContent: 'center', gap: 6, borderStyle: 'dashed', borderColor: colors.borderStrong, backgroundColor: 'transparent' },
  newText: { fontFamily: font, fontSize: 14, fontWeight: '700', color: accents.violet },
  hint: { fontFamily: font, fontSize: 12, color: colors.textMuted, textAlign: 'center', paddingHorizontal: 12 },
});
