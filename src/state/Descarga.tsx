import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { classifyDump, findRecipe } from '../data/ai';
import type { DescargaItem } from '../data/types';
import { errorMessage } from '../lib/util';
import { fillRecipe, markRecipeFailed, routeDump, type Destination, type RoutedItem } from './descargaRouter';
import { useEditor } from './Editor';
import { ECOSYSTEMS } from './ecosystems';
import { useWorkspace } from './Workspace';

const DRAFT_KEY = 'agenda:descarga:borrador';

export type DescargaPhase = 'idle' | 'clasificando' | 'ubicando';

export interface DescargaResult {
  routed: RoutedItem[];
  resumen: string;
  diary: Destination | null;
}

interface DescargaValue {
  /** Lo que la persona está escribiendo (se guarda como borrador). */
  text: string;
  setText(v: string | ((prev: string) => string)): void;
  phase: DescargaPhase;
  error: string | null;
  result: DescargaResult | null;
  pending: DescargaItem[];
  refreshPending(): void;
  /** Clasifica y ubica el texto actual. Devuelve true si quedó organizado. */
  process(): Promise<boolean>;
  /** Hoja de resultados del celular. */
  sheetOpen: boolean;
  setSheetOpen(v: boolean): void;
}

const Ctx = createContext<DescargaValue | null>(null);

/** Estado de la Descarga compartido entre su pantalla y la tarjeta de Hoy. */
export function DescargaProvider({ children }: { children: React.ReactNode }) {
  const ws = useWorkspace();
  const ed = useEditor();
  const [text, setTextState] = useState('');
  const textRef = useRef('');
  const [phase, setPhase] = useState<DescargaPhase>('idle');
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DescargaResult | null>(null);
  const [pending, setPending] = useState<DescargaItem[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);

  const setText = useCallback((v: string | ((prev: string) => string)) => {
    textRef.current = typeof v === 'function' ? v(textRef.current) : v;
    setTextState(textRef.current);
  }, []);

  // Borrador: no se pierde al cambiar de pantalla ni al recargar.
  useEffect(() => {
    AsyncStorage.getItem(DRAFT_KEY)
      .then((v) => v && setText((t) => t || v))
      .catch(() => {});
  }, [setText]);
  useEffect(() => {
    const t = setTimeout(() => AsyncStorage.setItem(DRAFT_KEY, text).catch(() => {}), 400);
    return () => clearTimeout(t);
  }, [text]);

  const { repo } = ws;
  const refreshPending = useCallback(() => {
    repo
      .listPendingDescarga()
      .then(setPending)
      .catch(() => {});
  }, [repo]);
  useEffect(refreshPending, [refreshPending]);

  const updateRouted = useCallback(
    (id: string, patch: Partial<RoutedItem>) =>
      setResult((r) => (r ? { ...r, routed: r.routed.map((x) => (x.id === id ? { ...x, ...patch } : x)) } : r)),
    [],
  );

  const wsRef = useRef(ws);
  const edRef = useRef(ed);
  useEffect(() => {
    wsRef.current = ws;
    edRef.current = ed;
  });

  const process = useCallback(async () => {
    const input = textRef.current.trim();
    if (!input || busyRef.current) return false;
    const w = wsRef.current;
    const e = edRef.current;
    if (e.dictating) e.toggleDictation(w.notify);
    busyRef.current = true;
    setError(null);
    setPhase('clasificando');
    try {
      // Ecosistemas que existen en la cuenta, con los separadores que ya tiene cada bloc.
      const ecosystems = ECOSYSTEMS.filter((x) => x.key !== 'inicio').flatMap((x) => {
        const nb = w.notebookByEcosystem(x.key);
        if (!nb) return [];
        const own = w.sections.filter((s) => s.notebook_id === nb.id).map((s) => s.name);
        return [{ ...x, name: nb.name, separators: Array.from(new Set([...x.separators, ...own])).slice(0, 40) }];
      });
      const c = await classifyDump(input, ecosystems);
      if (!c.items.length) {
        setError('No encontré pendientes ni ideas para ordenar. Cuéntame un poco más.');
        return false;
      }
      setPhase('ubicando');
      const { routed, diary } = await routeDump(w, input, c.items, c.resumen);
      setResult({ routed, resumen: c.resumen, diary });
      setText('');
      refreshPending();
      setSheetOpen(true);

      // Las recetas se buscan en internet en paralelo y se escriben al llegar.
      for (const r of routed.filter((x) => x.recipe && x.item.receta)) {
        findRecipe(r.item.receta!)
          .then(async (recipe) => {
            await fillRecipe(w, r, recipe);
            updateRouted(r.id, { recipe: { ...r.recipe!, state: 'lista' } });
          })
          .catch(async (err) => {
            const message = errorMessage(err);
            await markRecipeFailed(w, r, message).catch(() => {});
            updateRouted(r.id, { recipe: { ...r.recipe!, state: 'error', message } });
          });
      }
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      busyRef.current = false;
      setPhase('idle');
    }
  }, [setText, refreshPending, updateRouted]);

  const value = useMemo(
    () => ({ text, setText, phase, error, result, pending, refreshPending, process, sheetOpen, setSheetOpen }),
    [text, setText, phase, error, result, pending, refreshPending, process, sheetOpen],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDescarga() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useDescarga fuera de DescargaProvider');
  return v;
}
