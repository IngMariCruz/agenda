import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { errorMessage } from '../lib/util';
import { useAuth } from '../state/Auth';
import { accents, colors, font, headingFont } from '../theme';
import { hv } from './hover';
import { Icon } from './Icon';

const MESSAGES: Record<string, string> = {
  'Invalid login credentials': 'Correo o contraseña incorrectos.',
  'Email not confirmed': 'Confirma tu correo antes de entrar (revisa tu bandeja de entrada).',
  'User already registered': 'Ya existe una cuenta con ese correo.',
};

function hasLinkError() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const raw = window.location.hash.replace(/^#/, '') || window.location.search.replace(/^\?/, '');
  const params = new URLSearchParams(raw);
  return !!(params.get('error') || params.get('error_code'));
}

function linkError(): string | null {
  return hasLinkError()
    ? 'El enlace de confirmación venció o ya se usó. Inicia sesión; si no puedes, regístrate de nuevo para recibir otro correo.'
    : null;
}

export function AuthScreen() {
  const auth = useAuth();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  // Si el enlace del correo vino con un error (vencido o ya usado), se explica aquí.
  const [error, setError] = useState<string | null>(linkError);
  const [info, setInfo] = useState<string | null>(null);
  const { width } = useWindowDimensions();

  // Se limpia la dirección para que el aviso no vuelva a salir al recargar.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && hasLinkError()) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const submit = async () => {
    setError(null);
    setInfo(null);
    if (!email.trim() || password.length < 6) {
      setError('Escribe tu correo y una contraseña de al menos 6 caracteres.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'in') await auth.signIn(email.trim(), password);
      else {
        const r = await auth.signUp(email.trim(), password);
        if (r === 'confirm-email') {
          setInfo('Te enviamos un correo de confirmación. Ábrelo y luego inicia sesión.');
          setMode('in');
        }
      }
    } catch (e) {
      const msg = errorMessage(e);
      setError(MESSAGES[msg] ?? msg);
    } finally {
      setBusy(false);
    }
  };

  // Celular: ilustración arriba y el formulario en una hoja, con Entrar / Crear cuenta como pestañas.
  if (width < 600) {
    return (
      <View style={a.root}>
        <LinearGradient colors={[accents.violet, '#8A3C9E', accents.magenta]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={a.hero}>
          <View style={[a.blob, { left: -60, top: -70, width: 220, height: 220, backgroundColor: 'rgba(207,178,214,0.35)' }]} />
          <View style={[a.blob, { right: -50, bottom: 10, width: 160, height: 160 }]} />
          <View style={a.brand}>
            <View style={a.logo}>
              <Icon name="notebook-heart-outline" size={20} color="#fff" />
            </View>
            <Text style={a.brandName}>Agenda</Text>
          </View>
          <Image source={require('../../assets/modules/inicio.png')} style={a.heroImg} resizeMode="contain" />
        </LinearGradient>
        <ScrollView style={a.sheet} contentContainerStyle={a.sheetContent} keyboardShouldPersistTaps="handled">
          <Text style={a.title}>Tu día, en orden</Text>
          <Text style={a.sub}>Vacía la cabeza. La app la ordena por ti.</Text>
          <View style={a.segment} accessibilityRole="tablist">
            {(['in', 'up'] as const).map((m) => (
              <Pressable
                key={m}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === m }}
                onPress={() => {
                  setMode(m);
                  setError(null);
                }}
                style={[a.segItem, mode === m && a.segOn]}
              >
                <Text style={[a.segText, mode === m && a.segTextOn]}>{m === 'in' ? 'Entrar' : 'Crear cuenta'}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.label}>Correo electrónico</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            placeholder="nombre@ejemplo.com"
            placeholderTextColor={colors.textSubtle}
            style={[styles.input, a.input]}
          />
          <Text style={styles.label}>Contraseña</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            onSubmitEditing={submit}
            placeholder="Mínimo 6 caracteres"
            placeholderTextColor={colors.textSubtle}
            style={[styles.input, a.input]}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {info ? <Text style={styles.info}>{info}</Text> : null}
          <Pressable onPress={submit} disabled={busy} style={[styles.btn, a.btn]}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>{mode === 'in' ? 'Entrar' : 'Crear cuenta'}</Text>}
          </Pressable>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.bg}>
      <View style={styles.card}>
        <LinearGradient colors={[accents.lila, accents.violet, accents.magenta]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.banner}>
          <View style={[styles.blob, { right: -30, top: -40 }]} />
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>TU ESPACIO</Text>
            <Text style={styles.title}>Agenda</Text>
            <Text style={styles.subtitle}>Tu vida, en orden.</Text>
          </View>
          <Image source={require('../../assets/modules/inicio.png')} style={styles.hero} resizeMode="contain" />
        </LinearGradient>
        <View style={styles.form}>
        <Text style={styles.formTitle}>{mode === 'in' ? 'Inicia sesión' : 'Crea tu cuenta'}</Text>

        <Text style={styles.label}>Correo electrónico</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          placeholder="nombre@ejemplo.com"
          placeholderTextColor={colors.textSubtle}
          style={styles.input}
        />
        <Text style={styles.label}>Contraseña</Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
          onSubmitEditing={submit}
          style={styles.input}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {info ? <Text style={styles.info}>{info}</Text> : null}

        <Pressable onPress={submit} disabled={busy} style={hv(({ hovered }) => [styles.btn, hovered && { backgroundColor: colors.brandHover }])}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>{mode === 'in' ? 'Iniciar sesión' : 'Crear cuenta'}</Text>}
        </Pressable>

        <Pressable onPress={() => { setMode(mode === 'in' ? 'up' : 'in'); setError(null); }}>
          <Text style={styles.link}>{mode === 'in' ? '¿No tienes cuenta? Regístrate' : '¿Ya tienes cuenta? Inicia sesión'}</Text>
        </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 16 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 32,
    width: '100%',
    maxWidth: 420,
    overflow: 'hidden',
    shadowColor: accents.violet,
    shadowOpacity: 0.18,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 12 },
  },
  banner: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 26, paddingTop: 28, paddingBottom: 22, overflow: 'hidden' },
  blob: { position: 'absolute', width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(255,255,255,0.1)' },
  eyebrow: { fontFamily: font, fontSize: 11, fontWeight: '600', letterSpacing: 1.6, color: 'rgba(255,255,255,0.82)' },
  title: { fontFamily: headingFont, fontSize: 34, fontWeight: '700', color: '#fff', marginTop: 2 },
  subtitle: { fontFamily: font, fontSize: 14, color: 'rgba(255,255,255,0.9)', marginTop: 2 },
  hero: { width: 96, height: 112, marginBottom: -26 },
  form: { padding: 26, paddingTop: 22 },
  formTitle: { fontFamily: headingFont, fontSize: 22, fontWeight: '700', color: colors.text, marginBottom: 6 },
  label: { fontFamily: font, fontSize: 13, fontWeight: '600', color: colors.textMuted, marginBottom: 6, marginTop: 12 },
  input: {
    fontFamily: font,
    fontSize: 15,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.text,
  },
  error: { fontFamily: font, color: colors.danger, fontSize: 13, marginTop: 12 },
  info: { fontFamily: font, color: accents.teal, fontSize: 13, marginTop: 12 },
  btn: { backgroundColor: accents.violet, borderRadius: 999, paddingVertical: 14, alignItems: 'center', marginTop: 22 },
  btnText: { fontFamily: font, color: '#fff', fontSize: 15, fontWeight: '700' },
  link: { fontFamily: font, color: accents.violet, fontSize: 13, fontWeight: '600', textAlign: 'center', marginTop: 16 },
});

const a = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  hero: { height: 300, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end' },
  blob: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.10)' },
  brand: { position: 'absolute', left: 24, top: 30, flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 40, height: 40, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  brandName: { fontFamily: headingFont, fontSize: 22, fontWeight: '700', color: '#fff' },
  heroImg: { width: 150, height: 200, marginBottom: 34 },
  sheet: { flex: 1, marginTop: -28, backgroundColor: colors.card, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  sheetContent: { padding: 24, paddingBottom: 40 },
  title: { fontFamily: headingFont, fontSize: 28, fontWeight: '700', color: colors.text },
  sub: { fontFamily: font, fontSize: 15, color: colors.textMuted, marginTop: 4, marginBottom: 16 },
  segment: { flexDirection: 'row', padding: 4, borderRadius: 999, backgroundColor: colors.hover, marginBottom: 4 },
  segItem: { flex: 1, height: 42, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: accents.violet },
  segText: { fontFamily: font, fontSize: 14, fontWeight: '600', color: colors.textMuted },
  segTextOn: { color: '#fff', fontWeight: '700' },
  input: { backgroundColor: colors.page, fontSize: 16, minHeight: 52 },
  btn: { minHeight: 56, justifyContent: 'center', marginTop: 24 },
});
