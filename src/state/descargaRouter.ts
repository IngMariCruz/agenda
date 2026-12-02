/**
 * Lleva cada elemento que Claude separó de la Descarga a su bloc y separador:
 * - listas con casillas (Finanzas › Deudas, Hogar › Compras…),
 * - una página por receta, que se completa cuando llega la receta buscada,
 * - el calendario del Planeador, como evento, para todo lo que tiene fecha.
 */
import type { ClassifiedItem, Recipe } from '../data/ai';
import type { Repo } from '../data/repo';
import type { CalendarEvent, DescargaItem, DescargaStatus, ID, PageContent, TextBlock } from '../data/types';
import { isISODate as isDate, isTime, plusOneHour, shortDate } from '../lib/dates';
import { escapeHtml, nowIso, uid } from '../lib/util';
import { ecosystemByKey, type Ecosystem } from './ecosystems';

/** Lo que el enrutador necesita del espacio de trabajo. */
export interface RouterWorkspace {
  repo: Repo;
  notebookByEcosystem(key: string): { id: ID; name: string } | null;
  ensureSection(notebookId: ID, name: string): Promise<{ id: ID; name: string }>;
  ensurePage(sectionId: ID, title: string, opts?: { position?: number; paper?: PageContent['paper'] }): Promise<{ id: ID }>;
  createPageWithContent(sectionId: ID, title: string, content: PageContent): Promise<{ id: ID }>;
  editPageContent(pageId: ID, fn: (c: PageContent) => PageContent): Promise<void>;
}

export interface Destination {
  notebookName: string;
  sectionName: string;
  sectionId: ID;
  pageId: ID;
}

/** Evento creado en el calendario del Planeador. */
export interface CalendarPlacement {
  eventId: ID;
  date: string;
  time: string | null;
}

export interface RoutedItem {
  id: ID;
  item: ClassifiedItem;
  ecosystem: Ecosystem | null;
  status: DescargaStatus;
  /** Página donde quedó la nota (null si solo quedó en el calendario). */
  destination: Destination | null;
  /** Evento en el calendario cuando el elemento tiene fecha. */
  calendar: CalendarPlacement | null;
  recipe?: { state: 'buscando' | 'lista' | 'error'; blockId: ID; message?: string };
  error?: string;
}

const TODO_KINDS = new Set([
  'tarea',
  'por_agendar',
  'cita',
  'deuda_por_pagar',
  'deuda_por_cobrar',
  'pago',
  'compra',
  'recordatorio',
  'evento',
  'habito',
]);

const TODO = '<span class="tag tag-todo" contenteditable="false" data-checked="false"></span> ';
const MUTED = 'color: #8A8886';

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function shortWhen(fecha: string, hora: string | null) {
  const day = shortDate(fecha);
  return isTime(hora) ? `${day}, ${hora}` : day;
}

const today = () => new Date().toLocaleDateString('es', { day: 'numeric', month: 'short' });

// ------------------------------------------------------------- contenido

/** Alto aproximado de un bloque (sin DOM), para poner el siguiente debajo. */
function blockBottom(b: PageContent['blocks'][number]) {
  if (b.type === 'image') return b.y + b.h;
  const lines = (b.html.match(/<(div|p|li|h[1-6]|br)\b/gi) ?? []).length || 1;
  return b.y + 24 + lines * 22;
}

/** Agrega HTML al cuadro de lista de la página (lo crea si no existe). */
export function appendToList(content: PageContent, html: string): PageContent {
  const list = content.blocks.find((b): b is TextBlock => b.type === 'text' && b.role === 'lista');
  if (list) {
    return { ...content, blocks: content.blocks.map((b) => (b === list ? { ...list, html: list.html + html } : b)) };
  }
  const y = content.blocks.length ? Math.max(...content.blocks.map(blockBottom)) + 24 : 140;
  const block: TextBlock = { id: uid(), type: 'text', role: 'lista', x: 48, y, w: 640, html };
  return { ...content, blocks: [...content.blocks, block] };
}

/** Marca como hecha la línea de un elemento y, si se indica, cambia su nota. */
export function checkItem(content: PageContent, itemId: ID, note?: string): PageContent {
  const marker = `data-item="${itemId}"`;
  return {
    ...content,
    blocks: content.blocks.map((b) => {
      if (b.type !== 'text' || !b.html.includes(marker)) return b;
      const start = b.html.indexOf(marker);
      const end = b.html.indexOf('</div>', start);
      if (end < 0) return b;
      let line = b.html.slice(start, end).replace('data-checked="false"', 'data-checked="true"');
      if (note) line = line.replace(/Por agendar/, escapeHtml(note));
      return { ...b, html: b.html.slice(0, start) + line + b.html.slice(end) };
    }),
  };
}

function listLine(id: ID, item: ClassifiedItem) {
  let html = `<div data-item="${id}">${TODO_KINDS.has(item.tipo) ? TODO : '• '}<b>${escapeHtml(item.titulo)}</b>`;
  if (item.requiere_agenda) html += ` <span style="color: #C4314B">· Por agendar</span>`;
  if (isDate(item.fecha)) html += ` <span style="color: #605E5C">· ${shortWhen(item.fecha, item.hora)}</span>`;
  html += ` <span style="${MUTED}">· Descarga ${today()}</span></div>`;
  if (item.detalle.trim()) html += `<div style="margin-left: 24px; ${MUTED}">${escapeHtml(item.detalle)}</div>`;
  return html;
}

function recipePlaceholder(blockId: ID, item: ClassifiedItem): PageContent {
  return {
    v: 1,
    paper: 'none',
    strokes: [],
    blocks: [
      {
        id: blockId,
        type: 'text',
        x: 48,
        y: 140,
        w: 640,
        html: `<div>Buscando una receta de <b>${escapeHtml(item.receta ?? item.titulo)}</b>…</div><div style="${MUTED}">Desde tu Descarga: «${escapeHtml(item.fragmento)}»</div>`,
      },
    ],
  };
}

export function recipeHtml(r: Recipe, fragmento: string) {
  const safeUrl = /^https?:\/\//i.test(r.fuente) ? r.fuente : '';
  const meta = [r.porciones && `<b>Porciones:</b> ${escapeHtml(r.porciones)}`, r.tiempo && `<b>Tiempo:</b> ${escapeHtml(r.tiempo)}`]
    .filter(Boolean)
    .join(' · ');
  return [
    `<h1>${escapeHtml(r.titulo)}</h1>`,
    meta ? `<div>${meta}</div>` : '',
    `<h2>Ingredientes</h2>`,
    ...r.ingredientes.map((i) => `<div>${TODO}${escapeHtml(i)}</div>`),
    `<h2>Preparación</h2>`,
    `<ol>${r.pasos.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}</ol>`,
    r.notas ? `<div><b>Notas:</b> ${escapeHtml(r.notas)}</div>` : '',
    safeUrl ? `<div>Fuente: <a href="${escapeHtml(safeUrl)}">${escapeHtml(safeUrl)}</a></div>` : '',
    `<div style="${MUTED}">Desde tu Descarga: «${escapeHtml(fragmento)}»</div>`,
  ].join('');
}

// ------------------------------------------------------------- enrutar

/** Crea el evento en el calendario; dura una hora si tiene hora de inicio. */
async function placeInCalendar(
  ws: RouterWorkspace,
  descargaId: ID,
  title: string,
  notes: string,
  fecha: string,
  hora: string | null,
  ecosystem: string,
): Promise<CalendarPlacement> {
  const now = nowIso();
  const event: CalendarEvent = {
    id: uid(),
    title: capitalize(title.trim()).slice(0, 300) || 'Evento',
    notes: notes.trim(),
    date: fecha,
    start_time: hora,
    end_time: hora ? plusOneHour(hora) : null,
    ecosystem,
    color: null,
    descarga_item_id: descargaId,
    created_at: now,
    updated_at: now,
  };
  await ws.repo.insertEvent(event);
  return { eventId: event.id, date: fecha, time: hora };
}

async function routeOne(ws: RouterWorkspace, item: ClassifiedItem): Promise<RoutedItem> {
  const id = uid();
  let key = item.ecosistema === 'inicio' ? 'descarga' : item.ecosistema;
  let nb = ws.notebookByEcosystem(key);
  if (!nb) {
    key = 'descarga';
    nb = ws.notebookByEcosystem(key);
  }
  const ecosystem = ecosystemByKey(key) ?? null;
  const routed: RoutedItem = { id, item, ecosystem, status: 'ubicado', destination: null, calendar: null };
  if (!nb) return { ...routed, error: 'No existe el bloc de este ecosistema.' };

  const fecha = isDate(item.fecha) ? item.fecha : null;
  const hora = isTime(item.hora) ? item.hora : null;
  const defaultSeparator = ecosystem?.separators[0] ?? 'General';

  // Citas con fecha: van directo al calendario.
  if (key === 'planeador' && fecha && !item.requiere_agenda) {
    routed.calendar = await placeInCalendar(ws, id, item.titulo, item.detalle, fecha, hora, key);
    return routed;
  }

  // Recetas: una página propia que se completa cuando llega la receta.
  if (item.tipo === 'receta' && item.receta) {
    const section = await ws.ensureSection(nb.id, item.separador.trim() || defaultSeparator);
    const blockId = uid();
    const page = await ws.createPageWithContent(section.id, capitalize(item.receta.trim()), recipePlaceholder(blockId, item));
    routed.destination = { notebookName: nb.name, sectionName: section.name, sectionId: section.id, pageId: page.id };
    routed.recipe = { state: 'buscando', blockId };
    return routed;
  }

  // Todo lo demás: una línea en la lista del separador.
  const sectionName = key === 'planeador' && item.requiere_agenda ? 'Por agendar' : item.separador.trim() || defaultSeparator;
  const section = await ws.ensureSection(nb.id, sectionName);
  const page = await ws.ensurePage(section.id, section.name);
  await ws.editPageContent(page.id, (c) => appendToList(c, listLine(id, item)));
  routed.destination = { notebookName: nb.name, sectionName: section.name, sectionId: section.id, pageId: page.id };
  routed.status = item.requiere_agenda ? 'por_agendar' : 'ubicado';

  // Lo que tiene fecha también queda en el calendario del Planeador.
  if (fecha && !item.requiere_agenda && key !== 'planeador') {
    routed.calendar = await placeInCalendar(ws, id, item.titulo, item.detalle, fecha, hora, key);
  }
  return routed;
}

/** Ubica todos los elementos y guarda la descarga completa en Descarga › Diario. */
export async function routeDump(ws: RouterWorkspace, text: string, items: ClassifiedItem[], resumen: string) {
  const routed: RoutedItem[] = [];
  // Uno por uno: varios elementos pueden ir a la misma página.
  for (const item of items) {
    try {
      routed.push(await routeOne(ws, item));
    } catch (e) {
      routed.push({ id: uid(), item, ecosystem: ecosystemByKey(item.ecosistema) ?? null, status: 'ubicado', destination: null, calendar: null, error: String(e) });
    }
  }

  const now = nowIso();
  const rows: DescargaItem[] = routed
    .filter((r) => r.destination || r.calendar)
    .map((r) => ({
      id: r.id,
      ecosystem: r.ecosystem?.key ?? r.item.ecosistema,
      kind: r.item.tipo,
      title: r.item.titulo.slice(0, 500),
      detail: r.item.detalle,
      status: r.status,
      due_at: isDate(r.item.fecha) ? new Date(`${r.item.fecha}T${isTime(r.item.hora) ? r.item.hora : '00:00'}`).toISOString() : null,
      page_id: r.destination?.pageId ?? null,
      original: r.item.fragmento,
      created_at: now,
      updated_at: now,
    }));
  await ws.repo.insertDescargaItems(rows);

  const diary = await saveToDiary(ws, text, routed, resumen);
  return { routed, diary };
}

async function saveToDiary(ws: RouterWorkspace, text: string, routed: RoutedItem[], resumen: string) {
  const nb = ws.notebookByEcosystem('descarga');
  if (!nb) return null;
  const section = await ws.ensureSection(nb.id, 'Diario');
  const stamp = new Date().toLocaleString('es', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const original = text
    .split('\n')
    .map((l) => `<div>${l.trim() ? escapeHtml(l) : '<br>'}</div>`)
    .join('');
  const summary = routed
    .map((r) => {
      const places = [
        r.destination && `${r.destination.notebookName} › ${r.destination.sectionName}`,
        r.calendar && `Calendario, ${shortWhen(r.calendar.date, r.calendar.time)}`,
      ].filter(Boolean);
      const where = places.length ? places.join(' · ') : 'Sin ubicar';
      return `<div>• <b>${escapeHtml(r.item.titulo)}</b> <span style="${MUTED}">→ ${escapeHtml(where)}</span></div>`;
    })
    .join('');
  const content: PageContent = {
    v: 1,
    paper: 'lines',
    strokes: [],
    blocks: [
      { id: uid(), type: 'text', x: 48, y: 140, w: 600, html: original },
      {
        id: uid(),
        type: 'text',
        x: 700,
        y: 140,
        w: 420,
        html: `<h2>Así quedó organizado</h2><div style="${MUTED}">${escapeHtml(resumen)}</div>${summary}`,
      },
    ],
  };
  const page = await ws.createPageWithContent(section.id, `Descarga del ${stamp}`, content);
  return { notebookName: nb.name, sectionName: section.name, sectionId: section.id, pageId: page.id };
}

/** Escribe la receta encontrada en su página. */
export async function fillRecipe(ws: RouterWorkspace, routed: RoutedItem, recipe: Recipe) {
  if (!routed.destination || !routed.recipe) return;
  const blockId = routed.recipe.blockId;
  const html = recipeHtml(recipe, routed.item.fragmento);
  await ws.editPageContent(routed.destination.pageId, (c) => ({
    ...c,
    blocks: c.blocks.map((b) => (b.id === blockId && b.type === 'text' ? { ...b, html } : b)),
  }));
}

export async function markRecipeFailed(ws: RouterWorkspace, routed: RoutedItem, message: string) {
  if (!routed.destination || !routed.recipe) return;
  const blockId = routed.recipe.blockId;
  await ws.editPageContent(routed.destination.pageId, (c) => ({
    ...c,
    blocks: c.blocks.map((b) =>
      b.id === blockId && b.type === 'text'
        ? { ...b, html: `<div>No se pudo buscar la receta: ${escapeHtml(message)}</div><div style="${MUTED}">Desde tu Descarga: «${escapeHtml(routed.item.fragmento)}»</div>` }
        : b,
    ),
  }));
}

/** Pasa un pendiente al calendario con su fecha y hora, y lo marca como hecho donde estaba. */
export async function scheduleItem(
  ws: RouterWorkspace,
  item: Pick<DescargaItem, 'id' | 'title' | 'detail' | 'page_id' | 'ecosystem'>,
  fecha: string,
  hora: string | null,
) {
  if (!isDate(fecha)) throw new Error('Elige una fecha válida.');
  const title = item.title.replace(/^agendar\s+/i, '');
  const placement = await placeInCalendar(ws, item.id, title, item.detail, fecha, isTime(hora) ? hora : null, item.ecosystem);
  if (item.page_id) {
    await ws
      .editPageContent(item.page_id, (c) => checkItem(c, item.id, `Agendado: ${shortWhen(fecha, hora)}`))
      .catch(() => {});
  }
  const due = new Date(`${fecha}T${isTime(hora) ? hora : '00:00'}`).toISOString();
  await ws.repo.updateDescargaItem(item.id, { status: 'agendado', due_at: due });
  return placement;
}
