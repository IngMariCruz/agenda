// Descarga inteligente: ordena lo que la persona escribe o dicta en sus ecosistemas
// y busca recetas en internet. Corre como Supabase Edge Function (Deno).
//
// Acciones (POST JSON):
//   { accion: 'clasificar', texto, zona, ecosistemas }  ->  { items, resumen }
//   { accion: 'receta', plato }                          ->  { receta }
//
// Necesita la variable ANTHROPIC_API_KEY (supabase/functions/.env en local,
// `supabase secrets set` en la nube).

import Anthropic from 'npm:@anthropic-ai/sdk@1.15.0';
import { betaZodOutputFormat } from 'npm:@anthropic-ai/sdk@1.15.0/helpers/beta/zod';
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { z } from 'npm:zod@4.6.7';

const MODEL = 'claude-opus-5-5';
// Si el modelo declina por sus filtros de seguridad, la API reintenta con el modelo de respaldo.
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const KEYS = [
  'planeador',
  'habitos',
  'hogar',
  'finanzas',
  'rueda',
  'bienestar',
  'recetas',
  'ciclo',
  'descarga',
  'familia',
  'academico',
  'eventos',
] as const;

const KINDS = [
  'tarea',
  'por_agendar',
  'cita',
  'deuda_por_pagar',
  'deuda_por_cobrar',
  'pago',
  'gasto',
  'ingreso',
  'ahorro',
  'compra',
  'receta',
  'habito',
  'meta',
  'evento',
  'recordatorio',
  'idea',
  'nota',
  'sintoma',
  'emocion',
] as const;

// ------------------------------------------------------------------ entrada

const Body = z.discriminatedUnion('accion', [
  z.object({
    accion: z.literal('clasificar'),
    texto: z.string().trim().min(1).max(8000),
    zona: z.string().max(64).default('UTC'),
    ecosistemas: z
      .array(
        z.object({
          clave: z.enum(KEYS),
          nombre: z.string().max(60),
          proposito: z.string().max(500),
          separadores: z.array(z.string().max(60)).max(40),
        }),
      )
      .max(20),
  }),
  z.object({
    accion: z.literal('receta'),
    plato: z.string().trim().min(1).max(200),
  }),
]);

// ------------------------------------------------------------------ salida

const Item = z.object({
  ecosistema: z.enum(KEYS),
  tipo: z.enum(KINDS),
  titulo: z.string(),
  detalle: z.string(),
  separador: z.string(),
  fecha: z.string().nullable(),
  hora: z.string().nullable(),
  requiere_agenda: z.boolean(),
  monto: z.number().nullable(),
  persona: z.string().nullable(),
  receta: z.string().nullable(),
  fragmento: z.string(),
});

const Clasificacion = z.object({
  items: z.array(Item),
  resumen: z.string(),
});

const SYSTEM = `Eres el organizador de la «Descarga», la sección de una agenda personal donde la persona se desahoga y vacía su cabeza: escribe o dicta, sin orden, todo lo que tiene pendiente, le preocupa o se le ocurre.

Tu trabajo es separar ese texto en elementos independientes y decidir en qué ecosistema (bloc de notas) va cada uno, para que la persona no tenga que ordenarlo. En el mensaje recibes la lista de ecosistemas con su propósito y sus separadores.

Cómo separar:
- Un elemento por cada acción, compromiso, dato o idea distinta. No mezcles cosas diferentes en un elemento ni partas una misma idea en dos.
- No inventes nada que la persona no haya dicho. Si algo es ambiguo, elige el ecosistema más probable.
- «fragmento» es el pedazo del texto original del que sale el elemento.

Cómo escribir cada elemento:
- «titulo»: corto y claro, en español, como la persona lo anotaría en su lista. Conserva montos, nombres y fechas tal como los dijo. Ejemplo: «le debo 20.000 a mi mamá» → «Pagarle $20.000 a mamá».
- «detalle»: contexto útil adicional, o cadena vacía.
- «separador»: elige uno de los separadores del ecosistema. Usa uno nuevo solo si ninguno encaja.
- «monto»: el número (sin símbolos ni separadores de miles) cuando hay dinero; si no, null.
- «persona»: con quién tiene que ver, si se menciona; si no, null.

Fechas y agenda:
- Resuelve fechas relativas («mañana», «el viernes», «la otra semana») con la fecha actual del mensaje. «fecha» en formato AAAA-MM-DD y «hora» en HH:MM de 24 horas; null si no se dicen. Nunca inventes una fecha u hora.
- Reuniones, citas, llamadas o visitas que todavía no tienen fecha y hora: «requiere_agenda» = true y «tipo» = "por_agendar". Ubícalas en el ecosistema del tema (por ejemplo, una reunión para definir precios va a finanzas). El título debe dejar claro que falta agendarla, por ejemplo «Agendar reunión para definir precios de diciembre».
- Si la reunión o cita ya tiene fecha y hora: ecosistema "planeador", separador "Agenda", «tipo» = "cita", «requiere_agenda» = false.

Casos especiales:
- Deudas: "deuda_por_pagar" si la persona debe; "deuda_por_cobrar" si le deben a ella. Van a finanzas, separador «Deudas».
- Recetas o antojos de cocina («quiero hacer un cheesecake de limón»): ecosistema "recetas", «tipo» = "receta", «receta» = el nombre del plato a buscar (por ejemplo «cheesecake de limón») y «separador» = la categoría que mejor le quede (Postres, Almuerzos…). En cualquier otro tipo, «receta» = null.
- Desahogos, preocupaciones, gratitud o pensamientos que no son una acción: "descarga" (separador «Mis notas»), o "bienestar" › «Ánimo» si son sobre su estado de ánimo o salud emocional.
- El ecosistema "inicio" nunca recibe elementos.

«resumen»: una o dos frases cálidas, en segunda persona (tú), que cuenten cómo quedó organizado y qué falta por hacer (por ejemplo, qué hay que agendar).`;

// ------------------------------------------------------------------ utilidades

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

function ahoraEn(zona: string) {
  const now = new Date();
  let tz = zona;
  try {
    new Intl.DateTimeFormat('es', { timeZone: tz });
  } catch {
    tz = 'UTC';
  }
  const fecha = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const texto = new Intl.DateTimeFormat('es', {
    timeZone: tz,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  return { fecha, texto, tz };
}

function errorDeClaude(e: unknown) {
  if (e instanceof Anthropic.AuthenticationError) {
    return json({ error: 'clave_invalida', mensaje: 'La clave de Anthropic (ANTHROPIC_API_KEY) no es válida.' }, 500);
  }
  if (e instanceof Anthropic.RateLimitError) {
    return json({ error: 'limite', mensaje: 'Claude está recibiendo demasiadas solicitudes. Intenta de nuevo en un minuto.' }, 429);
  }
  if (e instanceof Anthropic.BadRequestError) {
    console.error('Solicitud rechazada por Claude:', e.message);
    return json({ error: 'solicitud', mensaje: 'Claude no pudo procesar la solicitud.' }, 502);
  }
  if (e instanceof Anthropic.APIError) {
    console.error(`Error de Claude ${e.status}:`, e.message);
    return json({ error: 'claude', mensaje: 'Claude no respondió. Intenta de nuevo.' }, 502);
  }
  console.error(e);
  return json({ error: 'interno', mensaje: 'Error inesperado al ordenar la descarga.' }, 500);
}

// ------------------------------------------------------------------ acciones

async function clasificar(
  claude: Anthropic,
  body: Extract<z.infer<typeof Body>, { accion: 'clasificar' }>,
) {
  const { fecha, texto, tz } = ahoraEn(body.zona);
  const ecosistemas = body.ecosistemas
    .map((e) => `- ${e.clave} («${e.nombre}»): ${e.proposito}\n  Separadores: ${e.separadores.join(', ') || '(ninguno)'}`)
    .join('\n');

  const res = await claude.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: [FALLBACK_BETA],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: betaZodOutputFormat(Clasificacion) },
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    messages: [
      {
        role: 'user',
        content:
          `Fecha y hora actual de la persona: ${texto} (hoy es ${fecha}, zona horaria ${tz}).\n\n` +
          `Ecosistemas disponibles:\n${ecosistemas}\n\n` +
          `Texto de la descarga:\n<descarga>\n${body.texto}\n</descarga>`,
      },
    ],
  });

  if (res.stop_reason === 'refusal') {
    return json({ error: 'rechazo', mensaje: 'Claude no pudo procesar este texto.' }, 422);
  }
  if (res.stop_reason === 'max_tokens' || !res.parsed_output) {
    return json({ error: 'incompleto', mensaje: 'La descarga es demasiado larga; divídela en partes.' }, 422);
  }
  return json(res.parsed_output);
}

interface Receta {
  titulo: string;
  porciones: string;
  tiempo: string;
  fuente: string;
  ingredientes: string[];
  pasos: string[];
  notas: string;
}

const RECETA_PROMPT = (plato: string) => `Busca en internet una receta confiable y bien valorada de: «${plato}». Prefiere fuentes en español y medidas caseras o métricas.
Elige una sola receta y respóndeme únicamente con este formato, sin texto antes ni después:

TITULO: nombre de la receta
PORCIONES: número de porciones
TIEMPO: tiempo total aproximado
FUENTE: URL de la receta que usaste
INGREDIENTES:
- ingrediente con cantidad
PREPARACION:
1. paso
NOTAS: consejo corto o vacío`;

function parseReceta(texto: string, plato: string, fuenteRespaldo: string): Receta {
  const receta: Receta = { titulo: '', porciones: '', tiempo: '', fuente: '', ingredientes: [], pasos: [], notas: '' };
  let seccion: 'ingredientes' | 'pasos' | null = null;
  for (const raw of texto.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^\**\s*(TITULO|TÍTULO|PORCIONES|TIEMPO|FUENTE|INGREDIENTES|PREPARACION|PREPARACIÓN|NOTAS)\s*\**\s*:\s*(.*)$/i);
    if (m) {
      const key = m[1].toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      const value = m[2].trim();
      seccion = null;
      if (key === 'TITULO') receta.titulo = value;
      else if (key === 'PORCIONES') receta.porciones = value;
      else if (key === 'TIEMPO') receta.tiempo = value;
      else if (key === 'FUENTE') receta.fuente = value.replace(/[<>()]/g, '');
      else if (key === 'NOTAS') receta.notas = value;
      else if (key === 'INGREDIENTES') seccion = 'ingredientes';
      else seccion = 'pasos';
      continue;
    }
    const item = line.replace(/^([-*•]|\d+[.)])\s*/, '');
    if (seccion === 'ingredientes') receta.ingredientes.push(item);
    else if (seccion === 'pasos') receta.pasos.push(item);
  }
  if (!receta.titulo) receta.titulo = plato;
  if (!/^https?:\/\//.test(receta.fuente)) receta.fuente = fuenteRespaldo;
  return receta;
}

async function buscarReceta(claude: Anthropic, plato: string) {
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: RECETA_PROMPT(plato) }];
  let texto = '';
  let fuenteRespaldo = '';

  // La búsqueda web corre en los servidores de Anthropic; si el turno se pausa, se continúa.
  for (let intento = 0; intento < 4; intento++) {
    const res = await claude.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: [FALLBACK_BETA],
      fallbacks: 'default',
      output_config: { effort: 'medium' },
      tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: 3 }],
      messages,
    });

    for (const block of res.content) {
      if (block.type === 'web_search_tool_result' && Array.isArray(block.content) && !fuenteRespaldo) {
        const first = block.content.find((r) => r.type === 'web_search_result');
        if (first && first.type === 'web_search_result') fuenteRespaldo = first.url;
      }
    }

    if (res.stop_reason === 'pause_turn') {
      messages.push({ role: 'assistant', content: res.content });
      continue;
    }
    if (res.stop_reason === 'refusal') {
      return json({ error: 'rechazo', mensaje: 'Claude no pudo buscar esta receta.' }, 422);
    }
    texto = res.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('');
    break;
  }

  const receta = parseReceta(texto, plato, fuenteRespaldo);
  if (!receta.ingredientes.length && !receta.pasos.length) {
    return json({ error: 'sin_receta', mensaje: `No encontré una receta de «${plato}».` }, 404);
  }
  return json({ receta });
}

// ------------------------------------------------------------------ servidor

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'metodo', mensaje: 'Usa POST.' }, 405);

  // Solo personas con sesión iniciada (evita gastar la clave de Claude con peticiones anónimas).
  const authHeader = req.headers.get('Authorization') ?? '';
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? '',
    { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } },
  );
  const { data: auth, error: authError } = await supabase.auth.getUser(authHeader.replace(/^Bearer\s+/i, ''));
  if (authError || !auth.user) return json({ error: 'no_autorizado', mensaje: 'Inicia sesión para usar la Descarga.' }, 401);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'entrada', mensaje: 'Solicitud no válida.' }, 400);

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) {
    return json(
      { error: 'sin_clave', mensaje: 'Falta configurar ANTHROPIC_API_KEY en el servidor para usar la Descarga inteligente.' },
      503,
    );
  }
  const claude = new Anthropic({ apiKey });

  try {
    return parsed.data.accion === 'clasificar' ? await clasificar(claude, parsed.data) : await buscarReceta(claude, parsed.data.plato);
  } catch (e) {
    return errorDeClaude(e);
  }
});
