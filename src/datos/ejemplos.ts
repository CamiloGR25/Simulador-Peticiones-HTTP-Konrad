/* Ejemplos resueltos de los laboratorios de cada tema.
   `espera` indica el resultado correcto en Dart 3.14 (lo verifica scripts/probar-contenido.ts).
   `escenario` configura el servidor simulado al cargar el ejemplo. */
import type { Escenario } from '@/servidor/tipos'

export interface Ejemplo { titulo: string; codigo: string; nota?: string; espera: 'ok' | 'compilacion' | 'ejecucion'; escenario?: Escenario }

const c = (s: string) => s.replace(/^\n/, '')
const IMPORTS = "import 'dart:convert';\n\nimport 'package:http/http.dart' as http;\n"

const ALBUM = `class Album {
  final int userId;
  final int id;
  final String title;

  const Album({required this.userId, required this.id, required this.title});

  factory Album.fromJson(Map<String, dynamic> json) {
    return switch (json) {
      {'userId': int userId, 'id': int id, 'title': String title} => Album(
        userId: userId,
        id: id,
        title: title,
      ),
      _ => throw const FormatException('Failed to load album.'),
    };
  }
}
`

const ALBUM_CORTO = `class Album {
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

const FETCH = `Future<Album> fetchAlbum() async {
  final response = await http.get(
    Uri.parse('https://jsonplaceholder.typicode.com/albums/1'),
    headers: {'Accept': 'application/json'},
  );

  if (response.statusCode == 200) {
    // Si el servidor respondió 200 OK, convierte el JSON.
    return Album.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  } else {
    // Si no respondió 200 OK, lanza una excepción.
    throw Exception('Failed to load album');
  }
}
`

export const EJEMPLOS: Record<string, Ejemplo[]> = {
  'http-json': [
    {
      titulo: 'De texto JSON a mapa', espera: 'ok',
      nota: 'jsonDecode devuelve dynamic: con "as" le dices a Dart qué forma esperas.',
      codigo: c(`
import 'dart:convert';

void main() {
  const respuesta = '{"userId": 1, "id": 1, "title": "Sesiones acústicas del campus"}';
  final datos = jsonDecode(respuesta) as Map<String, dynamic>;
  print(datos['title']);
  print(datos['id'] + 1);
  print(datos.runtimeType);
}
`),
    },
    {
      titulo: 'De mapa a texto JSON', espera: 'ok',
      nota: 'jsonEncode produce un String compacto, listo para el cuerpo de una petición.',
      codigo: c(`
import 'dart:convert';

void main() {
  final tarea = <String, dynamic>{
    'userId': 7,
    'title': 'Instalar el paquete http',
    'completed': true,
    'etiqueta': null,
  };
  final texto = jsonEncode(tarea);
  print(texto);
  print(texto.runtimeType);
}
`),
    },
    {
      titulo: 'Una lista JSON', espera: 'ok',
      nota: 'Un arreglo JSON se convierte en List<dynamic>; cada elemento es un mapa.',
      codigo: c(`
import 'dart:convert';

void main() {
  const respuesta = '[{"id": 31, "title": "Entregar el taller"}, {"id": 32, "title": "Repasar async"}]';
  final lista = jsonDecode(respuesta) as List<dynamic>;
  print('Llegaron \${lista.length} tareas');
  for (final item in lista) {
    final tarea = item as Map<String, dynamic>;
    print('#\${tarea['id']} \${tarea['title']}');
  }
}
`),
    },
    {
      titulo: 'Construir un Uri', espera: 'ok',
      nota: 'Uri.parse lee una URL completa; Uri.https la arma por partes (y codifica la consulta).',
      codigo: c(`
void main() {
  final uno = Uri.parse('https://jsonplaceholder.typicode.com/todos?userId=7');
  print(uno.host);
  print(uno.path);
  print(uno.queryParameters['userId']);

  final dos = Uri.https('jsonplaceholder.typicode.com', '/albums', {'userId': '1'});
  print(dos);
}
`),
    },
    {
      titulo: 'Error: JSON mal escrito', espera: 'ejecucion',
      nota: 'JSON exige comillas dobles. Ejecuta, lee la FormatException y corrígelo.',
      codigo: c(`
import 'dart:convert';

void main() {
  const respuesta = "{'title': 'Rock en la plazoleta'}";
  final datos = jsonDecode(respuesta) as Map<String, dynamic>;
  print(datos['title']);
}
`),
    },
  ],

  async: [
    {
      titulo: 'El café de la cafetería', espera: 'ok',
      nota: 'Mira el orden: el paso 3 no espera al café. Revisa la pestaña Tiempo.',
      codigo: c(`
Future<String> prepararCafe() async {
  print('2. El barista empieza el café');
  await Future.delayed(const Duration(seconds: 3));
  return 'Café americano';
}

Future<void> main() async {
  print('1. Hago el pedido');
  final pedido = prepararCafe();
  print('3. Mientras espero, reviso el celular');
  final cafe = await pedido;
  print('4. Recibo: $cafe');
}
`),
    },
    {
      titulo: 'Esperar vs no esperar', espera: 'ok',
      nota: 'Sin await, main sigue de largo; con await, se pausa hasta tener el resultado.',
      codigo: c(`
Future<String> consultarNota() async {
  await Future.delayed(const Duration(milliseconds: 800));
  return '4.5';
}

Future<void> main() async {
  final sinEsperar = consultarNota();
  print('Sin await tengo: $sinEsperar');

  final conEspera = await consultarNota();
  print('Con await tengo: $conEspera');
}
`),
    },
    {
      titulo: 'Error: olvidé el await', espera: 'compilacion',
      nota: 'Un Future<String> no es un String. Agrega await y marca main como async.',
      codigo: c(`
Future<String> obtenerSaludo() async {
  await Future.delayed(const Duration(milliseconds: 300));
  return 'Hola, Konrad';
}

void main() {
  String saludo = obtenerSaludo();
  print(saludo);
}
`),
    },
    {
      titulo: 'Error: await sin async', espera: 'compilacion',
      nota: 'await solo funciona dentro de una función marcada con async.',
      codigo: c(`
Future<int> contarInscritos() async => 32;

void main() {
  final total = await contarInscritos();
  print(total);
}
`),
    },
    {
      titulo: 'Dos esperas en paralelo', espera: 'ok',
      nota: 'Future.wait lanza ambas a la vez: el total es el de la más lenta (500 ms), no la suma.',
      codigo: c(`
Future<String> cargar(String que, int ms) async {
  await Future.delayed(Duration(milliseconds: ms));
  return que;
}

Future<void> main() async {
  final a = await cargar('horario', 500);
  final b = await cargar('notas', 400);
  print('En serie: $a y $b');

  final ambos = await Future.wait([cargar('horario', 500), cargar('notas', 400)]);
  print('En paralelo: \${ambos.join(' y ')}');
}
`),
    },
  ],

  get: [
    {
      titulo: 'fetchAlbum (documentación)', espera: 'ok',
      nota: 'Es la receta de la documentación. Abre la pestaña Red para ver la petición y la respuesta.',
      codigo: c(`${IMPORTS}
${FETCH}
${ALBUM}
Future<void> main() async {
  final album = await fetchAlbum();
  print('Álbum \${album.id}: \${album.title}');
}
`),
    },
    {
      titulo: 'La respuesta por dentro', espera: 'ok',
      nota: 'Response trae el código, las cabeceras (en minúsculas) y el cuerpo como texto.',
      codigo: c(`
import 'package:http/http.dart' as http;

Future<void> main() async {
  final response = await http.get(Uri.parse('https://jsonplaceholder.typicode.com/posts/3'));
  print('Código: \${response.statusCode} \${response.reasonPhrase}');
  print('Tipo: \${response.headers['content-type']}');
  print(response.body);
}
`),
    },
    {
      titulo: 'Un álbum que no existe', espera: 'ok',
      nota: 'El servidor responde 404; fetchAlbum lanza la excepción y main la captura.',
      codigo: c(`${IMPORTS}
${ALBUM}
Future<Album> fetchAlbum(int id) async {
  final response = await http.get(Uri.parse('https://jsonplaceholder.typicode.com/albums/$id'));
  if (response.statusCode == 200) {
    return Album.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  } else {
    throw Exception('No se pudo cargar el álbum $id (código \${response.statusCode})');
  }
}

Future<void> main() async {
  try {
    final album = await fetchAlbum(1000);
    print(album.title);
  } catch (e) {
    print(e);
  }
}
`),
    },
    {
      titulo: 'Error: olvidé el await', espera: 'compilacion',
      nota: 'http.get devuelve un Future<Response>: ¿qué falta para tener la Response?',
      codigo: c(`
import 'package:http/http.dart' as http;

Future<void> main() async {
  final response = http.get(Uri.parse('https://jsonplaceholder.typicode.com/albums/1'));
  print(response.statusCode);
}
`),
    },
    {
      titulo: 'Error: String en vez de Uri', espera: 'compilacion',
      nota: 'Las funciones de http reciben un Uri. Envuelve la URL con Uri.parse(...).',
      codigo: c(`
import 'package:http/http.dart' as http;

Future<void> main() async {
  final response = await http.get('https://jsonplaceholder.typicode.com/albums/1');
  print(response.statusCode);
}
`),
    },
    {
      titulo: 'Lista de álbumes de un usuario', espera: 'ok',
      nota: 'Con ?userId=1 el servidor filtra; la respuesta es una lista JSON.',
      codigo: c(`
import 'dart:convert';

import 'package:http/http.dart' as http;

Future<void> main() async {
  final uri = Uri.https('jsonplaceholder.typicode.com', '/albums', {'userId': '1'});
  final response = await http.get(uri);
  final lista = jsonDecode(response.body) as List<dynamic>;
  print('El usuario 1 tiene \${lista.length} álbumes:');
  for (final item in lista.take(3)) {
    print('- \${(item as Map<String, dynamic>)['title']}');
  }
}
`),
    },
  ],

  modelos: [
    {
      titulo: 'Album.fromJson (documentación)', espera: 'ok',
      nota: 'El switch compara el mapa con el patrón y, si coincide, liga userId, id y title.',
      codigo: c(`
${ALBUM}
void main() {
  final album = Album.fromJson({'userId': 1, 'id': 1, 'title': 'Sesiones acústicas del campus'});
  print('\${album.id}: \${album.title} (usuario \${album.userId})');
}
`),
    },
    {
      titulo: 'Claves extra no molestan', espera: 'ok',
      nota: 'El patrón de mapa es abierto: solo revisa las claves que menciona.',
      codigo: c(`
${ALBUM_CORTO}
void main() {
  final album = Album.fromJson({'userId': 3, 'id': 25, 'title': 'Boleros', 'genero': 'tropical'});
  print(album.title);
}
`),
    },
    {
      titulo: 'Falta una clave', espera: 'ejecucion',
      nota: 'Sin "title" ningún caso coincide salvo _, que lanza FormatException.',
      codigo: c(`
${ALBUM_CORTO}
void main() {
  final album = Album.fromJson({'id': 25});
  print(album.title);
}
`),
    },
    {
      titulo: 'Error: switch sin _', espera: 'compilacion',
      nota: 'Un patrón de mapa no cubre todos los mapas posibles: Dart exige el caso comodín.',
      codigo: c(`
class Album {
  final int id;
  final String title;

  const Album({required this.id, required this.title});

  factory Album.fromJson(Map<String, dynamic> json) {
    return switch (json) {
      {'id': int id, 'title': String title} => Album(id: id, title: title),
    };
  }
}

void main() {
  print(Album.fromJson({'id': 1, 'title': 'A'}).title);
}
`),
    },
    {
      titulo: 'La forma clásica', espera: 'ok',
      nota: 'Sin patrones: json["clave"] as Tipo. Si el tipo no coincide, falla con TypeError.',
      codigo: c(`
class Album {
  final int id;
  final String title;

  const Album({required this.id, required this.title});

  factory Album.fromJson(Map<String, dynamic> json) {
    return Album(id: json['id'] as int, title: json['title'] as String);
  }
}

void main() {
  print(Album.fromJson({'id': 2, 'title': 'Rock en la plazoleta'}).title);
  try {
    Album.fromJson({'id': '2', 'title': 'Rock en la plazoleta'});
  } catch (e) {
    print('Con id de texto falla: $e');
  }
}
`),
    },
    {
      titulo: 'Lista de modelos', espera: 'ok',
      nota: 'Decodifica la lista, convierte cada elemento con fromJson y termina con toList().',
      codigo: c(`${IMPORTS}
${ALBUM}
Future<List<Album>> fetchAlbumes(int usuario) async {
  final response = await http.get(Uri.parse('https://jsonplaceholder.typicode.com/albums?userId=$usuario'));
  if (response.statusCode != 200) {
    throw Exception('No se pudieron cargar los álbumes');
  }
  final datos = jsonDecode(response.body) as List<dynamic>;
  return datos.map((e) => Album.fromJson(e as Map<String, dynamic>)).toList();
}

Future<void> main() async {
  final albumes = await fetchAlbumes(2);
  print('\${albumes.length} álbumes; el primero es "\${albumes.first.title}"');
}
`),
    },
    {
      titulo: 'toJson y jsonEncode', espera: 'ok',
      nota: 'jsonEncode llama a toJson() por ti cuando le pasas un objeto.',
      codigo: c(`
import 'dart:convert';

class Tarea {
  final int usuarioId;
  final String titulo;
  final bool completada;

  const Tarea({required this.usuarioId, required this.titulo, required this.completada});

  Map<String, dynamic> toJson() => {'userId': usuarioId, 'title': titulo, 'completed': completada};
}

void main() {
  const tarea = Tarea(usuarioId: 7, titulo: 'Leer la receta GET', completada: false);
  print(jsonEncode(tarea));
  print(jsonEncode([tarea, tarea]).length);
}
`),
    },
  ],

  post: [
    {
      titulo: 'createAlbum (documentación)', espera: 'ok',
      nota: 'Mira en la pestaña Red la cabecera Content-Type, el cuerpo y el código 201.',
      codigo: c(`${IMPORTS}
Future<Album> createAlbum(String title) async {
  final response = await http.post(
    Uri.parse('https://jsonplaceholder.typicode.com/albums'),
    headers: <String, String>{
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: jsonEncode(<String, String>{'title': title}),
  );

  if (response.statusCode == 201) {
    // 201 CREATED: el servidor creó el recurso.
    return Album.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  } else {
    throw Exception('Failed to create album.');
  }
}

${ALBUM_CORTO}
Future<void> main() async {
  final album = await createAlbum('Grabaciones del coro');
  print('Creado con id \${album.id}: \${album.title}');
}
`),
    },
    {
      titulo: 'Error: esperaba 200', espera: 'ejecucion',
      nota: 'El álbum sí se creó (201), pero el código compara con 200 y lanza la excepción.',
      codigo: c(`${IMPORTS}
Future<int> crear(String title) async {
  final response = await http.post(
    Uri.parse('https://jsonplaceholder.typicode.com/albums'),
    headers: <String, String>{'Content-Type': 'application/json; charset=UTF-8'},
    body: jsonEncode({'title': title}),
  );
  if (response.statusCode == 200) {
    return (jsonDecode(response.body) as Map<String, dynamic>)['id'] as int;
  }
  throw Exception('Failed to create album. Código recibido: \${response.statusCode}');
}

Future<void> main() async {
  print(await crear('Salsa en Chapinero'));
}
`),
    },
    {
      titulo: 'Sin Content-Type', espera: 'ejecucion',
      nota: 'Sin la cabecera, el servidor no interpreta el cuerpo y solo devuelve {"id": 101}.',
      codigo: c(`${IMPORTS}
${ALBUM_CORTO}
Future<void> main() async {
  final response = await http.post(
    Uri.parse('https://jsonplaceholder.typicode.com/albums'),
    body: jsonEncode({'title': 'Sin cabecera'}),
  );
  print(response.body);
  final album = Album.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  print(album.title);
}
`),
    },
    {
      titulo: 'Error: cuerpo sin jsonEncode', espera: 'ejecucion',
      nota: 'Un Map en body se envía como formulario; con Content-Type JSON el paquete lanza StateError.',
      codigo: c(`
import 'package:http/http.dart' as http;

Future<void> main() async {
  final response = await http.post(
    Uri.parse('https://jsonplaceholder.typicode.com/albums'),
    headers: <String, String>{'Content-Type': 'application/json; charset=UTF-8'},
    body: {'title': 'Olvidé jsonEncode'},
  );
  print(response.statusCode);
}
`),
    },
    {
      titulo: 'Crear una tarea', espera: 'ok',
      nota: 'El cuerpo puede mezclar tipos (int, String, bool): jsonEncode los convierte.',
      codigo: c(`${IMPORTS}
Future<void> main() async {
  final response = await http.post(
    Uri.parse('https://jsonplaceholder.typicode.com/todos'),
    headers: <String, String>{'Content-Type': 'application/json; charset=UTF-8'},
    body: jsonEncode({'userId': 7, 'title': 'Estudiar los códigos de estado', 'completed': false}),
  );
  print('\${response.statusCode} \${response.reasonPhrase}');
  final creada = jsonDecode(response.body) as Map<String, dynamic>;
  print('Tarea #\${creada['id']}: \${creada['title']}');
}
`),
    },
  ],

  put: [
    {
      titulo: 'updateAlbum (documentación)', espera: 'ok',
      nota: 'PUT va a la ruta del recurso (/albums/1) y espera 200.',
      codigo: c(`${IMPORTS}
Future<Album> updateAlbum(String title) async {
  final response = await http.put(
    Uri.parse('https://jsonplaceholder.typicode.com/albums/1'),
    headers: <String, String>{
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: jsonEncode(<String, String>{'title': title}),
  );

  if (response.statusCode == 200) {
    return Album.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  } else {
    throw Exception('Failed to update album.');
  }
}

${ALBUM_CORTO}
Future<void> main() async {
  final album = await updateAlbum('Sesiones acústicas (edición 2026)');
  print('\${album.id}: \${album.title}');
}
`),
    },
    {
      titulo: 'Obtener y luego actualizar', espera: 'ok',
      nota: 'Como en la receta: primero GET para mostrar el título, luego PUT con el nuevo.',
      escenario: { persistencia: true },
      codigo: c(`${IMPORTS}
${ALBUM_CORTO}
const base = 'https://jsonplaceholder.typicode.com/albums';
const cabeceras = <String, String>{'Content-Type': 'application/json; charset=UTF-8'};

Future<Album> obtener(int id) async {
  final r = await http.get(Uri.parse('$base/$id'));
  if (r.statusCode != 200) throw Exception('No existe el álbum $id');
  return Album.fromJson(jsonDecode(r.body) as Map<String, dynamic>);
}

Future<Album> renombrar(int id, String title) async {
  final r = await http.put(Uri.parse('$base/$id'), headers: cabeceras, body: jsonEncode({'title': title}));
  if (r.statusCode != 200) throw Exception('No se pudo actualizar el álbum $id');
  return Album.fromJson(jsonDecode(r.body) as Map<String, dynamic>);
}

Future<void> main() async {
  final antes = await obtener(4);
  print('Antes: \${antes.title}');
  final despues = await renombrar(4, 'Cumbia en la cafetería (remix)');
  print('Después: \${despues.title}');
}
`),
    },
    {
      titulo: 'Un id que no existe', espera: 'ejecucion',
      nota: 'PUT a /albums/5000 → 404. La excepción no se captura: lee el mensaje.',
      codigo: c(`${IMPORTS}
Future<void> main() async {
  final response = await http.put(
    Uri.parse('https://jsonplaceholder.typicode.com/albums/5000'),
    headers: <String, String>{'Content-Type': 'application/json; charset=UTF-8'},
    body: jsonEncode({'title': 'Fantasma'}),
  );
  if (response.statusCode != 200) {
    throw Exception('Failed to update album. Código \${response.statusCode}');
  }
  print(response.body);
}
`),
    },
    {
      titulo: 'PUT vs PATCH', espera: 'ok',
      nota: 'PUT reemplaza el recurso con lo que envías; PATCH solo cambia los campos enviados.',
      codigo: c(`${IMPORTS}
const cabeceras = <String, String>{'Content-Type': 'application/json; charset=UTF-8'};

Future<void> main() async {
  final uri = Uri.parse('https://jsonplaceholder.typicode.com/todos/32');
  final cambio = jsonEncode({'completed': true});

  final put = await http.put(uri, headers: cabeceras, body: cambio);
  print('PUT   → \${jsonDecode(put.body)}');

  final patch = await http.patch(uri, headers: cabeceras, body: cambio);
  print('PATCH → \${jsonDecode(patch.body)}');
}
`),
    },
  ],

  delete: [
    {
      titulo: 'deleteAlbum (documentación)', espera: 'ok',
      nota: 'Tras borrar, el servidor responde {}; la receta devuelve Album.empty() en vez de null.',
      codigo: c(`${IMPORTS}
Future<Album> deleteAlbum(String id) async {
  final http.Response response = await http.delete(
    Uri.parse('https://jsonplaceholder.typicode.com/albums/$id'),
    headers: <String, String>{
      'Content-Type': 'application/json; charset=UTF-8',
    },
  );

  if (response.statusCode == 200) {
    // Después de borrar llega un JSON vacío {}. No devuelvas null.
    return Album.empty();
  } else {
    throw Exception('Failed to delete album.');
  }
}

class Album {
  int? id;
  String? title;

  Album({this.id, this.title});

  Album.empty();

  factory Album.fromJson(Map<String, dynamic> json) {
    return switch (json) {
      {'id': int id, 'title': String title} => Album(id: id, title: title),
      _ => throw const FormatException('Failed to load album.'),
    };
  }
}

Future<void> main() async {
  final album = await deleteAlbum('1');
  print(album.title ?? 'Deleted');
}
`),
    },
    {
      titulo: '¿Y si uso fromJson?', espera: 'ejecucion',
      nota: 'Con {} el patrón no encuentra las claves: FormatException. Por eso la receta usa Album.empty().',
      codigo: c(`${IMPORTS}
${ALBUM_CORTO}
Future<void> main() async {
  final response = await http.delete(Uri.parse('https://jsonplaceholder.typicode.com/albums/1'));
  print('Respuesta: \${response.body}');
  final album = Album.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  print(album.title);
}
`),
    },
    {
      titulo: 'Borrar y volver a consultar', espera: 'ok',
      nota: 'Con persistencia activada en el panel del servidor, el GET posterior da 404.',
      escenario: { persistencia: true },
      codigo: c(`
import 'package:http/http.dart' as http;

Future<void> main() async {
  final uri = Uri.parse('https://jsonplaceholder.typicode.com/posts/4');
  final borrado = await http.delete(uri);
  print('DELETE → \${borrado.statusCode}');
  final consulta = await http.get(uri);
  print('GET    → \${consulta.statusCode}');
}
`),
    },
    {
      titulo: 'Eliminar sin devolver modelo', espera: 'ok',
      nota: 'Otra forma: Future<void> que lanza si falla; la interfaz quita el elemento de la lista.',
      codigo: c(`
import 'package:http/http.dart' as http;

Future<void> eliminarPost(int id) async {
  final response = await http.delete(Uri.parse('https://jsonplaceholder.typicode.com/posts/$id'));
  if (response.statusCode != 200) {
    throw Exception('No se pudo eliminar el post $id');
  }
}

Future<void> main() async {
  await eliminarPost(5);
  print('Post 5 eliminado');
  try {
    await eliminarPost(999);
  } catch (e) {
    print(e);
  }
}
`),
    },
  ],

  errores: [
    {
      titulo: 'Sin conexión', espera: 'ok',
      nota: 'El panel del servidor está en «Sin conexión»: no hay respuesta y http lanza ClientException.',
      escenario: { sinConexion: true },
      codigo: c(`
import 'package:http/http.dart' as http;

Future<void> main() async {
  try {
    final response = await http.get(Uri.parse('https://jsonplaceholder.typicode.com/albums/1'));
    print(response.statusCode);
  } on http.ClientException catch (e) {
    print('Sin conexión: \${e.message}');
  }
}
`),
    },
    {
      titulo: 'Servidor con error 500', espera: 'ok',
      nota: 'Hay respuesta, pero con 500: eres tú quien decide lanzar la excepción.',
      escenario: { reglas: [{ ruta: '/albums/*', efecto: 500 }] },
      codigo: c(`
import 'package:http/http.dart' as http;

Future<String> cargarTitulo() async {
  final response = await http.get(Uri.parse('https://jsonplaceholder.typicode.com/albums/1'));
  if (response.statusCode != 200) {
    throw Exception('El servidor respondió \${response.statusCode}');
  }
  return response.body;
}

Future<void> main() async {
  try {
    print(await cargarTitulo());
  } catch (e) {
    print(e);
  }
}
`),
    },
    {
      titulo: 'JSON inválido', espera: 'ok',
      nota: 'El servidor devolvió una página HTML de error: jsonDecode lanza FormatException.',
      escenario: { reglas: [{ ruta: '/posts/1', efecto: 'json-invalido' }] },
      codigo: c(`
import 'dart:convert';

import 'package:http/http.dart' as http;

Future<void> main() async {
  final response = await http.get(Uri.parse('https://jsonplaceholder.typicode.com/posts/1'));
  print('Código \${response.statusCode}, tipo \${response.headers['content-type']}');
  try {
    jsonDecode(response.body);
  } on FormatException {
    print('La respuesta no es JSON válido.');
  }
}
`),
    },
    {
      titulo: 'Muy lento', espera: 'ok',
      nota: 'La ruta tarda 5 s y la app solo espera 3 s: .timeout lanza TimeoutException.',
      escenario: { reglas: [{ ruta: '/posts/1', efecto: 'lento', latenciaMs: 5000 }] },
      codigo: c(`
import 'dart:async';

import 'package:http/http.dart' as http;

Future<void> main() async {
  try {
    final response = await http
        .get(Uri.parse('https://jsonplaceholder.typicode.com/posts/1'))
        .timeout(const Duration(seconds: 3));
    print(response.statusCode);
  } on TimeoutException catch (e) {
    print('Se agotó el tiempo: $e');
  }
}
`),
    },
    {
      titulo: 'Excepción sin capturar', espera: 'ejecucion',
      nota: 'Nadie captura la excepción: el programa termina con «Unhandled exception».',
      codigo: c(`
import 'package:http/http.dart' as http;

Future<void> main() async {
  final response = await http.get(Uri.parse('https://jsonplaceholder.typicode.com/posts/999'));
  if (response.statusCode != 200) {
    throw Exception('Post no encontrado (\${response.statusCode})');
  }
  print(response.body);
}
`),
    },
    {
      titulo: 'ApiException propia', espera: 'ok',
      nota: 'Una excepción propia lleva el código de estado para que la interfaz decida qué mostrar.',
      escenario: { reglas: [{ ruta: '/todos/*', efecto: 500 }] },
      codigo: c(`
import 'package:http/http.dart' as http;

class ApiException implements Exception {
  final int statusCode;
  final String mensaje;

  const ApiException(this.statusCode, this.mensaje);

  @override
  String toString() => 'Error $statusCode: $mensaje';
}

Future<String> cargarTarea(int id) async {
  final response = await http.get(Uri.parse('https://jsonplaceholder.typicode.com/todos/$id'));
  if (response.statusCode != 200) throw ApiException(response.statusCode, 'No se pudo cargar la tarea');
  return response.body;
}

Future<void> main() async {
  try {
    await cargarTarea(32);
  } on ApiException catch (e) {
    final reintentar = e.statusCode >= 500;
    print('$e. ¿Reintentar? \${reintentar ? 'sí' : 'no'}');
  }
}
`),
    },
  ],
}
