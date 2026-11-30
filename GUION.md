# Guion didáctico — Manejo de peticiones HTTP

- **Asignatura:** Desarrollo de Aplicaciones Móviles · Fundación Universitaria Konrad Lorenz
- **Ubicación:** Módulo 3 · Temática 3
- **Repositorio previsto:** `Simulador-Peticiones-HTTP-Konrad` · Render: `simulador-peticiones-http-konrad`
- **Plantilla / stack:** react-vite (React 19 + TypeScript + Vite) + CodeMirror 6 (modo Dart) + evaluador de Dart
  propio (heredado de `simulador-fundamentos-dart-konrad` y extendido) + **servidor REST simulado en el navegador**
- **Versiones de referencia:** Dart 3.14, Flutter 3.50, paquete `http` 1.6.0
- **Documentación base:** las cuatro recetas de *Networking* del Flutter Cookbook. Análisis completo en
  `../_referencias/peticiones-http/ANALISIS-DOCUMENTACION.md`.
- **Estado:** construido (FASE 2) con las decisiones D1–D9 aprobadas según la recomendación. Pruebas: evaluador 179 (92 heredadas + 87 nuevas), servidor 38, contenido 78.

---

## 1. Encargo recibido

- Temática: Manejo de peticiones HTTP.
- Documentación: *Fetch data from the internet* (GET, base), *Send data to the internet* (POST), *Update data over
  the internet* (PUT), *Delete data on the internet* (DELETE).
- Qué se espera: explicar cada tema (GET como base, POST para enviar, PUT para actualizar, DELETE para eliminar),
  ponerlo en práctica con casos prácticos y terminar con un caso completo integrador.
- Estándar: el mismo del simulador de *Fundamentos del lenguaje Dart* (contexto, explicación con ejemplos resueltos +
  pestaña **Tu turno** sin puntaje en cada tema, práctica evaluada, caso integrador, pistas graduales y "Ver
  respuesta", identidad Konrad, modo oscuro y móvil), reutilizando y extendiendo su evaluador de Dart.
- Restricciones: sitio estático sin backend; API REST simulada en el navegador con latencia y códigos configurables
  e inspector visual de petición/respuesta; una API real solo como opción, nunca necesaria para una actividad.

## 2. Público y duración

- Estudiantes que ya cursaron *Fundamentos de Dart* (Módulo 1) y los temas de widgets y estado. Conocen clases,
  constructores `const` con nombrados `required`, `factory`, null safety y excepciones; la asincronía la vieron solo
  de forma conceptual (el evaluador anterior no ejecutaba `async`/`await`).
- Duración estimada: **120–150 min** (dos sesiones; el progreso se guarda en el navegador).

## 3. Objetivos de aprendizaje

Al terminar, el estudiante podrá:

1. Describir una petición y una respuesta HTTP (método, URL, cabeceras, cuerpo, código de estado) e interpretar los
   códigos 2xx, 4xx y 5xx.
2. Escribir funciones asíncronas con `Future`, `async` y `await`, y predecir el orden en que se ejecuta el código.
3. Obtener datos con `http.get`, validar el `statusCode` y convertir el JSON en objetos Dart con `jsonDecode` y un
   constructor `factory fromJson` (patrones de mapa de Dart 3).
4. Crear, actualizar y eliminar recursos con `http.post`, `http.put` y `http.delete`, enviando las cabeceras y el
   cuerpo JSON (`jsonEncode`) correctos y comprobando el código esperado (201, 200).
5. Manejar fallos (códigos de error, JSON inválido, sin conexión, tiempo de espera) con excepciones y `try`/`catch`,
   sin devolver `null`.
6. Conectar las peticiones con la interfaz de Flutter (`initState`, `setState`, `FutureBuilder`) y explicar por qué
   no se llaman dentro de `build()`.
7. Integrar las cuatro operaciones (CRUD) en una clase de servicio con un modelo de datos.

## 4. Decisión de stack

| Necesidad | Elección | Por qué |
|---|---|---|
| Mucho estado interactivo (editor, teléfono, inspector, servidor) | **React 19 + TS + Vite** (plantilla `react-vite`) | igual que el simulador de referencia; motor Konrad reutilizable |
| Escribir Dart | **CodeMirror 6** (`@uiw/react-codemirror` + modo `dart` de `@codemirror/legacy-modes`) | ya integrado en `EditorDart.tsx` |
| Ejecutar Dart con red | **Evaluador propio extendido** (`src/dart/`) + **servidor simulado** (`src/servidor/`) | sin backend, determinista y evaluable (se puede revisar qué cabeceras y cuerpo envió el estudiante) |
| Resaltado de bloques de código | componente `Codigo` del motor Konrad (igual que la referencia) | consistencia; `shiki` no aporta lo suficiente aquí |
| Animaciones (paquete viajando teléfono ↔ servidor, indicador de carga) | **CSS** (transiciones y `@keyframes`), respetando `prefers-reduced-motion` | son pocas y simples; `motion` solo si en la construcción resulta necesario |
| Iconos | `lucide-react` | estándar de la plantilla |

No se usan `@xyflow/react` (no hay jerarquías ni árboles) ni librerías de red: **no se hace ninguna petición real**
desde el evaluador.

**Creación del proyecto (FASE 2):** el script `nuevo-simulador.ps1` falla si la carpeta ya existe (aquí ya está este
`GUION.md`). Procedimiento: mover temporalmente `GUION.md`, ejecutar el script con
`-Slug "simulador-peticiones-http-konrad"`, restaurar este `GUION.md` (descartando el que genera el script), copiar
desde la referencia `src/dart/`, `src/simulaciones/dart/`, `scripts/` y los estilos propios, y crear `REVISIONES.md`.

---

## 5. Mapa de secciones

| id | tipo | etiqueta (menú) | contenido clave | simulación |
|---|---|---|---|---|
| `contexto` | contexto | Contexto | por qué una app necesita la red; cliente ↔ servidor; la app *Konrad Pendientes*; cómo funcionan el servidor simulado y el evaluador | teléfono con la app (maqueta) |
| `http-json` | teoria | HTTP y JSON | anatomía de petición/respuesta, métodos, códigos, cabeceras, JSON ↔ Dart, `Uri` | **Explorador HTTP** (sin código) + laboratorio |
| `async` | teoria | Future y async/await | `Future`, `async`, `await`, `Future.delayed`, orden de ejecución, olvidar `await` | **Línea de tiempo** real del evaluador + laboratorio |
| `get` | teoria | GET: obtener datos | paquete `http`, permisos, `http.get`, `Response`, `statusCode`, `jsonDecode`, lanzar excepción, `initState`, `FutureBuilder` | laboratorio + **FutureBuilder simulado** |
| `modelos` | teoria | Modelos y fromJson | `factory fromJson` con `switch` + patrones de mapa, alternativa clásica, `toJson`, listas JSON, `FormatException` | **Visor JSON → Dart** + laboratorio |
| `post` | teoria | POST: enviar datos | `http.post`, `Content-Type`, `jsonEncode`, `201`, `TextField` + `ElevatedButton` + `setState`, `Future<Album>?` | laboratorio + inspector |
| `put` | teoria | PUT: actualizar | `http.put`, id en la ruta, cuerpo completo, `200`, obtener antes de actualizar; PUT vs PATCH | laboratorio + inspector |
| `delete` | teoria | DELETE: eliminar | `http.delete`, respuesta `{}`, `Album.empty()`, campos anulables, `?.`/`??`, `connectionState` | laboratorio + FutureBuilder simulado |
| `errores` | teoria | Errores y fallos de red | códigos de error, `ClientException`, `FormatException`, `.timeout` + `TimeoutException`, excepciones propias, nunca `null` | laboratorio + panel de fallos del servidor |
| `practica-conceptos` | practica | Práctica 1: analiza | 8 actividades de análisis (incluye diagnóstico en el inspector) | inspector como actividad |
| `practica-codigo` | practica | Práctica 2: programa | 5 ejercicios evaluados contra el servidor simulado | laboratorio evaluado |
| `caso-practico` | practica | Caso práctico | *Konrad Pendientes*: CRUD completo en 5 pasos | teléfono con la app conectada al servidor |
| `cierre` | cierre | Cierre | puntaje, ideas clave, tabla resumen GET/POST/PUT/DELETE, referencias | — |

Cada sección de teoría incluye un **laboratorio HTTP** (editor + teléfono con la consola + inspector de red + panel
del servidor) con:
- **Ejemplos resueltos** (modelado): se ejecutan y modifican; algunos traen errores intencionales para leer el
  mensaje del compilador o de ejecución. Definidos en `src/datos/ejemplos.ts` con `espera: 'ok' | 'compilacion' |
  'ejecucion'` y, si aplica, el escenario del servidor.
- **Tu turno**: reto corto con plantilla incompleta, consigna, pista, verificación automática (incluidas
  comprobaciones sobre la petición enviada) y "Ver solución". No suma puntos; se guarda en el navegador
  (`src/datos/retos.ts`).

Convención de nombres: el **primer ejemplo de cada método reproduce el de la documentación** (identificadores en
inglés: `fetchAlbum`, `Album`, `createAlbum`...) para que el estudiante lo reconozca; los demás ejemplos, retos y
actividades usan **nombres en español** (`obtenerPost`, `Tarea`, `TareasApi`), siguiendo Effective Dart
(lowerCamelCase, UpperCamelCase para tipos, `final` por defecto, comillas simples, tipos explícitos en APIs públicas).

---

## 6. Contenido por sección

### 6.0 Contexto

- Historia: *Konrad Pendientes*, la app de tareas de una estudiante (usuaria 7) que guarda sus pendientes en un
  servidor. Sin red la app solo muestra datos de mentira; con red, lee, crea, actualiza y borra.
- Diagrama cliente ↔ servidor: el teléfono pide (petición), el servidor responde (respuesta) y entre ambos hay
  **tiempo** (latencia).
- Tarjetas: *El paquete http* · *JSON, el idioma común* · *La respuesta llega después* · *Las cosas fallan*.
- Callout "Cómo funciona este simulador": el código se ejecuta con un evaluador de Dart en el navegador; las
  peticiones a `https://jsonplaceholder.typicode.com` las responde un **servidor simulado** que imita a
  JSONPlaceholder (el servicio de las recetas), con datos en español, latencia configurable y fallos a voluntad.
  Nada sale a internet. El mismo código funciona en Flutter contra el servicio real (cambian los datos).
- Objetivos (sección 3) y prerrequisitos: clases y `factory`, null safety, excepciones, `StatefulWidget` y
  `setState`.

### 6.1 HTTP y JSON (`http-json`)

**Explicación**
- Petición = método + URL + cabeceras + cuerpo (opcional). Respuesta = código de estado + cabeceras + cuerpo.
- Tabla de métodos ↔ operación CRUD ↔ código de éxito en las recetas: GET/leer/200, POST/crear/201,
  PUT/reemplazar/200, DELETE/eliminar/200 (PATCH/modificar campos/200 como ampliación).
- Tabla de códigos que aparecen en el simulador: 200 OK, 201 Created, 400 Bad Request, 404 Not Found,
  500 Internal Server Error; familias 2xx (éxito), 4xx (error del cliente), 5xx (error del servidor).
- Cabeceras clave: `Content-Type: application/json; charset=UTF-8` (qué envío), `Accept: application/json` (qué
  acepto). En `http` se escriben como `Map<String, String>`.
- JSON ↔ Dart: objeto → `Map<String, dynamic>`, arreglo → `List<dynamic>`, número → `int` o `double`, texto →
  `String`, `true/false` → `bool`, `null` → `null`. `jsonDecode` devuelve `dynamic`; `jsonEncode` produce `String`.
- `Uri`: `Uri.parse('https://…/todos?userId=7')` y `Uri.https('jsonplaceholder.typicode.com', '/todos',
  {'userId': '7'})`; propiedades `host`, `path`, `queryParameters`.
- Callout error frecuente: `{"precio": 3500}` se decodifica como `int`, no `double`.

**Simulación: Explorador HTTP** (tipo cliente REST, sin escribir código): el estudiante elige método, ruta, activa
cabeceras y escribe el cuerpo; al enviar, un paquete viaja del teléfono al servidor con la latencia configurada y el
inspector muestra petición y respuesta. Debajo aparece el **código Dart equivalente** generado
(`await http.post(Uri.parse(...), headers: ..., body: jsonEncode(...))`), que puede abrirse en el laboratorio.

**Ejemplos resueltos (laboratorio)**
| título | muestra | espera |
|---|---|---|
| De texto JSON a mapa | `jsonDecode` de un objeto, acceso `datos['title']`, `runtimeType` | ok |
| De mapa a texto JSON | `jsonEncode` de un mapa con `String`, `int`, `bool` y `null` | ok |
| Una lista JSON | `jsonDecode('[...]') as List<dynamic>`, `length`, primer elemento | ok |
| Construir un Uri | `Uri.parse` y `Uri.https` con `queryParameters`; `uri.path`, `uri.queryParameters['userId']` | ok |
| Error: JSON mal escrito | comillas simples en el JSON → `FormatException` en ejecución | ejecucion |

**Tu turno** — "Lee la respuesta de una tarea": dada
`const respuesta = '{"userId": 7, "id": 32, "title": "Repasar async y await", "completed": false}';`, decodifica,
imprime `Tarea 32: Repasar async y await (pendiente)` y luego imprime el JSON de un mapa nuevo
`{'title': 'Leer la receta GET', 'completed': true}`.
Salida esperada: `Tarea 32: Repasar async y await (pendiente)` / `{"title":"Leer la receta GET","completed":true}`.
Requisitos: usa `jsonDecode` y `jsonEncode`; importa `dart:convert`. Pista: `final datos = jsonDecode(respuesta) as
Map<String, dynamic>;` y un ternario para el estado.

### 6.2 Future, async y await (`async`)

**Explicación**
- `Future<T>`: un valor (o un error) que estará disponible **después**. Estados: pendiente → completado con valor |
  completado con error.
- `async` marca la función; dentro, `await` pausa **esa función** (no la app) hasta que el `Future` se complete.
  Una función `async` devuelve siempre `Future<T>` (o `Future<void>`).
- La función `async` se ejecuta de inmediato **hasta su primer `await`**; luego el llamador continúa.
- `Future.delayed(Duration(milliseconds: 500), () => valor)` para simular trabajo lento.
- `Future<void> main() async` (Effective Dart) — `void main() async` también compila.
- Callouts: olvidar `await` (`Instance of 'Future<String>'`; acceder a un miembro del `Future` no compila); `await`
  fuera de `async` no compila; la interfaz no se congela mientras se espera.
- Versión: la asincronía con `async`/`await` existe desde Dart 1.9; los tipos `Future<String>` no anulables
  dependen de null safety (2.12+).

**Simulación: Línea de tiempo** — reemplaza la línea de tiempo estática de la referencia por una generada por el
evaluador: eje de tiempo virtual (ms) con los `print`, los `await` (pausas) y las peticiones (barras de latencia).
Botones paso a paso y "reproducir". Se reutiliza en el laboratorio (pestaña *Tiempo*).

**Ejemplos resueltos**
| título | muestra | espera |
|---|---|---|
| El café de la cafetería | versión ejecutable de la línea de tiempo de la referencia (1, 2, 3, 4) | ok |
| Esperar vs no esperar | misma llamada con y sin `await`: orden distinto de la salida | ok |
| Error: olvidé el await | `String s = obtenerSaludo();` → `Future<String>` no se puede asignar a `String` | compilacion |
| Error: await sin async | `void main() { await ... }` | compilacion |
| Dos esperas en paralelo | `Future.wait([a(), b()])` vs dos `await` seguidos: tiempo total 500 ms vs 900 ms | ok |

**Tu turno** — "Consulta el saldo de la tarjeta": completa `Future<int> consultarSaldo() async` (espera 600 ms con
`Future.delayed` y devuelve `25000`) y `main` para imprimir `Consultando saldo...`, luego `Puedes seguir navegando`
**antes** de que llegue el saldo, y al final `Saldo: 25000`. Requisitos: `async`, `await`, `Future.delayed`.
Prueba: salida exacta en ese orden y tiempo virtual ≥ 600 ms. Pista: guarda el `Future` en una variable, imprime y
después haz `await`.

### 6.3 GET: obtener datos (`get`) — la base

**Explicación** (sigue los pasos de la receta)
1. Agregar el paquete: `flutter pub add http`; `import 'package:http/http.dart' as http;`. Permisos: `INTERNET` en
   `AndroidManifest.xml` y `com.apple.security.network.client` en macOS (bloques XML). Nota: la receta actual importa
   `package:material_ui/material_ui.dart` (Flutter 3.50); proyectos anteriores usan `package:flutter/material.dart`.
   No usar `dart:io`/`dart:html` para HTTP.
2. Hacer la petición: `Future<http.Response> fetchAlbum() => http.get(Uri.parse('…/albums/1'));`.
3. Convertir: clase `Album` + `fromJson` (detalle en `modelos`) y versión final de `fetchAlbum` con `statusCode ==
   200`, `jsonDecode(response.body) as Map<String, dynamic>` y `throw Exception(...)` si no.
4. Llamarla en `initState()` (o `didChangeDependencies()`), guardada en `late Future<Album> futureAlbum;`.
5. Mostrar con `FutureBuilder<Album>`: `hasData` → título, `hasError` → error, si no → `CircularProgressIndicator`.
- Callout clave: **nunca devolver `null`** ante un error (también con 404): `hasData` es `true` solo con datos no
  nulos y el indicador giraría para siempre.
- Callout: por qué no llamar la petición en `build()`.
- GET de una lista: `GET /albums?userId=1` → `List<dynamic>` → `map(...).toList()`.

**Simulación: FutureBuilder simulado** — teléfono con la pantalla *Fetch Data Example* (estilo Material, sin
evaluador). Controles: respuesta del servidor (200 / 404 / 500 / sin conexión), latencia, variante del código
(**lanza excepción** vs **devuelve null**) y lugar de la llamada (**initState** vs **build**). Muestra el estado del
`snapshot` (`connectionState`, `hasData`, `hasError`), resalta la rama del `builder` que se ejecuta y cuenta las
peticiones enviadas (con *build*, cada reconstrucción —botón "Rotar pantalla" o "Cambiar tema"— suma una).

**Ejemplos resueltos**
| título | muestra | espera |
|---|---|---|
| fetchAlbum (documentación) | receta final + `main` que imprime `Álbum 1: Sesiones acústicas del campus` | ok |
| La respuesta por dentro | imprime `statusCode`, `headers['content-type']` y `body` | ok |
| Un álbum que no existe | `/albums/1000` → 404 → la excepción llega a `main` y se captura | ok |
| Error: olvidé el await | `final response = http.get(...); response.statusCode` → no compila (pista: ¿falta `await`?) | compilacion |
| Error: String en vez de Uri | `http.get('https://…')` → `String` no se puede asignar a `Uri` | compilacion |
| Lista de álbumes de un usuario | `GET /albums?userId=1` → 10 títulos | ok |

**Tu turno** — "Lee un post": completa `Future<Post> obtenerPost(int id)` (GET `/posts/$id`; 200 → `Post.fromJson`;
si no, `throw Exception('No se encontró el post $id')`). La clase `Post` viene hecha. Pruebas: `obtenerPost(3)` →
imprime `Cómo leer un código de estado`; `obtenerPost(999)` → la excepción se captura e imprime
`Exception: No se encontró el post 999`; la petición registrada es `GET /posts/3`. Pista: copia la estructura de
`fetchAlbum` y cambia la URL con interpolación.

### 6.4 Modelos y fromJson (`modelos`)

**Explicación**
- La frontera JSON → Dart en cuatro pasos con su tipo: `response.body` (`String`) → `jsonDecode` (`dynamic`) →
  `as Map<String, dynamic>` → `Album.fromJson` (`Album`).
- `factory` porque puede **lanzar** en vez de construir (repaso de la Temática de fundamentos).
- Forma de la documentación (Dart 3.0+): expresión `switch` con **patrón de mapa** y patrones de variable con tipo:
  el patrón es abierto (ignora claves extra), falla si falta una clave o el tipo no coincide; `_` lanza
  `FormatException`. Exhaustividad: sin `_` el `switch` no compila.
- Alternativa clásica: `Album(userId: json['userId'] as int, id: json['id'] as int, title: json['title'] as
  String)` (falla con `TypeError` en vez de `FormatException`). También `if (json case {...})`.
- `toJson()` → `Map<String, dynamic>`; `jsonEncode(objeto)` llama a `toJson()` automáticamente.
- Lista: `(jsonDecode(body) as List<dynamic>).map((e) => Album.fromJson(e as Map<String, dynamic>)).toList()`.
- Callouts: `as List<Map<String, dynamic>>` falla en ejecución; `double precio` no coincide con un entero JSON
  (usar `num`); generación de código (`json_serializable`) como opción para modelos grandes (solo mención).

**Simulación: Visor JSON → Dart** — a la izquierda un JSON editable (con presets: álbum válido, clave faltante, tipo
equivocado, clave extra, `{}`); a la derecha el patrón de `fromJson` con cada clave marcada "coincide / no coincide" (icono
lucide + texto, no solo color) y el resultado: `Album(...)` o `FormatException`. Implementado con el evaluador.

**Ejemplos resueltos**
| título | muestra | espera |
|---|---|---|
| Album.fromJson (documentación) | `switch` + patrón de mapa; álbum válido | ok |
| Claves extra no molestan | JSON con `userId` y `genero` extra → coincide | ok |
| Falta una clave | sin `title` → `FormatException: Failed to load album.` | ejecucion |
| Error: switch sin `_` | quitar el caso `_` → no exhaustivo | compilacion |
| La forma clásica | `json['id'] as int` y su error con un tipo equivocado | ok |
| Lista de modelos | `GET /albums?userId=2` → `List<Album>` | ok |
| toJson y jsonEncode | `jsonEncode(album)` usa `toJson()` | ok |

**Tu turno** — "El modelo Tarea": escribe `factory Tarea.fromJson` con patrón de mapa (`id`, `userId`→`usuarioId`,
`title`→`titulo`, `completed`→`completada`) y `toJson()`. Pruebas: JSON válido → `Tarea #32 pendiente`; JSON sin
`completed` → `FormatException`; JSON con clave extra → funciona; `jsonEncode(tarea)` → texto exacto. Requisito:
usa `switch` con un caso `_`. Pista: copia la forma de `Album.fromJson`; recuerda que la clave JSON (`'title'`) y el
nombre del campo (`titulo`) pueden ser distintos.

### 6.5 POST: enviar datos (`post`)

**Explicación**
- Qué cambia respecto a GET: método `http.post`, **cabecera** `Content-Type: application/json; charset=UTF-8`,
  **cuerpo** `jsonEncode(<String, String>{'title': title})` y código esperado **201 Created**.
- La respuesta trae el recurso creado con su **id nuevo** (`101` en JSONPlaceholder, que no guarda nada).
- UI de la receta: `TextField` + `TextEditingController` + `ElevatedButton` → `setState(() { _futureAlbum =
  createAlbum(_controller.text); })`; `Future<Album>? _futureAlbum` decide si se ve el formulario o el
  `FutureBuilder` (estado anulable).
- Tabla comparativa GET vs POST (líneas que cambian resaltadas).
- Callouts: comparar con 200 tras un POST; olvidar `Content-Type` (el servidor ignora el cuerpo y responde solo
  `{"id": 101}` → `fromJson` falla); enviar el mapa sin `jsonEncode` (con `Content-Type` JSON, el paquete lanza
  `StateError`).

**Ejemplos resueltos**
| título | muestra | espera |
|---|---|---|
| createAlbum (documentación) | receta final; el inspector muestra cabeceras, cuerpo y 201 | ok |
| Error: esperaba 200 | `statusCode == 200` en un POST → se lanza la excepción aunque se creó | ejecucion |
| Sin Content-Type | el servidor responde `{"id": 101}` → `FormatException` | ejecucion |
| Error: cuerpo sin jsonEncode | `body: {'title': title}` con cabecera JSON → `StateError` | ejecucion |
| Crear una tarea | `POST /todos` con `userId`, `title`, `completed` | ok |

**Tu turno** — "Crea una tarea": completa `Future<Tarea> crearTarea(String titulo)` (usuaria 7, `completed:
false`). Pruebas: imprime `Creada #51: Leer la receta POST` *(id según modo del servidor; ver decisión D2)*; la
petición registrada es `POST /todos` con `Content-Type` JSON y cuerpo `{"userId":7,"title":"Leer la receta
POST","completed":false}`; con el servidor forzado a 500 se lanza la excepción. Pista: GET + `headers:` + `body:
jsonEncode(...)` + `201`.

### 6.6 PUT: actualizar datos (`put`)

**Explicación**
- `http.put(Uri.parse('…/albums/1'), headers: ..., body: jsonEncode({'title': title}))`; éxito **200**; el id viaja
  en la ruta.
- Primero se obtiene el recurso (`fetchAlbum` en `initState`) para mostrar el valor actual; luego el botón
  *Update Data* reasigna el `Future` en `setState`.
- PUT **reemplaza** el recurso (se envía completo); PATCH (`http.patch`) modifica solo algunos campos — ampliación.
- Patrón útil: `copyWith` para crear la versión modificada de un objeto inmutable.

**Ejemplos resueltos**
| título | muestra | espera |
|---|---|---|
| updateAlbum (documentación) | receta final; inspector con PUT y 200 | ok |
| Obtener y luego actualizar | GET → mostrar → PUT → mostrar el título nuevo | ok |
| Un id que no existe | `PUT /albums/5000` → 404 → excepción | ejecucion |
| PUT vs PATCH | mismo cambio con `http.patch` enviando solo `title` | ok |

**Tu turno** — "Marca la tarea como hecha": completa `Future<Tarea> completar(Tarea tarea)` (PUT
`/todos/${tarea.id}` con la tarea completa y `completed: true`; 200 → `Tarea.fromJson`). Prueba: con la tarea 32
imprime `Tarea #32 completada`; la petición es `PUT /todos/32` con `"completed":true`. Pista: usa `toJson()` y
cambia solo `completed`.

### 6.7 DELETE: eliminar datos (`delete`)

**Explicación**
- `http.delete(Uri.parse('…/albums/$id'), headers: ...)` — sin cuerpo; éxito **200** con cuerpo `{}`.
- La receta devuelve `Album.empty()` y por eso cambia `Album` a campos anulables (`int? id; String? title;`) con
  constructor con nombre `Album.empty();`. La interfaz muestra `snapshot.data?.title ?? 'Deleted'` y el `builder`
  revisa `connectionState == ConnectionState.done`.
- Callout de análisis: el texto de la receta dice que se usa `fromJson`, pero con `{}` el patrón no coincide y se
  lanzaría `FormatException`; por eso el código usa `Album.empty()`.
- Alternativa de diseño: `Future<void>` que lanza en caso de error y la interfaz quita el elemento de la lista.

**Ejemplos resueltos**
| título | muestra | espera |
|---|---|---|
| deleteAlbum (documentación) | receta final con `Album.empty()` | ok |
| ¿Y si uso fromJson? | `Album.fromJson({})` → `FormatException` | ejecucion |
| Borrar y volver a consultar | con persistencia activada: DELETE y luego GET → 404 | ok |
| Eliminar sin devolver modelo | `Future<void> eliminarPost(int id)` | ok |

En esta sección el **FutureBuilder simulado** se configura con la pantalla *Delete Data Example* (título → botón
→ "Deleted").

**Tu turno** — "Elimina un post": completa `Future<void> eliminarPost(int id)` (200 o excepción
`Exception('No se pudo eliminar el post $id')`). Pruebas: `eliminarPost(4)` + `print('Post 4 eliminado')`; con el
servidor forzado a 500 se captura la excepción; petición `DELETE /posts/4`. Pista: es GET con otro método y sin
`jsonDecode`.

### 6.8 Errores y fallos de red (`errores`)

**Explicación**
- Tres familias de fallos: (1) el servidor responde con error (4xx/5xx) → tú lanzas la excepción; (2) no hay
  respuesta (sin conexión, host inexistente) → el paquete lanza `ClientException`; (3) la respuesta no es lo
  esperado (JSON inválido o con otra forma) → `FormatException`.
- Tiempo de espera: `http.get(...).timeout(const Duration(seconds: 3))` → `TimeoutException` (requiere
  `import 'dart:async';`).
- `try` / `on Tipo catch (e)` / `catch (e)` / `finally`; orden de los `on` (del más específico al más general).
- Excepción propia: `class ApiException implements Exception { final int statusCode; ... }` con `toString()`.
- Regla de las recetas: **lanzar, no devolver `null`**; la interfaz decide qué mostrar (`snapshot.hasError`).
- Menciones: `RetryClient` (reintentos ante 503) y `http.Client` + `MockClient` para pruebas (conceptual).

**Ejemplos resueltos**
| título | muestra | espera |
|---|---|---|
| Sin conexión | panel del servidor en *Sin conexión* → `ClientException` capturada | ok |
| Servidor con error 500 | excepción con el código en el mensaje | ok |
| JSON inválido | el servidor devuelve HTML de error → `FormatException` | ok |
| Muy lento | latencia 5000 ms + `.timeout(3 s)` → `TimeoutException` | ok |
| Excepción sin capturar | `main` sin `try` → error de ejecución "Unhandled exception" | ejecucion |
| ApiException propia | `on ApiException catch (e)` con `e.statusCode` | ok |

**Tu turno** — "Mensajes para la usuaria": completa `Future<String> cargarTitulo(int id)` que devuelve el título o
un mensaje: `Sin conexión. Revisa tu red.` (`ClientException`), `Respuesta inválida del servidor.`
(`FormatException`), `Error 500 del servidor.` (código ≠ 200). Pruebas en tres escenarios (normal, sin conexión,
500 forzado) y uno de JSON inválido. Pista: `try` alrededor de la petición y un `on` por cada tipo.

---

## 7. Simulación central: laboratorio HTTP (teléfono + servidor + inspector)

Componente `LaboratorioHttp` (evoluciona `Playground.tsx` de la referencia). Diseño de escritorio en dos columnas;
en móvil (≥ 360 px) se apila con pestañas.

```
┌ Ejemplos: [fetchAlbum] [La respuesta por dentro] [404] ... [Tu turno] ────────────────┐
│ Editor Dart (CodeMirror)                    │  Teléfono                                │
│                                             │  ┌───────────────┐   ~~~~ paquete ~~~~   │
│                                             │  │ consola de la │ ───── GET /albums/1 ─▶ [Servidor]
│                                             │  │ app (salida   │ ◀──── 200 · 412 ms ── │
│ [Ejecutar] [Restablecer] [Verificar reto]   │  │ animada)      │                       │
│                                             │  └───────────────┘                       │
├─────────────────────────────────────────────┴──────────────────────────────────────────┤
│ Pestañas: Red (inspector) · Tiempo (línea de tiempo) · Servidor (panel) · Errores       │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

- **Teléfono**: marco de dispositivo con la salida de `print` reproducida **según el tiempo virtual** (las líneas que
  dependen de una respuesta aparecen después de la latencia, con indicador de carga mientras hay peticiones en
  vuelo). Control de velocidad (×1, ×4, instantáneo) y respeto a `prefers-reduced-motion` (instantáneo por defecto).
- **Inspector de red** (tipo DevTools): lista de peticiones en orden (método con etiqueta de texto y color,
  ruta, código, tiempo). Detalle con pestañas *General* (URL completa, método, código + frase, tiempo de envío y de
  respuesta), *Petición* (cabeceras, cuerpo formateado como JSON si lo es) y *Respuesta* (cabeceras, cuerpo
  formateado, tamaño). Fallos de red se muestran como "(sin respuesta) ClientException".
- **Línea de tiempo**: eje en ms con los `print` (puntos), las pausas por `await` y las peticiones (barras).
- **Panel del servidor**: latencia (0–5000 ms, por defecto 400), persistencia (sí/no), sin conexión (sí/no), reglas
  de fallo por ruta (método + ruta → 400 / 404 / 500 / JSON inválido / lento), vista de datos de cada recurso
  (tabla) y botón *Reiniciar servidor*. En los retos y actividades evaluadas el escenario lo fija la prueba
  (el panel se muestra bloqueado con la leyenda "Escenario de la prueba").
- Colores de métodos con tokens Konrad y texto siempre visible (GET, POST, PUT, DELETE): no se depende solo del
  color (WCAG 1.4.1). Contraste AA en claro y oscuro.

Otros componentes: `ExploradorHttp` (6.1), `SimuladorFutureBuilder` (6.3 y 6.7), `VisorJson` (6.4),
`TelefonoPendientes` (caso práctico), `InspectorHttp` reutilizable (laboratorio y actividad p8).

**Momento memorable (dirección visual):** el "cable" entre el teléfono y el servidor, por donde viaja la petición
con su método y vuelve la respuesta con su código. Es el único elemento animado; el resto se mantiene sobrio con la
identidad Konrad (morado primario, lima como acento sobre oscuro, franja de 4 colores). En la FASE 2 se consultan
`ui-ux-pro-max` (inspector, formularios, estados de carga) y `frontend-design`.

---

## 8. Diseño de la API simulada (`src/servidor/`)

TypeScript puro, sin dependencias, **determinista** (mismos datos y respuestas en cada ejecución) y probado aparte.

### 8.1 Hosts y rutas
- Responde en `https://jsonplaceholder.typicode.com` (y `http://`). Cualquier otro host →
  `ClientException: Failed host lookup: '<host>'` (como sin conexión). *(Ver decisión D1.)*
- Recursos: `/albums` (100: userId, id, title), `/posts` (100: userId, id, title, body), `/todos` (50: userId, id,
  title, completed; 5 por usuario). Datos en español generados de forma determinista, con algunos fijos:
  - `albums/1`: `{"userId": 1, "id": 1, "title": "Sesiones acústicas del campus"}`; `albums/2`: "Rock en la
    plazoleta"; usuario 1 → álbumes 1–10.
  - `posts/1`: "Bienvenidos a Desarrollo Móvil"; `posts/3`: "Cómo leer un código de estado"; `posts/4`:
    "Notas sobre FutureBuilder".
  - `todos` de la usuaria 7 (ids 31–35): 31 "Entregar el taller de widgets" (true), 32 "Repasar async y await"
    (false), 33 "Instalar el paquete http" (true), 34 "Probar la API en el simulador" (false), 35 "Preparar la
    exposición de Flutter" (false).

| Petición | Respuesta (modo normal) |
|---|---|
| `GET /recurso` | 200, lista completa; `?campo=valor` filtra (p. ej. `?userId=7`) |
| `GET /recurso/:id` | 200 objeto · 404 `{}` si no existe |
| `POST /recurso` con `Content-Type: application/json` y JSON válido | 201, cuerpo enviado + `id` nuevo |
| `POST` sin `Content-Type` JSON | 201 `{"id": N}` (ignora el cuerpo, como JSONPlaceholder) |
| `POST`/`PUT`/`PATCH` con JSON mal formado | 400 `{"error": "JSON inválido"}` |
| `PUT /recurso/:id` | 200, cuerpo enviado + `id` de la ruta · 404 `{}` si no existe |
| `PATCH /recurso/:id` | 200, objeto existente fusionado con el cuerpo · 404 |
| `DELETE /recurso/:id` | 200 `{}` · 404 `{}` si no existe |
| ruta o recurso desconocido | 404 `{}` |

- Cabeceras de respuesta: `content-type: application/json; charset=utf-8`, `x-servidor: simulador-konrad` (claves en
  minúsculas, como `http`). Frases: OK, Created, Bad Request, Not Found, Internal Server Error.
- **Persistencia** *(decisión D2)*: desactivada = como JSONPlaceholder (POST devuelve id 101/51 pero no guarda; PUT y
  DELETE no cambian nada); activada = los cambios se guardan en memoria durante la sesión (POST asigna ids
  consecutivos, DELETE hace que el GET siguiente dé 404). Se reinicia con *Reiniciar servidor* y al recargar.
- Diferencias con el JSONPlaceholder real (callout en el contexto): datos en español; `todos` tiene 50 elementos
  (no 200); PUT/DELETE sobre un id inexistente da 404 (el real da 500/200); JSON mal formado da 400.

### 8.2 Escenarios (configuración)
```ts
interface Escenario {
  latenciaMs?: number                 // por defecto 400
  persistencia?: boolean              // por defecto false (teoría) / true (caso práctico)
  sinConexion?: boolean               // toda petición → ClientException
  reglas?: { metodo?: Metodo; ruta: string; efecto: 400 | 404 | 500 | 'json-invalido' | 'lento'; latenciaMs?: number }[]
}
```
`json-invalido` responde 200 con `<html>Error</html>` y `content-type: text/html` → provoca `FormatException`.

### 8.3 Registro de peticiones
Cada petición genera un `RegistroHttp`: `{ id, metodo, url, ruta, consulta, cabeceras, cuerpo, tEnvio, tRespuesta,
status?, frase?, cabecerasRespuesta?, cuerpoRespuesta?, error? }`. Lo consumen el inspector, la línea de tiempo, el
teléfono del caso y **las pruebas** de los ejercicios.

---

## 9. Extensión del evaluador de Dart (alcance exacto)

Se copia `src/dart/` de la referencia (lexer → parser → checker → intérprete) y se extiende. Las **92 pruebas
existentes deben seguir pasando sin cambios**.

### 9.1 Modelo de ejecución asíncrona *(decisión D3)*
- El intérprete pasa a **funciones generadoras** (`function*` + `yield*`) para poder suspender una función en un
  `await` sin bloquear el resto. Se agrega un **bucle de eventos** con cola de microtareas y cola de temporizadores
  sobre un **reloj virtual** (ms): `Future.delayed` y cada respuesta HTTP son temporizadores (`ahora + latencia`).
  Las microtareas se vacían antes del siguiente temporizador. Semántica de Dart: la función `async` corre de forma
  síncrona hasta su primer `await`; `await` sobre un `Future` completado igual cede el turno (microtarea).
- `ejecutarDart` sigue siendo **síncrono** (todo ocurre en tiempo virtual, en milisegundos reales) y devuelve además
  `salidaT: { t: number; texto: string }[]`, `peticiones: RegistroHttp[]`, `eventos` (para la línea de tiempo) y
  `tiempoTotal`. La interfaz "reproduce" ese resultado con la latencia visible.
- El programa termina cuando `main` y ambas colas quedan vacías. Error no capturado en un `Future` →
  error de ejecución `Unhandled exception: ...`. Se mantienen el límite de pasos y se agrega un límite de tiempo
  virtual (120 s) como protección.
- Opciones nuevas: `ejecutarDart(codigo, { escenario, servidor })` (si no se pasa servidor se crea uno con el
  escenario). `validarEjercicio` acepta en cada prueba `escenario` y `peticiones` esperadas.

### 9.2 Soportado (nuevo)
| Área | Detalle |
|---|---|
| Imports | `import 'dart:convert';`, `import 'dart:async';`, `import 'package:http/http.dart' as http;` (cualquier prefijo, o sin prefijo). Otros imports: advertencia y se ignoran (como hoy). |
| Prefijos | `http.get`, `http.Response`, `http.ClientException` como identificadores con prefijo (miembros del import). |
| async / await | funciones, métodos, getters y lambdas `async`; `await` en expresiones; `Future<void> main() async` y `void main() async`. |
| `Future<T>` | tipo genérico integrado; `Future.value`, `Future.error`, `Future.delayed(Duration, [() => v])`, `Future.wait`, `.then`, `.catchError`, `.whenComplete`, `.timeout(Duration)`; `unawaited` (dart:async); `toString()` → `Instance of 'Future<T>'`. |
| `Duration` | `Duration(milliseconds:, seconds:, minutes:)`, `Duration.zero`, `inMilliseconds`, `inSeconds`. |
| `TimeoutException` | de `dart:async` (`message`, `duration`); usarla sin el import → error de compilación con sugerencia. |
| http | `get(Uri, {headers})`, `post/put/patch(Uri, {headers, body})`, `delete(Uri, {headers, body})`, `head`. `body`: `String` (tal cual); `Map<String, String>` (formulario `application/x-www-form-urlencoded`; con otro `Content-Type` → `StateError`); otro tipo → `ArgumentError`. |
| `http.Response` | `statusCode`, `body`, `headers` (`Map<String, String>`, claves en minúsculas), `reasonPhrase`, `contentLength`; constructor `http.Response(body, statusCode, {headers})` para pruebas. |
| `http.ClientException` | `message`, `uri`; `toString()` → `ClientException: <mensaje>, uri=<uri>`. |
| `Uri` | `Uri.parse` (inválida → `FormatException`), `Uri.https`/`Uri.http(host, ruta, [queryParameters])` (valores no `String` → error de ejecución); `scheme`, `host`, `path`, `pathSegments`, `query`, `queryParameters`, `toString()`. |
| dart:convert | `jsonEncode(Object?)` (mapas, listas, `String`, `num`, `bool`, `null`; objetos con `toJson()`; otro → `JsonUnsupportedObjectError`); `jsonDecode(String)` → `dynamic` con `Map<String, dynamic>`/`List<dynamic>`; texto inválido → `FormatException` con posición; alias `json.encode`/`json.decode`. Formato de salida idéntico al de Dart (sin espacios). |
| `dynamic` | acceso a miembros e indexación sobre `dynamic` (verificación en ejecución), conversión implícita desde `dynamic`, `as Map<String, dynamic>` / `as List<dynamic>` con **etiquetas de tipo en tiempo de ejecución** (`as List<Map<String, dynamic>>` sobre un `List<dynamic>` falla como en Dart: `type 'List<dynamic>' is not a subtype of type 'List<Map<String, dynamic>>' in type cast`). `List.cast<T>()`. |
| Patrones | **patrón de mapa** `{'clave': subpatrón, ...}` (abierto; clave ausente o tipo distinto → no coincide), subpatrones: variable con tipo (`int id`), `var x`/`final x`, constante, `_`, `Tipo _`, mapas anidados, **patrón de lista** simple de longitud fija (`[int a, int b]`), `?` de null-check. En: expresión `switch`, sentencia `switch` (casos), `if (x case patrón)` y `when`. Exhaustividad: `switch` sobre `Map`/`dynamic`/`Object` sin `_` → error de compilación. |
| Clases | `implements Exception` para excepciones propias (ya existía), `copyWith` con nombrados opcionales (ya existía). |

### 9.3 Diagnósticos nuevos (mensajes en español, con línea)
Compilación: `await` fuera de una función `async`; función `async` con retorno que no es `Future`/`void`;
`return` de un tipo no asignable al `T` de `Future<T>`; `Future<X>` asignado a `X` (sugiere `await`); miembro
inexistente sobre un `Future` (p. ej. `statusCode`: "¿olvidaste `await`?"); `String` pasado donde se espera `Uri`
(sugiere `Uri.parse`); `http`/`jsonDecode`/`TimeoutException` sin su import (indica el import exacto); cabeceras que
no son `Map<String, String>`; `switch` no exhaustivo sobre un mapa; variable de patrón repetida.
Advertencias: `Future` devuelto y no esperado dentro de una función `async` (estilo `unawaited_futures`); `await`
sobre algo que no es `Future`.
Ejecución: `Unhandled exception`, `FormatException` de JSON, `StateError` del cuerpo, `TypeError` en conversiones,
`ClientException`, `TimeoutException`.

### 9.4 No soportado (se explica de forma conceptual o se avisa)
`Stream`, `async*`, `yield`, `await for`, `StreamBuilder`; `Completer`; isolates/`compute`; `http.Client`,
`MockClient`, `RetryClient`, `MultipartRequest`, `bodyBytes`, `encoding:`; `dart:io` (`HttpClient`) y `dart:html`;
widgets de Flutter (el `FutureBuilder`, `TextField`, etc. se muestran en código y se simulan con componentes
propios, no se ejecutan); records y declaraciones de desestructuración (`final {'id': int id} = mapa;`); patrones
de registro, objeto, relacionales y rest `...` en listas; clases genéricas propias; `json_serializable`;
peticiones reales a internet. Si el estudiante usa algo de esto, el evaluador da un mensaje claro ("no está
disponible en este simulador; pruébalo en DartPad o en tu proyecto Flutter").

---

## 10. Actividades evaluadas

Todas tienen ≥ 2 pistas graduales (la última casi da la respuesta), explicación del porqué y "Ver respuesta" con
confirmación. Las pistas restan según la configuración del motor.

### 10.1 Práctica 1 — analiza (`practica-conceptos`, 95 pts)

| id | tipo | obj. | enunciado (resumen) | respuesta | pistas |
|---|---|---|---|---|---|
| p1 | opción múltiple (10) | 1,4 | Un POST a `/albums` crea el álbum. ¿Qué código compara `createAlbum` para considerar éxito? | `201` (distractores 200, 204, 2xx cualquiera) | familia 2xx · "Created" |
| p2 | emparejar (15) | 1,4 | Método ↔ operación ↔ código de éxito de las recetas | GET-leer-200, POST-crear-201, PUT-actualizar-200, DELETE-eliminar-200 `{}` | CRUD · el único distinto es crear |
| p3 | ordenar (15) | 3 | Ordena los pasos de `fetchAlbum` | `await http.get` → revisar `statusCode` → `jsonDecode(body)` → `Album.fromJson` → `return` (y la rama `throw`) | no se decodifica sin respuesta · se valida antes de convertir |
| p4 | selección múltiple (15) | 2 | Con `final r = http.get(uri);` (sin `await`), ¿qué es cierto? | `r` es `Future<Response>`; `r.statusCode` no compila; con `await` `r` sería `Response` (distractores: "la app se congela", "r vale null") | mira el tipo de `r` · ¿qué devuelve `http.get`? |
| p5 | respuesta corta (10) | 2 | Salida de un programa con `print('A')`, llamada `async` sin `await` que imprime `B` antes y `D` después de su `await`, y `print('C')` | `A B C D` (se acepta con espacios o comas) | la función corre hasta su primer `await` · luego sigue `main` |
| p6 | verdadero/falso (10) | 5,6 | "Si el servidor responde 404, `fetchAlbum` debe devolver `null` para que `FutureBuilder` muestre el error." | Falso: `hasData` falso e `hasError` falso → indicador infinito; hay que lanzar | ¿cuándo `hasError` es true? |
| p7 | opción múltiple (10) | 3 | Respuesta de `DELETE /albums/1`: `{}`. ¿Qué pasa con `Album.fromJson(jsonDecode(body))`? | `FormatException` (el patrón no coincide); por eso la receta usa `Album.empty()` | revisa el caso `_` · ¿qué claves hay? |
| p8 | personalizada (10) "Diagnóstico en el inspector" | 1,4,5 | El inspector muestra 3 peticiones fallidas capturadas; para cada una elige la causa | (a) POST sin `Content-Type` → respuesta solo `{id}`; (b) PUT a `/albums/id` literal → 404; (c) `statusCode == 200` en un POST con 201 | abre las cabeceras de la petición · compara la URL con la del código |

### 10.2 Práctica 2 — programa (`practica-codigo`, 100 pts)
Ejercicios con `crearEjercicioDart` extendido: plantilla, solución de referencia, pruebas ocultas (salida, escenario y
**peticiones esperadas**: método, ruta, consulta, cabeceras y cuerpo JSON comparado como objeto) y requisitos por
patrón (`await`, `Uri.parse`/`Uri.https`, `jsonEncode`...). El laboratorio muestra el inspector de cada prueba.

| id | pts | obj. | título | qué se pide | pruebas (escenarios) |
|---|---|---|---|---|---|
| h1 | 15 | 3 | Leer un post | `Future<Post> obtenerPost(int id)` + `Post.fromJson` (patrón de mapa con `id`, `title`, `body`) | id 1 → título; id 999 → excepción; `GET /posts/1`; requisito `switch` con `_` |
| h2 | 20 | 3 | Álbumes de un usuario | `Future<List<String>> titulosDeAlbumes(int usuarioId)` con `?userId=` (Uri.parse o Uri.https) | usuario 1 → 10 títulos, el primero exacto; consulta `userId=1`; 500 → excepción |
| h3 | 20 | 4 | Publicar un post | `Future<Post> publicarPost(int usuarioId, String titulo, String cuerpo)` | 201 → `Post #101`; cabecera `Content-Type` JSON; cuerpo `{userId, title, body}`; 500 → excepción |
| h4 | 20 | 4 | Renombrar un álbum | `Future<Album> renombrarAlbum(int id, String titulo)` con PUT | 200 → título nuevo; `PUT /albums/7` con cuerpo; id 5000 → 404 → excepción |
| h5 | 25 | 4,5 | Eliminar con mensajes | `Future<String> eliminarConMensaje(int id)` → `Post 4 eliminado` · `El post 4 no existe` (404) · `Sin conexión: intenta más tarde` (`ClientException`) · `Error del servidor (500)` | cuatro escenarios; `DELETE /posts/4`; requisito `on http.ClientException` o `on ClientException` |

Pistas de cada ejercicio: (1) qué método y qué código esperar; (2) estructura (`await` → `statusCode` → convertir o
lanzar); (3) la línea clave (p. ej. `headers: <String, String>{'Content-Type': 'application/json; charset=UTF-8'}`).

### 10.3 Caso práctico integrador — *Konrad Pendientes* (`caso-practico`, 130 pts)

La estudiante 7 tiene 5 tareas en el servidor. En 5 pasos se construye el modelo, una clase de servicio con el CRUD
completo y el flujo final. Cada paso trae en la plantilla la **solución de referencia del paso anterior** para que un
error no se arrastre. Servidor del caso: **persistencia activada**, latencia 300 ms. Al ejecutar, el **teléfono
muestra la app** (lista de tareas con casillas) que se actualiza con cada respuesta del servidor, y el inspector
muestra las peticiones.

| paso | pts | integra | qué se pide | pruebas |
|---|---|---|---|---|
| k1 | 20 | modelos | `Tarea` (campos `final`, constructor `const` con nombrados `required`), `factory Tarea.fromJson` con patrón de mapa, `toJson()`, `copyWith({bool? completada})` | válido / clave faltante / `jsonEncode(tarea)` / `copyWith` no cambia el original |
| k2 | 25 | GET + errores | `ApiException implements Exception` (`statusCode`, `mensaje`, `toString` → `Error 404: ...`) y `TareasApi.listar(int usuarioId)` (lista) y `obtener(int id)` | 5 tareas de la usuaria 7; `obtener(999)` → `ApiException` 404; 500 forzado → `ApiException` 500 |
| k3 | 25 | POST | `TareasApi.crear(int usuarioId, String titulo)` → `Tarea` (201) | id 51; cabeceras y cuerpo; tras crear, `listar(7)` devuelve 6 (persistencia) |
| k4 | 30 | PUT + DELETE | `alternar(Tarea tarea)` (PUT con `completed` invertido, 200) y `eliminar(int id)` (`Future<void>`, 200) | `PUT /todos/32` con `"completed":true`; `DELETE /todos/35`; luego `obtener(35)` → 404 |
| k5 | 30 | todo | `main` que ejecuta el flujo y produce **exactamente** la salida de abajo | salida exacta, 7 peticiones en orden (GET, POST, PUT, DELETE, GET 404, GET) |

Salida esperada de k5:
```
Pendientes de la estudiante 7: 3 de 5
Creada #51: Estudiar los códigos de estado
Completada #32: Repasar async y await
Eliminada #35
No se pudo consultar #35 -> Error 404: Tarea no encontrada
Pendientes de la estudiante 7: 2 de 5
```

Solución de referencia (núcleo; se verifica con el evaluador y debe contrastarse con Dart 3.14):
```dart
import 'dart:convert';

import 'package:http/http.dart' as http;

class ApiException implements Exception {
  final int statusCode;
  final String mensaje;

  const ApiException(this.statusCode, this.mensaje);

  @override
  String toString() => 'Error $statusCode: $mensaje';
}

class Tarea {
  final int id;
  final int usuarioId;
  final String titulo;
  final bool completada;

  const Tarea({
    required this.id,
    required this.usuarioId,
    required this.titulo,
    required this.completada,
  });

  factory Tarea.fromJson(Map<String, dynamic> json) {
    return switch (json) {
      {
        'id': int id,
        'userId': int usuarioId,
        'title': String titulo,
        'completed': bool completada,
      } =>
        Tarea(id: id, usuarioId: usuarioId, titulo: titulo, completada: completada),
      _ => throw const FormatException('JSON de tarea inválido'),
    };
  }

  Map<String, dynamic> toJson() =>
      {'id': id, 'userId': usuarioId, 'title': titulo, 'completed': completada};

  Tarea copyWith({bool? completada}) => Tarea(
        id: id,
        usuarioId: usuarioId,
        titulo: titulo,
        completada: completada ?? this.completada,
      );
}

class TareasApi {
  static const _base = 'https://jsonplaceholder.typicode.com/todos';
  static const _cabeceras = <String, String>{
    'Content-Type': 'application/json; charset=UTF-8',
  };

  Future<List<Tarea>> listar(int usuarioId) async {
    final response = await http.get(Uri.parse('$_base?userId=$usuarioId'));
    if (response.statusCode != 200) {
      throw ApiException(response.statusCode, 'No se pudieron cargar las tareas');
    }
    final datos = jsonDecode(response.body) as List<dynamic>;
    return datos.map((e) => Tarea.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<Tarea> obtener(int id) async {
    final response = await http.get(Uri.parse('$_base/$id'));
    if (response.statusCode != 200) {
      throw ApiException(response.statusCode, 'Tarea no encontrada');
    }
    return Tarea.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }

  Future<Tarea> crear(int usuarioId, String titulo) async {
    final response = await http.post(
      Uri.parse(_base),
      headers: _cabeceras,
      body: jsonEncode({'userId': usuarioId, 'title': titulo, 'completed': false}),
    );
    if (response.statusCode != 201) {
      throw ApiException(response.statusCode, 'No se pudo crear la tarea');
    }
    return Tarea.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }

  Future<Tarea> alternar(Tarea tarea) async {
    final cambiada = tarea.copyWith(completada: !tarea.completada);
    final response = await http.put(
      Uri.parse('$_base/${tarea.id}'),
      headers: _cabeceras,
      body: jsonEncode(cambiada.toJson()),
    );
    if (response.statusCode != 200) {
      throw ApiException(response.statusCode, 'No se pudo actualizar la tarea');
    }
    return Tarea.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }

  Future<void> eliminar(int id) async {
    final response = await http.delete(Uri.parse('$_base/$id'), headers: _cabeceras);
    if (response.statusCode != 200) {
      throw ApiException(response.statusCode, 'No se pudo eliminar la tarea');
    }
  }
}

String resumen(List<Tarea> tareas) {
  final pendientes = tareas.where((t) => !t.completada).length;
  return 'Pendientes de la estudiante 7: $pendientes de ${tareas.length}';
}

Future<void> main() async {
  final api = TareasApi();
  var tareas = await api.listar(7);
  print(resumen(tareas));

  final nueva = await api.crear(7, 'Estudiar los códigos de estado');
  print('Creada #${nueva.id}: ${nueva.titulo}');

  final repaso = tareas.firstWhere((t) => t.id == 32);
  final hecha = await api.alternar(repaso);
  print('Completada #${hecha.id}: ${hecha.titulo}');

  await api.eliminar(35);
  print('Eliminada #35');

  try {
    await api.obtener(35);
  } on ApiException catch (e) {
    print('No se pudo consultar #35 -> $e');
  }

  tareas = await api.listar(7);
  print(resumen(tareas));
}
```
Nota: en k5 se cuenta "5" al final porque se creó la 51 y se eliminó la 35 (31, 32, 33, 34, 51).

---

## 11. Plan de pruebas (FASE 2)

`npm test` ejecuta los tres scripts; deben terminar sin fallos antes de compilar.

### 11.1 `scripts/probar-evaluador.ts`
- **Las 92 pruebas actuales sin modificar.**
- Pruebas nuevas (objetivo ≥ 75), cada una con salida esperada o tipo de error y patrón del mensaje:

| grupo | casos (resumen) |
|---|---|
| Async y orden (12) | `async` corre hasta el primer `await` (1 2 3); `Future.delayed` con valor; `await` en bucle; `Future.value(...).then(print)` después de un `print` síncrono; microtarea antes que temporizador; `Future.wait` (tiempo = máximo); `.catchError`; `.whenComplete`; método `async` en una clase; lambda `async`; getter `async`; `void main() async` |
| Errores async (10) | `await` sin `async`; `int f() async`; retorno incompatible en `Future<int>`; `Future<String>` a `String`; `.length` sobre `Future<String>` (sugiere `await`); `print(f())` → `Instance of 'Future<String>'`; error no capturado → `Unhandled exception`; excepción dentro de `async` capturada con `try` en el llamador; advertencia de `Future` no esperado; `TimeoutException` sin import |
| Imports y prefijos (5) | `http.get` sin import → mensaje con el import exacto; import sin prefijo (`get(...)`); prefijo distinto (`as red`); `jsonDecode` sin `dart:convert`; import desconocido → advertencia |
| Uri (6) | `Uri.parse` y propiedades; `Uri.https` con consulta; `queryParameters` con `int` → error de ejecución; `toString`; interpolación de id en la ruta; `String` donde va `Uri` → compilación |
| JSON (12) | `jsonEncode` de mapa/lista/anidado/`null`/`double` (`2.0`); formato sin espacios; `toJson()` automático; objeto sin `toJson` → `JsonUnsupportedObjectError`; `jsonDecode` objeto → `Map<String, dynamic>`; lista → `List<dynamic>`; entero vs decimal; JSON inválido → `FormatException`; `as Map<String, String>` falla; `as List<Map<String, dynamic>>` falla; `.cast<Map<String, dynamic>>()` funciona |
| HTTP con servidor (16) | GET objeto 200 / 404; GET lista y filtro; POST 201 con id; POST sin `Content-Type` → `{id}`; POST con `Map` y cabecera JSON → `StateError`; POST con `Map<String, String>` sin cabecera → formulario; PUT 200 / 404; PATCH fusiona; DELETE `{}`; persistencia (POST → GET lista); sin persistencia (no cambia); headers en minúsculas; `reasonPhrase`; host desconocido → `ClientException`; latencia reflejada en `salidaT` |
| Fallos (6) | sin conexión → `ClientException` capturada con `on http.ClientException`; regla 500; `json-invalido` → `FormatException`; `lento` + `.timeout` → `TimeoutException`; orden de `on`; `finally` tras `await` |
| Patrones (12) | patrón de mapa válido; clave extra; clave faltante → `_`; tipo distinto → `_`; `double` vs entero JSON; mapa anidado; patrón de lista; `if-case` con `when`; sentencia `switch` con patrones; `switch` sin `_` sobre mapa → compilación; variable repetida → compilación; `fromJson` de la documentación completo |
| Validación (4) | `validarEjercicio` con escenario; con `peticiones` esperadas (cuerpo JSON comparado como objeto, cabecera sin distinguir mayúsculas); falla si falta la cabecera; falla si el método es otro |

### 11.2 `scripts/probar-servidor.ts` (≥ 25)
Contrato de la tabla 8.1 (cada fila), escenarios (latencia, sin conexión, cada efecto de regla), persistencia
activada/desactivada, ids nuevos, filtros por consulta, determinismo de los datos semilla (ids y títulos fijos del
guion) y reinicio.

### 11.3 `scripts/probar-contenido.ts`
Cada ejemplo produce su `espera` con su escenario; cada reto, ejercicio y paso del caso: la **solución pasa** y la
**plantilla no**; la salida de k5 coincide con la del guion; las soluciones de las actividades de análisis (p5) se
comprueban ejecutando el código del enunciado.

### 11.4 Verificación manual (checklist de la skill)
`npm run build` sin errores de TypeScript; prueba de la compilación con `servir.js`; consola limpia; cada actividad
bien y mal, pistas, "Ver respuesta", recarga conserva progreso; móvil 375 px y 360 px; modo oscuro; teclado (editor,
pestañas del inspector, controles del panel); `prefers-reduced-motion`. **Contraste con Dart 3.14 real** (DartPad o
SDK) de todos los ejemplos sin red y de los mensajes de `jsonEncode`/`jsonDecode`; en esta máquina no hay SDK de
Dart, así que queda como punto a verificar por el docente.

### 11.5 `REVISIONES.md`
Se crea en la FASE 2 con la tabla de rondas de revisión del experto: `| Ronda | Fecha | Solicitud | Cambios
realizados | Commit |`, empezando por la ronda 0 (construcción inicial).

---

## 12. Decisiones a confirmar (con recomendación)

| # | Decisión | Opciones | Recomendación |
|---|---|---|---|
| D1 | URL que atiende el servidor simulado | (a) `https://jsonplaceholder.typicode.com`, como las recetas; (b) un host ficticio (`https://api.konrad.test`) | **(a)**: el código es idéntico al de la documentación y funciona tal cual en Flutter contra el servicio real; se aclara que los datos del simulador están en español y difieren. |
| D2 | Persistencia de los cambios | (a) siempre como JSONPlaceholder (no guarda); (b) siempre guarda; (c) interruptor | **(c)**: apagado en teoría y Práctica 2 (fiel a la documentación: POST devuelve 101 y no guarda), encendido en el caso integrador (para ver el CRUD completo y el 404 tras borrar). Con persistencia apagada el Tu turno de POST muestra id 51 para `/todos`. |
| D3 | Cómo ejecutar `async`/`await` | (a) intérprete con generadores + bucle de eventos y reloj virtual (orden real de Dart); (b) `await` "instantáneo" síncrono (más simple, pero el orden de los `print` no sería el de Dart) | **(a)**: el orden de ejecución es un objetivo de aprendizaje (p5, línea de tiempo). Costo: refactor mecánico del intérprete (`yield*`); las 92 pruebas actuales lo protegen. |
| D4 | API real opcional | (a) ninguna; (b) botón "Copiar código y abrir DartPad"; (c) modo "servidor real" en el Explorador HTTP con `fetch` del navegador | **(b)** en el laboratorio (DartPad admite el paquete `http`) y, si se quiere, **(c)** solo en el Explorador, desactivado por defecto y nunca en actividades evaluadas. |
| D5 | Widgets de Flutter | (a) simular `FutureBuilder` y las pantallas con componentes React; (b) intentar un mini-renderizador de widgets | **(a)**: el foco es HTTP; un renderizador de widgets excede el alcance. El código de los widgets se muestra tal cual de las recetas. |
| D6 | Importación de Material en los ejemplos de UI | (a) `package:material_ui/material_ui.dart` (receta actual, Flutter 3.50); (b) `package:flutter/material.dart` | **(a)** como en la documentación, con un callout que explica (b) para proyectos existentes. |
| D7 | PATCH y `.timeout` | incluir o no | **Incluir ambos como ampliación** (sección PUT y Errores), sin actividades evaluadas obligatorias sobre PATCH. |
| D8 | Tamaño del recurso `/todos` | 50 (5 por usuario) o 200 (como el real) | **50**: listas cortas que caben en el teléfono y salidas de prueba legibles. |
| D9 | Duración y puntaje | 3 bloques: 95 + 100 + 130 = 325 pts; 120–150 min | Mantener; ajustar tras la primera ronda de revisión. |

---

## 13. Referencias (APA 7)

- Google. (s. f.). *Fetch data from the internet*. Flutter. https://docs.flutter.dev/cookbook/networking/fetch-data
- Google. (s. f.). *Send data to the internet*. Flutter. https://docs.flutter.dev/cookbook/networking/send-data
- Google. (s. f.). *Update data over the internet*. Flutter. https://docs.flutter.dev/cookbook/networking/update-data
- Google. (s. f.). *Delete data on the internet*. Flutter. https://docs.flutter.dev/cookbook/networking/delete-data
- Google. (s. f.). *Asynchronous programming: futures, async, await*. Dart. https://dart.dev/libraries/async/async-await
- Google. (s. f.). *Patterns*. Dart. https://dart.dev/language/patterns
- Google. (s. f.). *FutureBuilder class*. Flutter API. https://api.flutter.dev/flutter/widgets/FutureBuilder-class.html
- Dart Team. (s. f.). *http* (versión 1.6.0) [Paquete de software]. pub.dev. https://pub.dev/packages/http
- Typicode. (s. f.). *JSONPlaceholder*. https://jsonplaceholder.typicode.com/
