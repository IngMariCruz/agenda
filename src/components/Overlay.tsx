import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';

import { accents, colors, font, headingFont } from '../theme';
import { Icon, type IconName } from './Icon';
import { hv } from './hover';

export type MenuItem =
  | {
      label: string;
      icon?: IconName;
      onPress?: () => void;
      danger?: boolean;
      disabled?: boolean;
      hint?: string;
    }
  | { swatches: string[]; selected?: string; onPick(color: string): void }
  | { icons: IconName[]; selected?: string; onPick(icon: IconName): void }
  | 'divider';

interface PromptOpts {
  title: string;
  label?: string;
  initial?: string;
  okLabel?: string;
  placeholder?: string;
}

interface ConfirmOpts {
  title: string;
  message: string;
  okLabel?: string;
  danger?: boolean;
}

interface OverlayValue {
  showMenu(anchor: { x: number; y: number }, items: MenuItem[]): void;
  prompt(opts: PromptOpts): Promise<string | null>;
  confirm(opts: ConfirmOpts): Promise<boolean>;
}

const Ctx = createContext<OverlayValue | null>(null);

type Dialog =
  | { kind: 'prompt'; opts: PromptOpts; resolve(v: string | null): void }
  | { kind: 'confirm'; opts: ConfirmOpts; resolve(v: boolean): void };

/** Coordenadas de pantalla de un clic derecho o una pulsación larga. */
export function anchorOf(e: GestureResponderEvent | { nativeEvent: unknown }) {
  const n = e.nativeEvent as { pageX?: number; pageY?: number; clientX?: number; clientY?: number };
  return { x: n.clientX ?? n.pageX ?? 0, y: n.clientY ?? n.pageY ?? 0 };
}

export function OverlayProvider({ children }: { children: React.ReactNode }) {
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const showMenu = useCallback((anchor: { x: number; y: number }, items: MenuItem[]) => setMenu({ ...anchor, items }), []);
  const prompt = useCallback((opts: PromptOpts) => new Promise<string | null>((resolve) => setDialog({ kind: 'prompt', opts, resolve })), []);
  const confirm = useCallback((opts: ConfirmOpts) => new Promise<boolean>((resolve) => setDialog({ kind: 'confirm', opts, resolve })), []);

  return (
    <Ctx.Provider value={{ showMenu, prompt, confirm }}>
      {children}
      {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} />}
      {dialog && <DialogView dialog={dialog} onClose={() => setDialog(null)} />}
    </Ctx.Provider>
  );
}

export function useOverlay() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useOverlay fuera de OverlayProvider');
  return v;
}

function ContextMenu({ x, y, items, onClose }: { x: number; y: number; items: MenuItem[]; onClose(): void }) {
  const { width, height } = useWindowDimensions();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const left = Math.max(4, Math.min(x, width - size.w - 8));
  const top = Math.max(4, y + size.h > height - 8 ? y - size.h : y);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <Pressable style={StyleSheet.absoluteFill} onPress={onClose} {...({ onContextMenu: (e: Event) => { e.preventDefault(); onClose(); } } as object)}>
      <View
        style={[styles.menu, { left, top, opacity: size.w ? 1 : 0 }]}
        onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      >
        {items.map((item, i) => {
          if (item === 'divider') return <View key={i} style={styles.divider} />;
          if ('icons' in item) {
            return (
              <View key={i} style={styles.swatchRow}>
                {item.icons.map((name) => (
                  <Pressable
                    key={name}
                    accessibilityLabel={`Icono ${name}`}
                    onPress={() => {
                      item.onPick(name);
                      onClose();
                    }}
                    style={hv(({ hovered }) => [styles.iconChoice, hovered && { backgroundColor: colors.hover }, item.selected === name && styles.iconChoiceSelected])}
                  >
                    <Icon name={name} size={18} color={item.selected === name ? colors.brand : colors.textMuted} />
                  </Pressable>
                ))}
              </View>
            );
          }
          if ('swatches' in item) {
            return (
              <View key={i} style={styles.swatchRow}>
                {item.swatches.map((c) => (
                  <Pressable
                    key={c}
                    accessibilityLabel={`Color ${c}`}
                    onPress={() => {
                      item.onPick(c);
                      onClose();
                    }}
                    style={[styles.swatch, { backgroundColor: c }, item.selected === c && styles.swatchSelected]}
                  />
                ))}
              </View>
            );
          }
          return (
            <Pressable
              key={i}
              disabled={item.disabled}
              onPress={() => {
                onClose();
                item.onPress?.();
              }}
              style={hv(({ hovered, pressed }) => [
                styles.item,
                (hovered || pressed) && { backgroundColor: colors.hover },
                item.disabled && { opacity: 0.4 },
              ])}
            >
              <View style={styles.itemIcon}>{item.icon && <Icon name={item.icon} size={16} color={item.danger ? colors.danger : colors.textMuted} />}</View>
              <Text style={[styles.itemText, item.danger && { color: colors.danger }]}>{item.label}</Text>
              {item.hint ? <Text style={styles.hint}>{item.hint}</Text> : null}
            </Pressable>
          );
        })}
      </View>
    </Pressable>
  );
}

function DialogView({ dialog, onClose }: { dialog: Dialog; onClose(): void }) {
  const [value, setValue] = useState(dialog.kind === 'prompt' ? dialog.opts.initial ?? '' : '');
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  const finish = (ok: boolean) => {
    if (dialog.kind === 'prompt') dialog.resolve(ok ? value : null);
    else dialog.resolve(ok);
    onClose();
  };

  useEffect(() => {
    const t = setTimeout(() => {
      input.current?.focus();
      if (Platform.OS === 'web') (input.current as unknown as HTMLInputElement | null)?.select?.();
    }, 30);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish(false);
      if (e.key === 'Enter' && dialog.kind === 'confirm') finish(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const danger = dialog.kind === 'confirm' && dialog.opts.danger;
  return (
    <View style={styles.backdrop}>
      <View style={styles.dialog}>
        <Text style={styles.dialogTitle}>{dialog.opts.title}</Text>
        {dialog.kind === 'confirm' ? (
          <Text style={styles.dialogText}>{dialog.opts.message}</Text>
        ) : (
          <>
            {dialog.opts.label ? <Text style={styles.dialogLabel}>{dialog.opts.label}</Text> : null}
            <TextInput
              ref={input}
              value={value}
              onChangeText={setValue}
              placeholder={dialog.opts.placeholder}
              onSubmitEditing={() => finish(true)}
              style={styles.input}
            />
          </>
        )}
        <View style={styles.dialogButtons}>
          <Pressable onPress={() => finish(false)} style={[styles.btn, styles.btnGhost]}>
            <Text style={styles.btnGhostText}>Cancelar</Text>
          </Pressable>
          <Pressable onPress={() => finish(true)} style={[styles.btn, { backgroundColor: danger ? colors.danger : colors.brand }]}>
            <Text style={styles.btnText}>{dialog.opts.okLabel ?? 'Aceptar'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    minWidth: 230,
    backgroundColor: '#fff',
    borderRadius: 18,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: accents.violet,
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 10, borderRadius: 12 },
  itemIcon: { width: 24 },
  itemText: { fontFamily: font, fontSize: 13, color: colors.text, flex: 1 },
  hint: { fontFamily: font, fontSize: 11, color: colors.textSubtle, marginLeft: 16 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 4 },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 10, paddingVertical: 6, maxWidth: 240, gap: 6 },
  swatch: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(0,0,0,0.1)' },
  swatchSelected: { borderWidth: 2, borderColor: colors.text },
  iconChoice: { width: 30, height: 30, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  iconChoiceSelected: { backgroundColor: colors.brandLight },
  backdrop: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(50,39,72,0.38)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  dialog: { backgroundColor: colors.card, borderRadius: 28, padding: 26, width: '100%', maxWidth: 440 },
  dialogTitle: { fontFamily: headingFont, fontSize: 22, fontWeight: '700', color: colors.text, marginBottom: 12 },
  dialogText: { fontFamily: font, fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  dialogLabel: { fontFamily: font, fontSize: 13, color: colors.textMuted, marginBottom: 6 },
  input: {
    fontFamily: font,
    fontSize: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: colors.text,
  },
  dialogButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 24 },
  btn: { paddingHorizontal: 20, paddingVertical: 11, borderRadius: 999, minWidth: 104, alignItems: 'center' },
  btnText: { fontFamily: font, color: '#fff', fontSize: 14, fontWeight: '700' },
  btnGhost: { borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff' },
  btnGhostText: { fontFamily: font, color: colors.text, fontSize: 14 },
});
