import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { todayISO } from '../lib/dates';
import { useWorkspace } from './Workspace';

export type CalendarMode = 'dia' | 'semana' | 'mes';

interface PlannerValue {
  mode: CalendarMode;
  /** Día de referencia de la vista (`AAAA-MM-DD`). */
  date: string;
  setMode(m: CalendarMode): void;
  setDate(d: string): void;
  /** Abre el calendario del Planeador, opcionalmente en un día y una vista. */
  openCalendar(date?: string, mode?: CalendarMode): Promise<void>;
}

const Ctx = createContext<PlannerValue | null>(null);
const MODE_KEY = 'agenda:calendario:vista';
const MODES: CalendarMode[] = ['dia', 'semana', 'mes'];

export function PlannerProvider({ children }: { children: React.ReactNode }) {
  const ws = useWorkspace();
  const [mode, setModeState] = useState<CalendarMode>('mes');
  const [date, setDate] = useState(todayISO);

  // La vista elegida se recuerda entre visitas.
  useEffect(() => {
    AsyncStorage.getItem(MODE_KEY)
      .then((v) => {
        if (v && (MODES as string[]).includes(v)) setModeState(v as CalendarMode);
      })
      .catch(() => {});
  }, []);

  const setMode = useCallback((m: CalendarMode) => {
    setModeState(m);
    AsyncStorage.setItem(MODE_KEY, m).catch(() => {});
  }, []);

  const { notebookByEcosystem, openNotebookHome } = ws;
  const openCalendar = useCallback(
    async (d?: string, m?: CalendarMode) => {
      if (d) setDate(d);
      if (m) setMode(m);
      const nb = notebookByEcosystem('planeador');
      if (nb) await openNotebookHome(nb.id);
    },
    [notebookByEcosystem, openNotebookHome, setMode],
  );

  const value = useMemo(() => ({ mode, date, setMode, setDate, openCalendar }), [mode, date, setMode, openCalendar]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePlanner() {
  const v = useContext(Ctx);
  if (!v) throw new Error('usePlanner fuera de PlannerProvider');
  return v;
}
