import type {
  CalendarEvent,
  DescargaItem,
  EventPatch,
  ID,
  Notebook,
  Page,
  PageMeta,
  PagePatch,
  SearchHit,
  Section,
} from './types';

export type NotebookPatch = Partial<Pick<Notebook, 'name' | 'color' | 'icon' | 'position'>>;
export type SectionPatch = Partial<Pick<Section, 'name' | 'color' | 'position' | 'notebook_id'>>;

/** Contrato de almacenamiento. Supabase en producción, el navegador en modo local. */
export interface Repo {
  mode: 'local' | 'supabase';
  listNotebooks(): Promise<Notebook[]>;
  listSections(): Promise<Section[]>;
  listPages(sectionId: ID): Promise<PageMeta[]>;
  /** Páginas editadas más recientemente, de cualquier bloc. */
  listRecentPages(limit: number): Promise<PageMeta[]>;
  getPage(id: ID): Promise<Page | null>;

  insertNotebook(nb: Notebook): Promise<void>;
  updateNotebook(id: ID, patch: NotebookPatch): Promise<void>;
  deleteNotebook(id: ID): Promise<void>;

  insertSection(s: Section): Promise<void>;
  updateSection(id: ID, patch: SectionPatch): Promise<void>;
  deleteSection(id: ID): Promise<void>;

  insertPage(p: Page): Promise<void>;
  updatePage(id: ID, patch: PagePatch): Promise<void>;
  deletePage(id: ID): Promise<void>;

  searchPages(q: string): Promise<SearchHit[]>;

  insertDescargaItems(items: DescargaItem[]): Promise<void>;
  updateDescargaItem(id: ID, patch: Partial<Pick<DescargaItem, 'status' | 'due_at' | 'page_id'>>): Promise<void>;
  /** Elementos que todavía necesitan fecha y hora. */
  listPendingDescarga(): Promise<DescargaItem[]>;

  /** Eventos del calendario entre dos fechas `AAAA-MM-DD` (ambas incluidas). */
  listEvents(from: string, to: string): Promise<CalendarEvent[]>;
  insertEvent(e: CalendarEvent): Promise<void>;
  updateEvent(id: ID, patch: EventPatch): Promise<void>;
  deleteEvent(id: ID): Promise<void>;
  /** Eventos cuyo título contiene el texto (los más recientes primero). */
  searchEvents(q: string): Promise<CalendarEvent[]>;

  /** Guarda una imagen y devuelve la referencia que se guarda en la página. */
  uploadImage(data: Blob, mime: string): Promise<string>;
  /** Convierte una referencia guardada en una URL que se pueda mostrar. */
  resolveImage(ref: string): Promise<string>;
}

export const PAGE_META_COLUMNS = 'id,section_id,title,level,position,created_at,updated_at';

/** Postgres devuelve `HH:MM:SS`; la app trabaja con `HH:MM`. */
export function normalizeEvent(e: CalendarEvent): CalendarEvent {
  const hm = (t: string | null) => (t ? t.slice(0, 5) : null);
  return { ...e, notes: e.notes ?? '', start_time: hm(e.start_time), end_time: hm(e.end_time) };
}

/** Orden del día: primero «todo el día», luego por hora de inicio. */
export function compareEvents(a: CalendarEvent, b: CalendarEvent): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  const sa = a.start_time ?? '', sb = b.start_time ?? '';
  if (sa !== sb) return sa < sb ? -1 : 1;
  return a.created_at.localeCompare(b.created_at);
}

export function toMeta(p: Page): PageMeta {
  const { id, section_id, title, level, position, created_at, updated_at } = p;
  return { id, section_id, title, level, position, created_at, updated_at };
}
