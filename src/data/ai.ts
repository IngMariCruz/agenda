import { FunctionsHttpError } from '@supabase/supabase-js';

import { supabase } from '../lib/supabase';
import type { Ecosystem } from '../state/ecosystems';

/** Elemento que Claude separó de la descarga (ver supabase/functions/descarga). */
export interface ClassifiedItem {
  ecosistema: string;
  tipo: string;
  titulo: string;
  detalle: string;
  separador: string;
  fecha: string | null;
  hora: string | null;
  requiere_agenda: boolean;
  monto: number | null;
  persona: string | null;
  receta: string | null;
  fragmento: string;
}

export interface Classification {
  items: ClassifiedItem[];
  resumen: string;
}

export interface Recipe {
  titulo: string;
  porciones: string;
  tiempo: string;
  fuente: string;
  ingredientes: string[];
  pasos: string[];
  notas: string;
}

export const aiAvailable = () => supabase !== null;

async function call<T>(body: object): Promise<T> {
  if (!supabase) throw new Error('La Descarga inteligente necesita Supabase. Configúralo en .env.local.');
  const { data, error } = await supabase.functions.invoke('descarga', { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = (await error.context.json().catch(() => null)) as { mensaje?: string } | null;
      throw new Error(payload?.mensaje ?? 'La Descarga inteligente no respondió.');
    }
    throw new Error('No se pudo conectar con la Descarga inteligente. ¿Está corriendo la función «descarga»?');
  }
  return data as T;
}

export function classifyDump(texto: string, ecosystems: (Ecosystem & { name: string; separators: string[] })[]) {
  return call<Classification>({
    accion: 'clasificar',
    texto,
    zona: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    ecosistemas: ecosystems.map((e) => ({ clave: e.key, nombre: e.name, proposito: e.purpose, separadores: e.separators })),
  });
}

export async function findRecipe(plato: string) {
  return (await call<{ receta: Recipe }>({ accion: 'receta', plato })).receta;
}
