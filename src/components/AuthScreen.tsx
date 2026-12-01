import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { errorMessage } from '../lib/util';
import { useAuth } from '../state/Auth';
import { accents, colors, font, headingFont } from '../theme';
import { hv } from './hover';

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
