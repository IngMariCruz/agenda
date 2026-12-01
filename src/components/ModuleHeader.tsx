import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import type { Notebook } from '../data/types';
import { CUSTOM_HEADER, ecosystemByKey } from '../state/ecosystems';
import { font, headingFont } from '../theme';
import { Icon } from './Icon';
import { notebookIcon } from './menus';

/** Encabezado del módulo: degradado, título en Playfair e ilustración tipo sticker. */
export function ModuleHeader({ notebook, compact, slim, eyebrow, title }: { notebook: Notebook; compact?: boolean; slim?: boolean; eyebrow?: string; title?: string }) {
  const eco = ecosystemByKey(notebook.ecosystem);
  const header = eco?.header ?? { ...CUSTOM_HEADER, gradient: [notebook.color, CUSTOM_HEADER.gradient[1], CUSTOM_HEADER.gradient[2]] as [string, string, string] };

  // En el celular, con una hoja abierta, el encabezado ocupa una sola línea para dejarle espacio a la hoja.
  if (slim) {
    return (
      <LinearGradient colors={header.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.slim}>
        <Icon name={notebookIcon(notebook)} size={18} color="#fff" />
        <Text style={styles.slimTitle} numberOfLines={1}>{notebook.name}</Text>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={header.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.wrap, compact && styles.wrapCompact]}>
      {/* manchas decorativas */}
      <View style={[styles.blob, styles.blobA]} />
      <View style={[styles.blob, styles.blobB]} />

      <View style={styles.row}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.eyebrow} numberOfLines={1}>
            {(eyebrow ?? header.eyebrow).toUpperCase()}
          </Text>
          <Text style={[styles.title, compact && styles.titleCompact]} numberOfLines={2}>
            {title ?? (header.title || notebook.name)}
          </Text>
          {!compact && header.subtitle ? <Text style={styles.subtitle}>{header.subtitle}</Text> : null}
        </View>
        {eco?.header.image ? (
          <Image source={eco.header.image} style={[styles.image, compact && styles.imageCompact]} resizeMode="contain" accessibilityIgnoresInvertColors />
        ) : (
          <View style={[styles.iconBubble, compact && styles.iconBubbleCompact]}>
            <Icon name={notebookIcon(notebook)} size={compact ? 26 : 36} color="#fff" />
          </View>
        )}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: 28, paddingHorizontal: 24, paddingTop: 20, paddingBottom: 18, overflow: 'hidden', minHeight: 132, justifyContent: 'center' },
  slim: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10 },
  slimTitle: { fontFamily: headingFont, fontSize: 18, fontWeight: '700', color: '#fff', flex: 1 },
  wrapCompact: { borderRadius: 22, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 12, minHeight: 96 },
  blob: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.1)' },
  blobA: { width: 170, height: 170, right: -40, top: -50 },
  blobB: { width: 140, height: 140, left: -30, bottom: -60 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  eyebrow: { fontFamily: font, fontSize: 11, fontWeight: '600', letterSpacing: 1.6, color: 'rgba(255,255,255,0.82)' },
  title: { fontFamily: headingFont, fontSize: 30, fontWeight: '700', color: '#fff', marginTop: 4, lineHeight: 36 },
  titleCompact: { fontSize: 22, lineHeight: 28 },
  subtitle: { fontFamily: font, fontSize: 14, color: 'rgba(255,255,255,0.88)', marginTop: 4 },
  image: { width: 124, height: 104, marginVertical: -12 },
  imageCompact: { width: 80, height: 72, marginVertical: -8 },
  iconBubble: { width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  iconBubbleCompact: { width: 52, height: 52, borderRadius: 26 },
});
