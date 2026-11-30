# Agenda

Cuaderno digital por ecosistemas, hecho con **React Native Web** (Expo) y **Supabase**, con la
identidad visual de **THEMIS**: fondo lavanda, violeta `#6331A7` como acento, verde azulado,
magenta y naranja por módulo, títulos en Playfair Display, texto en Plus Jakarta Sans y números
en DM Mono, encabezados con degradado e ilustraciones tipo sticker.
Funciona primero en el navegador y comparte el mismo código con iOS y Android.

## Cómo se organiza

```
Bloc de notas            (cuaderno: Trabajo, Universidad, Personal…)
└── Separador / sección  (pestañas de colores dentro del bloc)
    └── Página           (con subpáginas de hasta 2 niveles)
        ├── Cuadros de texto que se colocan en cualquier parte de la página
        ├── Imágenes
        └── Tinta (bolígrafo y resaltador)
```

Cada cuenta nueva empieza con 13 blocs de notas, uno por **ecosistema** de la persona:
Inicio, Planeador, Hábitos, Hogar, Finanzas, Rueda, Bienestar, Recetas, Ciclo, Descarga,
Familia, Académico y Eventos (ver [src/state/ecosystems.ts](src/state/ecosystems.ts)).
«Inicio» trae una página de bienvenida; los demás empiezan sin separadores. Con clic
derecho sobre un bloc se cambia su nombre, icono o color.

## Descarga inteligente

En el bloc **Descarga** la persona escribe o dicta, sin orden, todo lo que tiene en la cabeza
y pulsa **Ordenar mi descarga**. Claude (`claude-opus-5-5`, a través de la función
[supabase/functions/descarga](supabase/functions/descarga/index.ts)) separa cada idea y la
app la lleva a su ecosistema:

| Lo que dices | Dónde queda |
| --- | --- |
| «Le debo 20.000 a mi mamá» | Finanzas › Deudas, como tarea con casilla |
| «Quiero hacer un cheesecake de limón» | Recetas › Postres: una página con la receta que Claude busca en internet |
| «Tengo que reunirme para definir precios» | Finanzas, marcada **Por agendar**; en la Descarga le pones fecha y hora y pasa al Planeador |
| «El viernes a las 3 tengo odontólogo» | Planeador › Agenda, en la página de ese día |
| «Estoy estresada» | Bienestar › Emociones |

El texto completo queda en Descarga › Diario. El propósito y los separadores de cada
ecosistema están en [src/state/ecosystems.ts](src/state/ecosystems.ts); los separadores que
la persona cree también se le ofrecen a Claude.

Para usarla hace falta una clave de la API de Anthropic:

1. Copia `supabase/functions/.env.example` como `supabase/functions/.env` y pega tu clave
   (ese archivo no se sube a git).
2. Con Supabase local encendido, sirve las funciones: `npm run functions`.
3. En la nube: `npx supabase functions deploy descarga` y
   `npx supabase secrets set ANTHROPIC_API_KEY=...`.

Cada descarga hace una llamada a Claude; cada receta, otra con búsqueda web. Las solicitudes
llevan `fallbacks: "default"`: si el modelo declina por sus filtros de seguridad, la API la
reintenta con un modelo de respaldo.

## Qué puedes hacer

| Área | Funciones |
| --- | --- |
| Navegación | Panel de blocs y separadores, lista de páginas, pestañas de colores sobre la página, clic derecho (o pulsación larga) para cambiar nombre, color, mover, convertir en subpágina o eliminar. |
| Teclado | Haz clic en cualquier punto de la página para escribir. Negrita, cursiva, subrayado, tachado, color, resaltado, fuente, tamaño, viñetas, numeración, sangría, alineación, estilos (Título 1–3, Cita, Código), tablas, vínculos y etiquetas (tarea pendiente, importante, pregunta). |
| Voz | **Inicio › Dictar** (Chrome, Edge o Safari). Comandos: «nueva línea», «nuevo párrafo», «punto y aparte», «punto y seguido», «punto y coma», «dos puntos», «abrir/cerrar interrogación». Idioma configurable (es-CO, es-MX, es-ES, es-US, en-US). |
| Lápiz / tableta | **Dibujar**: bolígrafos y resaltadores con grosor según la presión del lápiz, borrador de trazos, deshacer/rehacer. Con «Lápiz dibuja siempre», el lápiz dibuja aunque estés en modo Escribir. Al detectar un lápiz, el dedo pasa a desplazar la página (rechazo de palma). |
| Insertar | Página, subpágina, cuadro de texto, tabla, imagen (botón, pegar o arrastrar), vínculo, fecha y hora. |
| Vista | Panel de navegación, líneas de regla o cuadrícula, zoom. |
| Búsqueda | Ctrl+E busca en los títulos y el texto de todas las páginas. |
| Guardado | Automático, sin botón de guardar. |

Atajos: Ctrl+B/I/U, Ctrl+. (viñetas), Ctrl+/ (numeración), Tab / Mayús+Tab (sangría),
Alt+Mayús+D/T/F (fecha, hora, ambas), Ctrl+Z / Ctrl+Y fuera del texto (deshacer tinta).

## Ejecutar

```powershell
npm install
```

```powershell
npm run web
```

Abre http://localhost:8081. Sin configurar Supabase la app arranca en **modo local**:
las notas se guardan en el navegador (útil para probar). Con Supabase configurado pide
iniciar sesión y guarda todo en la nube.

## Supabase local con Docker

Con Docker Desktop encendido:

```powershell
npm run db:start
```

La primera vez descarga las imágenes y aplica `supabase/migrations/`. Después:

1. Crea `.env.local` con la URL `http://127.0.0.1:54321` y la `PUBLISHABLE_KEY` que muestra
   `npx supabase status` (son claves de demostración del CLI, no son secretas).
2. Reinicia `npm run web` y regístrate en la app (en local no se pide confirmar el correo).

Supabase Studio, para ver las tablas y las imágenes: http://127.0.0.1:54323.
Para apagar la base: `npm run db:stop` (los datos se conservan). Para borrarla y volver
a aplicar el esquema: `npm run db:reset`.

## Conectar un proyecto de Supabase en la nube

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En **SQL Editor**, ejecuta el archivo [supabase/migrations/20261130000000_init.sql](supabase/migrations/20261130000000_init.sql).
   Crea las tablas `notebooks`, `sections` y `pages`, la seguridad por filas (cada usuario
   solo ve lo suyo), la función de búsqueda `search_pages` y el bucket privado `page-assets`
   para las imágenes.
3. Copia `.env.example` como `.env.local` y pon la URL y la clave pública del proyecto.
4. Reinicia `npm run web`.
5. En **Authentication › Providers** deja activo *Email*. Si no quieres confirmar el correo
   al registrarte, desactiva *Confirm email*.

## Estructura del código

```
App.tsx                      Composición: barra de título, cinta, navegación y página
src/data/                    Modelo y almacenamiento (Supabase o local)
src/state/                   Sesión, blocs/separadores/páginas y estado del editor
src/editor/                  Formato de texto, dictado, tinta, imágenes (.web = navegador)
src/components/              Interfaz (cinta, panel, pestañas, lienzo de página…)
supabase/migrations/         Esquema de la base de datos
```

Los archivos `*.web.ts(x)` son la versión del navegador; el archivo del mismo nombre sin
`.web` es la versión para iOS y Android. En el móvil los cuadros de texto son de texto
plano, el dictado usa el micrófono del teclado y la tinta se dibuja con el dedo o el lápiz.

## Comprobaciones

```powershell
npx tsc --noEmit
```

```powershell
npm run lint
```
