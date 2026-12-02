export type ID = string;

export interface Notebook {
  id: ID;
  name: string;
  color: string;
  /** Nombre de icono de Material Community Icons. Puede faltar en datos locales antiguos. */
  icon?: string;
  /** Clave del ecosistema (finanzas, recetas…); null en blocs creados por la persona. */
  ecosystem?: string | null;
  position: number;
  created_at: string;
  updated_at: string;
}

/** Un separador (sección) dentro de un bloc de notas. */
export interface Section {
  id: ID;
  notebook_id: ID;
  name: string;
  color: string;
  position: number;
  created_at: string;
  updated_at: string;
}

/** Datos de una página sin su contenido, para la lista de páginas. */
export interface PageMeta {
  id: ID;
  section_id: ID;
  title: string;
  level: number;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface Page extends PageMeta {
  content: PageContent;
  plain_text: string;
}

export type Paper = 'none' | 'lines' | 'grid';

export interface TextBlock {
  id: ID;
  type: 'text';
  x: number;
  y: number;
  w: number;
  html: string;
  /** 'lista': cuadro donde la Descarga agrega elementos. */
  role?: 'lista';
}

export interface ImageBlock {
  id: ID;
  type: 'image';
  x: number;
  y: number;
  w: number;
  h: number;
  /** Referencia al archivo: `sb:<ruta en Storage>` o una data URL en modo local. */
  src: string;
}

export type Block = TextBlock | ImageBlock;

/** Punto de tinta: [x, y, presión 0..1]. */
export type InkPoint = [number, number, number];

export interface Stroke {
  id: ID;
  tool: 'pen' | 'highlighter';
  color: string;
  size: number;
  /** true cuando el dispositivo no reporta presión (ratón o dedo). */
  simulate: boolean;
  points: InkPoint[];
}

export interface PageContent {
  v: 1;
  paper: Paper;
  blocks: Block[];
  strokes: Stroke[];
}

export interface SearchHit {
  id: ID;
  section_id: ID;
  title: string;
  snippet: string;
  updated_at: string;
}

export type DescargaStatus = 'ubicado' | 'por_agendar' | 'agendado' | 'descartado';

/** Algo que la Descarga ubicó en otro bloc. */
export interface DescargaItem {
  id: ID;
  ecosystem: string;
  kind: string;
  title: string;
  detail: string;
  status: DescargaStatus;
  due_at: string | null;
  page_id: ID | null;
  original: string;
  created_at: string;
  updated_at: string;
}

/** Algo planeado en el calendario del Planeador. Fechas y horas locales. */
export interface CalendarEvent {
  id: ID;
  title: string;
  notes: string;
  /** Día del evento, `AAAA-MM-DD`. */
  date: string;
  /** `HH:MM`; null = todo el día. */
  start_time: string | null;
  end_time: string | null;
  /** Ecosistema de origen (define el color). */
  ecosystem: string | null;
  color: string | null;
  descarga_item_id: ID | null;
  created_at: string;
  updated_at: string;
}

export type EventPatch = Partial<
  Pick<CalendarEvent, 'title' | 'notes' | 'date' | 'start_time' | 'end_time' | 'ecosystem' | 'color'>
>;

export type PagePatch = Partial<Pick<Page, 'title' | 'content' | 'plain_text' | 'level' | 'position' | 'section_id'>>;

export const emptyContent = (): PageContent => ({ v: 1, paper: 'none', blocks: [], strokes: [] });

export function normalizeContent(raw: unknown): PageContent {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Partial<PageContent>;
  return {
    v: 1,
    paper: c.paper === 'lines' || c.paper === 'grid' ? c.paper : 'none',
    blocks: Array.isArray(c.blocks) ? c.blocks : [],
    strokes: Array.isArray(c.strokes) ? c.strokes : [],
  };
}
