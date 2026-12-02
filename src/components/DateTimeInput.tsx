import React from 'react';
import { Platform, StyleSheet, TextInput } from 'react-native';

import { colors, font } from '../theme';

/** Selector de fecha u hora: nativo del navegador en web, texto en el móvil. */
export function DateTimeInput({
  kind,
  value,
  onChange,
  label,
  grow,
}: {
  kind: 'date' | 'time';
  value: string;
  onChange(v: string): void;
  label?: string;
  /** Ocupa el ancho disponible (en formularios). */
  grow?: boolean;
}) {
  if (Platform.OS === 'web') {
    return (
      <input
        type={kind}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label ?? (kind === 'date' ? 'Fecha' : 'Hora')}
        style={{
          fontFamily: font,
          fontSize: 14,
          padding: '8px 12px',
          border: `1px solid ${colors.border}`,
          borderRadius: 999,
          color: colors.text,
          background: '#fff',
          minWidth: 0,
          ...(grow ? { flex: 1 } : null),
        }}
      />
    );
  }
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      accessibilityLabel={label}
      placeholder={kind === 'date' ? 'AAAA-MM-DD' : 'HH:MM'}
      placeholderTextColor={colors.textSubtle}
      style={[styles.native, { width: kind === 'date' ? 120 : 80 }, grow && { flex: 1 }]}
    />
  );
}

const styles = StyleSheet.create({
  native: {
    fontFamily: font,
    fontSize: 14,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: '#fff',
  },
});
