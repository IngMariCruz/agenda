import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Notebook, PageMeta, Section } from '../../data/types';
import { formatShortDate } from '../../lib/util';
import { CUSTOM_HEADER, ecosystemByKey } from '../../state/ecosystems';
import { useMobileNav } from '../../state/MobileNav';
import { usePlanner } from '../../state/Planner';
import { useWorkspace } from '../../state/Workspace';
import { accents, cardShadow, colors, font, headingFont, monoFont, tint } from '../../theme';
import { Icon } from '../Icon';
import { InlineRename, notebookIcon, useNotebookMenu, usePageMenu, useSectionMenu } from '../menus';
import { anchorOf, useOverlay, type MenuItem } from '../Overlay';

const PREVIEW = 3;

/** Un ecosistema en el celular: sus separadores como tarjetas, cada una con sus páginas. */
export function NotebookOverview({ notebook }: { notebook: Notebook }) {
  const ws = useWorkspace();
  const planner = usePlanner();
  const overlay = useOverlay();
  const { setTab } = useMobileNav();
  const notebookMenu = useNotebookMenu();
  const eco = ecosystemByKey(notebook.ecosystem);
  const header = eco?.header ?? { ...CUSTOM_HEADER, gradient: [notebook.color, accents.violet, accents.lila] as [string, string, string] };
  const sections = ws.sectionsOf(notebook.id);
  const renamingNotebook = ws.renaming?.kind === 'notebook' && ws.renaming.id === notebook.id;

  // Las páginas de cada separador se cargan una vez.
  const { loadPages } = ws;
  const sectionKey = sections.map((s) => s.id).join(',');
  useEffect(() => {
    sectionKey
      .split(',')
      .filter(Boolean)
      .forEach((id) => void loadPages(id).catch(() => {}));
  }, [sectionKey, loadPages]);

  /** Cambiar de ecosistema sin volver a la lista. */
  const switchMenu = (e: Parameters<typeof anchorOf>[0]) => {
    const items: MenuItem[] = ws.notebooks.map((nb) => ({
      label: nb.name,
      icon: notebookIcon(nb),
      disabled: nb.id === notebook.id,
      onPress: () => {
        if (nb.ecosystem === 'planeador') void planner.openCalendar();
        else void ws.openNotebookHome(nb.id);
      },
    }));
    overlay.showMenu(anchorOf(e), items);
  };

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content}>
      <LinearGradient colors={header.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.header}>
        <View style={styles.blob} />
        {eco?.header.image ? <Image source={eco.header.image} style={styles.sticker} resizeMode="contain" /> : null}
        <View style={styles.headerRow}>
          <Pressable accessibilityLabel="Volver a tus ecosistemas" onPress={() => setTab('espacios')} style={styles.roundLight}>
            <Icon name="chevron-left" size={24} color="#fff" />
          </Pressable>
          <Pressable accessibilityLabel={`Buscar en ${notebook.name}`} onPress={() => setTab('buscar')} style={styles.roundLight}>
            <Icon name="magnify" size={20} color="#fff" />
          </Pressable>
          <Pressable
            accessibilityLabel="Opciones del ecosistema"
            onPress={(e) => overlay.showMenu(anchorOf(e), notebookMenu(notebook))}
            style={styles.roundLight}
          >
            <Icon name="dots-horizontal" size={20} color="#fff" />
          </Pressable>
        </View>
        {renamingNotebook ? (
          <View style={styles.renameBox}>
            <InlineRename initial={notebook.name} onDone={(v) => { ws.setRenaming(null); if (v) void ws.renameNotebook(notebook.id, v); }} />
          </View>
        ) : (
          <Pressable accessibilityLabel="Cambiar de ecosistema" onPress={switchMenu} style={styles.titleBtn}>
            <Text style={styles.title} numberOfLines={1}>{notebook.name}</Text>
            <Icon name="chevron-down" size={22} color="#fff" />
          </Pressable>
        )}
      </LinearGradient>

      {sections.map((s) => (
        <SectionCard key={s.id} section={s} pages={ws.pagesBySection[s.id]} />
      ))}

      <Pressable accessibilityRole="button" onPress={() => void ws.createSection(notebook.id)} style={styles.newSection}>
        <Icon name="plus" size={18} color={accents.violet} />
        <Text style={styles.newSectionText}>Nuevo separador</Text>
      </Pressable>
    </ScrollView>
  );
}

function SectionCard({ section, pages }: { section: Section; pages: PageMeta[] | undefined }) {
  const ws = useWorkspace();
  const overlay = useOverlay();
  const sectionMenu = useSectionMenu('tabs');
  const pageMenu = usePageMenu();
  const [expanded, setExpanded] = useState(false);
  const sorted = [...(pages ?? [])].sort((a, b) => a.position - b.position);
  const shown = expanded ? sorted : sorted.slice(0, PREVIEW);
  const renaming = ws.renaming?.kind === 'section' && ws.renaming.id === section.id;

  return (
    <View style={styles.card}>
      <Pressable
        onLongPress={(e) => overlay.showMenu(anchorOf(e), sectionMenu(section))}
        {...({ onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); overlay.showMenu(anchorOf(e), sectionMenu(section)); } } as object)}
        style={styles.cardHead}
      >
        <View style={[styles.dot, { backgroundColor: section.color }]} />
        {renaming ? (
          <InlineRename initial={section.name} onDone={(v) => { ws.setRenaming(null); if (v) void ws.renameSection(section.id, v); }} />
        ) : (
          <Text style={styles.cardTitle} numberOfLines={1}>{section.name}</Text>
        )}
        <Text style={styles.count}>{pages ? pages.length : ''}</Text>
        <Pressable
          accessibilityLabel={`Opciones de ${section.name}`}
          onPress={(e) => overlay.showMenu(anchorOf(e), sectionMenu(section))}
          style={styles.iconBtn}
        >
          <Icon name="dots-horizontal" size={20} color={colors.textMuted} />
        </Pressable>
        <Pressable
          accessibilityLabel={`Nueva página en ${section.name}`}
          onPress={() => void ws.createPage({ sectionId: section.id })}
          style={[styles.iconBtn, styles.addBtn]}
        >
          <Icon name="plus" size={20} color={accents.violet} />
        </Pressable>
      </Pressable>

      {pages === undefined ? <Text style={styles.empty}>Cargando…</Text> : null}
      {pages?.length === 0 ? <Text style={styles.empty}>Sin páginas todavía. Toca + para crear la primera.</Text> : null}
      {shown.map((p) => (
        <Pressable
          key={p.id}
          onPress={() => void ws.openPageAnywhere(section.id, p.id)}
          onLongPress={(e) => overlay.showMenu(anchorOf(e), pageMenu(p, anchorOf(e)))}
          style={({ pressed }) => [styles.pageRow, { paddingLeft: p.level * 14 }, pressed && { opacity: 0.7 }]}
        >
          <Text style={[styles.pageTitle, !p.title && styles.untitled]} numberOfLines={1}>{p.title || 'Sin título'}</Text>
          <Text style={styles.pageDate}>{formatShortDate(p.updated_at || p.created_at)}</Text>
        </Pressable>
      ))}
      {sorted.length > PREVIEW ? (
        <Pressable onPress={() => setExpanded((v) => !v)} style={styles.more}>
          <Text style={styles.moreText}>{expanded ? 'Ver menos' : `Ver las ${sorted.length} páginas`}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingBottom: 24 },
  header: { borderRadius: 26, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 18, minHeight: 140, overflow: 'hidden', ...cardShadow },
  blob: { position: 'absolute', right: -36, top: -54, width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(255,255,255,0.14)' },
  sticker: { position: 'absolute', right: 14, bottom: 6, width: 92, height: 112 },
  headerRow: { flexDirection: 'row', gap: 8, marginLeft: -4 },
  roundLight: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  titleBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 12, minHeight: 44, paddingRight: 100 },
  title: { fontFamily: headingFont, fontSize: 30, fontWeight: '700', color: '#fff' },
  renameBox: { flexDirection: 'row', marginTop: 16, marginRight: 100 },
  card: { backgroundColor: colors.card, borderRadius: 22, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8, ...cardShadow },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  cardTitle: { flex: 1, fontFamily: font, fontSize: 16, fontWeight: '700', color: colors.text },
  count: { fontFamily: monoFont, fontSize: 12, color: colors.textMuted },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  addBtn: { backgroundColor: tint(accents.violet, 0.12) },
  empty: { fontFamily: font, fontSize: 13, color: colors.textMuted, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#EFE4EF' },
  pageRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderTopWidth: 1, borderTopColor: '#EFE4EF' },
  pageTitle: { flex: 1, fontFamily: font, fontSize: 15, color: colors.text },
  untitled: { color: colors.textMuted, fontStyle: 'italic' },
  pageDate: { fontFamily: monoFont, fontSize: 12, color: colors.textMuted },
  more: { minHeight: 44, justifyContent: 'center', borderTopWidth: 1, borderTopColor: '#EFE4EF' },
  moreText: { fontFamily: font, fontSize: 14, fontWeight: '700', color: accents.violet },
  newSection: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 52, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong },
  newSectionText: { fontFamily: font, fontSize: 14, fontWeight: '700', color: accents.violet },
});
