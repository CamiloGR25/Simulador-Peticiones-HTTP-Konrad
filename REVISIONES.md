# Rondas de revisión — Manejo de peticiones HTTP

Registro de las rondas de revisión del experto: qué se pidió, qué se cambió y en qué commit quedó.

| Ronda | Fecha | Solicitud | Cambios realizados | Commit |
|---|---|---|---|---|
| 0 · Versión inicial | 2026-11-29 | Construir el simulador según el GUION aprobado (decisiones D1–D9 con la recomendación) | Contexto, 8 temas con ejemplos resueltos y Tu turno, Práctica 1 (8), Práctica 2 (5), caso integrador (5 pasos), laboratorio HTTP con teléfono, cable, inspector, línea de tiempo y panel del servidor, explorador HTTP, FutureBuilder simulado, visor JSON → Dart; evaluador extendido (async/await, http, JSON, Uri, patrones) y servidor simulado | pendiente (commit inicial) |

## Puntos para la revisión del experto (ronda 0)

1. **Importación de Material (D6).** Los ejemplos de interfaz usan `import 'package:material_ui/material_ui.dart';`, como las
   recetas actuales (Flutter 3.50), con un callout sobre `package:flutter/material.dart`. Verificar que esa importación sea la
   vigente en la versión de Flutter del curso.
2. **Salidas esperadas en DartPad / SDK de Dart 3.14.** El equipo de construcción no tiene SDK de Dart. Contrastar con DartPad:
   - los ejemplos sin red (JSON, Uri, patrones, orden de async/await) y sus salidas en `src/datos/ejemplos.ts`;
   - los textos de error de `jsonDecode` (`FormatException: Unexpected character (at character N)`), de `TimeoutException`
     (`TimeoutException after 0:00:03.000000: Future not completed`), de `ClientException` y el `StateError` al enviar un
     `Map` como `body` con `Content-Type` JSON;
   - `runtimeType` de un mapa decodificado (`_Map<String, dynamic>`).
   Los ejemplos con red se pueden probar en DartPad contra el JSONPlaceholder real (los datos difieren: allá están en latín).
3. **Diferencias deliberadas con JSONPlaceholder** (callout en el Contexto): datos en español, 50 tareas, 404 en PUT/DELETE
   de ids inexistentes y 400 con JSON mal formado.
