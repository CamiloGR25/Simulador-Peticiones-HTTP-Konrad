/* Casos nuevos del evaluador: async/await, Future, Uri, JSON, http contra el servidor simulado y patrones.
   Las salidas esperadas siguen la semántica de Dart 3.14 (verificar con el SDK o DartPad las que no dependen de red). */
import type { Escenario } from '../src/servidor/tipos.ts'

export interface CasoHttp { n: string; c: string; out?: string[]; err?: 'compilacion' | 'ejecucion'; msg?: RegExp; warn?: RegExp; esc?: Escenario; tMin?: number; tMax?: number }

const H = "import 'dart:convert';\nimport 'package:http/http.dart' as http;\n"
const URL = 'https://jsonplaceholder.typicode.com'
const JSON_CT = "headers: <String, String>{'Content-Type': 'application/json; charset=UTF-8'}"

export const casosHttp: CasoHttp[] = [
  /* ---------- async y orden de ejecución ---------- */
  { n: 'async corre hasta el primer await', c: `Future<void> f() async { print('1'); await Future.delayed(Duration.zero); print('3'); }\nvoid main() { f(); print('2'); }`, out: ['1', '2', '3'] },
  { n: 'Future.delayed con valor', c: `Future<void> main() async { final s = await Future.delayed(const Duration(milliseconds: 300), () => 'listo'); print(s); }`, out: ['listo'], tMin: 300 },
  { n: 'await en bucle', c: `Future<int> doble(int x) async { await Future.delayed(const Duration(milliseconds: 10)); return x * 2; }\nFuture<void> main() async { var t = 0; for (var i = 1; i <= 3; i++) { t += await doble(i); } print(t); }`, out: ['12'], tMin: 30 },
  { n: 'then después del código síncrono', c: `void main() { Future.value(5).then((v) => print('valor $v')); print('primero'); }`, out: ['primero', 'valor 5'] },
  { n: 'microtarea antes que temporizador', c: `void main() { Future.delayed(Duration.zero, () => print('timer')); Future.value(1).then((_) => print('micro')); print('sync'); }`, out: ['sync', 'micro', 'timer'] },
  { n: 'Future.wait en paralelo', c: `Future<String> tarda(String s, int ms) => Future.delayed(Duration(milliseconds: ms), () => s);\nFuture<void> main() async { final r = await Future.wait([tarda('a', 500), tarda('b', 300)]); print(r); }`, out: ['[a, b]'], tMin: 500, tMax: 500 },
  { n: 'dos await seguidos suman tiempos', c: `Future<String> tarda(String s, int ms) => Future.delayed(Duration(milliseconds: ms), () => s);\nFuture<void> main() async { final a = await tarda('a', 500); final b = await tarda('b', 400); print(a + b); }`, out: ['ab'], tMin: 900 },
  { n: 'catchError', c: `void main() { Future<int>.error(Exception('mal')).catchError((e) { print('capturado: $e'); return 0; }); }`, out: ['capturado: Exception: mal'] },
  { n: 'whenComplete', c: `Future<void> main() async { await Future.value(1).whenComplete(() => print('fin')); print('después'); }`, out: ['fin', 'después'] },
  { n: 'método async en una clase', c: `class Cafe { Future<String> preparar() async { await Future.delayed(const Duration(milliseconds: 50)); return 'tinto'; } }\nFuture<void> main() async { print(await Cafe().preparar()); }`, out: ['tinto'] },
  { n: 'lambda async', c: `Future<void> main() async { final f = () async { await Future.delayed(Duration.zero); return 7; }; print(await f()); }`, out: ['7'] },
  { n: 'void main() async', c: `void main() async { print('a'); await Future.delayed(const Duration(milliseconds: 1)); print('b'); }`, out: ['a', 'b'] },
  { n: 'orden del café (línea de tiempo)', c: `Future<String> prepararCafe() async {\n  print('2. El barista empieza el café');\n  await Future.delayed(const Duration(seconds: 3));\n  return 'Café americano';\n}\nFuture<void> main() async {\n  print('1. Hago el pedido');\n  final pedido = prepararCafe();\n  print('3. Mientras espero, reviso el celular');\n  final cafe = await pedido;\n  print('4. Recibo: $cafe');\n}`, out: ['1. Hago el pedido', '2. El barista empieza el café', '3. Mientras espero, reviso el celular', '4. Recibo: Café americano'], tMin: 3000 },

  /* ---------- errores de async ---------- */
  { n: 'await sin async', c: `void main() { await Future.delayed(Duration.zero); }`, err: 'compilacion', msg: /solo puede usarse dentro de una función marcada con async/ },
  { n: 'async que no devuelve Future', c: `int f() async { return 1; }\nvoid main() {}`, err: 'compilacion', msg: /debe devolver Future<int>/ },
  { n: 'retorno incompatible en Future<int>', c: `Future<int> f() async { return 'uno'; }\nvoid main() {}`, err: 'compilacion', msg: /String no se puede asignar/ },
  { n: 'Future<String> a String', c: `Future<String> saludo() async => 'hola';\nvoid main() { String s = saludo(); }`, err: 'compilacion', msg: /olvidaste await/i },
  { n: 'miembro de Future sugiere await', c: `Future<String> saludo() async => 'hola';\nvoid main() { print(saludo().length); }`, err: 'compilacion', msg: /olvidaste await/i },
  { n: 'imprimir un Future', c: `Future<String> saludo() async => 'hola';\nvoid main() { print(saludo()); }`, out: ["Instance of 'Future<String>'"] },
  { n: 'error async no capturado', c: `Future<void> main() async { await Future.delayed(const Duration(milliseconds: 10)); throw Exception('boom'); }`, err: 'ejecucion', msg: /Unhandled exception.*Exception: boom/ },
  { n: 'excepción async capturada por el llamador', c: `Future<int> f() async { await Future.delayed(Duration.zero); throw const FormatException('malo'); }\nFuture<void> main() async { try { await f(); } on FormatException catch (e) { print('capturé: \${e.message}'); } }`, out: ['capturé: malo'] },
  { n: 'advertencia de Future no esperado', c: `Future<void> tarea() async {}\nFuture<void> main() async { tarea(); print('x'); }`, out: ['x'], warn: /no se espera/ },
  { n: 'TimeoutException sin import', c: `void main() { try {} on TimeoutException catch (e) { print(e); } }`, err: 'compilacion', msg: /import 'dart:async'/ },

  /* ---------- imports y prefijos ---------- */
  { n: 'http sin import', c: `Future<void> main() async { final r = await http.get(Uri.parse('${URL}/albums/1')); }`, err: 'compilacion', msg: /import 'package:http\/http.dart' as http;/ },
  { n: 'import sin prefijo', c: `import 'package:http/http.dart';\nFuture<void> main() async { final r = await get(Uri.parse('${URL}/albums/1')); print(r.statusCode); }`, out: ['200'] },
  { n: 'prefijo distinto', c: `import 'package:http/http.dart' as red;\nFuture<void> main() async { final red.Response r = await red.get(Uri.parse('${URL}/posts/1')); print(r.statusCode); }`, out: ['200'] },
  { n: 'jsonDecode sin dart:convert', c: `void main() { print(jsonDecode('1')); }`, err: 'compilacion', msg: /import 'dart:convert';/ },
  { n: 'dart:io avisa', c: `import 'dart:io';\nvoid main() { print('ok'); }`, out: ['ok'], warn: /paquete http/ },

  /* ---------- Uri ---------- */
  { n: 'Uri.parse y propiedades', c: `void main() { final u = Uri.parse('${URL}/todos?userId=7'); print(u.host); print(u.path); print(u.queryParameters['userId']); print(u.scheme); }`, out: ['jsonplaceholder.typicode.com', '/todos', '7', 'https'] },
  { n: 'Uri.https con consulta', c: `void main() { final u = Uri.https('jsonplaceholder.typicode.com', '/albums', {'userId': '1'}); print(u); }`, out: [`${URL}/albums?userId=1`] },
  { n: 'Uri.https con int en la consulta', c: `void main() { final u = Uri.https('jsonplaceholder.typicode.com', '/albums', {'userId': 1}); print(u); }`, err: 'ejecucion', msg: /queryParameters deben ser String/ },
  { n: 'Uri con espacios en la consulta', c: `void main() { print(Uri.https('a.com', 'buscar', {'q': 'café con leche'})); }`, out: ['https://a.com/buscar?q=caf%C3%A9+con+leche'] },
  { n: 'id interpolado en la ruta', c: `void main() { const id = 32; print(Uri.parse('${URL}/todos/$id').pathSegments); }`, out: ['[todos, 32]'] },
  { n: 'String donde va Uri', c: `${H}Future<void> main() async { await http.get('${URL}/albums/1'); }`, err: 'compilacion', msg: /Uri\.parse/ },

  /* ---------- JSON ---------- */
  { n: 'jsonEncode de un mapa', c: `${H}void main() { print(jsonEncode({'title': 'Hola', 'id': 1, 'ok': true, 'nada': null})); }`, out: ['{"title":"Hola","id":1,"ok":true,"nada":null}'] },
  { n: 'jsonEncode de lista anidada', c: `${H}void main() { print(jsonEncode([1, [2, 3], {'a': 'b'}])); }`, out: ['[1,[2,3],{"a":"b"}]'] },
  { n: 'jsonEncode de double', c: `${H}void main() { print(jsonEncode({'precio': 2.0, 'iva': 0.19})); }`, out: ['{"precio":2.0,"iva":0.19}'] },
  { n: 'jsonEncode usa toJson', c: `${H}class P { final int id; P(this.id); Map<String, dynamic> toJson() => {'id': id}; }\nvoid main() { print(jsonEncode([P(1), P(2)])); }`, out: ['[{"id":1},{"id":2}]'] },
  { n: 'jsonEncode sin toJson', c: `${H}class P {}\nvoid main() { print(jsonEncode(P())); }`, err: 'ejecucion', msg: /Converting object to an encodable object failed: Instance of 'P'/ },
  { n: 'jsonDecode de objeto', c: `${H}void main() { final d = jsonDecode('{"id": 1, "title": "x"}'); print(d.runtimeType); print(d['title']); }`, out: ['_Map<String, dynamic>', 'x'] },
  { n: 'jsonDecode de lista', c: `${H}void main() { final d = jsonDecode('[1, 2, 3]') as List<dynamic>; print(d.length); print(d.runtimeType); }`, out: ['3', 'List<dynamic>'] },
  { n: 'entero vs decimal en JSON', c: `${H}void main() { final d = jsonDecode('{"a": 3500, "b": 3500.0}') as Map<String, dynamic>; print(d['a'].runtimeType); print(d['b'].runtimeType); }`, out: ['int', 'double'] },
  { n: 'JSON inválido', c: `${H}void main() { jsonDecode("{'a': 1}"); }`, err: 'ejecucion', msg: /FormatException: Unexpected character \(at character 2\)/ },
  { n: 'as Map<String, String> falla', c: `${H}void main() { final m = jsonDecode('{"a": "b"}') as Map<String, String>; print(m); }`, err: 'ejecucion', msg: /is not a subtype of type 'Map<String, String>'/ },
  { n: 'as List<Map> falla', c: `${H}void main() { final l = jsonDecode('[{"a": 1}]') as List<Map<String, dynamic>>; print(l); }`, err: 'ejecucion', msg: /List<dynamic>' is not a subtype/ },
  { n: 'cast<Map<String, dynamic>>() funciona', c: `${H}void main() { final l = (jsonDecode('[{"a": 1}]') as List<dynamic>).cast<Map<String, dynamic>>(); print(l.first['a']); }`, out: ['1'] },
  { n: 'lista JSON a modelos', c: `${H}class T { final int id; T(this.id); }\nvoid main() { final datos = jsonDecode('[{"id": 4}, {"id": 9}]') as List<dynamic>; final ts = datos.map((e) => T((e as Map<String, dynamic>)['id'] as int)).toList(); print(ts.map((t) => t.id).toList()); }`, out: ['[4, 9]'] },
  { n: 'json.encode y json.decode', c: `${H}void main() { print(json.encode([1])); print(json.decode('true')); }`, out: ['[1]', 'true'] },

  /* ---------- http con el servidor simulado ---------- */
  { n: 'GET de un álbum', c: `${H}Future<void> main() async { final r = await http.get(Uri.parse('${URL}/albums/1')); print(r.statusCode); final m = jsonDecode(r.body) as Map<String, dynamic>; print(m['title']); }`, out: ['200', 'Sesiones acústicas del campus'], tMin: 400 },
  { n: 'GET 404', c: `${H}Future<void> main() async { final r = await http.get(Uri.parse('${URL}/albums/1000')); print(r.statusCode); print(r.reasonPhrase); print(r.body); }`, out: ['404', 'Not Found', '{}'] },
  { n: 'GET de lista filtrada', c: `${H}Future<void> main() async { final r = await http.get(Uri.parse('${URL}/todos?userId=7')); final l = jsonDecode(r.body) as List<dynamic>; print(l.length); print((l.first as Map<String, dynamic>)['title']); }`, out: ['5', 'Entregar el taller de widgets'] },
  { n: 'POST 201 con id nuevo', c: `${H}Future<void> main() async { final r = await http.post(Uri.parse('${URL}/albums'), ${JSON_CT}, body: jsonEncode({'title': 'Nuevo'})); print(r.statusCode); final m = jsonDecode(r.body) as Map<String, dynamic>; print('\${m['id']} \${m['title']}'); }`, out: ['201', '101 Nuevo'] },
  { n: 'POST sin Content-Type ignora el cuerpo', c: `${H}Future<void> main() async { final r = await http.post(Uri.parse('${URL}/albums'), body: jsonEncode({'title': 'Nuevo'})); final m = jsonDecode(r.body) as Map<String, dynamic>; print(m.keys.toList()); }`, out: ['[id]'] },
  { n: 'POST con Map y cabecera JSON → StateError', c: `${H}Future<void> main() async { await http.post(Uri.parse('${URL}/albums'), ${JSON_CT}, body: {'title': 'x'}); }`, err: 'ejecucion', msg: /Bad state: Cannot set the body fields of a Request with content-type "application\/json"/ },
  { n: 'POST con Map<String, String> sin cabecera → formulario', c: `${H}Future<void> main() async { final r = await http.post(Uri.parse('${URL}/posts'), body: {'title': 'Formulario'}); final m = jsonDecode(r.body) as Map<String, dynamic>; print(m['title']); }`, out: ['Formulario'] },
  { n: 'POST con JSON mal formado → 400', c: `${H}Future<void> main() async { final r = await http.post(Uri.parse('${URL}/albums'), ${JSON_CT}, body: "{'title': 'x'}"); print(r.statusCode); }`, out: ['400'] },
  { n: 'PUT 200', c: `${H}Future<void> main() async { final r = await http.put(Uri.parse('${URL}/albums/1'), ${JSON_CT}, body: jsonEncode({'title': 'Cambiado'})); print(r.statusCode); print((jsonDecode(r.body) as Map<String, dynamic>)['title']); }`, out: ['200', 'Cambiado'] },
  { n: 'PUT 404', c: `${H}Future<void> main() async { final r = await http.put(Uri.parse('${URL}/albums/5000'), ${JSON_CT}, body: jsonEncode({'title': 'x'})); print(r.statusCode); }`, out: ['404'] },
  { n: 'PATCH fusiona', c: `${H}Future<void> main() async { final r = await http.patch(Uri.parse('${URL}/todos/32'), ${JSON_CT}, body: jsonEncode({'completed': true})); final m = jsonDecode(r.body) as Map<String, dynamic>; print('\${m['title']} \${m['completed']}'); }`, out: ['Repasar async y await true'] },
  { n: 'DELETE responde {}', c: `${H}Future<void> main() async { final r = await http.delete(Uri.parse('${URL}/albums/1')); print(r.statusCode); print(r.body); }`, out: ['200', '{}'] },
  { n: 'con persistencia: POST y luego GET de la lista', c: `${H}Future<void> main() async { await http.post(Uri.parse('${URL}/todos'), ${JSON_CT}, body: jsonEncode({'userId': 7, 'title': 'Nueva', 'completed': false})); final r = await http.get(Uri.parse('${URL}/todos?userId=7')); print((jsonDecode(r.body) as List<dynamic>).length); }`, out: ['6'], esc: { persistencia: true } },
  { n: 'sin persistencia: no cambia', c: `${H}Future<void> main() async { await http.delete(Uri.parse('${URL}/albums/2')); final r = await http.get(Uri.parse('${URL}/albums/2')); print(r.statusCode); }`, out: ['200'] },
  { n: 'con persistencia: DELETE y luego 404', c: `${H}Future<void> main() async { await http.delete(Uri.parse('${URL}/albums/2')); final r = await http.get(Uri.parse('${URL}/albums/2')); print(r.statusCode); }`, out: ['404'], esc: { persistencia: true } },
  { n: 'cabeceras de respuesta en minúsculas', c: `${H}Future<void> main() async { final r = await http.get(Uri.parse('${URL}/posts/1')); print(r.headers['content-type']); }`, out: ['application/json; charset=utf-8'] },
  { n: 'host desconocido → ClientException', c: `${H}Future<void> main() async { try { await http.get(Uri.parse('https://api.ejemplo.com/x')); } on http.ClientException catch (e) { print(e.message); } }`, out: ["Failed host lookup: 'api.ejemplo.com'"] },
  { n: 'latencia en la salida', c: `${H}Future<void> main() async { print('antes'); await http.get(Uri.parse('${URL}/posts/1')); print('después'); }`, out: ['antes', 'después'], esc: { latenciaMs: 1200 }, tMin: 1200 },
  { n: 'Response creada a mano', c: `${H}void main() { final r = http.Response('{"ok": true}', 201); print(r.statusCode); print(r.body); }`, out: ['201', '{"ok": true}'] },
  { n: 'fetchAlbum de la documentación', c: `${H}class Album {\n  final int userId;\n  final int id;\n  final String title;\n  const Album({required this.userId, required this.id, required this.title});\n  factory Album.fromJson(Map<String, dynamic> json) {\n    return switch (json) {\n      {'userId': int userId, 'id': int id, 'title': String title} => Album(userId: userId, id: id, title: title),\n      _ => throw const FormatException('Failed to load album.'),\n    };\n  }\n}\nFuture<Album> fetchAlbum() async {\n  final response = await http.get(Uri.parse('${URL}/albums/1'), headers: {'Accept': 'application/json'});\n  if (response.statusCode == 200) {\n    return Album.fromJson(jsonDecode(response.body) as Map<String, dynamic>);\n  } else {\n    throw Exception('Failed to load album');\n  }\n}\nFuture<void> main() async {\n  final album = await fetchAlbum();\n  print('\${album.id}: \${album.title}');\n}`, out: ['1: Sesiones acústicas del campus'] },

  /* ---------- fallos de red y del servidor ---------- */
  { n: 'sin conexión capturada', c: `${H}Future<void> main() async { try { await http.get(Uri.parse('${URL}/albums/1')); } on http.ClientException { print('Sin conexión'); } }`, out: ['Sin conexión'], esc: { sinConexion: true } },
  { n: 'regla 500', c: `${H}Future<void> main() async { final r = await http.get(Uri.parse('${URL}/albums/1')); print(r.statusCode); }`, out: ['500'], esc: { reglas: [{ ruta: '/albums/*', efecto: 500 }] } },
  { n: 'json-invalido → FormatException', c: `${H}Future<void> main() async { final r = await http.get(Uri.parse('${URL}/posts/1')); try { jsonDecode(r.body); } on FormatException { print('Respuesta inválida'); } }`, out: ['Respuesta inválida'], esc: { reglas: [{ ruta: '/posts/1', efecto: 'json-invalido' }] } },
  { n: 'lento + timeout', c: `import 'dart:async';\n${H}Future<void> main() async { try { await http.get(Uri.parse('${URL}/posts/1')).timeout(const Duration(seconds: 3)); } on TimeoutException catch (e) { print(e); } }`, out: ['TimeoutException after 0:00:03.000000: Future not completed'], esc: { reglas: [{ ruta: '/posts/1', efecto: 'lento', latenciaMs: 5000 }] } },
  { n: 'orden de los on: el general atrapa primero', c: `${H}Future<void> main() async { try { await http.get(Uri.parse('${URL}/a')); throw const FormatException('f'); } on Exception catch (e) { print('general'); } on FormatException { print('específico'); } }`, out: ['general'], warn: /nunca se alcanzará/ },
  { n: 'finally después de await', c: `${H}Future<void> main() async { try { await http.get(Uri.parse('${URL}/posts/1')); throw Exception('x'); } catch (e) { print('error'); } finally { print('fin'); } }`, out: ['error', 'fin'] },

  /* ---------- patrones ---------- */
  { n: 'patrón de mapa válido', c: `void main() { final Map<String, dynamic> j = {'id': 1, 'title': 'A'}; final r = switch (j) { {'id': int id, 'title': String t} => '$id-$t', _ => 'no' }; print(r); }`, out: ['1-A'] },
  { n: 'patrón de mapa con clave extra', c: `void main() { final Map<String, dynamic> j = {'id': 1, 'title': 'A', 'extra': true}; print(switch (j) { {'id': int id} => 'id $id', _ => 'no' }); }`, out: ['id 1'] },
  { n: 'patrón de mapa con clave faltante', c: `void main() { final Map<String, dynamic> j = {'id': 1}; print(switch (j) { {'id': int id, 'title': String t} => t, _ => 'no coincide' }); }`, out: ['no coincide'] },
  { n: 'patrón de mapa con tipo distinto', c: `void main() { final Map<String, dynamic> j = {'id': '1'}; print(switch (j) { {'id': int id} => 'int', _ => 'otro tipo' }); }`, out: ['otro tipo'] },
  { n: 'double no coincide con entero JSON', c: `import 'dart:convert';\nvoid main() { final j = jsonDecode('{"precio": 3500}') as Map<String, dynamic>; print(switch (j) { {'precio': double p} => 'double $p', {'precio': num p} => 'num \${p.toDouble()}', _ => 'no' }); }`, out: ['num 3500.0'] },
  { n: 'mapa anidado', c: `void main() { final Map<String, dynamic> j = {'user': {'name': 'Ana', 'age': 20}}; print(switch (j) { {'user': {'name': String n, 'age': int a}} => '$n $a', _ => 'no' }); }`, out: ['Ana 20'] },
  { n: 'patrón de lista', c: `void main() { final List<dynamic> l = [1, 'dos']; print(switch (l) { [int a, String b] => '$a $b', _ => 'no' }); }`, out: ['1 dos'] },
  { n: 'if-case con when', c: `void main() { final Map<String, dynamic> j = {'nota': 4.5}; if (j case {'nota': double n} when n >= 3.0) { print('aprobó con $n'); } else { print('no'); } }`, out: ['aprobó con 4.5'] },
  { n: 'sentencia switch con patrones', c: `void main() { final Object v = {'tipo': 'error', 'codigo': 404}; switch (v) { case {'tipo': 'ok'}: print('bien'); case {'tipo': 'error', 'codigo': int c}: print('falló con $c'); default: print('?'); } }`, out: ['falló con 404'] },
  { n: 'switch de mapa sin _ no compila', c: `Object f(Map<String, dynamic> j) => switch (j) { {'id': int id} => id };\nvoid main() {}`, err: 'compilacion', msg: /no es exhaustiva/ },
  { n: 'variable de patrón repetida', c: `void main() { final Map<String, dynamic> j = {}; print(switch (j) { {'a': int x, 'b': int x} => x, _ => 0 }); }`, err: 'compilacion', msg: /repetida/ },
  { n: 'var y null-check en patrones', c: `void main() { final Map<String, dynamic> j = {'a': 'x', 'b': null}; print(switch (j) { {'b': var b?} => 'b=$b', {'a': var a} => 'a=$a', _ => 'no' }); }`, out: ['a=x'] },
  { n: 'Album.fromJson con {} lanza FormatException', c: `class Album { final int id; const Album(this.id); factory Album.fromJson(Map<String, dynamic> json) { return switch (json) { {'id': int id} => Album(id), _ => throw const FormatException('Failed to load album.') }; } }\nvoid main() { Album.fromJson({}); }`, err: 'ejecucion', msg: /FormatException: Failed to load album\./ },
]
