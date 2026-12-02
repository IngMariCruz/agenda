import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import type { Repo } from '../data/repo';
import { toMeta } from '../data/repo';
import {
  emptyContent,
  type ID,
  type Notebook,
  type Page,
  type PageContent,
  type PageMeta,
  type PagePatch,
  type SearchHit,
  type Section,
} from '../data/types';
import { errorMessage, htmlToText, nextPosition, nowIso, uid } from '../lib/util';
import { sectionPalette } from '../theme';
import { DEFAULT_NOTEBOOK_ICON, ECOSYSTEM_COLOR } from './ecosystems';
import { seedWelcome } from './welcome';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

interface Selection {
  notebookId: ID | null;
  sectionId: ID | null;
  pageId: ID | null;
}

interface UiMemory {
  selection: Selection;
  lastSection: Record<ID, ID>;
  lastPage: Record<ID, ID>;
}

export interface Renaming {
  kind: 'notebook' | 'section';
  id: ID;
  /** Dónde se muestra el cuadro para escribir el nombre. */
  where: 'nav' | 'tabs';
}

interface WorkspaceValue {
  repo: Repo;
  loading: boolean;
  notebooks: Notebook[];
  sections: Section[];
  pagesBySection: Record<ID, PageMeta[] | undefined>;
  selection: Selection;
  page: Page | null;
  pageLoading: boolean;
  saveState: SaveState;
  toast: string | null;
  renaming: Renaming | null;
  setRenaming(r: Renaming | null): void;
  notify(msg: string): void;
  sectionsOf(notebookId: ID | null): Section[];

  selectNotebook(id: ID): Promise<void>;
  selectSection(id: ID): Promise<void>;
  selectPage(id: ID): Promise<void>;
  openSearchHit(hit: SearchHit): Promise<void>;
  loadPages(sectionId: ID): Promise<PageMeta[]>;

  createNotebook(name?: string): Promise<void>;
  renameNotebook(id: ID, name: string): Promise<void>;
  setNotebookColor(id: ID, color: string): Promise<void>;
  setNotebookIcon(id: ID, icon: string): Promise<void>;
  deleteNotebook(id: ID): Promise<void>;
  moveNotebook(id: ID, dir: -1 | 1): Promise<void>;

  createSection(notebookId?: ID): Promise<void>;
  renameSection(id: ID, name: string): Promise<void>;
  setSectionColor(id: ID, color: string): Promise<void>;
  deleteSection(id: ID): Promise<void>;
  moveSection(id: ID, dir: -1 | 1): Promise<void>;

  createPage(opts?: { sectionId?: ID; subpageOf?: ID }): Promise<void>;
  updatePageTitle(id: ID, title: string): void;
  updatePageContent(id: ID, content: PageContent, plainText: string): void;
  /** Contenido más reciente de una página abierta (incluye cambios aún sin guardar). */
  latestContent(id: ID): PageContent | null;
  /** Cambia cuando otra parte de la app modifica la página abierta (para recargarla). */
  reloadKey: number;
  /** Muestra la vista principal de un bloc sin separador (la Descarga). */
  openNotebookHome(notebookId: ID): Promise<void>;
  /** Abre una página cualquiera, aunque esté en otro bloc. */
  openPageAnywhere(sectionId: ID, pageId: ID): Promise<void>;
  notebookByEcosystem(key: string): Notebook | null;
  /** Separador con ese nombre en el bloc; lo crea (vacío) si no existe. */
  ensureSection(notebookId: ID, name: string): Promise<Section>;
  /** Página con ese título en el separador; la crea si no existe. */
  ensurePage(sectionId: ID, title: string, opts?: { position?: number; paper?: PageContent['paper'] }): Promise<PageMeta>;
  createPageWithContent(sectionId: ID, title: string, content: PageContent): Promise<PageMeta>;
  /** Modifica el contenido de una página (abierta o no) y la guarda. */
  editPageContent(pageId: ID, fn: (c: PageContent) => PageContent): Promise<void>;
  setPageLevel(id: ID, level: number): Promise<void>;
  movePage(id: ID, dir: -1 | 1): Promise<void>;
  movePageToSection(id: ID, sectionId: ID): Promise<void>;
  deletePage(id: ID): Promise<void>;
  flush(): Promise<void>;
}

const Ctx = createContext<WorkspaceValue | null>(null);
const UI_KEY = 'agenda:ui:v1';

function useStateRef<T>(initial: T) {
  const [state, setState] = useState(initial);
  const ref = useRef(state);
  const set = useCallback((v: T | ((prev: T) => T)) => {
    ref.current = typeof v === 'function' ? (v as (p: T) => T)(ref.current) : v;
    setState(ref.current);
  }, []);
  return [state, set, ref] as const;
}

const byPos = <T extends { position: number }>(a: T, b: T) => a.position - b.position;

export function plainTextOf(content: PageContent) {
  return content.blocks
    .map((b) => (b.type === 'text' ? htmlToText(b.html) : ''))
    .filter(Boolean)
    .join('\n');
}

export function WorkspaceProvider({ repo, children }: { repo: Repo; children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [notebooks, setNotebooks, notebooksRef] = useStateRef<Notebook[]>([]);
  const [sections, setSections, sectionsRef] = useStateRef<Section[]>([]);
  const [pagesBySection, setPagesBySection, pagesRef] = useStateRef<Record<ID, PageMeta[] | undefined>>({});
  const [selection, setSelection, selectionRef] = useStateRef<Selection>({ notebookId: null, sectionId: null, pageId: null });
  const [page, setPage, pageRef] = useStateRef<Page | null>(null);
  const [pageLoading, setPageLoading] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [toast, setToast] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<Renaming | null>(null);

  const memory = useRef<UiMemory>({ selection: { notebookId: null, sectionId: null, pageId: null }, lastSection: {}, lastPage: {} });
  const pageCache = useRef(new Map<ID, Page>());
  const pending = useRef(new Map<ID, PagePatch>());
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flushing = useRef<Promise<void> | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const openSeq = useRef(0);
  const flushRef = useRef<() => Promise<void>>(async () => {});

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4500);
  }, []);

  const fail = useCallback((e: unknown) => notify(errorMessage(e)), [notify]);

  const rememberSelection = useCallback((sel: Selection) => {
    const m = memory.current;
    m.selection = sel;
    if (sel.notebookId && sel.sectionId) m.lastSection[sel.notebookId] = sel.sectionId;
    if (sel.sectionId && sel.pageId) m.lastPage[sel.sectionId] = sel.pageId;
    AsyncStorage.setItem(UI_KEY, JSON.stringify(m)).catch(() => {});
  }, []);

  const sectionsOf = useCallback(
    (notebookId: ID | null) => sectionsRef.current.filter((s) => s.notebook_id === notebookId).sort(byPos),
    // `sections` se incluye para que los consumidores se vuelvan a renderizar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sections],
  );

  // ---------------------------------------------------------------- guardado

  const flush = useCallback(async (): Promise<void> => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (flushing.current) {
      await flushing.current;
      if (!pending.current.size) return;
    }
    if (!pending.current.size) return;
    const batch = [...pending.current.entries()];
    pending.current.clear();
    setSaveState('saving');
    const run = (async () => {
      let ok = true;
      for (const [id, patch] of batch) {
        try {
          await repo.updatePage(id, patch);
        } catch (e) {
          ok = false;
          // Se vuelve a encolar sin pisar cambios más recientes.
          pending.current.set(id, { ...patch, ...(pending.current.get(id) ?? {}) });
          fail(e);
        }
      }
      setSaveState(ok ? 'saved' : 'error');
      if (!ok) saveTimer.current = setTimeout(() => void flushRef.current(), 5000);
    })();
    flushing.current = run;
    await run;
    flushing.current = null;
  }, [repo, fail]);

  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  const queueSave = useCallback(
    (id: ID, patch: PagePatch) => {
      pending.current.set(id, { ...(pending.current.get(id) ?? {}), ...patch });
      setSaveState('saving');
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => void flush(), 700);
    },
    [flush],
  );

  // Guarda al ocultar la pestaña o enviar la app a segundo plano.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const onHide = () => document.visibilityState === 'hidden' && void flush();
      const onUnload = (e: BeforeUnloadEvent) => {
        if (pending.current.size) {
          void flush();
          e.preventDefault();
        }
      };
      document.addEventListener('visibilitychange', onHide);
      window.addEventListener('beforeunload', onUnload);
      return () => {
        document.removeEventListener('visibilitychange', onHide);
        window.removeEventListener('beforeunload', onUnload);
      };
    }
    const sub = AppState.addEventListener('change', (s) => s !== 'active' && void flush());
    return () => sub.remove();
  }, [flush]);

  // -------------------------------------------------------------- navegación

  const loadPages = useCallback(
    async (sectionId: ID) => {
      const cached = pagesRef.current[sectionId];
      if (cached) return cached;
      const list = await repo.listPages(sectionId);
      setPagesBySection((prev) => ({ ...prev, [sectionId]: list }));
      return list;
    },
    [repo, pagesRef, setPagesBySection],
  );

  const openPage = useCallback(
    async (pageId: ID | null) => {
      const seq = ++openSeq.current;
      if (!pageId) {
        setPage(null);
        return;
      }
      const cached = pageCache.current.get(pageId);
      if (cached) {
        setPage(cached);
        return;
      }
      setPageLoading(true);
      try {
        await flush();
        const p = await repo.getPage(pageId);
        if (seq !== openSeq.current) return;
        if (p) pageCache.current.set(p.id, p);
        setPage(p);
      } catch (e) {
        fail(e);
      } finally {
        if (seq === openSeq.current) setPageLoading(false);
      }
    },
    [repo, flush, fail, setPage],
  );

  const applySelection = useCallback(
    async (sel: Selection) => {
      setSelection(sel);
      rememberSelection(sel);
      await openPage(sel.pageId);
    },
    [setSelection, rememberSelection, openPage],
  );

  const selectSection = useCallback(
    async (sectionId: ID) => {
      const section = sectionsRef.current.find((s) => s.id === sectionId);
      if (!section) return;
      try {
        const pages = await loadPages(sectionId);
        const remembered = memory.current.lastPage[sectionId];
        const pageId = pages.find((p) => p.id === remembered)?.id ?? pages[0]?.id ?? null;
        await applySelection({ notebookId: section.notebook_id, sectionId, pageId });
      } catch (e) {
        fail(e);
      }
    },
    [sectionsRef, loadPages, applySelection, fail],
  );

  const selectNotebook = useCallback(
    async (notebookId: ID) => {
      const nb = notebooksRef.current.find((n) => n.id === notebookId);
      // Estos blocs abren su vista principal (Descarga, Resumen, Calendario).
      if (nb?.ecosystem === 'descarga' || nb?.ecosystem === 'inicio' || nb?.ecosystem === 'planeador') {
        await applySelection({ notebookId, sectionId: null, pageId: null });
        return;
      }
      const secs = sectionsRef.current.filter((s) => s.notebook_id === notebookId).sort(byPos);
      const remembered = memory.current.lastSection[notebookId];
      const section = secs.find((s) => s.id === remembered) ?? secs[0];
      if (section) await selectSection(section.id);
      else await applySelection({ notebookId, sectionId: null, pageId: null });
    },
    [notebooksRef, sectionsRef, selectSection, applySelection],
  );

  const openNotebookHome = useCallback(
    (notebookId: ID) => applySelection({ notebookId, sectionId: null, pageId: null }),
    [applySelection],
  );

  const selectPage = useCallback(
    async (pageId: ID) => {
      const sel = selectionRef.current;
      await applySelection({ ...sel, pageId });
    },
    [selectionRef, applySelection],
  );

  const openSearchHit = useCallback(
    async (hit: SearchHit) => {
      const section = sectionsRef.current.find((s) => s.id === hit.section_id);
      if (!section) return;
      await flush();
      setPagesBySection((prev) => ({ ...prev, [hit.section_id]: undefined }));
      pagesRef.current = { ...pagesRef.current, [hit.section_id]: undefined };
      await loadPages(hit.section_id);
      pageCache.current.delete(hit.id);
      await applySelection({ notebookId: section.notebook_id, sectionId: section.id, pageId: hit.id });
    },
    [sectionsRef, flush, setPagesBySection, pagesRef, loadPages, applySelection],
  );

  // ------------------------------------------------------------ carga inicial

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const raw = await AsyncStorage.getItem(UI_KEY).catch(() => null);
        if (raw) {
          try {
            memory.current = { ...memory.current, ...(JSON.parse(raw) as UiMemory) };
          } catch {
            /* memoria corrupta: se ignora */
          }
        }
        let nbs = await repo.listNotebooks();
        if (!nbs.length) {
          await seedWelcome(repo);
          nbs = await repo.listNotebooks();
        }
        const secs = await repo.listSections();
        if (cancelled) return;
        setNotebooks(nbs);
        setSections(secs);

        // La Descarga es la puerta de entrada: la app siempre abre ahí.
        const descarga = nbs.find((n) => n.ecosystem === 'descarga');
        const saved = memory.current.selection;
        const savedSection = secs.find((s) => s.id === saved.sectionId);
        if (descarga) {
          await openNotebookHome(descarga.id);
        } else if (savedSection) {
          await selectSection(savedSection.id);
          const pages = pagesRef.current[savedSection.id] ?? [];
          if (saved.pageId && pages.some((p) => p.id === saved.pageId)) await selectPage(saved.pageId);
        } else if (nbs[0]) {
          await selectNotebook(nbs[0].id);
        }
      } catch (e) {
        fail(e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Solo se ejecuta al cambiar de almacenamiento (inicio de sesión).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo]);

  // ------------------------------------------------------------ blocs de notas

  const createSectionInternal = useCallback(
    async (notebookId: ID, name: string, colorIndex?: number, withPage = true) => {
      const siblings = sectionsRef.current.filter((s) => s.notebook_id === notebookId);
      const now = nowIso();
      const section: Section = {
        id: uid(),
        notebook_id: notebookId,
        name,
        color: sectionPalette[(colorIndex ?? siblings.length) % sectionPalette.length].color,
        position: nextPosition(siblings),
        created_at: now,
        updated_at: now,
      };
      await repo.insertSection(section);
      setSections((prev) => [...prev, section]);
      if (!withPage) {
        setPagesBySection((prev) => ({ ...prev, [section.id]: [] }));
        return section;
      }
      const pg: Page = {
        id: uid(),
        section_id: section.id,
        title: '',
        content: emptyContent(),
        plain_text: '',
        level: 0,
        position: 1,
        created_at: now,
        updated_at: now,
      };
      await repo.insertPage(pg);
      pageCache.current.set(pg.id, pg);
      setPagesBySection((prev) => ({ ...prev, [section.id]: [toMeta(pg)] }));
      pagesRef.current = { ...pagesRef.current, [section.id]: [toMeta(pg)] };
      return section;
    },
    [repo, sectionsRef, setSections, setPagesBySection, pagesRef],
  );

  const createNotebook = useCallback(
    async (name?: string) => {
      try {
        const now = nowIso();
        const list = notebooksRef.current;
        const nb: Notebook = {
          id: uid(),
          name: name?.trim() || `Bloc de notas ${list.length + 1}`,
          color: ECOSYSTEM_COLOR,
          icon: DEFAULT_NOTEBOOK_ICON,
          position: nextPosition(list),
          created_at: now,
          updated_at: now,
        };
        await repo.insertNotebook(nb);
        setNotebooks((prev) => [...prev, nb]);
        const section = await createSectionInternal(nb.id, 'Nueva sección 1', 0);
        await selectSection(section.id);
      } catch (e) {
        fail(e);
      }
    },
    [repo, notebooksRef, setNotebooks, createSectionInternal, selectSection, fail],
  );

  const renameNotebook = useCallback(
    async (id: ID, name: string) => {
      const clean = name.trim();
      if (!clean) return;
      setNotebooks((prev) => prev.map((n) => (n.id === id ? { ...n, name: clean } : n)));
      await repo.updateNotebook(id, { name: clean }).catch(fail);
    },
    [repo, setNotebooks, fail],
  );

  const setNotebookColor = useCallback(
    async (id: ID, color: string) => {
      setNotebooks((prev) => prev.map((n) => (n.id === id ? { ...n, color } : n)));
      await repo.updateNotebook(id, { color }).catch(fail);
    },
    [repo, setNotebooks, fail],
  );

  const setNotebookIcon = useCallback(
    async (id: ID, icon: string) => {
      setNotebooks((prev) => prev.map((n) => (n.id === id ? { ...n, icon } : n)));
      await repo.updateNotebook(id, { icon }).catch(fail);
    },
    [repo, setNotebooks, fail],
  );

  const deleteNotebook = useCallback(
    async (id: ID) => {
      try {
        await flush();
        await repo.deleteNotebook(id);
        const removedSections = sectionsRef.current.filter((s) => s.notebook_id === id).map((s) => s.id);
        setNotebooks((prev) => prev.filter((n) => n.id !== id));
        setSections((prev) => prev.filter((s) => s.notebook_id !== id));
        setPagesBySection((prev) => {
          const next = { ...prev };
          removedSections.forEach((s) => delete next[s]);
          return next;
        });
        if (selectionRef.current.notebookId === id) {
          const first = notebooksRef.current[0];
          if (first) await selectNotebook(first.id);
          else await applySelection({ notebookId: null, sectionId: null, pageId: null });
        }
      } catch (e) {
        fail(e);
      }
    },
    [repo, flush, sectionsRef, setNotebooks, setSections, setPagesBySection, selectionRef, notebooksRef, selectNotebook, applySelection, fail],
  );

  async function swapPositions<T extends { id: ID; position: number }>(
    list: T[],
    id: ID,
    dir: -1 | 1,
    persist: (id: ID, position: number) => Promise<void>,
  ): Promise<T[] | null> {
    const sorted = [...list].sort(byPos);
    const i = sorted.findIndex((x) => x.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= sorted.length) return null;
    const a = sorted[i];
    const b = sorted[j];
    const pa = a.position;
    const pb = b.position === pa ? pa + dir : b.position;
    await Promise.all([persist(a.id, pb), persist(b.id, pa)]);
    return list.map((x) => (x.id === a.id ? { ...x, position: pb } : x.id === b.id ? { ...x, position: pa } : x));
  }

  const moveNotebook = useCallback(
    async (id: ID, dir: -1 | 1) => {
      try {
        const next = await swapPositions(notebooksRef.current, id, dir, (nid, position) => repo.updateNotebook(nid, { position }));
        if (next) setNotebooks(next.sort(byPos));
      } catch (e) {
        fail(e);
      }
    },
    [repo, notebooksRef, setNotebooks, fail],
  );

  // ---------------------------------------------------------------- separadores

  const createSection = useCallback(
    async (notebookId?: ID) => {
      const nbId = notebookId ?? selectionRef.current.notebookId;
      if (!nbId) return;
      try {
        const count = sectionsRef.current.filter((s) => s.notebook_id === nbId).length;
        const section = await createSectionInternal(nbId, `Nueva sección ${count + 1}`);
        await selectSection(section.id);
        setRenaming({ kind: 'section', id: section.id, where: 'tabs' });
      } catch (e) {
        fail(e);
      }
    },
    [selectionRef, sectionsRef, createSectionInternal, selectSection, fail],
  );

  const renameSection = useCallback(
    async (id: ID, name: string) => {
      const clean = name.trim();
      if (!clean) return;
      setSections((prev) => prev.map((s) => (s.id === id ? { ...s, name: clean } : s)));
      await repo.updateSection(id, { name: clean }).catch(fail);
    },
    [repo, setSections, fail],
  );

  const setSectionColor = useCallback(
    async (id: ID, color: string) => {
      setSections((prev) => prev.map((s) => (s.id === id ? { ...s, color } : s)));
      await repo.updateSection(id, { color }).catch(fail);
    },
    [repo, setSections, fail],
  );

  const deleteSection = useCallback(
    async (id: ID) => {
      try {
        await flush();
        const section = sectionsRef.current.find((s) => s.id === id);
        await repo.deleteSection(id);
        setSections((prev) => prev.filter((s) => s.id !== id));
        setPagesBySection((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
        if (selectionRef.current.sectionId === id && section) await selectNotebook(section.notebook_id);
      } catch (e) {
        fail(e);
      }
    },
    [repo, flush, sectionsRef, setSections, setPagesBySection, selectionRef, selectNotebook, fail],
  );

  const moveSection = useCallback(
    async (id: ID, dir: -1 | 1) => {
      try {
        const section = sectionsRef.current.find((s) => s.id === id);
        if (!section) return;
        const siblings = sectionsRef.current.filter((s) => s.notebook_id === section.notebook_id);
        const next = await swapPositions(siblings, id, dir, (sid, position) => repo.updateSection(sid, { position }));
        if (!next) return;
        const map = new Map(next.map((s) => [s.id, s]));
        setSections((prev) => prev.map((s) => map.get(s.id) ?? s));
      } catch (e) {
        fail(e);
      }
    },
    [repo, sectionsRef, setSections, fail],
  );

  // -------------------------------------------------------------------- páginas

  const setPagesFor = useCallback(
    (sectionId: ID, update: (list: PageMeta[]) => PageMeta[]) => {
      setPagesBySection((prev) => ({ ...prev, [sectionId]: update(prev[sectionId] ?? []).sort(byPos) }));
    },
    [setPagesBySection],
  );

  const createPage = useCallback(
    async (opts?: { sectionId?: ID; subpageOf?: ID }) => {
      const sectionId = opts?.sectionId ?? selectionRef.current.sectionId;
      if (!sectionId) return;
      try {
        const list = await loadPages(sectionId);
        let position = nextPosition(list);
        let level = 0;
        if (opts?.subpageOf) {
          const sorted = [...list].sort(byPos);
          const i = sorted.findIndex((p) => p.id === opts.subpageOf);
          if (i >= 0) {
            const parent = sorted[i];
            level = Math.min(2, parent.level + 1);
            // Se coloca después del padre y de sus subpáginas.
            let k = i + 1;
            while (k < sorted.length && sorted[k].level > parent.level) k++;
            const before = sorted[k - 1].position;
            position = k < sorted.length ? (before + sorted[k].position) / 2 : before + 1;
          }
        }
        const now = nowIso();
        const pg: Page = {
          id: uid(),
          section_id: sectionId,
          title: '',
          content: emptyContent(),
          plain_text: '',
          level,
          position,
          created_at: now,
          updated_at: now,
        };
        await repo.insertPage(pg);
        pageCache.current.set(pg.id, pg);
        setPagesFor(sectionId, (l) => [...l, toMeta(pg)]);
        const section = sectionsRef.current.find((s) => s.id === sectionId);
        await applySelection({ notebookId: section?.notebook_id ?? selectionRef.current.notebookId, sectionId, pageId: pg.id });
      } catch (e) {
        fail(e);
      }
    },
    [repo, selectionRef, sectionsRef, loadPages, setPagesFor, applySelection, fail],
  );

  const updatePageTitle = useCallback(
    (id: ID, title: string) => {
      const cached = pageCache.current.get(id);
      if (cached) pageCache.current.set(id, { ...cached, title });
      setPage((p) => (p && p.id === id ? { ...p, title } : p));
      setPagesBySection((prev) => {
        const next = { ...prev };
        for (const key of Object.keys(next)) {
          const l = next[key];
          if (l?.some((p) => p.id === id)) next[key] = l.map((p) => (p.id === id ? { ...p, title } : p));
        }
        return next;
      });
      queueSave(id, { title });
    },
    [setPagesBySection, queueSave, setPage],
  );

  const updatePageContent = useCallback(
    (id: ID, content: PageContent, plainText: string) => {
      const cached = pageCache.current.get(id);
      if (cached) pageCache.current.set(id, { ...cached, content, plain_text: plainText, updated_at: nowIso() });
      queueSave(id, { content, plain_text: plainText });
    },
    [queueSave],
  );

  const latestContent = useCallback((id: ID) => pageCache.current.get(id)?.content ?? null, []);

  const [reloadKey, setReloadKey] = useState(0);
  const pageLocks = useRef(new Map<ID, Promise<void>>());

  const openPageAnywhere = useCallback(
    async (sectionId: ID, pageId: ID) => {
      const section = sectionsRef.current.find((s) => s.id === sectionId);
      if (!section) return;
      await loadPages(sectionId);
      await applySelection({ notebookId: section.notebook_id, sectionId, pageId });
    },
    [sectionsRef, loadPages, applySelection],
  );

  const notebookByEcosystem = useCallback(
    (key: string) => {
      const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      const list = notebooksRef.current;
      return list.find((n) => n.ecosystem === key) ?? list.find((n) => !n.ecosystem && plain(n.name) === key) ?? null;
    },
    [notebooksRef],
  );

  const ensureSection = useCallback(
    async (notebookId: ID, name: string) => {
      const wanted = name.trim().toLowerCase();
      const found = sectionsRef.current.find((s) => s.notebook_id === notebookId && s.name.trim().toLowerCase() === wanted);
      return found ?? (await createSectionInternal(notebookId, name.trim(), undefined, false));
    },
    [sectionsRef, createSectionInternal],
  );

  const insertNewPage = useCallback(
    async (sectionId: ID, title: string, content: PageContent, position?: number) => {
      const list = await loadPages(sectionId);
      const now = nowIso();
      const pg: Page = {
        id: uid(),
        section_id: sectionId,
        title,
        content,
        plain_text: plainTextOf(content),
        level: 0,
        position: position ?? nextPosition(list),
        created_at: now,
        updated_at: now,
      };
      await repo.insertPage(pg);
      pageCache.current.set(pg.id, pg);
      setPagesBySection((prev) => ({ ...prev, [sectionId]: [...(prev[sectionId] ?? []), toMeta(pg)].sort(byPos) }));
      return toMeta(pg);
    },
    [repo, loadPages, setPagesBySection],
  );

  const ensurePage = useCallback(
    async (sectionId: ID, title: string, opts?: { position?: number; paper?: PageContent['paper'] }) => {
      const list = await loadPages(sectionId);
      const wanted = title.trim().toLowerCase();
      const found = list.find((p) => p.title.trim().toLowerCase() === wanted);
      if (found) return found;
      return insertNewPage(sectionId, title, { ...emptyContent(), paper: opts?.paper ?? 'none' }, opts?.position);
    },
    [loadPages, insertNewPage],
  );

  const createPageWithContent = useCallback(
    (sectionId: ID, title: string, content: PageContent) => insertNewPage(sectionId, title, content),
    [insertNewPage],
  );

  const editPageContent = useCallback(
    (pageId: ID, fn: (c: PageContent) => PageContent) => {
      // Los cambios a una misma página se aplican en orden, uno tras otro.
      const prev = pageLocks.current.get(pageId) ?? Promise.resolve();
      const next = prev.then(async () => {
        let current = pageCache.current.get(pageId);
        if (!current) {
          await flush();
          const fetched = await repo.getPage(pageId);
          if (!fetched) throw new Error('La página ya no existe.');
          pageCache.current.set(pageId, fetched);
          current = fetched;
        }
        const content = fn(current.content);
        const plain = plainTextOf(content);
        const updated = { ...current, content, plain_text: plain, updated_at: nowIso() };
        pageCache.current.set(pageId, updated);
        queueSave(pageId, { content, plain_text: plain });
        // Si la página está abierta, el lienzo se vuelve a montar con el contenido nuevo.
        if (pageRef.current?.id === pageId) {
          setPage(updated);
          setReloadKey((k) => k + 1);
        }
      });
      pageLocks.current.set(pageId, next.catch(() => {}));
      return next;
    },
    [repo, flush, queueSave, pageRef, setPage],
  );

  const findPageMeta = (id: ID) => {
    for (const [sectionId, list] of Object.entries(pagesRef.current)) {
      const p = list?.find((x) => x.id === id);
      if (p) return { sectionId, page: p };
    }
    return null;
  };

  const setPageLevel = useCallback(
    async (id: ID, level: number) => {
      const found = findPageMeta(id);
      if (!found) return;
      const clamped = Math.max(0, Math.min(2, level));
      setPagesFor(found.sectionId, (l) => l.map((p) => (p.id === id ? { ...p, level: clamped } : p)));
      const cached = pageCache.current.get(id);
      if (cached) pageCache.current.set(id, { ...cached, level: clamped });
      await repo.updatePage(id, { level: clamped }).catch(fail);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [repo, setPagesFor, fail],
  );

  const movePage = useCallback(
    async (id: ID, dir: -1 | 1) => {
      const found = findPageMeta(id);
      if (!found) return;
      try {
        const next = await swapPositions(pagesRef.current[found.sectionId] ?? [], id, dir, (pid, position) =>
          repo.updatePage(pid, { position }),
        );
        if (next) setPagesFor(found.sectionId, () => next);
      } catch (e) {
        fail(e);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [repo, pagesRef, setPagesFor, fail],
  );

  const movePageToSection = useCallback(
    async (id: ID, sectionId: ID) => {
      const found = findPageMeta(id);
      if (!found || found.sectionId === sectionId) return;
      try {
        await flush();
        const target = await loadPages(sectionId);
        const position = nextPosition(target);
        await repo.updatePage(id, { section_id: sectionId, position, level: 0 });
        const moved = { ...found.page, section_id: sectionId, position, level: 0 };
        setPagesFor(found.sectionId, (l) => l.filter((p) => p.id !== id));
        setPagesFor(sectionId, (l) => [...l, moved]);
        const cached = pageCache.current.get(id);
        if (cached) pageCache.current.set(id, { ...cached, section_id: sectionId, position, level: 0 });
        const section = sectionsRef.current.find((s) => s.id === sectionId);
        notify(`Página movida a «${section?.name ?? 'otra sección'}»`);
        if (selectionRef.current.pageId === id) {
          const rest = (pagesRef.current[found.sectionId] ?? []).filter((p) => p.id !== id);
          await applySelection({ ...selectionRef.current, pageId: rest[0]?.id ?? null });
        }
      } catch (e) {
        fail(e);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [repo, flush, loadPages, setPagesFor, sectionsRef, selectionRef, pagesRef, applySelection, notify, fail],
  );

  const deletePage = useCallback(
    async (id: ID) => {
      const found = findPageMeta(id);
      if (!found) return;
      try {
        pending.current.delete(id);
        await repo.deletePage(id);
        pageCache.current.delete(id);
        const list = [...(pagesRef.current[found.sectionId] ?? [])].sort(byPos);
        const idx = list.findIndex((p) => p.id === id);
        const rest = list.filter((p) => p.id !== id);
        setPagesFor(found.sectionId, () => rest);
        if (selectionRef.current.pageId === id) {
          const neighbor = rest[Math.min(idx, rest.length - 1)];
          await applySelection({ ...selectionRef.current, pageId: neighbor?.id ?? null });
        }
      } catch (e) {
        fail(e);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [repo, pagesRef, setPagesFor, selectionRef, applySelection, fail],
  );

  const value = useMemo<WorkspaceValue>(
    () => ({
      repo,
      loading,
      notebooks,
      sections,
      pagesBySection,
      selection,
      page,
      pageLoading,
      saveState,
      toast,
      renaming,
      setRenaming,
      notify,
      sectionsOf,
      selectNotebook,
      selectSection,
      selectPage,
      openSearchHit,
      loadPages,
      createNotebook,
      renameNotebook,
      setNotebookColor,
      setNotebookIcon,
      deleteNotebook,
      moveNotebook,
      createSection,
      renameSection,
      setSectionColor,
      deleteSection,
      moveSection,
      createPage,
      updatePageTitle,
      updatePageContent,
      latestContent,
      reloadKey,
      openNotebookHome,
      openPageAnywhere,
      notebookByEcosystem,
      ensureSection,
      ensurePage,
      createPageWithContent,
      editPageContent,
      setPageLevel,
      movePage,
      movePageToSection,
      deletePage,
      flush,
    }),
    [
      repo, loading, notebooks, sections, pagesBySection, selection, page, pageLoading, saveState, toast, renaming,
      notify, sectionsOf, selectNotebook, selectSection, selectPage, openSearchHit, loadPages, createNotebook,
      renameNotebook, setNotebookColor, setNotebookIcon, deleteNotebook, moveNotebook, createSection, renameSection, setSectionColor,
      deleteSection, moveSection, createPage, updatePageTitle, updatePageContent, latestContent, reloadKey, openNotebookHome, openPageAnywhere, notebookByEcosystem,
      ensureSection, ensurePage, createPageWithContent, editPageContent, setPageLevel, movePage,
      movePageToSection, deletePage, flush,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWorkspace() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useWorkspace fuera de WorkspaceProvider');
  return v;
}
