import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

import { createLocalRepo } from '../data/localRepo';
import type { Repo } from '../data/repo';
import { createSupabaseRepo } from '../data/supabaseRepo';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const LOCAL_TUTORIAL_KEY = 'agenda:tutorial:visto';

interface AuthValue {
  /** false mientras se comprueba la sesión. */
  ready: boolean;
  session: Session | null;
  email: string | null;
  repo: Repo | null;
  mode: 'local' | 'supabase';
  /** null mientras se averigua si la persona ya vio el tutorial. */
  tutorialSeen: boolean | null;
  markTutorialSeen(): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string): Promise<'signed-in' | 'confirm-email'>;
  signOut(): Promise<void>;
}

const Ctx = createContext<AuthValue | null>(null);

/** Dirección a la que vuelve el enlace del correo de confirmación: la misma app desde la que se registró. */
function confirmationRedirect() {
  return Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [localTutorialSeen, setLocalTutorialSeen] = useState<boolean | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // En modo local el tutorial se recuerda en el dispositivo.
  useEffect(() => {
    if (supabase) return;
    AsyncStorage.getItem(LOCAL_TUTORIAL_KEY)
      .then((v) => setLocalTutorialSeen(v === '1'))
      .catch(() => setLocalTutorialSeen(false));
  }, []);

  const userId = session?.user.id ?? null;
  const repo = useMemo<Repo | null>(() => {
    if (!supabase) return createLocalRepo();
    return userId ? createSupabaseRepo(supabase) : null;
  }, [userId]);

  // Con cuenta, se guarda en el perfil: así no se repite en otro dispositivo.
  const tutorialSeen = supabase ? (session ? session.user.user_metadata?.tutorial_visto === true : null) : localTutorialSeen;

  const value: AuthValue = {
    ready,
    session,
    email: session?.user.email ?? null,
    repo,
    mode: supabase ? 'supabase' : 'local',
    tutorialSeen,
    async markTutorialSeen() {
      if (!supabase) {
        setLocalTutorialSeen(true);
        await AsyncStorage.setItem(LOCAL_TUTORIAL_KEY, '1').catch(() => {});
        return;
      }
      const { data, error } = await supabase.auth.updateUser({ data: { tutorial_visto: true } });
      if (!error && data.user) setSession((s) => (s ? { ...s, user: data.user } : s));
    },
    async signIn(email, password) {
      if (!supabase) return;
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    async signUp(email, password) {
      if (!supabase) return 'signed-in';
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: confirmationRedirect() },
      });
      if (error) throw error;
      return data.session ? 'signed-in' : 'confirm-email';
    },
    async signOut() {
      await supabase?.auth.signOut();
    },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth fuera de AuthProvider');
  return v;
}
