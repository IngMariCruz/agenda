# Documento técnico — Cómo la IA organiza la Descarga

| | |
| --- | --- |
| **Función** | Edge Function `descarga` ([supabase/functions/descarga/index.ts](../supabase/functions/descarga/index.ts)) |
| **Enrutado en el cliente** | [src/state/descargaRouter.ts](../src/state/descargaRouter.ts) · [src/components/DescargaView.tsx](../src/components/DescargaView.tsx) · [src/data/ai.ts](../src/data/ai.ts) |
| **Catálogo de ecosistemas** | [src/state/ecosystems.ts](../src/state/ecosystems.ts) |
| **Versión del documento** | 1.0 — 1 de diciembre de 2026 |

---

## 1. Objetivo

Explicar paso a paso cómo se transforma lo que la persona escribe o dicta en la Descarga en elementos ordenados dentro de sus ecosistemas: qué se le envía a la IA, con qué modelo y parámetros, qué reglas sigue, qué devuelve, cómo la app decide dónde escribir cada cosa y qué límites y riesgos tiene el proceso.

La idea central es una **división de responsabilidades**:

- **La IA interpreta.** Separa el texto en ideas, entiende de qué trata cada una, resuelve fechas relativas y redacta un título claro. No escribe en la base de datos.
- **La app decide y escribe.** Con reglas fijas (deterministas) toma cada idea clasificada y la ubica en un bloc, separador y página concretos.

Así el resultado es predecible en la parte que más importa (dónde queda cada cosa) y la IA se usa solo donde aporta: entender lenguaje natural desordenado.

---

## 2. Visión general del flujo

```plantuml
@startuml IA_Flujo
title Del texto libre a los ecosistemas
start
:La persona escribe o dicta en «Vaciar mente»;
:La app arma el contexto:\necosistemas existentes + propósito + separadores\n+ zona horaria;
:POST a la función «descarga» (accion = clasificar);
:La función verifica sesión y valida la entrada;
:Claude (claude-opus-5-5, esfuerzo medium)\nclasifica con salida estructurada;
:La función devuelve items[] + resumen;
:El enrutador ubica cada elemento\n(reglas deterministas);
:Se registran descarga_items\ny el texto en Descarga › Diario;
fork
  :Mostrar «Así quedó organizado»\ny la lista Por agendar;
fork again
  :Por cada receta: accion = receta\n(búsqueda web) y escribir la receta;
end fork
stop
@enduml
```

Hay **dos llamadas distintas a la IA**:

| Acción | Para qué | Herramientas | Salida |
| --- | --- | --- | --- |
| `clasificar` | Separar y clasificar toda la descarga | Ninguna | JSON restringido a un esquema |
| `receta` | Buscar una receta concreta en internet | Búsqueda web (servidor de Anthropic) | Texto con formato fijo que la función interpreta |

---

## 3. Modelo y parámetros

### 3.1 Clasificación

| Parámetro | Valor | Por qué |
| --- | --- | --- |
| Modelo | `claude-opus-5-5` (Claude Opus 5.5) | Modelo predeterminado y más capaz de la línea Opus; entiende bien español coloquial, fechas relativas y matices («le debo» vs. «me debe»). |
| Endpoint | `client.beta.messages.parse` (Anthropic SDK 1.15.0) | Valida la respuesta contra el esquema zod y la devuelve ya tipada en `parsed_output`. |
| Salida estructurada | `output_config.format = betaZodOutputFormat(Clasificacion)` | La respuesta siempre cumple el esquema (§5); no hay que interpretar texto. |
| Esfuerzo (`effort`) | `medium` | Equilibrio entre calidad y costo/latencia. En Opus 5.5 el razonamiento (*thinking* adaptativo) siempre está activo; el esfuerzo regula cuánto razona. `low` sería más barato; `high` solo si la medición muestra errores. |
| Razonamiento visible | Omitido (valor por defecto) | No se muestra a la persona ni se guarda. |
| `max_tokens` | 16 000 | Margen para descargas largas; si se alcanza, la respuesta se considera incompleta. |
| Respaldo por seguridad | `fallbacks: "default"` con la beta `server-side-fallback-2026-07-01` | Si el modelo declina por sus filtros de seguridad, la API reintenta en la misma llamada con un modelo de respaldo. |
| Caché de prompt | `cache_control: ephemeral` en el prompt de sistema | El prompt de sistema es idéntico en todas las llamadas y puede reutilizarse de la caché (si supera el tamaño mínimo que exige la API). |
| Temperatura | No se envía | En los modelos actuales no se configura; la consistencia viene del esquema y de las reglas. |

### 3.2 Búsqueda de recetas

| Parámetro | Valor |
| --- | --- |
| Modelo | `claude-opus-5-5`, esfuerzo `medium`, `max_tokens` 16 000, `fallbacks: "default"` |
| Herramienta | `web_search_20260209` (búsqueda web de Anthropic, se ejecuta en sus servidores) con `max_uses: 3` |
| Continuación | Si la API devuelve `pause_turn`, la función reenvía la conversación; máximo 4 intentos |
| Salida | Texto con formato fijo (`TITULO:`, `PORCIONES:`, `TIEMPO:`, `FUENTE:`, `INGREDIENTES:`, `PREPARACION:`, `NOTAS:`) que la función convierte en JSON. Si `FUENTE` no trae un enlace válido, se usa la URL del primer resultado de búsqueda. |

> Nota: no se usa salida estructurada en la búsqueda de recetas porque las respuestas con búsqueda web traen citas, y la salida estructurada no es compatible con citas. Por eso se pide un formato de texto y se interpreta línea por línea.

---

## 4. Lo que recibe la IA

### 4.1 Prompt de sistema (fijo)

El prompt de sistema vive en la función (constante `SYSTEM`). Resumen de sus reglas:

**Rol.** «Eres el organizador de la Descarga… la persona escribe o dicta, sin orden, todo lo que tiene pendiente, le preocupa o se le ocurre. Tu trabajo es separar ese texto en elementos independientes y decidir en qué ecosistema va cada uno».

**Cómo separar.**
1. Un elemento por cada acción, compromiso, dato o idea distinta; no mezclar ni partir una misma idea.
2. No inventar nada que la persona no haya dicho; si algo es ambiguo, elegir el ecosistema más probable.
3. `fragmento` es el pedazo del texto original del que sale el elemento.

**Cómo escribir cada elemento.**
4. `titulo`: corto, claro, en español, como la persona lo anotaría; conserva montos, nombres y fechas. Ejemplo: «le debo 20.000 a mi mamá» → «Pagarle $20.000 a mamá».
5. `detalle`: contexto útil o vacío.
6. `separador`: uno de los separadores del ecosistema; uno nuevo solo si ninguno encaja.
7. `monto`: número sin símbolos cuando hay dinero; `persona`: con quién tiene que ver.

**Fechas y agenda.**
8. Resolver fechas relativas («mañana», «el viernes») con la fecha actual que trae el mensaje; `fecha` AAAA-MM-DD y `hora` HH:MM (24 h); `null` si no se dicen. **Nunca inventar una fecha u hora.**
9. Reuniones, citas, llamadas o visitas sin fecha y hora → `requiere_agenda = true`, `tipo = "por_agendar"`, en el ecosistema del tema, con un título que diga que falta agendarla.
10. Con fecha y hora → ecosistema `planeador`, separador «Agenda», `tipo = "cita"`.

**Casos especiales.**
11. Deudas: `deuda_por_pagar` (la persona debe) o `deuda_por_cobrar` (le deben); van a Finanzas › Deudas.
12. Recetas o antojos de cocina → `recetas`, `tipo = "receta"`, `receta` = nombre del plato a buscar, `separador` = la categoría (Postres, Almuerzos…).
13. Desahogos, preocupaciones, gratitud → `descarga` › «Mis notas», o `bienestar` › «Ánimo» si son sobre su estado de ánimo.
14. El ecosistema `inicio` nunca recibe elementos.

**Resumen.** Una o dos frases cálidas en segunda persona (tú) que cuenten cómo quedó organizado y qué falta por hacer.

### 4.2 Mensaje de la persona (variable)

La función arma un único mensaje con tres partes:

```text
Fecha y hora actual de la persona: lunes, 1 de diciembre de 2026, 14:30 (hoy es 2026-12-01, zona horaria America/Bogota).

Ecosistemas disponibles:
- planeador («Planeador»): Calendario y tiempo: citas, reuniones… 
  Separadores: Agenda, Enfoque de la semana, Intención del mes, Por agendar
- finanzas («Finanzas»): Dinero: presupuesto y distribución del mes («Presupuesto»)…
  Separadores: Presupuesto, Movimientos, Deudas, Ahorro, Inversiones, Junta mensual, Pagos
- … (los demás ecosistemas que existan en la cuenta)

Texto de la descarga:
<descarga>
Le debo 20.000 a mi mamá. Quiero hacer un cheesecake de limón…
</descarga>
```

- **Fecha y zona horaria.** La zona la envía el navegador (`Intl.DateTimeFormat().resolvedOptions().timeZone`); la función calcula la fecha y la hora locales. Si la zona no es válida, usa UTC.
- **Ecosistemas.** Solo los que existen en la cuenta (si la persona borró un bloc, ese ecosistema no se ofrece). El **propósito** de cada uno sale del catálogo [ecosystems.ts](../src/state/ecosystems.ts) e indica qué tipo de cosas van en cada separador. Los **separadores** son los del catálogo más los que la persona haya creado (máximo 40 por ecosistema).
- **Texto.** Va entre etiquetas `<descarga>` para separarlo claramente de las instrucciones.

### 4.3 Propósito de cada ecosistema (lo que decide la clasificación)

| Clave | Qué recibe | Separadores |
| --- | --- | --- |
| `planeador` | Citas, reuniones y tareas con fecha u hora (quedan como eventos del calendario); foco de la semana; intención y actividades del mes; reuniones sin fecha | Agenda (notas por día) · Enfoque de la semana · Intención del mes · Por agendar |
| `habitos` | Hábitos por crear, mantener o dejar; retos de 30 días; metas de hábitos | Reto de 30 días · Registro semanal · Metas |
| `hogar` | Tareas y reparaciones y quién las hace; limpieza; compras, mercado e inventario; acuerdos de convivencia | Reparto de la carga · Limpieza · Inventario · Contrato familiar |
| `finanzas` | Presupuesto; pagos, gastos e ingresos; deudas; ahorro; inversiones; junta mensual, precios y negocio | Presupuesto · Movimientos · Deudas · Ahorro · Inversiones · Junta mensual |
| `rueda` | Evaluación de áreas de la vida; reflexión del mes; metas de largo plazo | Evaluaciones · Reflexión mensual · Metas |
| `bienestar` | Ánimo y emociones; sueño; ejercicio; medidas y peso; citas médicas sin fecha, medicamentos, agua | Ánimo · Sueño · Fitness · Medidas y peso · Salud |
| `recetas` | Comidas y recetas por preparar o probar; menú de la semana | Desayunos · Almuerzos · Cenas · Postres · Bebidas · Snacks · Menú semanal |
| `ciclo` | Registro de la regla; ánimo, flujo y síntomas; fases y predicciones | Registro · Ánimo y síntomas · Fases y predicciones |
| `descarga` | Pensamientos, preocupaciones, gratitud y desahogos que no son una acción | Mis notas · Diario |
| `familia` | Información médica de la familia; rutinas; hitos; red de apoyo | Información médica · Rutinas · Hitos · Red de apoyo |
| `academico` | Investigaciones; clases, tareas y exámenes; diario docente | Investigaciones · Clases y tareas · Diario docente |
| `eventos` | Eventos por organizar o asistir; listas por categoría; invitados | Mis eventos · Checklists · Invitados |

`inicio` no recibe elementos.

---

## 5. Lo que devuelve la IA

### 5.1 Esquema de salida

```ts
Clasificacion = {
  items: Item[],
  resumen: string,
}

Item = {
  ecosistema: 'planeador' | 'habitos' | 'hogar' | 'finanzas' | 'rueda' | 'bienestar'
            | 'recetas' | 'ciclo' | 'descarga' | 'familia' | 'academico' | 'eventos',
  tipo: 'tarea' | 'por_agendar' | 'cita' | 'deuda_por_pagar' | 'deuda_por_cobrar' | 'pago'
      | 'gasto' | 'ingreso' | 'ahorro' | 'compra' | 'receta' | 'habito' | 'meta' | 'evento'
      | 'recordatorio' | 'idea' | 'nota' | 'sintoma' | 'emocion',
  titulo: string,           // como la persona lo anotaría
  detalle: string,          // contexto o ""
  separador: string,        // uno de los ofrecidos (o uno nuevo si ninguno encaja)
  fecha: string | null,     // AAAA-MM-DD
  hora: string | null,      // HH:MM, 24 h
  requiere_agenda: boolean, // true = falta fecha/hora
  monto: number | null,
  persona: string | null,
  receta: string | null,    // plato a buscar (solo tipo "receta")
  fragmento: string,        // texto original del que sale
}
```

El esquema está en la función (constantes `Item` y `Clasificacion`) y su copia de tipos en el cliente ([src/data/ai.ts](../src/data/ai.ts)). Los valores de `ecosistema` y `tipo` son **listas cerradas**: el modelo no puede inventar un ecosistema.

### 5.2 Ejemplo real de clasificación

Entrada: *«Le debo 20.000 a mi mamá. Quiero hacer un cheesecake de limón. Tengo que reunirme para definir precios de diciembre. El viernes a las 3 tengo cita con el odontólogo y estoy un poco estresada con todo.»*

| # | ecosistema | tipo | titulo | separador | fecha / hora | requiere_agenda | otros |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | finanzas | deuda_por_pagar | Pagarle $20.000 a mamá | Deudas | — | false | monto 20000, persona «mamá» |
| 2 | recetas | receta | Hacer cheesecake de limón | Postres | — | false | receta «cheesecake de limón» |
| 3 | finanzas | por_agendar | Agendar reunión para definir precios de diciembre | Junta mensual | — | **true** | — |
| 4 | planeador | cita | Cita con el odontólogo | Agenda | 2026-12-04 / 15:00 | false | — |
| 5 | bienestar | emocion | Me siento un poco estresada con todo | Ánimo | — | false | — |

> Esta tabla ilustra la forma de la respuesta. El contenido exacto puede variar entre ejecuciones: es la interpretación del modelo.

---

## 6. Cómo la app ubica cada elemento (reglas deterministas)

El enrutador procesa los elementos **en orden, uno por uno** (varios pueden caer en la misma página). Para cada elemento:

```plantuml
@startuml IA_Reglas_Enrutado
title Reglas del enrutador para un elemento
start
if (¿ecosistema = inicio?) then (sí)
  :Tratarlo como «descarga»;
endif
if (¿Existe el bloc de ese ecosistema?) then (no)
  :Usar el bloc Descarga;
endif
if (¿planeador con fecha y sin requiere_agenda?) then (sí)
  :Evento en el calendario del Planeador\n(viernes 4 de diciembre, 15:00 a 16:00);
  stop
elseif (¿tipo = receta con plato?) then (sí)
  :Separador sugerido (o el primero del ecosistema);
  :Página nueva con el nombre del plato\n«Buscando una receta de…»;
  :Buscar la receta en paralelo y escribirla al llegar;
  stop
else
  :Separador = «Por agendar» si es planeador y requiere agenda;\nsi no, el separador sugerido (o el primero del ecosistema);
  :Página con el mismo nombre del separador;
  :Agregar línea al bloque de lista\n(casilla si es tarea, deuda, pago, compra, cita…);
  if (¿requiere_agenda?) then (sí)
    :Marcar «Por agendar»\nestado = por_agendar;
  elseif (¿tiene fecha y no es planeador?) then (sí)
    :Crear también el evento\nen el calendario del Planeador;
  endif
  stop
endif
@enduml
```

**Detalles.**

| Regla | Comportamiento |
| --- | --- |
| Separador y página | Se buscan por nombre sin distinguir mayúsculas; si no existen, se crean (`ensureSection`, `ensurePage`). |
| Línea de lista | `<div data-item="id">☐ <b>Título</b> · fecha si la hay · Descarga 1 dic</div>`, más una línea de detalle si existe. |
| Con casilla | `tarea`, `por_agendar`, `cita`, `deuda_por_pagar`, `deuda_por_cobrar`, `pago`, `compra`, `recordatorio`, `evento`, `habito`. Los demás tipos usan viñeta (•). |
| Calendario | Lo que tiene fecha se crea como evento (tabla `events`) con el título, el detalle como notas y el ecosistema de origen (define el color). Con hora dura una hora; sin hora queda «todo el día». Se ve en las vistas Día, Semana y Mes del Planeador. |
| Fechas y horas inválidas | Se ignoran (solo se aceptan AAAA-MM-DD y HH:MM). |
| Recetas | La página se crea de inmediato; la receta se busca en paralelo. Al llegar se escribe título, porciones, tiempo, ingredientes con casillas, pasos numerados, notas y fuente. Si falla, la página explica el motivo. |
| Registro | Cada elemento ubicado se guarda en `descarga_items` (estado `ubicado` o `por_agendar`, página si la hay, fecha, fragmento original). El evento guarda el id del elemento en `descarga_item_id`. |
| Diario | El texto completo y la lista «Así quedó organizado» se guardan como una página nueva en Descarga › Diario. |
| Agendar después | Al elegir fecha y hora en «Por agendar»: se crea el evento en el calendario (sin «Agendar» al inicio del título), la línea original se marca hecha y cambia a «Agendado: jue, 3 dic, 10:30», y el estado pasa a `agendado`. |
| Seguridad del contenido | Todo texto que viene de la IA o de internet se escapa antes de insertarlo como HTML; solo se aceptan enlaces `http(s)`. |

---

## 7. Restricciones y límites

| Límite | Valor | Dónde se aplica |
| --- | --- | --- |
| Sesión obligatoria | JWT válido de Supabase | Pasarela de funciones + `getUser` en la función |
| Tamaño del texto | 1 a 8000 caracteres | zod en la función y `maxLength` en la pantalla |
| Ecosistemas por petición | Máximo 20 | zod |
| Separadores por ecosistema | Máximo 40 (60 caracteres cada uno) | zod y la pantalla |
| Propósito de un ecosistema | Máximo 500 caracteres | zod |
| Nombre del plato | 1 a 200 caracteres | zod |
| Búsquedas web por receta | Máximo 3 | `max_uses` |
| Continuaciones de la búsqueda | Máximo 4 llamadas | Bucle de `pause_turn` |
| Respuesta | Máximo 16 000 tokens | `max_tokens` |
| Ecosistemas y tipos | Listas cerradas | Esquema de salida |
| Clave de Anthropic | Solo en la función | Secreto de Supabase |

**Errores y mensajes.**

| Caso | Código | Mensaje en la app |
| --- | --- | --- |
| Sin sesión | 401 | «Inicia sesión para usar la Descarga.» |
| Entrada inválida | 400 | «Solicitud no válida.» |
| Falta la clave | 503 | «Falta configurar ANTHROPIC_API_KEY…» |
| Clave inválida | 500 | «La clave de Anthropic (ANTHROPIC_API_KEY) no es válida.» |
| Demasiadas solicitudes | 429 | «Claude está recibiendo demasiadas solicitudes…» |
| Modelo declina (todo el respaldo) | 422 | «Claude no pudo procesar este texto.» |
| Salida incompleta | 422 | «La descarga es demasiado larga; divídela en partes.» |
| Sin receta | 404 | «No encontré una receta de «…».» |
| Otro error de la API | 502 | «Claude no respondió. Intenta de nuevo.» |

---

## 8. Privacidad y costos

**Datos que salen hacia Anthropic.** Texto de la descarga, nombres y propósitos de los ecosistemas, nombres de los separadores, fecha y zona horaria; en las recetas, el nombre del plato. No se envían el correo, el nombre de la persona ni el resto de sus notas. Las búsquedas web las ejecuta Anthropic en sus servidores.

**Quién paga.** Todas las llamadas se cobran a la cuenta de Anthropic dueña de la clave, sin importar qué persona usa la app.

**Costo de referencia.** Claude Opus 5.5 cuesta USD 4 por millón de tokens de entrada y USD 20 por millón de salida (lectura de caché USD 0,20), según la tabla de precios de Anthropic consultada en noviembre de 2026. Una descarga típica (unos miles de tokens de entrada y menos de dos mil de salida, más el razonamiento) cuesta del orden de centavos de dólar. Las recetas cuestan más porque incluyen búsquedas web y el contenido de las páginas consultadas. Los precios pueden cambiar: conviene revisar la página de precios y fijar un **límite de gasto** en la consola de Anthropic.

---

## 9. Riesgos y cómo se mitigan

| Riesgo | Mitigación actual | Mejora posible |
| --- | --- | --- |
| Clasificación equivocada (ecosistema o separador poco acertado) | Propósitos detallados por ecosistema; la persona puede mover la línea o la página | Conjunto de evaluación con descargas reales y medición por versión del prompt |
| Fecha mal resuelta | Fecha y zona horaria explícitas; regla «nunca inventes una fecha»; validación de formato | Mostrar la fecha interpretada para confirmarla |
| Instrucciones escondidas en una página web de recetas | La salida se interpreta como texto con formato fijo y se escapa; solo afecta la página de esa receta | Lista de dominios permitidos en la búsqueda |
| Texto de la descarga con instrucciones para la IA | El texto va entre `<descarga>` y la salida está restringida al esquema | — |
| Gasto por registro abierto | Topes de tamaño; límite de gasto en la consola | Límite diario de descargas por persona en la función |
| Rechazo del modelo por seguridad | `fallbacks: "default"` | — |
| Cambios del modelo con el tiempo | Modelo fijado por nombre | Revisar al cambiar de modelo con el conjunto de evaluación |

---

## 10. Cómo cambiar el comportamiento

| Quiero… | Dónde |
| --- | --- |
| Que un tipo de idea vaya a otro ecosistema o separador | Propósito y separadores en [src/state/ecosystems.ts](../src/state/ecosystems.ts) (no requiere desplegar la función) |
| Cambiar una regla general (fechas, títulos, deudas, recetas) | Constante `SYSTEM` en la función, luego `npx supabase functions deploy descarga` |
| Agregar un campo o un tipo nuevo | Esquemas `Item`/`KINDS` en la función y tipos en [src/data/ai.ts](../src/data/ai.ts); uso en el enrutador |
| Cambiar dónde se escribe algo | [src/state/descargaRouter.ts](../src/state/descargaRouter.ts) |
| Ajustar costo o calidad | `effort` (`low` · `medium` · `high`) en la función |
| Cambiar la clave | `npx supabase secrets set ANTHROPIC_API_KEY=...` y revocar la anterior |
