/**
 * Fechas locales para el calendario. Un día es `AAAA-MM-DD` y una hora `HH:MM`,
 * siempre en la hora de quien usa la app (sin zonas horarias).
 */

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export const todayISO = () => toISODate(new Date());

export function addDays(iso: string, n: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

export function addMonths(iso: string, n: number): string {
  const d = parseISODate(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  // 31 de enero + 1 mes = 28/29 de febrero, no 3 de marzo.
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toISODate(d);
}

/** Domingo de la semana del día (como en la vista de semana del calendario). */
export function startOfWeek(iso: string): string {
  const d = parseISODate(iso);
  return addDays(iso, -d.getDay());
}

export function startOfMonth(iso: string): string {
  return iso.slice(0, 8) + '01';
}

export const sameMonth = (a: string, b: string) => a.slice(0, 7) === b.slice(0, 7);

/** Los 42 días (6 semanas) que se ven en la cuadrícula del mes. */
export function monthGridDays(iso: string): string[] {
  const first = startOfWeek(startOfMonth(iso));
  return Array.from({ length: 42 }, (_, i) => addDays(first, i));
}

export function weekDays(iso: string): string[] {
  const first = startOfWeek(iso);
  return Array.from({ length: 7 }, (_, i) => addDays(first, i));
}

export const dayOfMonth = (iso: string) => Number(iso.slice(8, 10));

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function weekdayShort(iso: string): string {
  return parseISODate(iso).toLocaleDateString('es', { weekday: 'short' }).replace('.', '').toUpperCase();
}

export function monthTitle(iso: string): string {
  return capitalize(parseISODate(iso).toLocaleDateString('es', { month: 'long', year: 'numeric' }));
}

export function longDate(iso: string): string {
  return capitalize(parseISODate(iso).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
}

/** «Martes, 1 de diciembre» (con el año solo si no es el actual). */
export function dayTitle(iso: string): string {
  const d = parseISODate(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return capitalize(
    d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) }),
  );
}

export function shortDate(iso: string): string {
  return parseISODate(iso).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** «29 nov – 5 dic 2026», o «1 – 7 de diciembre de 2026» dentro del mismo mes. */
export function weekTitle(iso: string): string {
  const days = weekDays(iso);
  const a = parseISODate(days[0]);
  const b = parseISODate(days[6]);
  if (a.getMonth() === b.getMonth()) {
    return `${a.getDate()} – ${b.getDate()} de ${b.toLocaleDateString('es', { month: 'long' })} de ${b.getFullYear()}`;
  }
  const fmt = (d: Date) => d.toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', '');
  return `${fmt(a)} – ${fmt(b)} ${b.getFullYear()}`;
}

export const isTime = (s: string | null | undefined): s is string => !!s && /^\d{2}:\d{2}$/.test(s);
export const isISODate = (s: string | null | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
}

export function hhmm(minutes: number): string {
  const m = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutes)));
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/** Hora corta estilo agenda: «5pm», «3:30pm», «12am». */
export function formatTime(t: string): string {
  const [h, m] = t.split(':').map(Number);
  const suffix = h < 12 ? 'am' : 'pm';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m ? `${h12}:${pad(m)}${suffix}` : `${h12}${suffix}`;
}

/** Etiqueta de la columna de horas: «7 a. m.», «1 p. m.». */
export function hourLabel(h: number): string {
  if (h === 0) return '12 a. m.';
  if (h === 12) return '12 p. m.';
  return h < 12 ? `${h} a. m.` : `${h - 12} p. m.`;
}

export function timeRange(start: string | null, end: string | null): string {
  if (!start) return 'Todo el día';
  return end ? `${formatTime(start)} – ${formatTime(end)}` : formatTime(start);
}

/** Una hora después, sin pasar de las 23:59. */
export const plusOneHour = (t: string) => hhmm(Math.min(minutesOf(t) + 60, 23 * 60 + 59));

/** Minutos transcurridos del día, para la línea de «ahora». */
export function nowMinutes(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}
