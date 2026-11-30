import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import type { Notebook, PageMeta, Section } from '../data/types';
import { DEFAULT_NOTEBOOK_ICON, NOTEBOOK_ICONS } from '../state/ecosystems';
import { useWorkspace } from '../state/Workspace';
import { accents, colors, font, notebookPalette, sectionPalette } from '../theme';
import type { IconName } from './Icon';
import { useOverlay, type MenuItem } from './Overlay';

export const notebookIcon = (nb: Notebook) => (nb.icon || DEFAULT_NOTEBOOK_ICON) as IconName;

/** Menú contextual de un bloc de notas. */
export function useNotebookMenu() {
  const ws = useWorkspace();
  const overlay = useOverlay();
  return (nb: Notebook): MenuItem[] => [
    { label: 'Cambiar nombre', icon: 'pencil-outline', onPress: () => ws.setRenaming({ kind: 'notebook', id: nb.id, where: 'nav' }) },
    { label: 'Nuevo separador', icon: 'tab-plus', onPress: () => void ws.createSection(nb.id) },
    'divider',
    { label: 'Icono', icon: 'shape-outline', disabled: true },
    { icons: NOTEBOOK_ICONS, selected: nb.icon, onPick: (icon: IconName) => void ws.setNotebookIcon(nb.id, icon) },
    { label: 'Color', icon: 'palette-outline', disabled: true },
    { swatches: notebookPalette, selected: nb.color, onPick: (c: string) => void ws.setNotebookColor(nb.id, c) },
    'divider',
    { label: 'Subir', icon: 'arrow-up', onPress: () => void ws.moveNotebook(nb.id, -1) },
    { label: 'Bajar', icon: 'arrow-down', onPress: () => void ws.moveNotebook(nb.id, 1) },
    'divider',
    {
      label: 'Eliminar bloc de notas',
      icon: 'delete-outline',
      danger: true,
      onPress: async () => {
        const ok = await overlay.confirm({
          title: 'Eliminar bloc de notas',
          message: `Se eliminará «${nb.name}» con todos sus separadores y páginas. Esta acción no se puede deshacer.`,
          okLabel: 'Eliminar',
          danger: true,
        });
        if (ok) void ws.deleteNotebook(nb.id);
      },
    },
  ];
}

/** Menú contextual de un separador. */
export function useSectionMenu(where: 'nav' | 'tabs') {
  const ws = useWorkspace();
  const overlay = useOverlay();
  return (s: Section): MenuItem[] => [
    { label: 'Cambiar nombre', icon: 'pencil-outline', onPress: () => ws.setRenaming({ kind: 'section', id: s.id, where }) },
    { label: 'Nueva página', icon: 'file-plus-outline', onPress: () => void ws.createPage({ sectionId: s.id }) },
    'divider',
    { swatches: sectionPalette.map((p) => p.color), selected: s.color, onPick: (c: string) => void ws.setSectionColor(s.id, c) },
    'divider',
    { label: 'Mover a la izquierda', icon: 'arrow-left', onPress: () => void ws.moveSection(s.id, -1) },
    { label: 'Mover a la derecha', icon: 'arrow-right', onPress: () => void ws.moveSection(s.id, 1) },
    'divider',
    {
      label: 'Eliminar separador',
      icon: 'delete-outline',
      danger: true,
      onPress: async () => {
        const ok = await overlay.confirm({
          title: 'Eliminar separador',
          message: `Se eliminará «${s.name}» y todas sus páginas. Esta acción no se puede deshacer.`,
          okLabel: 'Eliminar',
          danger: true,
        });
        if (ok) void ws.deleteSection(s.id);
      },
    },
  ];
}

/** Menú contextual de una página. */
export function usePageMenu() {
  const ws = useWorkspace();
  const overlay = useOverlay();
  return (p: PageMeta, at: { x: number; y: number }): MenuItem[] => [
    { label: 'Nueva página', icon: 'file-plus-outline', onPress: () => void ws.createPage() },
    { label: 'Nueva subpágina', icon: 'file-tree-outline', onPress: () => void ws.createPage({ subpageOf: p.id }) },
    'divider',
    { label: 'Convertir en subpágina', icon: 'format-indent-increase', disabled: p.level >= 2, onPress: () => void ws.setPageLevel(p.id, p.level + 1) },
    { label: 'Promover subpágina', icon: 'format-indent-decrease', disabled: p.level === 0, onPress: () => void ws.setPageLevel(p.id, p.level - 1) },
    { label: 'Subir', icon: 'arrow-up', onPress: () => void ws.movePage(p.id, -1) },
    { label: 'Bajar', icon: 'arrow-down', onPress: () => void ws.movePage(p.id, 1) },
    {
      label: 'Mover a otro separador…',
      icon: 'folder-move-outline',
      onPress: () => {
        const items: MenuItem[] = [];
        ws.notebooks.forEach((nb) => {
          items.push({ label: nb.name, icon: notebookIcon(nb), disabled: true });
          ws.sectionsOf(nb.id)
            .filter((s) => s.id !== p.section_id)
            .forEach((s) => items.push({ label: `   ${s.name}`, icon: 'tab', onPress: () => void ws.movePageToSection(p.id, s.id) }));
        });
        overlay.showMenu(at, items);
      },
    },
    'divider',
    {
      label: 'Eliminar página',
      icon: 'delete-outline',
      danger: true,
      onPress: async () => {
        const ok = await overlay.confirm({
          title: 'Eliminar página',
          message: `Se eliminará «${p.title || 'Sin título'}». Esta acción no se puede deshacer.`,
          okLabel: 'Eliminar',
          danger: true,
        });
        if (ok) void ws.deletePage(p.id);
      },
    },
  ];
}

export function InlineRename({ initial, onDone, light }: { initial: string; onDone(value: string | null): void; light?: boolean }) {
  const [value, setValue] = useState(initial);
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  const done = useRef(false);
  const finish = (v: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(v);
  };
  useEffect(() => {
    const t = setTimeout(() => {
      ref.current?.focus();
      (ref.current as unknown as HTMLInputElement | null)?.select?.();
    }, 20);
    return () => clearTimeout(t);
  }, []);
  return (
    <TextInput
      ref={ref}
      value={value}
      onChangeText={setValue}
      onSubmitEditing={() => finish(value)}
      onBlur={() => finish(value)}
      onKeyPress={(e) => e.nativeEvent.key === 'Escape' && finish(null)}
      style={[styles.renameInput, light && styles.renameLight]}
    />
  );
}

const styles = StyleSheet.create({
  renameInput: {
    flex: 1,
    minWidth: 120,
    fontFamily: font,
    fontSize: 13,
    color: colors.text,
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: accents.violet,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  renameLight: { color: colors.text },
});
