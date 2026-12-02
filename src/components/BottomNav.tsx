import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useMobileNav } from '../state/MobileNav';
import { usePlanner } from '../state/Planner';
import { useWorkspace } from '../state/Workspace';
import { accents, colors, font } from '../theme';
import { Icon, type IconName } from './Icon';

type Item = 'hoy' | 'calendario' | 'descarga' | 'espacios' | 'buscar';

/** Navegación inferior del celular: Hoy, Calendario, Descarga (al centro), Espacios y Buscar. */
export function BottomNav() {
  const ws = useWorkspace();
  const planner = usePlanner();
  const { tab, setTab } = useMobileNav();
  const current = ws.notebooks.find((n) => n.id === ws.selection.notebookId);

  let active: Item;
  if (tab) active = tab;
  else if (current?.ecosystem === 'inicio') active = 'hoy';
  else if (current?.ecosystem === 'planeador') active = 'calendario';
  else if (current?.ecosystem === 'descarga') active = 'descarga';
  else active = 'espacios';

  const go = (item: Item) => {
    if (item === 'espacios' || item === 'buscar') {
      setTab(item);
      return;
    }
    setTab(null);
    if (item === 'calendario') {
      void planner.openCalendar();
      return;
    }
    const nb = ws.notebookByEcosystem(item === 'hoy' ? 'inicio' : 'descarga');
    if (nb) void ws.openNotebookHome(nb.id);
  };

  const tabItem = (item: Item, label: string, icon: IconName) => {
    const on = active === item;
    return (
      <Pressable
        key={item}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={label}
        onPress={() => go(item)}
        style={styles.item}
      >
        <View style={[styles.iconBox, on && styles.iconBoxActive]}>
          <Icon name={icon} size={20} color={on ? '#fff' : colors.textMuted} />
        </View>
        <Text style={[styles.label, on && { color: colors.text, fontWeight: '700' }]}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.bar} accessibilityRole="tablist">
        {tabItem('hoy', 'Hoy', 'home-outline')}
        {tabItem('calendario', 'Calendario', 'calendar-month-outline')}
        {/* La Descarga va al centro, más grande y elevada: es la acción principal. */}
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: active === 'descarga' }}
          accessibilityLabel="Descarga"
          onPress={() => go('descarga')}
          style={styles.item}
        >
          <LinearGradient
            colors={[accents.lila, accents.violet, accents.magenta]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.hero, active === 'descarga' && styles.heroActive]}
          >
            <Icon name="brain" size={28} color="#fff" />
          </LinearGradient>
          <Text style={[styles.label, styles.heroLabel]}>Descarga</Text>
        </Pressable>
        {tabItem('espacios', 'Espacios', 'view-grid-outline')}
        {tabItem('buscar', 'Buscar', 'magnify')}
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
  hero: {
    width: 60,
    height: 60,
    borderRadius: 30,
    marginTop: -30,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: colors.background,
    shadowColor: accents.violet,
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  heroActive: { borderColor: '#fff' },
  heroLabel: { color: accents.violet, fontWeight: '800' },
});
