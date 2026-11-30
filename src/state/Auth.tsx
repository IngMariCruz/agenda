import type { Session } from '@supabase/supabase-js';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

import { createLocalRepo } from '../data/localRepo';
import type { Repo } from '../data/repo';
import { createSupabaseRepo } from '../data/supabaseRepo';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface AuthValue {
  /** null mientras se comprueba la sesión. */
  ready: boolean;
  session: Session | null;
  email: string | null;
  repo: Repo | null;
  mode: 'local' | 'supabase';
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string): Promise<'signed-in' | 'confirm-email'>;
  signOut(): Promise<void>;
}

const Ctx = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;
  const repo = useMemo<Repo | null>(() => {
    if (!supabase) return createLocalRepo();
    return userId ? createSupabaseRepo(supabase) : null;
  }, [userId]);

  const value: AuthValue = {
    ready,
    session,
    email: session?.user.email ?? null,
    repo,
    mode: supabase ? 'supabase' : 'local',
    async signIn(email, password) {
      if (!supabase) return;
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    async signUp(email, password) {
      if (!supabase) return 'signed-in';
      const { data, error } = await supabase.auth.signUp({ email, password });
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
