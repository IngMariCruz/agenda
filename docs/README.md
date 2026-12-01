# Documentación de Agenda

| Documento | Para quién | Contenido |
| --- | --- | --- |
| [01 — Arquitectura](01-arquitectura.md) | Desarrollo y evaluación técnica | Introducción, definiciones, stack tecnológico, diagramas C4 en PlantUML (contexto, contenedores, componentes, dinámico y despliegue), vistas 4+1 (lógica, procesos, desarrollo, física y el escenario de la Descarga), decisiones, seguridad y limitaciones |
| [02 — IA de la Descarga](02-ia-descarga.md) | Desarrollo y quien quiera entender la IA | Cómo la IA organiza la descarga: modelo, esfuerzo, prompt y reglas, esquema de salida, reglas del enrutador, restricciones, errores, privacidad, costos y riesgos |
| [03 — Manual de usuario](03-manual-de-usuario.md) | Personas que usan la app | Registro, tutorial, Descarga, escribir, dictar, dibujar, organizar, buscar, celular, atajos y preguntas frecuentes |

## Ver los diagramas

Los diagramas están escritos en **PlantUML** dentro de bloques `plantuml`. Para verlos:

- **VS Code:** extensión *PlantUML* (jebbs.plantuml) y vista previa con `Alt+D`.
- **En línea:** copiar el bloque en https://www.plantuml.com/plantuml.
- **Docker:** `docker run --rm -v "$PWD:/data" plantuml/plantuml -tsvg /data/archivo.puml`.

Los diagramas C4 usan la biblioteca estándar de PlantUML (`!include <C4/...>`), que ya viene incluida; no necesitan descargas.
