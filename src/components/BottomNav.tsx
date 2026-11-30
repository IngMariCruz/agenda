import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ecosystemByKey } from '../state/ecosystems';
import { useWorkspace } from '../state/Workspace';
import { accents, colors, font, headingFont, tint } from '../theme';
import { Icon, type IconName } from './Icon';
import { notebookIcon } from './menus';
import { useOverlay } from './Overlay';

const SHORTCUTS: { key: string; label: string; icon: IconName }[] = [
  { key: 'inicio', label: 'Mi día', icon: 'home-outline' },
  { key: 'planeador', label: 'Planeador', icon: 'calendar-month-outline' },
  { key: 'descarga', label: 'Descarga', icon: 'brain' },
  { key: 'finanzas', label: 'Finanzas', icon: 'wallet-outline' },
];

/** Navegación inferior del móvil, como en THEMIS: cuatro accesos y «Más». */
export function BottomNav({ more, setMore }: { more: boolean; setMore(v: boolean | ((m: boolean) => boolean)): void }) {
  const ws = useWorkspace();
  const current = ws.notebooks.find((n) => n.id === ws.selection.notebookId);

  return (
    <View style={styles.wrap}>
        <View style={styles.bar}>
          {SHORTCUTS.map((s) => {
            const nb = ws.notebookByEcosystem(s.key);
            const active = !!nb && current?.id === nb.id && !more;
            return (
              <Pressable key={s.key} disabled={!nb} onPress={() => nb && void ws.selectNotebook(nb.id)} style={styles.item} accessibilityLabel={s.label}>
                <View style={[styles.iconBox, active && styles.iconBoxActive]}>
                  <Icon name={s.icon} size={20} color={active ? '#fff' : colors.textMuted} />
                </View>
                <Text style={[styles.label, active && { color: colors.text }]}>{s.label}</Text>
              </Pressable>
            );
          })}
          <Pressable onPress={() => setMore((m) => !m)} style={styles.item} accessibilityLabel="Más módulos">
            <View style={[styles.iconBox, more && styles.iconBoxActive]}>
              <Icon name="view-grid-outline" size={20} color={more ? '#fff' : colors.textMuted} />
            </View>
            <Text style={[styles.label, more && { color: colors.text }]}>Más</Text>
          </Pressable>
        </View>
    </View>
  );
}

export function MoreSheet({ onClose }: { onClose(): void }) {
  const ws = useWorkspace();
  const overlay = useOverlay();
  return (
    <View style={styles.sheetLayer}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Cerrar" />
      <View style={styles.sheet}>
        <View style={styles.grabber} />
        <Text style={styles.sheetTitle}>Tus ecosistemas</Text>
        <ScrollView contentContainerStyle={styles.grid}>
          {ws.notebooks.map((nb) => {
            const accent = ecosystemByKey(nb.ecosystem)?.accent ?? nb.color;
            return (
              <Pressable
                key={nb.id}
                onPress={() => {
                  onClose();
                  void ws.selectNotebook(nb.id);
                }}
                style={styles.tile}
              >
                <View style={[styles.tileIcon, { backgroundColor: tint(accent, 0.16) }]}>
                  <Icon name={notebookIcon(nb)} size={22} color={accent} />
                </View>
                <Text style={styles.tileText} numberOfLines={1}>{nb.name}</Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={async () => {
              const name = await overlay.prompt({ title: 'Nuevo bloc de notas', label: 'Nombre del bloc', okLabel: 'Crear' });
              if (name !== null) {
                onClose();
                void ws.createNotebook(name);
              }
            }}
            style={styles.tile}
          >
            <View style={[styles.tileIcon, { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong }]}>
              <Icon name="plus" size={22} color={accents.violet} />
            </View>
            <Text style={styles.tileText}>Nuevo bloc</Text>
          </Pressable>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 10, backgroundColor: colors.background },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: 'rgba(253,248,253,0.95)',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 6,
    shadowColor: accents.violet,
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  item: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 2 },
  iconBox: { width: 40, height: 40, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  iconBoxActive: { backgroundColor: accents.violet, shadowColor: accents.violet, shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  label: { fontFamily: font, fontSize: 10, fontWeight: '600', color: colors.textMuted },
  sheetLayer: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 50, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(50,39,72,0.35)' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 18, paddingBottom: 110, paddingTop: 10, maxHeight: 560 },
  grabber: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, marginBottom: 12 },
  sheetTitle: { fontFamily: headingFont, fontSize: 20, fontWeight: '700', color: colors.text, marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '22%', minWidth: 72, alignItems: 'center', gap: 6, paddingVertical: 6 },
  tileIcon: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tileText: { fontFamily: font, fontSize: 11, fontWeight: '600', color: colors.text },
});
