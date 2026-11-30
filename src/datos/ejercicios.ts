/* Ejercicios de código (Práctica 2) y caso práctico integrador (Konrad Pendientes).
   Cada uno tiene plantilla, solución de referencia, pruebas ocultas (con escenario del servidor
   y peticiones esperadas) y requisitos. scripts/probar-contenido.ts verifica que la solución pasa
   y la plantilla no. */
import type { PruebaDart, RequisitoDart } from '@/dart'
import type { Escenario } from '@/servidor/tipos'

export interface DefEjercicio { plantilla: string; solucion: string; pruebas: PruebaDart[]; requisitos?: RequisitoDart[]; alto?: string; archivo?: string; escenario?: Escenario }

const c = (s: string) => s.replace(/^\n/, '')
const CT_JSON = /application\/json/i
const IMPORTS = "import 'dart:convert';\n\nimport 'package:http/http.dart' as http;\n"
const AWAIT: RequisitoDart = { patron: /\bawait\b/, mensaje: 'Usas await para esperar la respuesta' }
const SWITCH: RequisitoDart = { patron: /switch\s*\(\s*json\s*\)[\s\S]*_\s*=>/, mensaje: 'fromJson usa switch con patrón de mapa y caso _' }
const ERROR_500 = (ruta: string, codigo: string): PruebaDart => ({
  nombre: 'Si el servidor responde 500 se lanza una excepción',
  escenario: { reglas: [{ ruta, efecto: 500 }] },
  codigo: `try {\n  ${codigo}\n  print('sin error');\n} catch (e) {\n  print('excepción');\n}`,
  esperado: 'excepción',
})

/* ---------------- Práctica 2 ---------------- */

const POST_MODELO = `class Post {
  final int id;
  final String titulo;
  final String cuerpo;

  const Post({required this.id, required this.titulo, required this.cuerpo});

  factory Post.fromJson(Map<String, dynamic> json) {
    return switch (json) {
      {'id': int id, 'title': String titulo, 'body': String cuerpo} => Post(id: id, titulo: titulo, cuerpo: cuerpo),
      _ => throw const FormatException('JSON de post inválido'),
    };
  }
}
`

export const H1_GET: DefEjercicio = {
  plantilla: c(`${IMPORTS}
class Post {
  final int id;
  final String titulo;
  final String cuerpo;

  const Post({required this.id, required this.titulo, required this.cuerpo});

  factory Post.fromJson(Map<String, dynamic> json) {
    // Completa con switch (json) y un patrón de mapa (id, title, body)
    throw UnimplementedError('Completa fromJson');
  }
}

Future<Post> obtenerPost(int id) async {
  // GET https://jsonplaceholder.typicode.com/posts/$id
  throw UnimplementedError('Completa obtenerPost');
}

Future<void> main() async {
  final post = await obtenerPost(1);
  print('\${post.id} \${post.titulo}');
}
`),
  solucion: c(`${IMPORTS}
${POST_MODELO}
Future<Post> obtenerPost(int id) async {
  final response = await http.get(Uri.parse('https://jsonplaceholder.typicode.com/posts/$id'));
  if (response.statusCode == 200) {
    return Post.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  } else {
    throw Exception('No se encontró el post $id');
  }
}

Future<void> main() async {
  final post = await obtenerPost(1);
  print('\${post.id} \${post.titulo}');
}
`),
  requisitos: [AWAIT, SWITCH],
  pruebas: [
    { nombre: 'obtenerPost(1) hace GET /posts/1 y trae el post 1', codigo: "final p = await obtenerPost(1);\nprint('\${p.id} \${p.titulo}');", esperado: '1 Bienvenidos a Desarrollo Móvil', peticiones: [{ metodo: 'GET', ruta: '/posts/1' }] },
    { nombre: 'obtenerPost(999) lanza una excepción (404)', codigo: "try {\n  await obtenerPost(999);\n  print('sin error');\n} on Exception {\n  print('excepción');\n}", esperado: 'excepción' },
  ],
}

export const H2_LISTA: DefEjercicio = {
  plantilla: c(`${IMPORTS}
Future<List<String>> titulosDeAlbumes(int usuarioId) async {
  // GET /albums?userId=... y devuelve solo los títulos
  return [];
}

Future<void> main() async {
  final titulos = await titulosDeAlbumes(1);
  print(titulos);
}
`),
  solucion: c(`${IMPORTS}
Future<List<String>> titulosDeAlbumes(int usuarioId) async {
  final uri = Uri.https('jsonplaceholder.typicode.com', '/albums', {'userId': '$usuarioId'});
  final response = await http.get(uri);
  if (response.statusCode != 200) {
    throw Exception('No se pudieron cargar los álbumes');
  }
  final datos = jsonDecode(response.body) as List<dynamic>;
  return datos.map((e) => (e as Map<String, dynamic>)['title'] as String).toList();
}

Future<void> main() async {
  final titulos = await titulosDeAlbumes(1);
  print(titulos);
}
`),
  requisitos: [AWAIT, { patron: /as\s+List<dynamic>/, mensaje: 'Conviertes la respuesta con as List<dynamic>' }],
  pruebas: [
    { nombre: 'Para el usuario 1 trae 10 títulos con GET /albums?userId=1', codigo: 'final t = await titulosDeAlbumes(1);\nprint(t.length);\nprint(t.first);', esperado: ['10', 'Sesiones acústicas del campus'], peticiones: [{ metodo: 'GET', ruta: '/albums', consulta: { userId: '1' } }] },
    ERROR_500('/albums', 'await titulosDeAlbumes(1);'),
  ],
}

export const H3_POST: DefEjercicio = {
  plantilla: c(`${IMPORTS}
${POST_MODELO}
Future<Post> publicarPost(int usuarioId, String titulo, String cuerpo) async {
  // POST /posts con cabecera JSON y cuerpo {userId, title, body}; éxito = 201
  throw UnimplementedError('Completa publicarPost');
}

Future<void> main() async {
  final p = await publicarPost(7, 'Mi primer POST', 'Hola desde Flutter');
  print('Post #\${p.id}: \${p.titulo}');
}
`),
  solucion: c(`${IMPORTS}
${POST_MODELO}
Future<Post> publicarPost(int usuarioId, String titulo, String cuerpo) async {
  final response = await http.post(
    Uri.parse('https://jsonplaceholder.typicode.com/posts'),
    headers: <String, String>{'Content-Type': 'application/json; charset=UTF-8'},
    body: jsonEncode({'userId': usuarioId, 'title': titulo, 'body': cuerpo}),
  );
  if (response.statusCode == 201) {
    return Post.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  } else {
    throw Exception('No se pudo publicar el post');
  }
}

Future<void> main() async {
  final p = await publicarPost(7, 'Mi primer POST', 'Hola desde Flutter');
  print('Post #\${p.id}: \${p.titulo}');
}
`),
  requisitos: [AWAIT, { patron: /jsonEncode\(/, mensaje: 'Codificas el cuerpo con jsonEncode' }],
  pruebas: [
    {
      nombre: 'Publica con POST /posts, cabecera JSON y cuerpo {userId, title, body}; recibe 201 y el id 101',
      codigo: "final p = await publicarPost(7, 'Mi primer POST', 'Hola desde Flutter');\nprint('Post #\${p.id}: \${p.titulo}');",
      esperado: 'Post #101: Mi primer POST',
      peticiones: [{ metodo: 'POST', ruta: '/posts', cabeceras: { 'Content-Type': CT_JSON }, cuerpo: { userId: 7, title: 'Mi primer POST', body: 'Hola desde Flutter' } }],
    },
    ERROR_500('/posts', "await publicarPost(7, 'x', 'y');"),
  ],
}

const ALBUM = `class Album {
  final int id;
  final String title;

  const Album({required this.id, required this.title});

  factory Album.fromJson(Map<String, dynamic> json) {
    return switch (json) {
      {'id': int id, 'title': String title} => Album(id: id, title: title),
      _ => throw const FormatException('Failed to load album.'),
    };
  }
}
`

export const H4_PUT: DefEjercicio = {
  plantilla: c(`${IMPORTS}
${ALBUM}
Future<Album> renombrarAlbum(int id, String titulo) async {
  // PUT /albums/$id con cabecera JSON y {'title': titulo}; éxito = 200
  throw UnimplementedError('Completa renombrarAlbum');
}

Future<void> main() async {
  final a = await renombrarAlbum(7, 'Salsa en Chapinero (en vivo)');
  print('\${a.id}: \${a.title}');
}
`),
  solucion: c(`${IMPORTS}
${ALBUM}
Future<Album> renombrarAlbum(int id, String titulo) async {
  final response = await http.put(
    Uri.parse('https://jsonplaceholder.typicode.com/albums/$id'),
    headers: <String, String>{'Content-Type': 'application/json; charset=UTF-8'},
    body: jsonEncode({'title': titulo}),
  );
  if (response.statusCode == 200) {
    return Album.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  } else {
    throw Exception('No se pudo actualizar el álbum $id');
  }
}

Future<void> main() async {
  final a = await renombrarAlbum(7, 'Salsa en Chapinero (en vivo)');
  print('\${a.id}: \${a.title}');
}
`),
  requisitos: [AWAIT, { patron: /http\.put\(/, mensaje: 'Usas http.put' }],
  pruebas: [
    { nombre: 'Renombra con PUT /albums/7 y devuelve el álbum actualizado', codigo: "final a = await renombrarAlbum(7, 'Salsa en Chapinero (en vivo)');\nprint('\${a.id}: \${a.title}');", esperado: '7: Salsa en Chapinero (en vivo)', peticiones: [{ metodo: 'PUT', ruta: '/albums/7', cabeceras: { 'Content-Type': CT_JSON }, cuerpo: { title: 'Salsa en Chapinero (en vivo)' } }] },
    { nombre: 'Con un id inexistente (5000 → 404) lanza una excepción', codigo: "try {\n  await renombrarAlbum(5000, 'x');\n  print('sin error');\n} catch (e) {\n  print('excepción');\n}", esperado: 'excepción' },
  ],
}

export const H5_DELETE: DefEjercicio = {
  plantilla: c(`
import 'package:http/http.dart' as http;

Future<String> eliminarConMensaje(int id) async {
  // DELETE /posts/$id y devuelve el mensaje según lo que pase
  return '';
}

Future<void> main() async {
  print(await eliminarConMensaje(4));
}
`),
  solucion: c(`
import 'package:http/http.dart' as http;

Future<String> eliminarConMensaje(int id) async {
  try {
    final response = await http.delete(Uri.parse('https://jsonplaceholder.typicode.com/posts/$id'));
    if (response.statusCode == 200) return 'Post $id eliminado';
    if (response.statusCode == 404) return 'El post $id no existe';
    return 'Error del servidor (\${response.statusCode})';
  } on http.ClientException {
    return 'Sin conexión: intenta más tarde';
  }
}

Future<void> main() async {
  print(await eliminarConMensaje(4));
}
`),
  requisitos: [AWAIT, { patron: /on\s+(http\.)?ClientException/, mensaje: 'Capturas ClientException con on' }],
  pruebas: [
    { nombre: 'Éxito: «Post 4 eliminado» con DELETE /posts/4', codigo: 'print(await eliminarConMensaje(4));', esperado: 'Post 4 eliminado', peticiones: [{ metodo: 'DELETE', ruta: '/posts/4' }] },
    { nombre: '404: «El post 999 no existe»', codigo: 'print(await eliminarConMensaje(999));', esperado: 'El post 999 no existe' },
    { nombre: 'Sin conexión: «Sin conexión: intenta más tarde»', escenario: { sinConexion: true }, codigo: 'print(await eliminarConMensaje(4));', esperado: 'Sin conexión: intenta más tarde' },
    { nombre: '500: «Error del servidor (500)»', escenario: { reglas: [{ ruta: '/posts/*', efecto: 500 }] }, codigo: 'print(await eliminarConMensaje(4));', esperado: 'Error del servidor (500)' },
  ],
}

/* ---------------- Caso práctico: Konrad Pendientes ---------------- */

export const ESCENARIO_CASO: Escenario = { persistencia: true, latenciaMs: 300 }
const ESC = ESCENARIO_CASO

const K_API_EXC = `class ApiException implements Exception {
  final int statusCode;
  final String mensaje;

  const ApiException(this.statusCode, this.mensaje);

  @override
  String toString() => 'Error $statusCode: $mensaje';
}
`

const K_TAREA = `class Tarea {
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
`

const K_LEER = `  Future<List<Tarea>> listar(int usuarioId) async {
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
`

const K_CREAR = `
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
`

const K_ACTUALIZAR = `
  Future<Tarea> alternar(Tarea tarea) async {
    final cambiada = tarea.copyWith(completada: !tarea.completada);
    final response = await http.put(
      Uri.parse('$_base/\${tarea.id}'),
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
`

const api = (cuerpo: string) => `class TareasApi {
  static const _base = 'https://jsonplaceholder.typicode.com/todos';
  static const _cabeceras = <String, String>{
    'Content-Type': 'application/json; charset=UTF-8',
  };

${cuerpo}}
`

const K_MAIN = `String resumen(List<Tarea> tareas) {
  final pendientes = tareas.where((t) => !t.completada).length;
  return 'Pendientes de la estudiante 7: $pendientes de \${tareas.length}';
}

Future<void> main() async {
  final api = TareasApi();
  var tareas = await api.listar(7);
  print(resumen(tareas));

  final nueva = await api.crear(7, 'Estudiar los códigos de estado');
  print('Creada #\${nueva.id}: \${nueva.titulo}');

  final repaso = tareas.firstWhere((t) => t.id == 32);
  final hecha = await api.alternar(repaso);
  print('Completada #\${hecha.id}: \${hecha.titulo}');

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
`

export const SALIDA_CASO = [
  'Pendientes de la estudiante 7: 3 de 5',
  'Creada #51: Estudiar los códigos de estado',
  'Completada #32: Repasar async y await',
  'Eliminada #35',
  'No se pudo consultar #35 -> Error 404: Tarea no encontrada',
  'Pendientes de la estudiante 7: 2 de 5',
]

export const K1_MODELO: DefEjercicio = {
  escenario: ESC,
  plantilla: c(`
import 'dart:convert';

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
    // switch (json) con patrón de mapa: id, userId, title, completed
    throw UnimplementedError('Paso 1: fromJson');
  }

  Map<String, dynamic> toJson() => {};

  Tarea copyWith({bool? completada}) => this;
}

void main() {
  final t = Tarea.fromJson({'userId': 7, 'id': 32, 'title': 'Repasar async y await', 'completed': false});
  print(jsonEncode(t.copyWith(completada: true)));
}
`),
  solucion: c(`
import 'dart:convert';

${K_TAREA}
void main() {
  final t = Tarea.fromJson({'userId': 7, 'id': 32, 'title': 'Repasar async y await', 'completed': false});
  print(jsonEncode(t.copyWith(completada: true)));
}
`),
  requisitos: [SWITCH],
  pruebas: [
    { nombre: 'fromJson crea la tarea 32 de la usuaria 7', codigo: "final t = Tarea.fromJson({'userId': 7, 'id': 32, 'title': 'Repasar async y await', 'completed': false});\nprint('\${t.id} \${t.usuarioId} \${t.titulo} \${t.completada}');", esperado: '32 7 Repasar async y await false' },
    { nombre: 'Si falta una clave lanza FormatException', codigo: "try {\n  Tarea.fromJson({'id': 1});\n  print('sin error');\n} on FormatException {\n  print('FormatException');\n}", esperado: 'FormatException' },
    { nombre: 'jsonEncode(tarea) usa las claves id, userId, title y completed', codigo: "print(jsonEncode(const Tarea(id: 32, usuarioId: 7, titulo: 'Repasar async y await', completada: false)));", esperado: '{"id":32,"userId":7,"title":"Repasar async y await","completed":false}' },
    { nombre: 'copyWith crea una copia sin cambiar la original', codigo: "const a = Tarea(id: 32, usuarioId: 7, titulo: 'Repasar async y await', completada: false);\nfinal b = a.copyWith(completada: true);\nprint('\${a.completada} \${b.completada} \${b.titulo}');", esperado: 'false true Repasar async y await' },
  ],
}

export const K2_LEER: DefEjercicio = {
  escenario: ESC,
  plantilla: c(`${IMPORTS}
${K_TAREA}
// Paso 2: crea ApiException y la clase TareasApi con listar(usuarioId) y obtener(id)

Future<void> main() async {
}
`),
  solucion: c(`${IMPORTS}
${K_API_EXC}
${K_TAREA}
${api(K_LEER)}
Future<void> main() async {
  final tareas = await TareasApi().listar(7);
  print(tareas.length);
}
`),
  requisitos: [AWAIT, { patron: /implements\s+Exception/, mensaje: 'ApiException implementa Exception' }],
  pruebas: [
    { nombre: 'listar(7) trae las 5 tareas con GET /todos?userId=7', escenario: ESC, codigo: 'final ts = await TareasApi().listar(7);\nprint(ts.length);\nprint(ts.map((t) => t.id).toList());', esperado: ['5', '[31, 32, 33, 34, 35]'], peticiones: [{ metodo: 'GET', ruta: '/todos', consulta: { userId: '7' } }] },
    { nombre: 'obtener(999) lanza ApiException «Error 404: Tarea no encontrada»', escenario: ESC, codigo: 'try {\n  await TareasApi().obtener(999);\n} on ApiException catch (e) {\n  print(e);\n}', esperado: 'Error 404: Tarea no encontrada' },
    { nombre: 'Con error 500, listar lanza ApiException con statusCode 500', escenario: { ...ESC, reglas: [{ ruta: '/todos', efecto: 500 }] }, codigo: 'try {\n  await TareasApi().listar(7);\n} on ApiException catch (e) {\n  print(e.statusCode);\n}', esperado: '500' },
  ],
}

export const K3_CREAR: DefEjercicio = {
  escenario: ESC,
  plantilla: c(`${IMPORTS}
${K_API_EXC}
${K_TAREA}
${api(K_LEER + `
  // Paso 3: agrega crear(int usuarioId, String titulo) con POST (éxito = 201)
`)}
Future<void> main() async {
}
`),
  solucion: c(`${IMPORTS}
${K_API_EXC}
${K_TAREA}
${api(K_LEER + K_CREAR)}
Future<void> main() async {
  final t = await TareasApi().crear(7, 'Estudiar los códigos de estado');
  print('#\${t.id} \${t.titulo}');
}
`),
  requisitos: [{ patron: /jsonEncode\(/, mensaje: 'Codificas el cuerpo con jsonEncode' }],
  pruebas: [
    {
      nombre: 'crear(7, ...) hace POST /todos con cabecera y cuerpo JSON y devuelve la tarea #51',
      escenario: ESC,
      codigo: "final api = TareasApi();\nfinal t = await api.crear(7, 'Estudiar los códigos de estado');\nprint('#\${t.id} \${t.titulo} \${t.completada}');\nprint((await api.listar(7)).length);",
      esperado: ['#51 Estudiar los códigos de estado false', '6'],
      peticiones: [{ metodo: 'POST', ruta: '/todos', cabeceras: { 'Content-Type': CT_JSON }, cuerpo: { userId: 7, title: 'Estudiar los códigos de estado', completed: false } }],
    },
    { nombre: 'Con error 500 en el POST lanza ApiException', escenario: { ...ESC, reglas: [{ metodo: 'POST', ruta: '/todos', efecto: 500 }] }, codigo: "try {\n  await TareasApi().crear(7, 'x');\n} on ApiException catch (e) {\n  print(e.statusCode);\n}", esperado: '500' },
  ],
}

export const K4_ACTUALIZAR: DefEjercicio = {
  escenario: ESC,
  plantilla: c(`${IMPORTS}
${K_API_EXC}
${K_TAREA}
${api(K_LEER + K_CREAR + `
  // Paso 4: agrega alternar(Tarea tarea) con PUT y eliminar(int id) con DELETE
`)}
Future<void> main() async {
}
`),
  solucion: c(`${IMPORTS}
${K_API_EXC}
${K_TAREA}
${api(K_LEER + K_CREAR + K_ACTUALIZAR)}
Future<void> main() async {
  final api = TareasApi();
  final hecha = await api.alternar(await api.obtener(32));
  print(hecha.completada);
}
`),
  requisitos: [{ patron: /http\.put\(/, mensaje: 'alternar usa http.put' }, { patron: /http\.delete\(/, mensaje: 'eliminar usa http.delete' }],
  pruebas: [
    {
      nombre: 'alternar(32) envía PUT /todos/32 con completed: true; eliminar(35) hace DELETE y luego obtener(35) da 404',
      escenario: ESC,
      codigo: "final api = TareasApi();\nfinal h = await api.alternar(await api.obtener(32));\nprint('\${h.id} \${h.completada}');\nawait api.eliminar(35);\ntry {\n  await api.obtener(35);\n} on ApiException catch (e) {\n  print(e);\n}",
      esperado: ['32 true', 'Error 404: Tarea no encontrada'],
      peticiones: [{ metodo: 'PUT', ruta: '/todos/32', cabeceras: { 'Content-Type': CT_JSON }, cuerpo: { completed: true, title: 'Repasar async y await' } }, { metodo: 'DELETE', ruta: '/todos/35' }],
    },
    { nombre: 'eliminar(999) lanza ApiException «Error 404: No se pudo eliminar la tarea»', escenario: ESC, codigo: 'try {\n  await TareasApi().eliminar(999);\n} on ApiException catch (e) {\n  print(e);\n}', esperado: 'Error 404: No se pudo eliminar la tarea' },
  ],
}

export const K5_FLUJO: DefEjercicio = {
  escenario: ESC,
  alto: '320px',
  plantilla: c(`${IMPORTS}
${K_API_EXC}
${K_TAREA}
${api(K_LEER + K_CREAR + K_ACTUALIZAR)}
String resumen(List<Tarea> tareas) {
  final pendientes = tareas.where((t) => !t.completada).length;
  return 'Pendientes de la estudiante 7: $pendientes de \${tareas.length}';
}

Future<void> main() async {
  final api = TareasApi();
  // 1. Lista las tareas de la estudiante 7 e imprime resumen(tareas)
  // 2. Crea 'Estudiar los códigos de estado' e imprime: Creada #<id>: <título>
  // 3. Alterna la tarea 32 e imprime: Completada #<id>: <título>
  // 4. Elimina la 35 e imprime: Eliminada #35
  // 5. Intenta obtener la 35; captura ApiException e imprime: No se pudo consultar #35 -> <e>
  // 6. Vuelve a listar e imprime resumen(tareas)
}
`),
  solucion: c(`${IMPORTS}
${K_API_EXC}
${K_TAREA}
${api(K_LEER + K_CREAR + K_ACTUALIZAR)}
${K_MAIN}`),
  requisitos: [{ patron: /on\s+ApiException\s+catch/, mensaje: 'Capturas ApiException con on ... catch' }],
  pruebas: [{
    nombre: 'main() produce exactamente la salida esperada y hace las peticiones del flujo',
    escenario: ESC,
    codigo: 'await main();',
    esperado: SALIDA_CASO,
    peticiones: [
      { metodo: 'GET', ruta: '/todos', consulta: { userId: '7' } },
      { metodo: 'POST', ruta: '/todos' },
      { metodo: 'PUT', ruta: '/todos/32' },
      { metodo: 'DELETE', ruta: '/todos/35' },
      { metodo: 'GET', ruta: '/todos/35' },
    ],
  }],
}
