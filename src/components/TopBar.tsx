import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { SearchHit } from '../data/types';
import { formatShortDate } from '../lib/util';
import { useAuth } from '../state/Auth';
import { useEditor } from '../state/Editor';
import { useWorkspace } from '../state/Workspace';
import { accents, colors, font, headingFont, monoFont } from '../theme';
import { hv } from './hover';
import { Icon } from './Icon';
import { useTutorial } from './Onboarding';
import { useOverlay } from './Overlay';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Buenos días';
  if (h < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

/** Menú de la cuenta: correo, tutorial y cerrar sesión. */
export function useAccountMenu() {
  const ws = useWorkspace();
  const auth = useAuth();
  const overlay = useOverlay();
  const tutorial = useTutorial();
  return (anchor: { x: number; y: number }) =>
    overlay.showMenu(anchor, [
      { label: auth.mode === 'supabase' ? auth.email ?? 'Tu cuenta' : 'Modo local (este navegador)', icon: 'account-circle-outline', disabled: true },
      { label: 'Ver tutorial', icon: 'play-circle-outline', onPress: () => tutorial.show(0) },
      auth.mode === 'local'
        ? { label: 'Configura Supabase en .env.local para sincronizar', icon: 'information-outline', disabled: true }
        : { label: 'Cerrar sesión', icon: 'logout', onPress: () => void ws.flush().then(auth.signOut) },
    ]);
}

/** Barra superior estilo THEMIS: saludo, buscador, estado de guardado y cuenta. */
export function TopBar({ compact }: { compact: boolean }) {
  const ws = useWorkspace();
  const ed = useEditor();
  const auth = useAuth();
  const accountMenu = useAccountMenu();

  const saving = ws.saveState === 'saving';
  const failed = ws.saveState === 'error';

  return (
    <View style={[styles.bar, compact && styles.barCompact]}>
      {!compact && (
        <Pressable
          accessibilityLabel={ed.navOpen ? 'Ocultar menú' : 'Mostrar menú'}
          onPress={() => ed.setNavOpen(!ed.navOpen)}
          style={hv(({ hovered }) => [styles.round, hovered && { backgroundColor: colors.hover }])}
        >
          <Icon name="menu" size={20} color={colors.textMuted} />
        </Pressable>
      )}

      <View style={{ flex: compact ? 1 : undefined, minWidth: 0 }}>
        <Text style={[styles.hello, compact && { fontSize: 17 }]} numberOfLines={1}>
          {greeting()} 👋
        </Text>
        {!compact && <Text style={styles.sub}>Bienvenida de vuelta a tu espacio.</Text>}
      </View>

      {!compact && <View style={{ flex: 1 }} />}
      <SearchBox compact={compact} />

      {ws.saveState !== 'idle' && (
        <View style={[styles.saveChip, failed && { backgroundColor: '#FBE3E8' }]}>
          <Icon
            name={failed ? 'cloud-alert' : saving ? 'cloud-sync-outline' : 'cloud-check-outline'}
            size={16}
            color={failed ? colors.danger : saving ? accents.violet : accents.teal}
          />
          {!compact && (
            <Text style={[styles.saveText, failed && { color: colors.danger }]}>{failed ? 'Sin guardar' : saving ? 'Guardando' : 'Guardado'}</Text>
          )}
        </View>
      )}

      <Pressable
        accessibilityLabel="Cuenta"
        onPress={(e) => {
          const n = e.nativeEvent as unknown as { pageX: number };
          accountMenu({ x: n.pageX - 220, y: 64 });
        }}
      >
        <LinearGradient colors={[accents.violet, accents.magenta]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.avatar}>
          <Text style={styles.avatarText}>{(auth.email ?? 'T').charAt(0).toUpperCase()}</Text>
        </LinearGradient>
      </Pressable>
    </View>
  );
}

function SearchBox({ compact }: { compact: boolean }) {
  const ws = useWorkspace();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  // Ctrl+E enfoca la búsqueda.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const changeQuery = (v: string) => {
    setQ(v);
    setBusy(!!v.trim());
    if (!v.trim()) setHits(null);
  };

  useEffect(() => {
    if (!q.trim()) return;
    const t = setTimeout(async () => {
      try {
        await ws.flush();
        setHits(await ws.repo.searchPages(q));
      } catch (e) {
        ws.notify(String(e));
      } finally {
        setBusy(false);
      }
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, ws.repo]);

  const where = (id: string) => {
    const s = ws.sections.find((x) => x.id === id);
    const nb = s && ws.notebooks.find((n) => n.id === s.notebook_id);
    return s ? `${nb?.name ?? ''} › ${s.name}` : '';
  };

  const open = (hit: SearchHit) => {
    void ws.openSearchHit(hit);
    changeQuery('');
    input.current?.blur();
  };

  return (
    <View style={[styles.searchWrap, compact && { width: 150 }]}>
      <View style={[styles.search, focused && styles.searchFocused]}>
        <Icon name="magnify" size={16} color={colors.textMuted} />
        <TextInput
          ref={input}
          value={q}
          onChangeText={changeQuery}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 200)}
          placeholder={compact ? 'Buscar' : 'Buscar en tus notas… (Ctrl+E)'}
          placeholderTextColor={colors.textSubtle}
          onSubmitEditing={() => hits?.[0] && open(hits[0])}
          style={styles.searchInput}
        />
        {q ? (
          <Pressable onPress={() => changeQuery('')} accessibilityLabel="Limpiar búsqueda">
            <Icon name="close" size={14} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {focused && (hits || busy) && (
        <View style={styles.results}>
          {busy && <Text style={styles.resultEmpty}>Buscando…</Text>}
          {!busy && hits && !hits.length && <Text style={styles.resultEmpty}>Nada coincide con «{q}»</Text>}
          {!busy &&
            hits?.map((h) => (
              <Pressable key={h.id} onPress={() => open(h)} style={hv(({ hovered }) => [styles.result, hovered && { backgroundColor: colors.hover }])}>
                <View style={styles.resultIcon}>
                  <Icon name="file-document-outline" size={16} color={accents.violet} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.resultTitle} numberOfLines={1}>{h.title || 'Sin título'}</Text>
                  <Text style={styles.resultMeta} numberOfLines={1}>
                    {where(h.section_id)} · <Text style={{ fontFamily: monoFont }}>{formatShortDate(h.updated_at)}</Text>
                  </Text>
                  {h.snippet ? <Text style={styles.resultSnippet} numberOfLines={2}>{h.snippet}</Text> : null}
                </View>
              </Pressable>
            ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 24,
    paddingVertical: 14,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    zIndex: 30,
  },
  barCompact: { paddingHorizontal: 16, paddingVertical: 10, gap: 10 },
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  hello: { fontFamily: headingFont, fontSize: 19, fontWeight: '700', color: colors.text },
  sub: { fontFamily: font, fontSize: 12, color: colors.textMuted, marginTop: 1 },
  saveChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: '#F1E9F6' },
  saveText: { fontFamily: font, fontSize: 12, fontWeight: '600', color: colors.textMuted },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: headingFont, fontSize: 16, fontWeight: '700', color: '#fff' },
  searchWrap: { width: 300 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, paddingHorizontal: 14 },
  searchFocused: { borderColor: accents.violet, backgroundColor: '#fff' },
  searchInput: { flex: 1, fontFamily: font, fontSize: 13, color: colors.text, height: 38, outlineStyle: 'none' } as object,
  results: {
    position: 'absolute',
    top: 46,
    right: 0,
    width: 380,
    maxWidth: '100%',
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 6,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: accents.violet,
    shadowOpacity: 0.16,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    maxHeight: 440,
    overflow: 'hidden',
  },
  result: { flexDirection: 'row', gap: 10, padding: 10, borderRadius: 14 },
  resultIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#EDE3F7', alignItems: 'center', justifyContent: 'center' },
  resultTitle: { fontFamily: font, fontSize: 13, fontWeight: '700', color: colors.text },
  resultMeta: { fontFamily: font, fontSize: 11, color: colors.textSubtle, marginTop: 1 },
  resultSnippet: { fontFamily: font, fontSize: 12, color: colors.textMuted, marginTop: 3 },
  resultEmpty: { fontFamily: font, fontSize: 13, color: colors.textMuted, padding: 12 },
});
