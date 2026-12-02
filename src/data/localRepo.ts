import AsyncStorage from '@react-native-async-storage/async-storage';

import { nowIso } from '../lib/util';
import { compareEvents, toMeta, type NotebookPatch, type Repo, type SectionPatch } from './repo';
import {
  normalizeContent,
  type CalendarEvent,
  type DescargaItem,
  type Notebook,
  type Page,
  type PagePatch,
  type SearchHit,
  type Section,
} from './types';

const KEY = 'agenda:local-db:v1';

interface Db {
  notebooks: Notebook[];
  sections: Section[];
  pages: Page[];
  descarga: DescargaItem[];
  events: CalendarEvent[];
}

const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Almacenamiento en el dispositivo (localStorage en web, AsyncStorage en móvil). */
export function createLocalRepo(): Repo {
  let db: Db | null = null;

  async function load(): Promise<Db> {
    if (db) return db;
    try {
      const raw = await AsyncStorage.getItem(KEY);
      const parsed = raw ? (JSON.parse(raw) as Partial<Db>) : {};
      db = {
        notebooks: parsed.notebooks ?? [],
        sections: parsed.sections ?? [],
        pages: parsed.pages ?? [],
        descarga: parsed.descarga ?? [],
        events: parsed.events ?? [],
      };
    } catch {
      db = { notebooks: [], sections: [], pages: [], descarga: [], events: [] };
    }
    return db;
  }

  async function save() {
    if (!db) return;
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(db));
    } catch (e) {
      throw new Error('No se pudo guardar en este dispositivo (¿almacenamiento lleno?). ' + String(e));
    }
  }

  return {
    mode: 'local',

    async listNotebooks() {
      return [...(await load()).notebooks].sort(byPosition);
    },
    async listSections() {
      return [...(await load()).sections].sort(byPosition);
    },
    async listPages(sectionId) {
      return (await load()).pages.filter((p) => p.section_id === sectionId).sort(byPosition).map(toMeta);
    },
    async listRecentPages(limit) {
      return [...(await load()).pages]
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        .slice(0, limit)
        .map(toMeta);
    },
    async getPage(id) {
      const p = (await load()).pages.find((x) => x.id === id);
      return p ? { ...p, content: normalizeContent(p.content) } : null;
    },

    async insertNotebook(nb) {
      (await load()).notebooks.push(nb);
      await save();
    },
    async updateNotebook(id, patch: NotebookPatch) {
      const d = await load();
      d.notebooks = d.notebooks.map((n) => (n.id === id ? { ...n, ...patch, updated_at: nowIso() } : n));
      await save();
    },
    async deleteNotebook(id) {
      const d = await load();
      const sectionIds = new Set(d.sections.filter((s) => s.notebook_id === id).map((s) => s.id));
      d.notebooks = d.notebooks.filter((n) => n.id !== id);
      d.sections = d.sections.filter((s) => s.notebook_id !== id);
      d.pages = d.pages.filter((p) => !sectionIds.has(p.section_id));
      await save();
    },

    async insertSection(s) {
      (await load()).sections.push(s);
      await save();
    },
    async updateSection(id, patch: SectionPatch) {
      const d = await load();
      d.sections = d.sections.map((s) => (s.id === id ? { ...s, ...patch, updated_at: nowIso() } : s));
      await save();
    },
    async deleteSection(id) {
      const d = await load();
      d.sections = d.sections.filter((s) => s.id !== id);
      d.pages = d.pages.filter((p) => p.section_id !== id);
      await save();
    },

    async insertPage(p) {
      (await load()).pages.push(p);
      await save();
    },
    async updatePage(id, patch: PagePatch) {
      const d = await load();
      d.pages = d.pages.map((p) => (p.id === id ? { ...p, ...patch, updated_at: nowIso() } : p));
      await save();
    },
    async deletePage(id) {
      const d = await load();
      d.pages = d.pages.filter((p) => p.id !== id);
      await save();
    },

    async searchPages(q) {
      const term = q.trim().toLowerCase();
      if (!term) return [];
      const hits: SearchHit[] = [];
      for (const p of (await load()).pages) {
        const text = p.plain_text ?? '';
        const at = text.toLowerCase().indexOf(term);
        if (p.title.toLowerCase().includes(term) || at >= 0) {
          hits.push({
            id: p.id,
            section_id: p.section_id,
            title: p.title,
            snippet: text.substr(Math.max(0, at - 40), 160),
            updated_at: p.updated_at,
          });
        }
      }
      return hits.sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 30);
    },

    async insertDescargaItems(items) {
      (await load()).descarga.push(...items);
      await save();
    },
    async updateDescargaItem(id, patch) {
      const d = await load();
      d.descarga = d.descarga.map((x) => (x.id === id ? { ...x, ...patch, updated_at: nowIso() } : x));
      await save();
    },
    async listPendingDescarga() {
      return (await load()).descarga
        .filter((x) => x.status === 'por_agendar')
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    },

    async listEvents(from, to) {
      return (await load()).events.filter((e) => e.date >= from && e.date <= to).sort(compareEvents);
    },
    async insertEvent(e) {
      (await load()).events.push(e);
      await save();
    },
    async updateEvent(id, patch) {
      const d = await load();
      d.events = d.events.map((e) => (e.id === id ? { ...e, ...patch, updated_at: nowIso() } : e));
      await save();
    },
    async deleteEvent(id) {
      const d = await load();
      d.events = d.events.filter((e) => e.id !== id);
      await save();
    },
    async searchEvents(q) {
      const term = q.trim().toLowerCase();
      if (!term) return [];
      return (await load()).events
        .filter((e) => e.title.toLowerCase().includes(term))
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 20);
    },

    async uploadImage(data) {
      return blobToDataUrl(data);
    },
    async resolveImage(ref) {
      return ref;
    },
  };
}
