import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import type { Paper } from '../data/types';
import { startDictation } from '../editor/dictation';
import { highlighterColors, penColors } from '../theme';

export type Tool = 'type' | 'pen' | 'highlighter' | 'eraser';
export type RibbonTab = 'inicio' | 'insertar' | 'dibujar' | 'vista';

/** Acciones que la cinta de opciones pide al lienzo de la página abierta. */
export interface CanvasApi {
  insertImage(file: Blob): void;
  insertDictation(text: string): void;
  insertTextBlock(): void;
  undo(): void;
  redo(): void;
  clearInk(): void;
  setPaper(p: Paper): void;
}

export const DICTATION_LANGS = [
  { code: 'es-CO', label: 'Español (Colombia)' },
  { code: 'es-MX', label: 'Español (México)' },
  { code: 'es-ES', label: 'Español (España)' },
  { code: 'es-US', label: 'Español (EE. UU.)' },
  { code: 'en-US', label: 'English (US)' },
];

interface Settings {
  tool: Tool;
  penColor: string;
  penSize: number;
  highlighterColor: string;
  highlighterSize: number;
  eraserSize: number;
  autoPen: boolean;
  touchDraw: boolean;
  zoom: number;
  dictationLang: string;
}

const DEFAULTS: Settings = {
  tool: 'type',
  penColor: penColors[0],
  penSize: 3,
  highlighterColor: highlighterColors[0],
  highlighterSize: 16,
  eraserSize: 10,
  autoPen: true,
  touchDraw: true,
  zoom: 1,
  dictationLang: 'es-CO',
};

const KEY = 'agenda:editor:v1';

interface EditorValue extends Settings {
  set<K extends keyof Settings>(key: K, value: Settings[K]): void;
  ribbonTab: RibbonTab;
  setRibbonTab(t: RibbonTab): void;
  navOpen: boolean;
  setNavOpen(v: boolean): void;
  /** Pantalla completa: solo la hoja y su barra, como en una app de notas. */
  focusMode: boolean;
  setFocusMode(v: boolean): void;
  paper: Paper;
  setPaperState(p: Paper): void;
  /** Lienzo de la página abierta (para leer desde manejadores de eventos). */
  canvas: React.MutableRefObject<CanvasApi | null>;
  /** El lienzo se registra al montarse; devuelve la función para darse de baja. */
  registerCanvas(api: CanvasApi): () => void;
  dictating: boolean;
  interim: string;
  toggleDictation(onError: (msg: string) => void): void;
}

const Ctx = createContext<EditorValue | null>(null);

export function EditorProvider({ children, wide }: { children: React.ReactNode; wide: boolean }) {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [ribbonTab, setRibbonTab] = useState<RibbonTab>('inicio');
  const [navOpen, setNavOpen] = useState(wide);
  const [focusMode, setFocusMode] = useState(false);
  const [paper, setPaperState] = useState<Paper>('none');
  const [dictating, setDictating] = useState(false);
  const [interim, setInterim] = useState('');
  const canvas = useRef<CanvasApi | null>(null);
  const session = useRef<{ stop(): void } | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setSettings((s) => ({ ...s, ...(JSON.parse(raw) as Partial<Settings>), tool: 'type' })))
      .catch(() => {});
  }, []);

  // Al cruzar el ancho de escritorio se abre o cierra la navegación.
  const [prevWide, setPrevWide] = useState(wide);
  if (prevWide !== wide) {
    setPrevWide(wide);
    setNavOpen(wide);
  }

  const registerCanvas = useCallback((api: CanvasApi) => {
    canvas.current = api;
    return () => {
      if (canvas.current === api) canvas.current = null;
    };
  }, []);

  const set = useCallback(<K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSettings((s) => {
      const next = { ...s, [key]: value };
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const toggleDictation = useCallback(
    (onError: (msg: string) => void) => {
      if (session.current) {
        session.current.stop();
        session.current = null;
        setDictating(false);
        setInterim('');
        return;
      }
      const s = startDictation({
        lang: settings.dictationLang,
        onFinal: (text) => canvas.current?.insertDictation(text),
        onInterim: setInterim,
        onEnd: () => {
          session.current = null;
          setDictating(false);
          setInterim('');
        },
        onError: (msg) => {
          onError(msg);
          session.current?.stop();
          session.current = null;
          setDictating(false);
          setInterim('');
        },
      });
      if (s) {
        session.current = s;
        setDictating(true);
      }
    },
    [settings.dictationLang],
  );

  useEffect(() => () => session.current?.stop(), []);

  const value = useMemo<EditorValue>(
    () => ({
      ...settings,
      set,
      ribbonTab,
      setRibbonTab,
      navOpen,
      setNavOpen,
      focusMode,
      setFocusMode,
      paper,
      setPaperState,
      canvas,
      registerCanvas,
      dictating,
      interim,
      toggleDictation,
    }),
    [settings, set, ribbonTab, navOpen, focusMode, paper, registerCanvas, dictating, interim, toggleDictation],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useEditor() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useEditor fuera de EditorProvider');
  return v;
}
