import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '../state/Auth';
import { useWorkspace } from '../state/Workspace';
import { accents, colors, font, headingFont } from '../theme';
import { hv } from './hover';
import { Icon } from './Icon';
import { InlineRename, notebookIcon, useNotebookMenu } from './menus';
import { anchorOf, useOverlay } from './Overlay';

/** Menú lateral con los blocs de notas (ecosistemas), al estilo THEMIS. */
export function Sidebar({ onNavigate, onClose }: { onNavigate?: () => void; onClose?: () => void }) {
  const ws = useWorkspace();
  const auth = useAuth();
  const overlay = useOverlay();
  const menu = useNotebookMenu();
  const descarga = ws.notebookByEcosystem('descarga');
  const onDescarga = !!descarga && ws.selection.notebookId === descarga.id;

  return (
    <View style={styles.wrap}>
      <View style={styles.brand}>
        <LinearGradient colors={[accents.violet, accents.magenta]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.logo}>
          <Icon name="notebook-heart-outline" size={20} color="#fff" />
        </LinearGradient>
        <Text style={styles.brandName}>Agenda</Text>
        {onClose ? (
          <Pressable accessibilityLabel="Cerrar menú" onPress={onClose} style={hv(({ hovered }) => [styles.close, hovered && { backgroundColor: colors.hover }])}>
            <Icon name="close" size={20} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {/* La Descarga es la entrada principal: va arriba y destacada. */}
      {descarga && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: onDescarga }}
          onPress={() => {
            void ws.selectNotebook(descarga.id);
            onNavigate?.();
          }}
          style={styles.featuredWrap}
        >
          {({ hovered }: { hovered?: boolean; pressed: boolean }) => (
            <LinearGradient
              colors={[accents.lila, accents.violet, accents.magenta]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.featured, onDescarga && styles.featuredActive, hovered && { opacity: 0.94 }]}
            >
              <View style={styles.featuredIcon}>
                <Icon name="brain" size={22} color={accents.violet} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.featuredTitle}>{descarga.name}</Text>
                <Text style={styles.featuredSub}>Vacía tu mente</Text>
              </View>
              <Icon name="chevron-right" size={20} color="rgba(255,255,255,0.85)" />
            </LinearGradient>
          )}
        </Pressable>
      )}

      <Text style={styles.sectionLabel}>ECOSISTEMAS</Text>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.list}>
        {ws.notebooks.filter((nb) => nb.id !== descarga?.id).map((nb) => {
          const active = ws.selection.notebookId === nb.id;
          return (
            <Pressable
              key={nb.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                void ws.selectNotebook(nb.id);
                onNavigate?.();
              }}
              onLongPress={(e) => overlay.showMenu(anchorOf(e), menu(nb))}
              {...({ onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); overlay.showMenu(anchorOf(e), menu(nb)); } } as object)}
              style={hv(({ hovered }) => [
                styles.item,
                hovered && !active && { backgroundColor: colors.hover },
                active && [styles.itemActive, { backgroundColor: nb.color, shadowColor: nb.color }],
              ])}
            >
              <Icon name={notebookIcon(nb)} size={20} color={active ? '#fff' : colors.textMuted} />
              {ws.renaming?.kind === 'notebook' && ws.renaming.id === nb.id ? (
                <InlineRename initial={nb.name} onDone={(v) => { ws.setRenaming(null); if (v) void ws.renameNotebook(nb.id, v); }} />
              ) : (
                <Text style={[styles.itemText, active && styles.itemTextActive]} numberOfLines={1}>{nb.name}</Text>
              )}
            </Pressable>
          );
        })}

        <Pressable
          onPress={async () => {
            const name = await overlay.prompt({ title: 'Nuevo bloc de notas', label: 'Nombre del bloc', initial: `Bloc ${ws.notebooks.length + 1}`, okLabel: 'Crear' });
            if (name !== null) void ws.createNotebook(name);
          }}
          style={hv(({ hovered }) => [styles.item, styles.addItem, hovered && { backgroundColor: colors.hover }])}
        >
          <Icon name="plus" size={20} color={accents.violet} />
          <Text style={[styles.itemText, { color: accents.violet }]}>Nuevo bloc</Text>
        </Pressable>
      </ScrollView>

      <View style={styles.user}>
        <LinearGradient colors={[accents.violet, accents.magenta]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.avatar}>
          <Text style={styles.avatarText}>{(auth.email ?? 'T').charAt(0).toUpperCase()}</Text>
        </LinearGradient>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.userName} numberOfLines={1}>{auth.mode === 'supabase' ? auth.email ?? 'Tu cuenta' : 'Modo local'}</Text>
          <Text style={styles.userSub}>Tu espacio</Text>
        </View>
        {auth.mode === 'supabase' ? (
          <Pressable accessibilityLabel="Cerrar sesión" onPress={() => void ws.flush().then(auth.signOut)} style={hv(({ hovered }) => [styles.close, hovered && { backgroundColor: colors.hover }])}>
            <Icon name="logout" size={18} color={colors.textSubtle} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 256, backgroundColor: colors.card, borderRightWidth: 1, borderRightColor: colors.border },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingTop: 22, paddingBottom: 14 },
  logo: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  brandName: { fontFamily: headingFont, fontSize: 21, fontWeight: '700', color: colors.text, flex: 1 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: 12, paddingBottom: 16, gap: 3 },
  featuredWrap: { marginHorizontal: 12, marginBottom: 14 },
  featured: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 14, borderRadius: 20, shadowColor: accents.violet, shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } },
  featuredActive: { borderWidth: 2, borderColor: '#fff' },
  featuredIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  featuredTitle: { fontFamily: headingFont, fontSize: 18, fontWeight: '700', color: '#fff' },
  featuredSub: { fontFamily: font, fontSize: 12, color: 'rgba(255,255,255,0.88)' },
  sectionLabel: { fontFamily: font, fontSize: 11, fontWeight: '700', letterSpacing: 1.2, color: colors.textSubtle, paddingHorizontal: 28, paddingBottom: 6 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 16 },
  itemActive: { shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  itemText: { fontFamily: font, fontSize: 14, fontWeight: '500', color: colors.textMuted, flex: 1 },
  itemTextActive: { color: '#fff', fontWeight: '700' },
  addItem: { marginTop: 6, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong },
  user: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: 1, borderTopColor: colors.border },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: headingFont, fontSize: 15, fontWeight: '700', color: '#fff' },
  userName: { fontFamily: font, fontSize: 13, fontWeight: '600', color: colors.text },
  userSub: { fontFamily: font, fontSize: 11, color: colors.textSubtle },
});
