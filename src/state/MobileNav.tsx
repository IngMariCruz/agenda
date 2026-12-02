import React, { createContext, useContext, useMemo, useState } from 'react';

/** Pantallas del celular que no son un bloc: la lista de ecosistemas y la búsqueda. */
export type MobileTab = 'espacios' | 'buscar' | null;

interface MobileNavValue {
  tab: MobileTab;
  setTab(t: MobileTab): void;
}

const Ctx = createContext<MobileNavValue | null>(null);

export function MobileNavProvider({ children }: { children: React.ReactNode }) {
  const [tab, setTab] = useState<MobileTab>(null);
  const value = useMemo(() => ({ tab, setTab }), [tab]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMobileNav() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useMobileNav fuera de MobileNavProvider');
  return v;
}
