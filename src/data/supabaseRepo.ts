import type { SupabaseClient } from '@supabase/supabase-js';

import { ASSETS_BUCKET } from '../lib/supabase';
import { uid } from '../lib/util';
import { compareEvents, normalizeEvent, PAGE_META_COLUMNS, type Repo } from './repo';
import {
  normalizeContent,
  type CalendarEvent,
  type DescargaItem,
  type Notebook,
  type Page,
  type PageMeta,
  type SearchHit,
  type Section,
} from './types';

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };

export function createSupabaseRepo(sb: SupabaseClient): Repo {
  const signed = new Map<string, { url: string; expires: number }>();

  return {
    mode: 'supabase',

    async listNotebooks() {
      return check(await sb.from('notebooks').select('*').order('position')) as Notebook[];
    },
    async listSections() {
      return check(await sb.from('sections').select('*').order('position')) as Section[];
    },
    async listPages(sectionId) {
      return check(
        await sb.from('pages').select(PAGE_META_COLUMNS).eq('section_id', sectionId).order('position'),
      ) as unknown as PageMeta[];
    },
    async listRecentPages(limit) {
      return check(
        await sb.from('pages').select(PAGE_META_COLUMNS).order('updated_at', { ascending: false }).limit(limit),
      ) as unknown as PageMeta[];
    },
    async getPage(id) {
      const row = check(await sb.from('pages').select('*').eq('id', id).maybeSingle()) as Page | null;
      return row ? { ...row, content: normalizeContent(row.content) } : null;
    },

    async insertNotebook(nb) {
      check(await sb.from('notebooks').insert(nb));
    },
    async updateNotebook(id, patch) {
      check(await sb.from('notebooks').update(patch).eq('id', id));
    },
    async deleteNotebook(id) {
      check(await sb.from('notebooks').delete().eq('id', id));
    },

    async insertSection(s) {
      check(await sb.from('sections').insert(s));
    },
    async updateSection(id, patch) {
      check(await sb.from('sections').update(patch).eq('id', id));
    },
    async deleteSection(id) {
      check(await sb.from('sections').delete().eq('id', id));
    },

    async insertPage(p) {
      check(await sb.from('pages').insert(p));
    },
    async updatePage(id, patch) {
      check(await sb.from('pages').update(patch).eq('id', id));
    },
    async deletePage(id) {
      check(await sb.from('pages').delete().eq('id', id));
    },

    async searchPages(q) {
      if (!q.trim()) return [];
      return (check(await sb.rpc('search_pages', { q: q.trim() })) ?? []) as SearchHit[];
    },

    async insertDescargaItems(items) {
      if (items.length) check(await sb.from('descarga_items').insert(items));
    },
    async updateDescargaItem(id, patch) {
      check(await sb.from('descarga_items').update(patch).eq('id', id));
    },
    async listPendingDescarga() {
      return check(
        await sb.from('descarga_items').select('*').eq('status', 'por_agendar').order('created_at', { ascending: false }),
      ) as DescargaItem[];
    },

    async listEvents(from, to) {
      const rows = check(
        await sb.from('events').select('*').gte('date', from).lte('date', to).order('date').order('start_time', { nullsFirst: true }),
      ) as CalendarEvent[];
      return rows.map(normalizeEvent).sort(compareEvents);
    },
    async insertEvent(e) {
      check(await sb.from('events').insert(e));
    },
    async updateEvent(id, patch) {
      check(await sb.from('events').update(patch).eq('id', id));
    },
    async deleteEvent(id) {
      check(await sb.from('events').delete().eq('id', id));
    },
    async searchEvents(q) {
      const term = q.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
      if (!term) return [];
      const rows = check(
        await sb.from('events').select('*').ilike('title', `%${term}%`).order('date', { ascending: false }).limit(20),
      ) as CalendarEvent[];
      return rows.map(normalizeEvent);
    },

    async uploadImage(data, mime) {
      const { data: auth } = await sb.auth.getSession();
      const userId = auth.session?.user.id;
      if (!userId) throw new Error('Debes iniciar sesión para subir imágenes.');
      const path = `${userId}/${uid()}.${EXT[mime] ?? 'png'}`;
      check(await sb.storage.from(ASSETS_BUCKET).upload(path, data, { contentType: mime, upsert: false }));
      return `sb:${path}`;
    },

    async resolveImage(ref) {
      if (!ref.startsWith('sb:')) return ref;
      const path = ref.slice(3);
      const cached = signed.get(path);
      if (cached && cached.expires > Date.now()) return cached.url;
      const res = check(await sb.storage.from(ASSETS_BUCKET).createSignedUrl(path, 60 * 60));
      if (!res) throw new Error('No se pudo obtener la imagen.');
      signed.set(path, { url: res.signedUrl, expires: Date.now() + 55 * 60 * 1000 });
      return res.signedUrl;
    },
  };
}
