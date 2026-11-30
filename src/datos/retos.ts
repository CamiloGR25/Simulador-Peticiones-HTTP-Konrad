/* Retos "Tu turno" de cada tema de la explicación.
   Práctica inmediata, sin puntaje: el estudiante completa el código y lo verifica.
   En `consigna` y `pista`, el texto entre `comillas invertidas` se muestra como código.
   scripts/probar-contenido.ts verifica que la solución pasa y la plantilla no. */
import type { PruebaDart, RequisitoDart } from '@/dart'

export interface Reto {
  consigna: string
  plantilla: string
  solucion: string
  pruebas: PruebaDart[]
  requisitos?: RequisitoDart[]
  pista: string
}

const c = (s: string) => s.replace(/^\n/, '')
const CT_JSON = /application\/json/i
const USA_AWAIT: RequisitoDart = { patron: /\bawait\b/, mensaje: 'Usas await para esperar la respuesta' }
const USA_URI: RequisitoDart = { patron: /Uri\.(parse|https)\(/, mensaje: 'Construyes la URL con Uri.parse o Uri.https' }

const TAREA = `class Tarea {
  final int id;
  final int usuarioId;
  final String titulo;
  final bool completada;

  const Tarea({required this.id, required this.usuarioId, required this.titulo, required this.completada});

  factory Tarea.fromJson(Map<String, dynamic> json) {
    return switch (json) {
      {'id': int id, 'userId': int usuarioId, 'title': String titulo, 'completed': bool completada} =>
        Tarea(id: id, usuarioId: usuarioId, titulo: titulo, completada: completada),
      _ => throw const FormatException('JSON de tarea inválido'),
    };
  }

  Map<String, dynamic> toJson() => {'id': id, 'userId': usuarioId, 'title': titulo, 'completed': completada};
}
`

const IMPORTS = "import 'dart:convert';\n\nimport 'package:http/http.dart' as http;\n"

export const RETOS: Record<string, Reto> = {
  'http-json': {
    consigna: 'Decodifica `respuesta` e imprime `Tarea 32: Repasar async y await (pendiente)` (si `completed` fuera true diría `hecha`). Luego imprime el JSON del mapa `{\'title\': \'Leer la receta GET\', \'completed\': true}`.',
    plantilla: c(`
import 'dart:convert';

void main() {
  const respuesta = '{"userId": 7, "id": 32, "title": "Repasar async y await", "completed": false}';
  // 1. Decodifica la respuesta en un Map<String, dynamic>

  // 2. Imprime: Tarea 32: Repasar async y await (pendiente)

  // 3. Imprime el JSON de {'title': 'Leer la receta GET', 'completed': true}
}
`),
    solucion: c(`
import 'dart:convert';

void main() {
  const respuesta = '{"userId": 7, "id": 32, "title": "Repasar async y await", "completed": false}';
  final datos = jsonDecode(respuesta) as Map<String, dynamic>;
  final estado = datos['completed'] == true ? 'hecha' : 'pendiente';
  print('Tarea \${datos['id']}: \${datos['title']} ($estado)');
  print(jsonEncode({'title': 'Leer la receta GET', 'completed': true}));
}
`),
    requisitos: [
      { patron: /jsonDecode\(/, mensaje: 'Usas jsonDecode para leer el texto JSON' },
      { patron: /jsonEncode\(/, mensaje: 'Usas jsonEncode para producir el texto JSON' },
    ],
    pruebas: [{ nombre: 'main() imprime las dos líneas pedidas', codigo: 'main();', esperado: ['Tarea 32: Repasar async y await (pendiente)', '{"title":"Leer la receta GET","completed":true}'] }],
    pista: "`final datos = jsonDecode(respuesta) as Map<String, dynamic>;` y luego `datos['title']`. Para el estado: `datos['completed'] == true ? 'hecha' : 'pendiente'`.",
  },

  async: {
    consigna: 'Completa `consultarSaldo()` para que espere 600 ms con `Future.delayed` y devuelva `25000`. En `main` imprime `Consultando saldo...`, luego `Puedes seguir navegando` **antes** de que llegue el saldo, y al final `Saldo: 25000`.',
    plantilla: c(`
Future<int> consultarSaldo() async {
  // Espera 600 ms y devuelve 25000
  return 0;
}

Future<void> main() async {
  print('Consultando saldo...');
  // Llama a consultarSaldo() sin esperar todavía, imprime 'Puedes seguir navegando'
  // y después espera el saldo para imprimir 'Saldo: 25000'
}
`),
    solucion: c(`
Future<int> consultarSaldo() async {
  await Future.delayed(const Duration(milliseconds: 600));
  return 25000;
}

Future<void> main() async {
  print('Consultando saldo...');
  final saldo = consultarSaldo();
  print('Puedes seguir navegando');
  print('Saldo: \${await saldo}');
}
`),
    requisitos: [
      { patron: /Future\.delayed\(/, mensaje: 'Simulas la espera con Future.delayed' },
      USA_AWAIT,
    ],
    pruebas: [{ nombre: 'main() imprime en ese orden y espera al menos 600 ms', codigo: 'main();', esperado: ['Consultando saldo...', 'Puedes seguir navegando', 'Saldo: 25000'], tiempoMin: 600 }],
    pista: 'Guarda el Future en una variable (`final saldo = consultarSaldo();`), imprime el mensaje y después usa `await saldo`.',
  },

  get: {
    consigna: "Completa `obtenerPost(int id)`: haz GET a `https://jsonplaceholder.typicode.com/posts/$id`; si el código es 200 devuelve `Post.fromJson(...)`; si no, lanza `Exception('No se encontró el post $id')`.",
    plantilla: c(`${IMPORTS}
class Post {
  final int id;
  final String title;

  const Post({required this.id, required this.title});

  factory Post.fromJson(Map<String, dynamic> json) {
    return switch (json) {
      {'id': int id, 'title': String title} => Post(id: id, title: title),
      _ => throw const FormatException('JSON de post inválido'),
    };
  }
}

Future<Post> obtenerPost(int id) async {
  // Completa: GET, revisar statusCode, convertir o lanzar
  throw UnimplementedError('Completa obtenerPost');
}

Future<void> main() async {
  final post = await obtenerPost(3);
  print(post.title);
}
`),
    solucion: c(`${IMPORTS}
class Post {
  final int id;
  final String title;

  const Post({required this.id, required this.title});

  factory Post.fromJson(Map<String, dynamic> json) {
    return switch (json) {
      {'id': int id, 'title': String title} => Post(id: id, title: title),
      _ => throw const FormatException('JSON de post inválido'),
    };
  }
}

Future<Post> obtenerPost(int id) async {
  final response = await http.get(Uri.parse('https://jsonplaceholder.typicode.com/posts/$id'));
  if (response.statusCode == 200) {
    return Post.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  } else {
    throw Exception('No se encontró el post $id');
  }
}

Future<void> main() async {
  final post = await obtenerPost(3);
  print(post.title);
}
`),
    requisitos: [USA_AWAIT, USA_URI, { patron: /statusCode/, mensaje: 'Revisas response.statusCode' }],
    pruebas: [
      { nombre: 'obtenerPost(3) trae «Cómo leer un código de estado» con GET /posts/3', codigo: 'final p = await obtenerPost(3);\nprint(p.title);', esperado: 'Cómo leer un código de estado', peticiones: [{ metodo: 'GET', ruta: '/posts/3' }] },
      { nombre: 'obtenerPost(999) lanza la excepción pedida', codigo: "try {\n  await obtenerPost(999);\n  print('sin error');\n} catch (e) {\n  print(e);\n}", esperado: 'Exception: No se encontró el post 999' },
    ],
    pista: 'Copia la estructura de `fetchAlbum`: `final response = await http.get(Uri.parse(...$id));`, luego `if (response.statusCode == 200) { return Post.fromJson(...); }` y `throw Exception(...)`.',
  },

  modelos: {
    consigna: "Completa `Tarea.fromJson` con un `switch` y un patrón de mapa (claves JSON `id`, `userId`, `title`, `completed`; si no coincide, `throw const FormatException('JSON de tarea inválido')`) y `toJson()`, que devuelve `{'id': ..., 'userId': ..., 'title': ..., 'completed': ...}`.",
    plantilla: c(`
import 'dart:convert';

class Tarea {
  final int id;
  final int usuarioId;
  final String titulo;
  final bool completada;

  const Tarea({required this.id, required this.usuarioId, required this.titulo, required this.completada});

  factory Tarea.fromJson(Map<String, dynamic> json) {
    // Usa return switch (json) { {...} => Tarea(...), _ => throw ... };
    throw UnimplementedError('Completa fromJson');
  }

  Map<String, dynamic> toJson() => {};
}

void main() {
  final t = Tarea.fromJson({'userId': 7, 'id': 32, 'title': 'Repasar async y await', 'completed': false});
  print(jsonEncode(t));
}
`),
    solucion: c(`
import 'dart:convert';

${TAREA}
void main() {
  final t = Tarea.fromJson({'userId': 7, 'id': 32, 'title': 'Repasar async y await', 'completed': false});
  print(jsonEncode(t));
}
`),
    requisitos: [
      { patron: /switch\s*\(\s*json\s*\)/, mensaje: 'Usas switch (json) con patrones' },
      { patron: /_\s*=>/, mensaje: 'Incluyes el caso comodín _' },
    ],
    pruebas: [
      { nombre: 'Un JSON válido crea la tarea #32 pendiente', codigo: "final t = Tarea.fromJson({'userId': 7, 'id': 32, 'title': 'Repasar async y await', 'completed': false});\nprint('Tarea #\${t.id} \${t.completada ? 'hecha' : 'pendiente'}');", esperado: 'Tarea #32 pendiente' },
      { nombre: 'Si falta completed se lanza FormatException', codigo: "try {\n  Tarea.fromJson({'userId': 7, 'id': 32, 'title': 'x'});\n  print('sin error');\n} on FormatException {\n  print('FormatException');\n}", esperado: 'FormatException' },
      { nombre: 'Una clave extra no impide crear la tarea', codigo: "print(Tarea.fromJson({'userId': 7, 'id': 33, 'title': 'Instalar http', 'completed': true, 'prioridad': 'alta'}).titulo);", esperado: 'Instalar http' },
      { nombre: 'jsonEncode(tarea) produce el JSON con las claves en inglés', codigo: "print(jsonEncode(const Tarea(id: 1, usuarioId: 7, titulo: 'A', completada: true)));", esperado: '{"id":1,"userId":7,"title":"A","completed":true}' },
    ],
    pista: "Copia la forma de `Album.fromJson`: `{'id': int id, 'userId': int usuarioId, 'title': String titulo, 'completed': bool completada} => Tarea(...)`. La clave JSON y el nombre del campo pueden ser distintos.",
  },

  post: {
    consigna: "Completa `crearTarea(String titulo)`: POST a `https://jsonplaceholder.typicode.com/todos` con la cabecera `Content-Type: application/json; charset=UTF-8` y el cuerpo `{'userId': 7, 'title': titulo, 'completed': false}`. Si el código es 201 devuelve `Tarea.fromJson(...)`; si no, lanza una `Exception`.",
    plantilla: c(`${IMPORTS}
${TAREA}
Future<Tarea> crearTarea(String titulo) async {
  // POST con cabecera y cuerpo JSON; 201 → Tarea.fromJson
  throw UnimplementedError('Completa crearTarea');
}

Future<void> main() async {
  final t = await crearTarea('Leer la receta POST');
  print('Creada #\${t.id}: \${t.titulo}');
}
`),
    solucion: c(`${IMPORTS}
${TAREA}
Future<Tarea> crearTarea(String titulo) async {
  final response = await http.post(
    Uri.parse('https://jsonplaceholder.typicode.com/todos'),
    headers: <String, String>{'Content-Type': 'application/json; charset=UTF-8'},
    body: jsonEncode({'userId': 7, 'title': titulo, 'completed': false}),
  );
  if (response.statusCode == 201) {
    return Tarea.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  } else {
    throw Exception('No se pudo crear la tarea');
  }
}

Future<void> main() async {
  final t = await crearTarea('Leer la receta POST');
  print('Creada #\${t.id}: \${t.titulo}');
}
`),
    requisitos: [USA_AWAIT, { patron: /jsonEncode\(/, mensaje: 'Codificas el cuerpo con jsonEncode' }, { patron: /\b201\b/, mensaje: 'Compruebas el código 201 (Created)' }],
    pruebas: [
      {
        nombre: 'Crea la tarea #51 con POST /todos, cabecera JSON y el cuerpo pedido',
        codigo: "final t = await crearTarea('Leer la receta POST');\nprint('Creada #\${t.id}: \${t.titulo}');",
        esperado: 'Creada #51: Leer la receta POST',
        peticiones: [{ metodo: 'POST', ruta: '/todos', cabeceras: { 'Content-Type': CT_JSON }, cuerpo: { userId: 7, title: 'Leer la receta POST', completed: false } }],
      },
      { nombre: 'Si el servidor responde 500 se lanza la excepción', escenario: { reglas: [{ metodo: 'POST', ruta: '/todos', efecto: 500 }] }, codigo: "try {\n  await crearTarea('x');\n  print('sin error');\n} catch (e) {\n  print('error');\n}", esperado: 'error' },
    ],
    pista: "Es GET más dos argumentos: `headers: <String, String>{'Content-Type': 'application/json; charset=UTF-8'}` y `body: jsonEncode({...})`. El código de éxito es 201.",
  },

  put: {
    consigna: 'Completa `completar(Tarea tarea)`: PUT a `/todos/${tarea.id}` con la cabecera JSON y la tarea completa en el cuerpo, pero con `completed: true`. Si el código es 200 devuelve `Tarea.fromJson(...)`; si no, lanza una `Exception`.',
    plantilla: c(`${IMPORTS}
${TAREA}
Future<Tarea> completar(Tarea tarea) async {
  // PUT a /todos/{id} con la tarea completa y completed: true
  return tarea;
}

Future<void> main() async {
  const t = Tarea(id: 32, usuarioId: 7, titulo: 'Repasar async y await', completada: false);
  final hecha = await completar(t);
  print('Tarea #\${hecha.id} \${hecha.completada ? 'completada' : 'pendiente'}');
}
`),
    solucion: c(`${IMPORTS}
${TAREA}
Future<Tarea> completar(Tarea tarea) async {
  final cambiada = Tarea(id: tarea.id, usuarioId: tarea.usuarioId, titulo: tarea.titulo, completada: true);
  final response = await http.put(
    Uri.parse('https://jsonplaceholder.typicode.com/todos/\${tarea.id}'),
    headers: <String, String>{'Content-Type': 'application/json; charset=UTF-8'},
    body: jsonEncode(cambiada.toJson()),
  );
  if (response.statusCode == 200) {
    return Tarea.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  } else {
    throw Exception('No se pudo actualizar la tarea \${tarea.id}');
  }
}

Future<void> main() async {
  const t = Tarea(id: 32, usuarioId: 7, titulo: 'Repasar async y await', completada: false);
  final hecha = await completar(t);
  print('Tarea #\${hecha.id} \${hecha.completada ? 'completada' : 'pendiente'}');
}
`),
    requisitos: [USA_AWAIT, { patron: /http\.put\(/, mensaje: 'Usas http.put' }],
    pruebas: [{
      nombre: 'La tarea 32 queda completada con PUT /todos/32',
      codigo: 'main();', esperado: 'Tarea #32 completada',
      peticiones: [{ metodo: 'PUT', ruta: '/todos/32', cabeceras: { 'Content-Type': CT_JSON }, cuerpo: { completed: true, title: 'Repasar async y await', userId: 7 } }],
    }],
    pista: 'Crea una copia con `completada: true`, envíala con `body: jsonEncode(copia.toJson())` y la URL `.../todos/${tarea.id}`. Éxito = 200.',
  },

  delete: {
    consigna: "Completa `eliminarPost(int id)`: DELETE a `https://jsonplaceholder.typicode.com/posts/$id`. Si el código no es 200, lanza `Exception('No se pudo eliminar el post $id')`.",
    plantilla: c(`
import 'package:http/http.dart' as http;

Future<void> eliminarPost(int id) async {
  // DELETE y revisar el código
}

Future<void> main() async {
  await eliminarPost(4);
  print('Post 4 eliminado');
}
`),
    solucion: c(`
import 'package:http/http.dart' as http;

Future<void> eliminarPost(int id) async {
  final response = await http.delete(Uri.parse('https://jsonplaceholder.typicode.com/posts/$id'));
  if (response.statusCode != 200) {
    throw Exception('No se pudo eliminar el post $id');
  }
}

Future<void> main() async {
  await eliminarPost(4);
  print('Post 4 eliminado');
}
`),
    requisitos: [USA_AWAIT],
    pruebas: [
      { nombre: 'eliminarPost(4) hace DELETE /posts/4', codigo: 'await eliminarPost(4);\nprint(\'Post 4 eliminado\');', esperado: 'Post 4 eliminado', peticiones: [{ metodo: 'DELETE', ruta: '/posts/4' }] },
      { nombre: 'Si el servidor responde 500 se lanza la excepción pedida', escenario: { reglas: [{ metodo: 'DELETE', ruta: '/posts/4', efecto: 500 }] }, codigo: "try {\n  await eliminarPost(4);\n  print('sin error');\n} catch (e) {\n  print(e);\n}", esperado: 'Exception: No se pudo eliminar el post 4' },
    ],
    pista: 'Es como GET pero con `http.delete(...)` y sin `jsonDecode`: solo revisa `response.statusCode != 200` y lanza.',
  },

  errores: {
    consigna: "Completa `cargarTitulo(int id)` para que devuelva el título del post o un mensaje: `Sin conexión. Revisa tu red.` si hay `ClientException`, `Respuesta inválida del servidor.` si hay `FormatException` y `Error 500 del servidor.` (con el código real) si el código no es 200.",
    plantilla: c(`${IMPORTS}
Future<String> cargarTitulo(int id) async {
  // Agrega try / on ... y revisa el statusCode
  final response = await http.get(Uri.parse('https://jsonplaceholder.typicode.com/posts/$id'));
  return response.body;
}

Future<void> main() async {
  print(await cargarTitulo(3));
}
`),
    solucion: c(`${IMPORTS}
Future<String> cargarTitulo(int id) async {
  try {
    final response = await http.get(Uri.parse('https://jsonplaceholder.typicode.com/posts/$id'));
    if (response.statusCode != 200) {
      return 'Error \${response.statusCode} del servidor.';
    }
    final datos = jsonDecode(response.body) as Map<String, dynamic>;
    return datos['title'] as String;
  } on http.ClientException {
    return 'Sin conexión. Revisa tu red.';
  } on FormatException {
    return 'Respuesta inválida del servidor.';
  }
}

Future<void> main() async {
  print(await cargarTitulo(3));
}
`),
    requisitos: [{ patron: /\btry\b/, mensaje: 'Usas try' }, { patron: /on\s+(http\.)?ClientException/, mensaje: 'Capturas ClientException con on' }, { patron: /on\s+FormatException/, mensaje: 'Capturas FormatException con on' }],
    pruebas: [
      { nombre: 'Con el servidor normal devuelve el título', codigo: 'print(await cargarTitulo(3));', esperado: 'Cómo leer un código de estado' },
      { nombre: 'Sin conexión devuelve el mensaje de red', escenario: { sinConexion: true }, codigo: 'print(await cargarTitulo(3));', esperado: 'Sin conexión. Revisa tu red.' },
      { nombre: 'Con error 500 devuelve el mensaje con el código', escenario: { reglas: [{ ruta: '/posts/*', efecto: 500 }] }, codigo: 'print(await cargarTitulo(3));', esperado: 'Error 500 del servidor.' },
      { nombre: 'Con JSON inválido devuelve el mensaje de respuesta inválida', escenario: { reglas: [{ ruta: '/posts/3', efecto: 'json-invalido' }] }, codigo: 'print(await cargarTitulo(3));', esperado: 'Respuesta inválida del servidor.' },
    ],
    pista: 'Envuelve todo en `try { ... } on http.ClientException { return ...; } on FormatException { return ...; }` y, dentro del try, si `statusCode != 200` devuelve el mensaje de error.',
  },
}
