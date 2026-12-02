import type { CalendarEvent } from '../../data/types';
import { minutesOf, plusOneHour } from '../../lib/dates';
import { ecosystemByKey } from '../../state/ecosystems';
import { accents } from '../../theme';

/** Colores que se pueden elegir para un evento. */
export const EVENT_COLORS = [accents.violet, accents.teal, accents.magenta, accents.orange, accents.navy, accents.sage, '#D99A2B', '#2F8F6F'];

export function eventColor(e: Pick<CalendarEvent, 'color' | 'ecosystem'>): string {
  return e.color ?? ecosystemByKey(e.ecosystem)?.accent ?? accents.violet;
}

export function groupByDay(events: CalendarEvent[]): Map<string, CalendarEvent[]> {
  const map = new Map<string, CalendarEvent[]>();
  for (const e of events) map.set(e.date, [...(map.get(e.date) ?? []), e]);
  return map;
}

export interface Placed {
  e: CalendarEvent;
  start: number;
  end: number;
  col: number;
  cols: number;
}

/** Ubica los eventos con hora de un día en columnas cuando se cruzan. */
export function layoutDay(events: CalendarEvent[]): Placed[] {
  const items = events
    .filter((e) => e.start_time)
    .map((e) => {
      const start = minutesOf(e.start_time!);
      const end = Math.max(minutesOf(e.end_time ?? plusOneHour(e.start_time!)), start + 20);
      return { e, start, end };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const out: Placed[] = [];
  let group: { e: CalendarEvent; start: number; end: number; col: number }[] = [];
  let colEnds: number[] = [];
  let groupEnd = -1;
  const close = () => {
    const cols = colEnds.length;
    for (const g of group) out.push({ ...g, cols });
    group = [];
    colEnds = [];
  };
  for (const it of items) {
    if (group.length && it.start >= groupEnd) close();
    let col = colEnds.findIndex((end) => end <= it.start);
    if (col < 0) {
      col = colEnds.length;
      colEnds.push(it.end);
    } else {
      colEnds[col] = it.end;
    }
    group.push({ ...it, col });
    groupEnd = group.length === 1 ? it.end : Math.max(groupEnd, it.end);
  }
  if (group.length) close();
  return out;
}
