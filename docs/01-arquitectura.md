# Documento de arquitectura — Agenda

| | |
| --- | --- |
| **Sistema** | Agenda: cuaderno digital por ecosistemas con Descarga inteligente |
| **Repositorio** | [IngMariCruz/agenda](https://github.com/IngMariCruz/agenda) |
| **Producción** | https://agenda-vuba.vercel.app (web) · proyecto Supabase «Thermis» |
| **Versión del documento** | 1.0 — 1 de diciembre de 2026 |
| **Estado del sistema** | Desplegado para uso de prueba (2 personas, 1 semana) |

---

## 1. Introducción

### 1.1 Propósito

Este documento describe la arquitectura de Agenda: qué partes la componen, cómo se comunican, dónde se ejecutan y por qué se tomaron las decisiones principales. Sirve para que una persona desarrolladora pueda mantener, desplegar o ampliar el sistema sin tener que reconstruir el contexto desde el código.

Los diagramas siguen el **modelo C4** (contexto, contenedores, componentes, dinámico y despliegue) y el documento se organiza con las **vistas 4+1 de Kruchten** (lógica, de procesos, de desarrollo, física y el escenario de uso de la Descarga). Todos los diagramas están escritos en **PlantUML**; se pueden ver con la extensión de PlantUML de VS Code, en https://www.plantuml.com/plantuml o con cualquier herramienta compatible. Los diagramas C4 usan la biblioteca estándar de PlantUML (`!include <C4/...>`).

### 1.2 Alcance

Agenda es una aplicación **web-first y multiplataforma** (React Native Web con Expo) para organizar la vida personal en **13 ecosistemas** (Inicio, Planeador, Hábitos, Hogar, Finanzas, Rueda, Bienestar, Recetas, Ciclo, Descarga, Familia, Académico y Eventos). Cada ecosistema es un **bloc de notas** con **separadores** y **páginas** donde se escribe con el teclado, se dicta por voz o se dibuja con el lápiz o el dedo.

La función central es la **Descarga**: la persona escribe o dicta sin orden todo lo que tiene en la cabeza y un modelo de IA (Claude, de Anthropic) separa cada idea y la app la ubica en el ecosistema correspondiente (deudas a Finanzas, recetas a Recetas con la receta buscada en internet, citas al Planeador, pendientes «por agendar», etc.).

Fuera de alcance de esta versión: compartir blocs entre cuentas, sincronización en tiempo real entre dispositivos abiertos a la vez, aplicación nativa publicada en tiendas y rastreadores numéricos (agua, presupuesto con gráficas) del diseño THEMIS.

### 1.3 Audiencia

Personas desarrolladoras que mantienen el proyecto, quien administra el despliegue (Vercel, Supabase, clave de Anthropic) y quien evalúa el diseño.

### 1.4 Resumen de la solución

- **Cliente**: una SPA construida con Expo SDK 58 / React Native 0.88 que en la web se renderiza con React Native Web. Toda la lógica de interfaz, el editor de páginas y el **enrutado** de la Descarga viven en el cliente.
- **Backend como servicio**: Supabase (PostgreSQL 17 con seguridad por filas, Auth, API REST automática, Storage) y una **Edge Function** en Deno llamada `descarga`, que es la única pieza que conoce la clave de Anthropic.
- **IA**: la función llama a la API de Claude (`claude-opus-5-5`) con **salida estructurada** para clasificar la descarga y con **búsqueda web** para encontrar recetas.
- **Despliegue**: la web estática se publica en **Vercel** desde la rama `main` de GitHub; la base de datos, la autenticación y la función corren en **Supabase Cloud**.

### 1.5 Metas y restricciones de arquitectura

| Meta / restricción | Cómo se atiende |
| --- | --- |
| Web primero, el mismo código para iOS y Android | React Native + React Native Web; archivos `*.web.tsx` para lo que solo existe en el navegador (contentEditable, Web Speech API, `<canvas>`/SVG con eventos de puntero) |
| Cada persona solo ve sus datos | Row Level Security (RLS) en todas las tablas y en Storage, por `auth.uid()` |
| La clave de IA nunca llega al navegador | La IA solo se invoca desde la Edge Function; la clave es un secreto de Supabase |
| Costo mínimo para un piloto | Planes gratuitos de Vercel y Supabase; IA pagada por uso |
| Sin botón de guardar | Guardado automático con cola y agrupación (700 ms) |
| Funcionar sin backend para pruebas | Modo local: el mismo contrato `Repo` implementado sobre AsyncStorage/localStorage |

---

## 2. Definiciones y siglas

| Término | Definición |
| --- | --- |
| **Ecosistema** | Área de la vida de la persona (Finanzas, Hogar…). Cada uno es un bloc de notas con una clave estable (`notebooks.ecosystem`: `finanzas`, `recetas`…) que no cambia aunque se renombre el bloc. |
| **Bloc de notas** | Contenedor de primer nivel (tabla `notebooks`). Tiene nombre, icono, color y, si es un ecosistema, su clave. |
| **Separador** | Sección dentro de un bloc (tabla `sections`); se muestra como pestaña tipo píldora. |
| **Página** | Hoja dentro de un separador (tabla `pages`); admite subpáginas (`level` 0–2). |
| **Contenido de página** | JSON (`pages.content`) con el tipo de papel, los **bloques** (texto HTML o imagen, posicionados en coordenadas libres) y los **trazos** de tinta. |
| **Bloque de lista** | Bloque de texto con `role: 'lista'` donde la Descarga agrega líneas; cada línea lleva `data-item` con el id del elemento que la originó. |
| **Descarga** | Ecosistema y pantalla («Vaciar mente») donde la persona escribe o dicta libremente para que la IA ordene su contenido. |
| **Elemento de descarga** | Cada idea que la IA separa del texto. Se registra en la tabla `descarga_items` con su estado. |
| **Por agendar** | Estado de un elemento que necesita fecha y hora (por ejemplo, una reunión sin día). Al agendarlo pasa al Planeador. |
| **Enrutador** | Módulo del cliente (`src/state/descargaRouter.ts`) que convierte la clasificación de la IA en separadores, páginas y líneas concretas. |
| **Diario** | Separador del ecosistema Descarga donde se guarda el texto original de cada descarga y cómo quedó organizado. |
| **RLS** | *Row Level Security*: reglas de PostgreSQL que filtran cada fila según el usuario autenticado. |
| **Edge Function** | Función serverless de Supabase que corre en Deno, cerca de la base de datos. |
| **Publishable key** | Clave pública de Supabase (`sb_publishable_…`) que viaja en la app web; no da acceso a datos sin una sesión válida y RLS. |
| **SPA** | *Single Page Application*: la web se sirve como un `index.html` y un paquete de JavaScript. |
| **Salida estructurada** | Modo de la API de Claude en el que la respuesta se restringe a un esquema JSON (`output_config.format`). |
| **Esfuerzo (effort)** | Parámetro de la API de Claude que regula cuánto razona el modelo y cuántos tokens gasta (`low`…`max`). |
| **C4** | Modelo de diagramas de arquitectura en cuatro niveles: contexto, contenedores, componentes y código. |
| **4+1** | Vistas de Kruchten: lógica, de procesos, de desarrollo, física y escenarios. |

---

## 3. Stack tecnológico

| Capa | Tecnología | Versión | Uso |
| --- | --- | --- | --- |
| Framework de app | Expo SDK | 58.1.0 | Proyecto, empaquetado (Metro), exportación web |
| UI | React / React Native | 19.3.0 / 0.88.1 | Componentes de interfaz |
| Web | React Native Web + React DOM | 0.21.4 / 19.3.0 | Renderizado en el navegador |
| Lenguaje | TypeScript | 6.0.3 | Tipado estricto (`strict: true`) |
| Estilo visual | Identidad THEMIS | — | Paleta «Wealth» (`#F3E6F3`, `#6331A7`, `#157C8A`, `#C14687`, `#ED8152`); fuentes Playfair Display, Plus Jakarta Sans y DM Mono (Google Fonts) |
| Degradados | expo-linear-gradient | 58.0.4 | Encabezados y botones destacados |
| Iconos | @expo/vector-icons (Material Community Icons) | 15.1.1 | Iconografía |
| Tinta | perfect-freehand + SVG | 1.2.3 | Trazos con grosor según presión |
| SVG nativo | react-native-svg | 15.16.0 | Tinta en iOS/Android |
| Almacenamiento local | @react-native-async-storage/async-storage | 2.2.0 | Modo local, preferencias, borradores |
| Cliente de backend | @supabase/supabase-js | 2.120.0 | Auth, consultas REST, Storage, invocar funciones |
| Base de datos | PostgreSQL (Supabase) | 17 | Tablas, RLS, función de búsqueda `search_pages` |
| Autenticación | Supabase Auth (GoTrue) | — | Registro con correo y contraseña, sesión JWT |
| Archivos | Supabase Storage | — | Bucket privado `page-assets` (imágenes) |
| Función de servidor | Supabase Edge Functions (Deno) | edge-runtime 1.79.5 (Deno 2.1) | Función `descarga` |
| IA | Anthropic SDK para TypeScript | 1.15.0 | Llamadas a Claude desde la función |
| Modelo de IA | Claude Opus 5.5 (`claude-opus-5-5`) | — | Clasificación de la Descarga y búsqueda de recetas |
| Validación | zod | 4.6.7 | Entrada de la función y esquema de salida de la IA |
| Dictado | Web Speech API del navegador | — | Reconocimiento de voz (Chrome, Edge, Safari) |
| Herramientas | Supabase CLI · ESLint (eslint-config-expo) · Docker Desktop | 3.4.0 · 9.39 | Base local, migraciones, despliegue de la función, lint |
| Hosting web | Vercel | — | Sitio estático con HTTPS, despliegue desde GitHub |
| Control de versiones | Git + GitHub | — | Ramas, pull requests y despliegue continuo |

---

## 4. Modelo C4

### 4.1 Nivel 1 — Contexto del sistema

```plantuml
@startuml C4_Contexto
!include <C4/C4_Context>
LAYOUT_WITH_LEGEND()
title Agenda — Diagrama de contexto (C4 nivel 1)

Person(persona, "Persona usuaria", "Organiza su vida en ecosistemas; escribe, dicta o dibuja y vacía su mente en la Descarga.")

System(agenda, "Agenda", "Cuaderno digital por ecosistemas con Descarga inteligente. App web y backend en Supabase.")

System_Ext(claude, "API de Claude (Anthropic)", "Modelo claude-opus-5-5: clasifica la descarga y busca recetas en internet.")
System_Ext(voz, "Reconocimiento de voz del navegador", "Web Speech API (Chrome, Edge, Safari).")
System_Ext(correo, "Correo electrónico", "Recibe el enlace de confirmación de la cuenta.")

Rel(persona, agenda, "Escribe, dicta, dibuja y ordena su descarga", "HTTPS")
Rel(persona, voz, "Habla", "Micrófono")
Rel(voz, agenda, "Entrega el texto dictado", "API del navegador")
Rel(agenda, claude, "Envía el texto de la descarga y recibe la clasificación y recetas", "HTTPS / JSON")
Rel(agenda, correo, "Envía la confirmación de registro", "SMTP de Supabase")
Rel(correo, persona, "Entrega el enlace de confirmación")
@enduml
```

### 4.2 Nivel 2 — Contenedores

```plantuml
@startuml C4_Contenedores
!include <C4/C4_Container>
LAYOUT_WITH_LEGEND()
title Agenda — Diagrama de contenedores (C4 nivel 2)

Person(persona, "Persona usuaria")

System_Boundary(agenda, "Agenda") {
  Container(web, "App web (SPA)", "Expo · React Native Web · TypeScript", "Interfaz THEMIS, editor de páginas (texto, voz, tinta), pantalla de Descarga y enrutado de lo que devuelve la IA.")
  Container(auth, "Supabase Auth", "GoTrue", "Registro, inicio de sesión y emisión de JWT.")
  Container(rest, "API de datos", "PostgREST", "CRUD de blocs, separadores, páginas, elementos de descarga y eventos del calendario.")
  ContainerDb(db, "Base de datos", "PostgreSQL 17", "notebooks, sections, pages, descarga_items, events; RLS por usuario; función search_pages.")
  Container(storage, "Storage", "Supabase Storage", "Bucket privado page-assets con las imágenes de las páginas.")
  Container(fn, "Función «descarga»", "Edge Function · Deno · Anthropic SDK", "Valida la sesión, arma el prompt, llama a Claude y devuelve JSON. Guarda la clave de Anthropic como secreto.")
}

System_Ext(claude, "API de Claude", "Anthropic")
System_Ext(voz, "Web Speech API", "Navegador")

Rel(persona, web, "Usa", "HTTPS (Vercel)")
Rel(web, voz, "Inicia y detiene el dictado")
Rel(web, auth, "Registra e inicia sesión", "HTTPS / JSON")
Rel(web, rest, "Lee y escribe datos con el JWT de la sesión", "HTTPS / JSON")
Rel(web, storage, "Sube imágenes y pide URL firmadas", "HTTPS")
Rel(web, fn, "accion: clasificar | receta", "HTTPS / JSON + JWT")
Rel(rest, db, "Consultas SQL con el rol del usuario", "SQL")
Rel(storage, db, "Metadatos y políticas de acceso", "SQL")
Rel(fn, auth, "Verifica el JWT (getUser)", "HTTPS")
Rel(fn, claude, "Messages API: salida estructurada y búsqueda web", "HTTPS / JSON")
@enduml
```

### 4.3 Nivel 3 — Componentes de la app web

```plantuml
@startuml C4_Componentes_Web
!include <C4/C4_Component>
LAYOUT_WITH_LEGEND()
title App web — Diagrama de componentes (C4 nivel 3)

Container_Boundary(web, "App web (SPA)") {
  Component(shell, "Shell de la app", "App.tsx", "Composición de pantallas, modo pantalla completa, tutorial y avisos.")
  Component(authState, "Estado de sesión", "state/Auth.tsx", "Sesión de Supabase, elige el Repo (nube o local), tutorial visto.")
  Component(workspace, "Espacio de trabajo", "state/Workspace.tsx", "Blocs, separadores, páginas, selección, caché de páginas, guardado automático y primitivas para editar páginas cerradas.")
  Component(editorState, "Estado del editor", "state/Editor.tsx", "Herramienta activa, colores, zoom, dictado y registro del lienzo activo.")
  Component(nav, "Navegación", "Sidebar, TopBar, SectionChips, PagesPanel, BottomNav", "Menú de ecosistemas (Descarga destacada), buscador, separadores y páginas.")
  Component(canvas, "Lienzo de página", "PageCanvas.web.tsx + editor/*", "Cuadros de texto enriquecido (contentEditable), imágenes y tinta con presión.")
  Component(toolbar, "Barra de la página", "Ribbon.tsx", "Texto · Insertar · Dibujar · Vista y botón de pantalla completa.")
  Component(descargaView, "Pantalla de Descarga", "DescargaView.tsx", "Vaciar mente, prompts, dictado, resultados y lista Por agendar.")
  Component(calendar, "Calendario del Planeador", "components/calendar/* · state/Planner.tsx", "Vistas Día, Semana y Mes; crear, editar y eliminar eventos.")
  Component(router, "Enrutador de la Descarga", "state/descargaRouter.ts", "Convierte la clasificación en separadores, páginas, líneas, recetas y eventos del calendario.")
  Component(ai, "Cliente de IA", "data/ai.ts", "Invoca la función «descarga» con el contexto de ecosistemas.")
  Component(repo, "Repositorio de datos", "data/supabaseRepo.ts · data/localRepo.ts", "Contrato Repo: CRUD, búsqueda, imágenes, elementos de descarga y eventos.")
  Component(ecos, "Catálogo de ecosistemas", "state/ecosystems.ts", "Clave, propósito, separadores, encabezado e ilustración de cada ecosistema.")
}

Container(fn, "Función «descarga»", "Edge Function")
Container(rest, "API de datos", "PostgREST")
Container(storage, "Storage", "Supabase")

Rel(shell, nav, "Renderiza")
Rel(shell, canvas, "Renderiza")
Rel(shell, descargaView, "Renderiza en la vista principal de Descarga")
Rel(shell, calendar, "Renderiza en la vista principal del Planeador")
Rel(calendar, repo, "listEvents · insertEvent · updateEvent · deleteEvent")
Rel(calendar, workspace, "Abre las notas del día y los separadores del Planeador")
Rel(nav, workspace, "Selecciona y crea blocs, separadores y páginas")
Rel(canvas, workspace, "Guarda contenido de la página")
Rel(toolbar, editorState, "Cambia herramienta y formato")
Rel(editorState, canvas, "Envía órdenes al lienzo registrado")
Rel(descargaView, ai, "Pide clasificación y recetas")
Rel(descargaView, router, "Ubica los elementos")
Rel(router, workspace, "ensureSection · ensurePage · editPageContent")
Rel(router, repo, "Registra descarga_items y crea eventos")
Rel(descargaView, ecos, "Propósitos y separadores para la IA")
Rel(workspace, repo, "Lee y escribe")
Rel(authState, repo, "Crea según el modo")
Rel(ai, fn, "functions.invoke('descarga')", "HTTPS")
Rel(repo, rest, "Consultas", "HTTPS")
Rel(repo, storage, "Imágenes", "HTTPS")
@enduml
```

### 4.4 Nivel 3 — Componentes de la función «descarga»

```plantuml
@startuml C4_Componentes_Funcion
!include <C4/C4_Component>
LAYOUT_WITH_LEGEND()
title Función «descarga» — Diagrama de componentes (C4 nivel 3)

Container(web, "App web", "SPA")
Container(auth, "Supabase Auth", "GoTrue")
System_Ext(claude, "API de Claude", "Anthropic")

Container_Boundary(fn, "Función «descarga» (Deno)") {
  Component(http, "Punto de entrada HTTP", "Deno.serve", "CORS, método POST, enrutado por «accion».")
  Component(guard, "Verificación de sesión", "supabase-js getUser", "Rechaza peticiones sin un usuario autenticado (401).")
  Component(validate, "Validación de entrada", "zod (Body)", "Límites de tamaño y forma: texto ≤ 8000, ≤ 20 ecosistemas, ≤ 40 separadores.")
  Component(classify, "Clasificador", "clasificar()", "Prompt de sistema + contexto; beta.messages.parse con esquema Clasificacion; esfuerzo medium.")
  Component(recipe, "Buscador de recetas", "buscarReceta()", "web_search_20260209 (máx. 3 usos); continúa pause_turn; interpreta el formato de texto.")
  Component(errors, "Traductor de errores", "errorDeClaude()", "Convierte errores del SDK en mensajes en español con código HTTP.")
  Component(secret, "Secreto", "ANTHROPIC_API_KEY", "Variable de entorno cifrada en Supabase.")
}

Rel(web, http, "POST {accion, ...}", "HTTPS + JWT")
Rel(http, guard, "Verifica")
Rel(guard, auth, "getUser(jwt)")
Rel(http, validate, "Valida el cuerpo")
Rel(http, classify, "accion = clasificar")
Rel(http, recipe, "accion = receta")
Rel(classify, claude, "Messages API (salida estructurada)")
Rel(recipe, claude, "Messages API (búsqueda web)")
Rel(classify, secret, "Usa")
Rel(recipe, secret, "Usa")
Rel(http, errors, "Ante fallos")
@enduml
```

### 4.5 Diagrama dinámico — Ordenar una descarga

```plantuml
@startuml C4_Dinamico_Descarga
!include <C4/C4_Dynamic>
LAYOUT_WITH_LEGEND()
title Ordenar una descarga — Diagrama dinámico (C4)

Person(persona, "Persona usuaria")
Container(web, "App web", "SPA")
Container(fn, "Función «descarga»", "Edge Function")
Container(auth, "Supabase Auth", "GoTrue")
System_Ext(claude, "API de Claude", "Anthropic")
Container(rest, "API de datos", "PostgREST")
ContainerDb(db, "Base de datos", "PostgreSQL")

Rel(persona, web, "Escribe o dicta y pulsa «Ordenar mi descarga»")
Rel(web, fn, "POST accion=clasificar (texto, zona horaria, ecosistemas)")
Rel(fn, auth, "Verifica el JWT")
Rel(fn, claude, "Clasifica con salida estructurada")
Rel(claude, fn, "items[] + resumen (JSON)")
Rel(fn, web, "200 {items, resumen}")
Rel(web, rest, "Crea separadores/páginas que falten y guarda las líneas")
Rel(rest, db, "INSERT/UPDATE con RLS")
Rel(web, rest, "Registra descarga_items y la página del Diario")
Rel(web, fn, "POST accion=receta (por cada receta, en paralelo)")
Rel(fn, claude, "Busca la receta en internet")
Rel(web, rest, "Escribe la receta en su página")
Rel(web, persona, "Muestra «Así quedó organizado» y la lista Por agendar")
@enduml
```

### 4.6 Diagrama de despliegue

```plantuml
@startuml C4_Despliegue
!include <C4/C4_Deployment>
LAYOUT_WITH_LEGEND()
title Agenda — Diagrama de despliegue (producción)

Deployment_Node(dispositivo, "Dispositivo de la persona", "Computador, tableta o celular") {
  Deployment_Node(navegador, "Navegador", "Chrome, Edge o Safari") {
    Container(web, "App web (SPA)", "JavaScript exportado con «expo export -p web»")
  }
}

Deployment_Node(vercel, "Vercel", "CDN global con HTTPS") {
  Container(estaticos, "Sitio estático", "index.html + _expo/static + assets", "Se publica en cada push a main de IngMariCruz/agenda.")
}

Deployment_Node(supabase, "Supabase Cloud", "Proyecto «Thermis» (bytltaeavnzejpllabfs)") {
  Container(auth, "Auth", "GoTrue")
  Container(rest, "PostgREST", "API REST")
  Container(storage, "Storage", "Bucket page-assets")
  Deployment_Node(edge, "Edge Runtime", "Deno") {
    Container(fn, "Función «descarga»", "TypeScript · Anthropic SDK 1.15")
  }
  Deployment_Node(pg, "PostgreSQL 17", "Instancia administrada") {
    ContainerDb(db, "Base de datos", "4 migraciones en supabase/migrations")
  }
}

Deployment_Node(anthropic, "Anthropic", "API de Claude") {
  System_Ext(claude, "claude-opus-5-5", "Salida estructurada · búsqueda web")
}

Rel(estaticos, web, "Entrega la app", "HTTPS")
Rel(web, auth, "Sesión", "HTTPS")
Rel(web, rest, "Datos", "HTTPS")
Rel(web, storage, "Imágenes", "HTTPS")
Rel(web, fn, "Descarga", "HTTPS")
Rel(rest, db, "SQL")
Rel(fn, claude, "Messages API", "HTTPS")
@enduml
```

---

## 5. Vistas 4+1

### 5.1 Vista lógica

La vista lógica describe el modelo de dominio y las responsabilidades, sin importar dónde se ejecutan.

**Modelo de dominio.** Una persona (usuario de Supabase Auth) tiene muchos blocs; cada bloc tiene separadores; cada separador tiene páginas. El contenido de una página es un documento JSON con bloques y trazos. Los elementos de la Descarga apuntan a la página donde quedaron. Los eventos del calendario del Planeador son registros propios (fecha, hora de inicio y fin o «todo el día») y pueden venir de un elemento de la Descarga.

```plantuml
@startuml Vista_Logica_Dominio
title Vista lógica — Modelo de dominio
hide empty methods
skinparam classAttributeIconSize 0

class Usuario <<auth.users>> {
  id : uuid
  email : text
  user_metadata.tutorial_visto : boolean
}
class Bloc <<notebooks>> {
  id : uuid
  name : text
  icon : text
  color : text
  ecosystem : text [0..1]
  position : float
}
class Separador <<sections>> {
  id : uuid
  name : text
  color : text
  position : float
}
class Pagina <<pages>> {
  id : uuid
  title : text
  level : 0..2
  position : float
  plain_text : text
  content : PageContent
}
class PageContent <<jsonb>> {
  v : 1
  paper : none | lines | grid
}
abstract class Bloque {
  id : text
  x : number
  y : number
  w : number
}
class BloqueTexto {
  html : text
  role : 'lista' [0..1]
}
class BloqueImagen {
  h : number
  src : "sb:<ruta>" | dataURL
}
class Trazo {
  tool : pen | highlighter
  color : text
  size : number
  simulate : boolean
  points : [x, y, presión][]
}
class ElementoDescarga <<descarga_items>> {
  id : uuid
  ecosystem : text
  kind : text
  title : text
  detail : text
  status : EstadoElemento
  due_at : timestamptz [0..1]
  original : text
}
class Evento <<events>> {
  id : uuid
  title : text
  notes : text
  date : date
  start_time : time [0..1]
  end_time : time [0..1]
  ecosystem : text [0..1]
  color : text [0..1]
}
class Ecosistema <<catálogo en código>> {
  key
  name
  purpose
  separators[]
  header
}

Usuario "1" -- "0..*" Bloc
Bloc "1" *-- "0..*" Separador
Separador "1" *-- "0..*" Pagina
Pagina "1" *-- "1" PageContent
PageContent "1" *-- "0..*" Bloque
PageContent "1" *-- "0..*" Trazo
Bloque <|-- BloqueTexto
Bloque <|-- BloqueImagen
Usuario "1" -- "0..*" ElementoDescarga
ElementoDescarga "0..*" --> "0..1" Pagina : página donde quedó
Usuario "1" -- "0..*" Evento
Evento "0..*" --> "0..1" ElementoDescarga : descarga_item_id
Bloc "0..*" ..> "0..1" Ecosistema : ecosystem = key
@enduml
```

**Ciclo de vida de un elemento de la Descarga.**

```plantuml
@startuml Vista_Logica_Estados
title Vista lógica — Estados de un elemento de descarga
[*] --> ubicado : la IA lo clasifica y\nel enrutador lo ubica
[*] --> por_agendar : requiere fecha y hora
por_agendar --> agendado : la persona elige fecha/hora\n(se crea el evento y se marca hecho)
por_agendar --> descartado : la persona lo descarta
ubicado --> [*]
agendado --> [*]
descartado --> [*]
@enduml
```

**Responsabilidades principales.**

| Componente lógico | Responsabilidad |
| --- | --- |
| Catálogo de ecosistemas | Fuente única de clave, nombre, propósito (para la IA), separadores iniciales, encabezado e ilustración. |
| Espacio de trabajo | Estado de la navegación, caché de páginas, cola de guardado, creación idempotente de separadores y páginas (`ensureSection`, `ensurePage`) y edición segura de páginas que no están abiertas (`editPageContent`). |
| Enrutador de la Descarga | Reglas deterministas que deciden dónde va cada elemento (ver §5.5 y el documento de IA). |
| Calendario del Planeador | Vista principal del Planeador: Mes (cuadrícula de seis semanas), Semana y Día (franjas por hora con la línea de la hora actual). Crea, edita y elimina eventos; enlaza con las notas del día, el enfoque de la semana y la intención del mes. |
| Función «descarga» | Única frontera con la IA: valida, autentica, arma el prompt y restringe la salida a un esquema. |
| Repositorio | Contrato `Repo` con dos implementaciones (Supabase y local) para que la interfaz no dependa del backend. |

### 5.2 Vista de procesos

Describe la concurrencia y el comportamiento en ejecución.

**Guardado automático.** Cada cambio de una página actualiza la caché en memoria y se encola; tras 700 ms sin cambios se envía un `UPDATE` por página. Si falla, el cambio se vuelve a encolar sin pisar uno más reciente y se reintenta a los 5 s. Al ocultar la pestaña o cerrar la app se vacía la cola.

```plantuml
@startuml Vista_Procesos_Guardado
title Vista de procesos — Guardado automático
start
:La persona escribe, dibuja o\nla Descarga edita una página;
:Actualizar caché de la página\n(pageCache);
:Fusionar el cambio en la cola\npending[pageId];
:Reiniciar temporizador de 700 ms;
if (¿Pasaron 700 ms sin cambios\no se ocultó la pestaña?) then (sí)
  :flush(): tomar lote de la cola;
  repeat
    :repo.updatePage(id, patch);
    if (¿Error?) then (sí)
      :Reencolar sin pisar\ncambios más nuevos;
      :Reintentar en 5 s;
    endif
  repeat while (¿Quedan páginas en el lote?)
  :Estado «Guardado»;
else (no)
  :Esperar;
endif
stop
@enduml
```

**Concurrencia de la Descarga.**

- La clasificación es **una** petición; el enrutado de los elementos es **secuencial** (varios elementos pueden ir a la misma página).
- `editPageContent` encadena los cambios de una misma página con una promesa por página (`pageLocks`), así dos escrituras no se pisan.
- Las recetas se piden **en paralelo**, una petición por receta; cada una escribe en su propia página cuando llega.
- Si la página afectada está abierta en pantalla, el lienzo se vuelve a montar con el contenido nuevo (`reloadKey`).
- En la función, la búsqueda de recetas repite la llamada hasta 4 veces si la API devuelve `pause_turn`.

```plantuml
@startuml Vista_Procesos_Descarga
title Vista de procesos — Concurrencia al ordenar una descarga
|App web|
start
:classifyDump(texto);
|Función|
:Clasificar con Claude;
|App web|
:Por cada elemento, en orden:;
repeat
  :ensureSection / ensurePage;
  :editPageContent (cola por página);
repeat while (¿más elementos?)
:insertDescargaItems + página del Diario;
:Mostrar resultados;
fork
  :Receta A → findRecipe;
  |Función|
  :web_search (≤ 3) y respuesta;
  |App web|
  :fillRecipe(A);
fork again
  :Receta B → findRecipe;
  |Función|
  :web_search (≤ 3) y respuesta;
  |App web|
  :fillRecipe(B);
end fork
stop
@enduml
```

**Sesión.** `supabase-js` mantiene el JWT en `localStorage` y lo renueva solo. Al cambiar la sesión, el estado de sesión recrea el repositorio y el espacio de trabajo vuelve a cargar. El enlace del correo de confirmación devuelve a la app con la sesión en la URL y `detectSessionInUrl` la recoge.

### 5.3 Vista de desarrollo

**Organización del código.**

```
agenda/
├── App.tsx                     Shell: proveedores, pantallas, pantalla completa
├── src/
│   ├── components/             Interfaz (Sidebar, TopBar, ModuleHeader, SectionChips,
│   │                           PagesPanel, Ribbon, PageCanvas[.web], DescargaView,
│   │                           InicioView, Onboarding, Overlay, AuthScreen…)
│   ├── state/                  Auth, Workspace, Editor, ecosystems, descargaRouter, welcome
│   ├── data/                   types, repo (contrato), supabaseRepo, localRepo, ai
│   ├── editor/                 bridge[.web] (formato), dictation[.web], ink, image.web, sanitize.web
│   ├── lib/                    cliente de Supabase y utilidades
│   ├── web/                    estilos globales (solo web)
│   └── theme.ts                Paleta, fuentes y tokens THEMIS
├── assets/modules/             Ilustraciones de cada módulo
├── supabase/
│   ├── migrations/             4 migraciones SQL (esquema, iconos, descarga, separadores)
│   ├── functions/descarga/     Edge Function (Deno)
│   ├── templates/              Correo de confirmación en español
│   └── config.jsonc            Configuración de Supabase local
└── docs/                       Esta documentación
```

```plantuml
@startuml Vista_Desarrollo_Paquetes
title Vista de desarrollo — Dependencias entre módulos
skinparam packageStyle rectangle
package "App.tsx" as app
package "components" as comp
package "state" as state
package "data" as data
package "editor" as editor
package "lib" as lib
package "theme" as theme
package "supabase/functions/descarga" as fn

app --> comp
app --> state
comp --> state
comp --> editor
comp --> theme
comp --> data
state --> data
state --> theme
data --> lib
editor --> lib
data ..> fn : HTTPS (functions.invoke)
@enduml
```

**Código por plataforma.** Metro resuelve `archivo.web.tsx` antes que `archivo.tsx` al compilar para web. Así, `PageCanvas.web.tsx`, `bridge.web.ts`, `dictation.web.ts` y `globalStyles.web.ts` usan APIs del navegador, mientras sus pares sin `.web` dan una versión simplificada para iOS/Android (texto plano, tinta con `react-native-svg`, dictado con el teclado del sistema).

**Herramientas y calidad.**

| Tarea | Comando |
| --- | --- |
| Revisión de tipos | `npx tsc --noEmit` (excluye `supabase/functions`, que es Deno) |
| Lint | `npm run lint` (ESLint con `eslint-config-expo`, incluye reglas del compilador de React) |
| Base local | `npm run db:start` · `npm run db:stop` · `npm run db:reset` |
| Función local | `npm run functions` (lee `supabase/functions/.env`) |
| App local | `npm run web` |
| Exportar web | `npx expo export -p web` → carpeta `dist/` |
| Migraciones a la nube | `npx supabase db push --remote` |
| Desplegar función | `npx supabase functions deploy descarga --remote=<ref>` |

**Configuración y secretos.**

| Archivo | Contenido | ¿En git? |
| --- | --- | --- |
| `.env.local` | URL y clave pública del Supabase local | No |
| `.env.production` | URL y clave pública de Supabase en la nube | Sí (valores públicos) |
| `supabase/functions/.env` | `ANTHROPIC_API_KEY` para la función local | No |
| Secretos de Supabase | `ANTHROPIC_API_KEY` en la nube | No (vive en Supabase) |
| Variables de Vercel | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | No (panel de Vercel) |

**Flujo de cambios.** Rama → commit → pull request en GitHub → fusión a `main` → Vercel compila (`npx expo export -p web`) y publica. Los cambios de base de datos van como migración nueva y se aplican con `db push --remote`.

### 5.4 Vista física

**Producción.** Ver el diagrama de despliegue (§4.6): el navegador descarga la SPA desde Vercel y habla directamente con Supabase (Auth, PostgREST, Storage y la función). Solo la función habla con Anthropic.

**Desarrollo local.**

```plantuml
@startuml Vista_Fisica_Local
title Vista física — Entorno de desarrollo local
node "Equipo de desarrollo (Windows)" {
  node "Node.js 24" {
    artifact "Expo / Metro\n:8081" as metro
  }
  node "Docker Desktop" {
    node "Supabase local (CLI 3.4)" {
      artifact "Kong (API gateway)\n:54321" as kong
      artifact "Auth" as auth
      artifact "PostgREST" as rest
      artifact "Storage" as storage
      database "PostgreSQL 17\n:54322" as db
      artifact "Studio\n:54323" as studio
      artifact "Edge Runtime\n(functions serve)" as edge
    }
  }
  node "Navegador" {
    artifact "App web\nhttp://localhost:8081" as app
  }
}
cloud "Anthropic" {
  artifact "API de Claude" as claude
}
app --> metro : bundle
app --> kong : HTTP
kong --> auth
kong --> rest
kong --> storage
kong --> edge
rest --> db
edge --> claude : HTTPS
@enduml
```

| Entorno | Web | Backend | IA |
| --- | --- | --- | --- |
| Local | `npm run web` en http://localhost:8081 | Supabase en Docker (`127.0.0.1:54321`) | Función local con `supabase/functions/.env` |
| Producción | Vercel: https://agenda-vuba.vercel.app | Supabase Cloud, proyecto «Thermis» | Función desplegada con el secreto `ANTHROPIC_API_KEY` |

### 5.5 Escenario (+1): ordenar una descarga

**Caso de uso.** *Ordenar mi descarga.*

- **Actor:** persona usuaria con sesión iniciada.
- **Precondiciones:** existen sus blocs de ecosistemas; la función tiene la clave de Anthropic.
- **Disparador:** la persona escribe o dicta en «Vaciar mente» y pulsa **Ordenar mi descarga**.

**Ejemplo de entrada.**

> Le debo 20.000 a mi mamá. Quiero hacer un cheesecake de limón. Tengo que reunirme para definir precios de diciembre. El viernes a las 3 tengo cita con el odontólogo y estoy un poco estresada con todo.

**Flujo principal.**

1. La app arma el contexto: los ecosistemas que existen en la cuenta, con su propósito y sus separadores (los del catálogo más los que la persona creó), y su zona horaria.
2. La función verifica la sesión, valida la entrada y llama a Claude con el prompt de sistema y un esquema de salida.
3. Claude devuelve cinco elementos y un resumen, por ejemplo:
   - `finanzas / deuda_por_pagar` — «Pagarle $20.000 a mamá» → separador «Deudas».
   - `recetas / receta` — «Hacer cheesecake de limón», receta «cheesecake de limón» → «Postres».
   - `finanzas / por_agendar` — «Agendar reunión para definir precios de diciembre», `requiere_agenda = true`.
   - `planeador / cita` — «Cita con el odontólogo», fecha del viernes, 15:00 → «Agenda».
   - `bienestar / emocion` — «Me siento un poco estresada con todo» → «Ánimo».
4. El enrutador ubica cada elemento en orden: crea el separador o la página si faltan y agrega una línea con casilla al bloque de lista; la cita se crea como evento en el calendario del Planeador (viernes, 15:00 a 16:00); la receta crea su propia página con «Buscando receta…».
5. Se registran los elementos en `descarga_items` y se guarda la descarga completa en Descarga › Diario.
6. La pantalla muestra «Así quedó organizado» y la reunión aparece en **Por agendar**.
7. En paralelo, la app pide la receta; la función busca en internet y la receta se escribe en su página (ingredientes con casillas, pasos y fuente).
8. Más tarde, la persona pone fecha y hora a la reunión: se crea el evento en el calendario y la línea original en Finanzas se marca como hecha («Agendado: …»).

**Flujos alternos.**

| Situación | Comportamiento |
| --- | --- |
| Sin sesión | La función responde 401; la app pide iniciar sesión. |
| Falta la clave o no es válida | 503 «Falta configurar ANTHROPIC_API_KEY» o 500 «La clave… no es válida»; el texto no se borra. |
| Límite de solicitudes de Anthropic | 429 «Intenta de nuevo en un minuto». |
| El modelo declina por seguridad | La API reintenta con un modelo de respaldo (`fallbacks: "default"`); si todo declina, 422. |
| Texto demasiado largo o salida incompleta | 422 «divídela en partes» (máximo 8000 caracteres). |
| No se encuentra receta | La página de la receta indica el motivo; el resto queda ubicado. |
| El bloc de un ecosistema fue borrado | El elemento va a la Descarga. |
| Modo local (sin Supabase) | La Descarga inteligente se desactiva y lo avisa. |

**Secuencia detallada.**

```plantuml
@startuml Escenario_Descarga
title Escenario +1 — Ordenar una descarga
autonumber
actor "Persona" as P
participant "DescargaView" as V
participant "Cliente IA\n(data/ai.ts)" as AI
participant "Función «descarga»" as F
participant "Supabase Auth" as A
participant "API de Claude" as C
participant "Enrutador\n(descargaRouter)" as R
participant "Workspace" as W
database "PostgreSQL\n(vía PostgREST)" as DB

P -> V : Escribe/dicta y pulsa «Ordenar mi descarga»
V -> AI : classifyDump(texto, ecosistemas)
AI -> F : POST {accion: clasificar, texto, zona, ecosistemas} + JWT
F -> A : getUser(JWT)
A --> F : usuario válido
F -> F : Validar con zod
F -> C : messages.parse(claude-opus-5-5, effort medium,\nsistema + contexto, esquema Clasificacion)
C --> F : {items[], resumen}
F --> AI : 200 JSON
AI --> V : Classification
loop por cada elemento (en orden)
  V -> R : routeOne(elemento)
  R -> W : ensureSection / ensurePage
  W -> DB : INSERT sections/pages (si faltan)
  R -> W : editPageContent(página, agregar línea)
  W -> DB : UPDATE pages (guardado agrupado)
  opt el elemento tiene fecha
    R -> DB : INSERT events
  end
end
R -> DB : INSERT descarga_items
R -> W : createPageWithContent(Descarga › Diario)
V --> P : «Así quedó organizado» + Por agendar
par por cada receta
  V -> AI : findRecipe(plato)
  AI -> F : POST {accion: receta, plato} + JWT
  F -> C : messages.create(web_search, máx. 3)
  C --> F : receta en formato de texto
  F --> AI : {receta}
  V -> R : fillRecipe
  R -> W : editPageContent(página de la receta)
end
@enduml
```

---

## 6. Decisiones de arquitectura

| # | Decisión | Alternativas | Motivo |
| --- | --- | --- | --- |
| D1 | React Native Web con Expo | Next.js; app nativa | Un solo código para web, iOS y Android; la web es la prioridad. |
| D2 | Supabase como backend | Backend propio; Firebase | Postgres con RLS, Auth y Storage listos; CLI con migraciones y funciones. |
| D3 | La IA solo en una Edge Function | Llamar a Claude desde el navegador | La clave no se expone y se controla quién puede gastar. |
| D4 | Salida estructurada con esquema zod | Texto libre con interpretación | Respuestas siempre válidas y tipadas; menos errores de formato. |
| D5 | La IA clasifica; el cliente decide dónde escribir | Que la función escriba en la base | Una sola implementación del formato de páginas (caché, guardado y lienzo abierto coherentes). |
| D6 | Contenido de página como JSON (bloques + trazos) | Documento HTML único; tablas por bloque | Lienzo libre con texto, imágenes y tinta; una sola fila por página. |
| D7 | Clave de ecosistema en `notebooks.ecosystem` | Reconocer por nombre | La persona puede renombrar sus blocs sin romper la Descarga. |
| D8 | Separadores del catálogo + los de la persona en el prompt | Lista fija | La IA puede usar separadores que la persona creó. |
| D9 | Vercel para la web | EAS Hosting; Netlify | Importación directa desde GitHub y publicación en cada push. |
| D10 | Eventos del calendario en su propia tabla (`events`) | Líneas en una página por día | Las vistas Día, Semana y Mes necesitan consultar por rango de fechas y ubicar cada evento a su hora; las páginas del día quedan para las notas. |

---

## 7. Seguridad y privacidad

- **Aislamiento por persona:** las políticas RLS exigen `user_id = auth.uid()` en `notebooks`, `sections`, `pages`, `descarga_items` y `events`; al insertar un separador o una página se comprueba que el padre también sea de la misma persona. En Storage, cada archivo vive en una carpeta con el id de la persona. Se verificó que otra sesión no ve blocs, páginas ni resultados de búsqueda ajenos.
- **Búsqueda:** `search_pages` es `security invoker`, por lo que respeta RLS.
- **Secretos:** la clave de Anthropic solo existe como secreto de Supabase (nube) y en `supabase/functions/.env` (local, ignorado por git). La clave pública de Supabase viaja en la web por diseño.
- **Qué se envía a Anthropic:** el texto de la descarga, los nombres y propósitos de los ecosistemas y sus separadores, la fecha y la zona horaria; para recetas, solo el nombre del plato. No se envían el correo ni el resto de las notas.
- **Contenido HTML:** el texto que viene de la IA o de internet se escapa antes de insertarlo en las páginas; el HTML pegado o guardado se limpia (`sanitize.web.ts`) y solo se permiten enlaces `http(s)` y `mailto`.
- **Riesgo aceptado:** el registro está abierto, así que cualquier cuenta nueva puede usar la Descarga y gastar crédito de la clave. Mitigación recomendada: límite de gasto en la consola de Anthropic y, si hace falta, un límite diario por persona en la función.

---

## 8. Calidad, limitaciones y trabajo futuro

| Tema | Estado actual | Siguiente paso sugerido |
| --- | --- | --- |
| Pruebas automáticas | No hay; se verifica con tipos, lint y pruebas manuales en el navegador | Pruebas del enrutador (funciones puras) y de la función con respuestas simuladas |
| Calidad de la clasificación | Sin conjunto de evaluación | Armar 30–50 descargas reales con el resultado esperado y medir |
| Límite de uso de la IA | Solo topes de tamaño | Límite diario por persona en la función |
| Conflictos entre dispositivos | Gana la última escritura por página | Marcas de versión o Realtime |
| App nativa | Compila; versión simplificada; no probada en dispositivo | Development build con EAS |
| Correo de confirmación | En inglés (plan gratuito de Supabase) | SMTP propio para usar la plantilla en español |
| Compartir blocs | No existe | Tabla de miembros por bloc y políticas RLS |
