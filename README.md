# Manejo de peticiones HTTP

Simulador educativo de **Desarrollo de Aplicaciones Móviles** (Módulo 3 · Temática 3) — Fundación Universitaria Konrad Lorenz.

Enseña a conectar una app Flutter con un servidor usando el paquete `http` de Dart: **GET** como base, **POST** para enviar,
**PUT** para actualizar y **DELETE** para eliminar, con `Future`/`async`/`await`, JSON (`dart:convert`), modelos con
`factory fromJson` (patrones de mapa de Dart 3) y manejo de fallos. El estudiante **escribe y ejecuta Dart en el navegador**
contra una **API REST simulada** y ve cada petición viajar del teléfono al servidor.

- **Demo:** pendiente de publicar en Render (`https://simulador-peticiones-http-konrad.onrender.com`).
- **Stack:** React 19 + TypeScript + Vite, CodeMirror 6, evaluador de Dart propio y servidor simulado en el navegador. Sitio 100 % estático, sin backend.
- **Versiones de referencia:** Dart 3.14, Flutter 3.50, paquete `http` 1.6.0.

## Contenido

| Sección | Qué incluye |
|---|---|
| Contexto | Cliente ↔ servidor, la app *Konrad Pendientes*, cómo funciona el servidor simulado y en qué difiere de JSONPlaceholder |
| Explicación (8 temas) | HTTP y JSON · Future y async/await · GET · Modelos y fromJson · POST · PUT · DELETE · Errores y fallos. Cada tema tiene ejemplos resueltos y un reto **Tu turno** verificado automáticamente (sin puntaje) |
| Práctica 1 | 8 actividades de análisis (incluye el diagnóstico de peticiones en el inspector) |
| Práctica 2 | 5 ejercicios de programación evaluados contra el servidor simulado |
| Caso práctico | *Konrad Pendientes* en 5 pasos: modelo, GET, POST, PUT + DELETE y el flujo completo, con la app actualizándose en el teléfono |
| Cierre | Puntaje, ideas clave, tabla resumen GET/POST/PUT/DELETE y referencias APA 7 |

Todas las actividades tienen pistas graduales y "Ver respuesta". El progreso se guarda en el navegador.

## Simulaciones

- **Laboratorio HTTP:** editor Dart + teléfono que reproduce la salida en el tiempo + cable animado teléfono ↔ servidor +
  pestañas *Consola*, *Red* (inspector tipo DevTools: método, URL, cabeceras, cuerpo, código, tiempo), *Tiempo* (línea de tiempo
  del bucle de eventos) y *Servidor* (latencia, persistencia, sin conexión, fallos 400/404/500/JSON inválido/lento por ruta, datos).
- **Explorador HTTP:** arma una petición sin código y genera el código Dart equivalente.
- **FutureBuilder simulado:** lanzar excepción vs devolver `null`, `initState` vs `build`, estados del `snapshot`.
- **Visor JSON → Dart:** qué claves del patrón de mapa coinciden y el resultado de `fromJson`.

## Evaluador de Dart (`src/dart/`)

Heredado del simulador de *Fundamentos de Dart* (lexer → parser → analizador estático → intérprete) y extendido con:
`async`/`await` real (intérprete con generadores, bucle de eventos con microtareas y temporizadores sobre un reloj virtual),
`Future` (`value`, `error`, `delayed`, `wait`, `then`, `catchError`, `whenComplete`, `timeout`), `Duration`, `Uri`,
`import ... as prefijo`, `package:http` (`get`, `post`, `put`, `patch`, `delete`, `head`, `read`, `Response`, `ClientException`),
`dart:convert` (`jsonEncode`/`jsonDecode` con distinción `int`/`double`), `TimeoutException`, tipos de ejecución para
`as Map<String, dynamic>` y `cast`, patrones de mapa y de lista en `switch` e `if-case`, y diagnósticos en español
("¿olvidaste await?", String en vez de Uri, import faltante, switch no exhaustivo…).

No soporta: `Stream`/`async*`, `Completer`, `http.Client`/`MockClient`, records y desestructuración, widgets de Flutter
(se simulan con componentes propios) ni peticiones reales a internet.

## Servidor simulado (`src/servidor/`)

Responde en `https://jsonplaceholder.typicode.com` con `/albums` (100), `/posts` (100) y `/todos` (50) en español, de forma
determinista: GET 200/404, POST 201 (sin `Content-Type` JSON solo devuelve `{id}`, como el real), PUT/PATCH 200/404,
DELETE 200 `{}`, 400 con JSON mal formado y fallos forzados por escenario.

## Desarrollo

Requiere Node 22.18 o superior.

```bash
npm install
npm run dev       # servidor de desarrollo
npm test          # evaluador (179), servidor (38) y contenido (78)
npm run build     # compila a dist/
npm run preview   # sirve la compilación
```

## Estructura

```
src/contenido.tsx            # textos y actividades
src/datos/ejemplos.ts        # ejemplos resueltos (con resultado y escenario)
src/datos/retos.ts           # retos Tu turno
src/datos/ejercicios.ts      # Práctica 2 y caso práctico (plantilla, solución, pruebas)
src/dart/                    # evaluador de Dart
src/servidor/                # API REST simulada
src/simulaciones/http/       # laboratorio, inspector, línea de tiempo, panel, explorador, FutureBuilder, visor
src/simulaciones/dart/       # editor y consola
src/konrad/                  # motor del simulador Konrad (no editar)
scripts/                     # pruebas automáticas
GUION.md · REVISIONES.md     # guion didáctico y rondas de revisión
```

## Despliegue

Render → **New → Static Site** → conectar el repositorio `Simulador-Peticiones-HTTP-Konrad` → Build Command
`npm ci && npm run build` → Publish directory `dist`, variable `NODE_VERSION=22`.

## Referencias

- Google. (s. f.). *Fetch data from the internet*. Flutter. https://docs.flutter.dev/cookbook/networking/fetch-data
- Google. (s. f.). *Send data to the internet*. Flutter. https://docs.flutter.dev/cookbook/networking/send-data
- Google. (s. f.). *Update data over the internet*. Flutter. https://docs.flutter.dev/cookbook/networking/update-data
- Google. (s. f.). *Delete data on the internet*. Flutter. https://docs.flutter.dev/cookbook/networking/delete-data

---
Fundación Universitaria Konrad Lorenz · Vigilada Mineducación
