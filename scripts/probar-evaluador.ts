/* Pruebas del evaluador de Dart. Ejecutar con: node scripts/probar-evaluador.ts
   Cada caso indica la salida esperada (según Dart 3) o el tipo de error esperado. */
import { ejecutarDart, validarEjercicio } from '../src/dart/index.ts'
import { casosHttp, type CasoHttp } from './casos-http.ts'

type Caso = CasoHttp

const casos: Caso[] = [
  { n: 'hola mundo', c: `void main() { print('Hola, Konrad'); }`, out: ['Hola, Konrad'] },
  { n: 'interpolación', c: `void main() { var nombre = 'Ana'; int edad = 20; print('$nombre tiene \${edad + 1} años'); }`, out: ['Ana tiene 21 años'] },
  { n: 'división', c: `void main() { print(7 / 2); print(7 ~/ 2); print(7 % 2); print(4 / 2); print(-7 % 3); }`, out: ['3.5', '3', '1', '2.0', '2'] },
  { n: 'double formato', c: `void main() { double d = 5; print(d); print(0.1 + 0.2); print(1.5e3); print(3.14159.toStringAsFixed(2)); }`, out: ['5.0', '0.30000000000000004', '1500.0', '3.14'] },
  { n: 'var no es dinámico', c: `void main() { var x = 10; x = 'diez'; }`, err: 'compilacion', msg: /String.*no se puede asignar/ },
  { n: 'int = double', c: `void main() { int x = 7 / 2; print(x); }`, err: 'compilacion', msg: /~\// },
  { n: 'final reasignado', c: `void main() { final a = 1; a = 2; }`, err: 'compilacion', msg: /final/ },
  { n: 'const reasignado', c: `void main() { const a = 1; a = 2; }`, err: 'compilacion', msg: /const/ },
  { n: 'const con valor de ejecución', c: `void main() { var x = 3; const y = x * 2; print(y); }`, err: 'compilacion', msg: /const/ },
  { n: 'final lista mutable', c: `void main() { final l = [1, 2]; l.add(3); print(l); }`, out: ['[1, 2, 3]'] },
  { n: 'const lista inmutable', c: `void main() { const l = [1, 2]; l.add(3); }`, err: 'compilacion', msg: /const/ },
  { n: 'null safety: asignar null', c: `void main() { String s = null; }`, err: 'compilacion', msg: /Null/ },
  { n: 'null safety: acceso', c: `void main() { String? s; print(s.length); }`, err: 'compilacion', msg: /puede ser null/ },
  { n: 'null safety: ?.', c: `void main() { String? s; print(s?.length); }`, out: ['null'] },
  { n: 'null safety: ??', c: `void main() { String? s; print(s ?? 'Anónimo'); s ??= 'Luis'; print(s); }`, out: ['Anónimo', 'Luis'] },
  { n: 'null safety: ! en null', c: `void main() { String? s; print(s!.length); }`, err: 'ejecucion', msg: /Null check/ },
  { n: 'promoción por inicialización', c: `void main() { String? s = 'abc'; print(s.length); s = null; print(s?.length); }`, out: ['3', 'null'] },
  { n: 'nullable desde función', c: `String? leer() => 'Konrad';\nvoid main() { String? s = leer(); print(s.length); }`, err: 'compilacion', msg: /puede ser null/ },
  { n: 'promoción', c: `void main() { String? s = obtener(); if (s != null) { print(s.length); } }\nString? obtener() => 'hola';`, out: ['4'] },
  { n: 'promoción tras return', c: `int largo(String? s) { if (s == null) return 0; return s.length; }\nvoid main() { print(largo('abc')); print(largo(null)); }`, out: ['3', '0'] },
  { n: 'late sin asignar', c: `late String t;\nvoid main() { print(t); }`, err: 'ejecucion', msg: /LateInitializationError/ },
  { n: 'local no asignada', c: `void main() { int x; print(x); }`, err: 'compilacion', msg: /asignarse antes/ },
  { n: 'local asignada después', c: `void main() { int x; x = 4; print(x); }`, out: ['4'] },
  { n: 'condición no bool', c: `void main() { var n = 3; if (n) { print('a'); } }`, err: 'compilacion', msg: /bool/ },
  { n: 'for', c: `void main() { for (var i = 0; i < 3; i++) { print(i); } }`, out: ['0', '1', '2'] },
  { n: 'for-in y where', c: `void main() { var notas = [3.0, 4.5, 2.8]; var ok = notas.where((n) => n >= 3.0).toList(); print(ok); for (final n in notas) { if (n < 3) continue; print(n); } }`, out: ['[3.0, 4.5]', '3.0', '4.5'] },
  { n: 'while/do', c: `void main() { var i = 0; while (i < 2) { i++; } print(i); do { i--; } while (i > 5); print(i); }`, out: ['2', '1'] },
  { n: 'switch sentencia', c: `void main() { var d = 2; switch (d) { case 1: print('uno'); case 2: print('dos'); case 3: print('tres'); default: print('otro'); } }`, out: ['dos'] },
  { n: 'switch expresión', c: `String tipo(int d) => switch (d) { 6 || 7 => 'fin de semana', _ => 'laborable' };\nvoid main() { print(tipo(7)); print(tipo(2)); }`, out: ['fin de semana', 'laborable'] },
  { n: 'enum + switch exhaustivo', c: `enum Color { rojo, verde, azul }\nvoid main() { var c = Color.verde; print(c); print(c.name); print(c.index); print(Color.values.length); }`, out: ['Color.verde', 'verde', '1', '3'] },
  { n: 'switch no exhaustivo', c: `enum Color { rojo, verde }\nString f(Color c) => switch (c) { Color.rojo => 'r' };\nvoid main() { print(f(Color.rojo)); }`, err: 'compilacion', msg: /exhaustivo/ },
  { n: 'listas y mapas', c: `void main() { var l = <int>[]; l.add(5); l.addAll([1, 2]); print(l.length); var m = {'a': 1, 'b': 2}; m['c'] = 3; print(m); print(m['z']); print(m.keys.toList()); }`, out: ['3', '{a: 1, b: 2, c: 3}', 'null', '[a, b, c]'] },
  { n: '{} es Map', c: `void main() { var s = {}; print(s.runtimeType); var t = <String>{}; t.add('x'); t.add('x'); print(t); }`, out: ['Map', '{x}'] },
  { n: 'colección if/for/spread', c: `void main() { var activo = true; var base = [1, 2]; List<int>? extra; var l = [0, ...base, ...?extra, if (activo) 9, for (var i in [3, 4]) i * 10]; print(l); }`, out: ['[0, 1, 2, 9, 30, 40]'] },
  { n: 'map sin toList a List', c: `void main() { List<int> l = [1, 2].map((x) => x * 2); }`, err: 'compilacion', msg: /toList/ },
  { n: 'map y join', c: `void main() { var l = [1, 2, 3]; print(l.map((x) => x * 2)); print(l.map((x) => 'n$x').join(', ')); print(l.fold(0, (a, b) => a + b)); print(l.reduce((a, b) => a > b ? a : b)); }`, out: ['(2, 4, 6)', 'n1, n2, n3', '6', '3'] },
  { n: 'índice fuera de rango', c: `void main() { var l = [1, 2]; print(l[2]); }`, err: 'ejecucion', msg: /RangeError/ },
  { n: 'funciones nombradas', c: `double envio({required double peso, bool express = false}) => express ? peso * 2 : peso;\nvoid main() { print(envio(peso: 3)); print(envio(express: true, peso: 2.5)); }`, out: ['3.0', '5.0'] },
  { n: 'falta required', c: `void f({required int a}) {}\nvoid main() { f(); }`, err: 'compilacion', msg: /requerido 'a'/ },
  { n: 'nombrado sin required ni default', c: `void f({int a}) {}\nvoid main() { f(a: 1); }`, err: 'compilacion', msg: /no anulable/ },
  { n: 'posicionales opcionales', c: `String saludo(String n, [String? t]) => t == null ? 'Hola $n' : 'Hola $t $n';\nvoid main() { print(saludo('Ana')); print(saludo('Ana', 'Dra.')); }`, out: ['Hola Ana', 'Hola Dra. Ana'] },
  { n: 'demasiados argumentos', c: `int suma(int a, int b) => a + b;\nvoid main() { print(suma(1, 2, 3)); }`, err: 'compilacion', msg: /Demasiados/ },
  { n: 'tipo argumento', c: `int suma(int a, int b) => a + b;\nvoid main() { print(suma(1, '2')); }`, err: 'compilacion', msg: /String/ },
  { n: 'closure contador', c: `Function crear() { var c = 0; return () => ++c; }\nvoid main() { var f = crear(); f(); print(f()); }`, out: ['2'] },
  { n: 'retorno faltante', c: `int f(int x) { if (x > 0) { return 1; } }\nvoid main() { print(f(1)); }`, err: 'compilacion', msg: /return/ },
  { n: 'clase básica', c: `class Persona {\n  final String nombre;\n  int edad;\n  Persona(this.nombre, this.edad);\n  void cumplir() { edad++; }\n  @override\n  String toString() => '$nombre ($edad)';\n}\nvoid main() { var p = Persona('Ana', 20); p.cumplir(); print(p); print(p.nombre); }`, out: ['Ana (21)', 'Ana'] },
  { n: 'campo sin inicializar', c: `class A { String nombre; }\nvoid main() { print(A()); }`, err: 'compilacion', msg: /inicializarse/ },
  { n: 'campo final en cuerpo', c: `class A { final int x; A(int v) { x = v; } }\nvoid main() { A(1); }`, err: 'compilacion', msg: /final|inicializa/ },
  { n: 'ctor nombrado + inicializadores', c: `class Punto {\n  final double x, y;\n  Punto(this.x, this.y);\n  Punto.origen() : x = 0, y = 0;\n  double get suma => x + y;\n}\nvoid main() { var p = Punto.origen(); print(p.suma); print(Punto(1, 2.5).suma); }`, out: ['0.0', '3.5'] },
  { n: 'nombrados en ctor', c: `class Producto {\n  final String nombre;\n  final double precio;\n  Producto({required this.nombre, required this.precio});\n}\nvoid main() { var p = Producto(nombre: 'Café', precio: 3500); print('\${p.nombre}: \${p.precio}'); }`, out: ['Café: 3500.0'] },
  { n: 'herencia y super', c: `class Animal {\n  final String nombre;\n  Animal(this.nombre);\n  String sonido() => '...';\n  String presentar() => '$nombre dice \${sonido()}';\n}\nclass Perro extends Animal {\n  Perro(super.nombre);\n  @override\n  String sonido() => 'guau';\n}\nvoid main() { Animal a = Perro('Toby'); print(a.presentar()); print(a is Perro); }`, out: ['Toby dice guau', 'true'] },
  { n: 'super sin args', c: `class A { final int x; A(this.x); }\nclass B extends A { B(); }\nvoid main() { B(); }`, err: 'compilacion', msg: /super/ },
  { n: 'abstract', c: `abstract class Figura { double area(); }\nclass Cuadrado extends Figura { final double l; Cuadrado(this.l); @override double area() => l * l; }\nvoid main() { Figura f = Cuadrado(3); print(f.area()); }`, out: ['9.0'] },
  { n: 'instanciar abstract', c: `abstract class Figura { double area(); }\nvoid main() { var f = Figura(); }`, err: 'compilacion', msg: /abstract/ },
  { n: 'falta implementar', c: `abstract class Figura { double area(); }\nclass C extends Figura {}\nvoid main() { C(); }`, err: 'compilacion', msg: /implementación/ },
  { n: 'implements', c: `class Volador { void volar() {} }\nclass Avion implements Volador {}\nvoid main() {}`, err: 'compilacion', msg: /implements/ },
  { n: 'mixins', c: `mixin Nadador { String nadar() => 'nada'; }\nclass Animal {}\nclass Pato extends Animal with Nadador {}\nvoid main() { print(Pato().nadar()); }`, out: ['nada'] },
  { n: 'static', c: `class Contador { static int total = 0; Contador() { total++; } static String info() => 'Total: $total'; }\nvoid main() { Contador(); Contador(); print(Contador.info()); }`, out: ['Total: 2'] },
  { n: 'getter/setter', c: `class Temp {\n  double _c = 0;\n  double get f => _c * 9 / 5 + 32;\n  set f(double v) => _c = (v - 32) * 5 / 9;\n}\nvoid main() { var t = Temp(); t.f = 212; print(t.f); }`, out: ['212.0'] },
  { n: 'const identical', c: `class M { final String c; const M(this.c); }\nvoid main() { var a = const M('x'); var b = const M('x'); var c = M('x'); print(identical(a, b)); print(identical(a, c)); }`, out: ['true', 'false'] },
  { n: 'operator ==', c: `class D {\n  final int v;\n  D(this.v);\n  @override\n  bool operator ==(Object o) => o is D && o.v == v;\n  @override\n  int get hashCode => v.hashCode;\n  D operator +(D o) => D(v + o.v);\n}\nvoid main() { print(D(2) == D(2)); print((D(1) + D(2)).v); }`, out: ['true', '3'] },
  { n: 'excepciones', c: `void main() {\n  try {\n    int.parse('abc');\n  } on FormatException catch (e) {\n    print('No es número');\n  } finally {\n    print('fin');\n  }\n}`, out: ['No es número', 'fin'] },
  { n: 'throw propio', c: `void retirar(double s, double m) { if (m > s) throw Exception('Fondos insuficientes'); }\nvoid main() { try { retirar(10, 20); } catch (e) { print(e); } }`, out: ['Exception: Fondos insuficientes'] },
  { n: 'excepción no capturada', c: `void main() { throw StateError('mal'); }`, err: 'ejecucion', msg: /Bad state: mal/ },
  { n: 'cascada', c: `class C { int a = 0; int b = 0; }\nvoid main() { var c = C()..a = 1..b = 2; print(c.a + c.b); var l = <int>[]..add(1)..add(2); print(l); }`, out: ['3', '[1, 2]'] },
  { n: 'bucle infinito', c: `void main() { var i = 0; while (true) { i++; } }`, err: 'ejecucion', msg: /bucle infinito/ },
  { n: 'nombre no definido', c: `void main() { print(nombre); }`, err: 'compilacion', msg: /no está definido/ },
  { n: 'falta punto y coma', c: `void main() {\n  var x = 3\n  print(x);\n}`, err: 'compilacion', msg: /;/ },
  { n: 'String + int', c: `void main() { var t = 'Edad: ' + 20; }`, err: 'compilacion', msg: /String/ },
  { n: 'parse y conversión', c: `void main() { var n = int.parse('42'); var d = double.parse('3.5'); print(n + 1); print(d * 2); print(n.toString().length); print(10.toDouble()); print(3.7.round()); }`, out: ['43', '7.0', '2', '10.0', '4'] },
  { n: 'sort con comparador', c: `void main() { var l = ['pera', 'kiwi', 'uva']; l.sort((a, b) => a.length.compareTo(b.length)); print(l); }`, out: ['[uva, pera, kiwi]'] },
  { n: 'map entries', c: `void main() { var m = {'a': 1, 'b': 2}; for (var e in m.entries) { print('\${e.key}=\${e.value}'); } m.forEach((k, v) => print(k + v.toString())); }`, out: ['a=1', 'b=2', 'a1', 'b2'] },
  { n: 'is y as', c: `void main() { Object o = 'hola'; if (o is String) { print(o.toUpperCase()); } Object n = 3; print((n as int) + 1); }`, out: ['HOLA', '4'] },
  { n: 'as falla', c: `void main() { Object n = 'x'; print(n as int); }`, err: 'ejecucion', msg: /as int/ },
  { n: 'void en print', c: `void f() {}\nvoid main() { print(f()); }`, err: 'compilacion', msg: /void/ },
  { n: 'labels', c: `void main() { externo: for (var i = 1; i <= 3; i++) { for (var j = 1; j <= 3; j++) { if (j == 2) continue externo; print('$i$j'); } } }`, out: ['11', '21', '31'] },
  { n: 'factory', c: `class Logger {\n  static final Map<String, Logger> _cache = {};\n  final String nombre;\n  Logger._(this.nombre);\n  factory Logger(String n) => _cache.putIfAbsent(n, () => Logger._(n));\n}\nvoid main() { print(identical(Logger('a'), Logger('a'))); }`, out: ['true'] },
  { n: 'sealed switch', c: `sealed class Forma {}\nclass Circulo extends Forma { final double r; Circulo(this.r); }\nclass Cuadro extends Forma { final double l; Cuadro(this.l); }\ndouble area(Forma f) => switch (f) { Circulo c => 3 * c.r * c.r, Cuadro q => q.l * q.l };\nvoid main() { print(area(Cuadro(2))); }`, out: ['4.0'] },
  { n: 'campo nullable promoción', c: `class U { String? apodo; }\nvoid main() { var u = U(); if (u.apodo != null) { print(u.apodo.length); } }`, err: 'compilacion', msg: /promoción/ },
  { n: 'late en clase', c: `class S { late String token; void iniciar() { token = 'abc'; } }\nvoid main() { var s = S(); s.iniciar(); print(s.token); var t = S(); print(t.token); }`, err: 'ejecucion', msg: /LateInitializationError/ },
  { n: 'recursión', c: `int fact(int n) => n <= 1 ? 1 : n * fact(n - 1);\nvoid main() { print(fact(5)); }`, out: ['120'] },
  { n: 'List.generate', c: `void main() { var l = List.generate(4, (i) => i * i); print(l); var f = List.filled(2, 'x'); print(f); }`, out: ['[0, 1, 4, 9]', '[x, x]'] },
  { n: 'métodos de String', c: `void main() { var s = '  Konrad Lorenz '; print(s.trim().toUpperCase()); print(s.contains('Lorenz')); print('a,b'.split(',')); print('abc'.substring(1)); print('7'.padLeft(3, '0')); }`, out: ['KONRAD LORENZ', 'true', '[a, b]', 'bc', '007'] },
  { n: 'mixin on', c: `class Animal {}\nmixin Volador on Animal { String volar() => 'vuela'; }\nclass Pez {}\nclass Ave extends Animal with Volador {}\nvoid main() { print(Ave().volar()); }`, out: ['vuela'] },
  { n: 'herencia orden ctor', c: `class A { A() { print('A'); } }\nclass B extends A { final int x; B(this.x) : super() { print('B $x'); } }\nvoid main() { B(1); }`, out: ['A', 'B 1'] },
  { n: 'nombre con mayúscula', c: `void main() { var Total = 3; string s = 'x'; }`, err: 'compilacion', msg: /string/ },
  { n: 'toString por defecto', c: `class A {}\nvoid main() { print(A()); }`, out: ["Instance of 'A'"] },
  { n: 'interpolación sin llaves', c: `void main() { var precio = 20; print('Total: $precio * 2'); print('Total: \${precio * 2}'); }`, out: ['Total: 20 * 2', 'Total: 40'] },
  { n: 'num mixto', c: `void main() { num x = 1; x += 2.5; print(x); int a = 5; double b = 2; print(a + b); print(a * 2); }`, out: ['3.5', '7.0', '10'] },
  { n: 'advertencia ! innecesario', c: `void main() { String s = 'a'; print(s!.length); }`, out: ['1'], warn: /innecesario/ },
  { n: 'métodos sobre clase en lista', c: `class P { final String n; final double v; P(this.n, this.v); }\nvoid main() { var ps = [P('a', 2), P('b', 3.5)]; var total = ps.fold(0.0, (s, p) => s + p.v); print(total); print(ps.map((p) => p.n).toList()); }`, out: ['5.5', '[a, b]'] },
]
const base = casos.length
casos.push(...casosHttp)

let ok = 0
const fallos: string[] = []
for (const k of casos) {
  const r = ejecutarDart(k.c, { escenario: k.esc })
  let bien = true
  let motivo = ''
  if (k.err) {
    const e = r.errores[0]
    if (!e || e.tipo !== k.err) { bien = false; motivo = `esperaba error de ${k.err}, obtuvo ${e ? e.tipo + ': ' + e.mensaje : 'sin error (salida: ' + JSON.stringify(r.salida) + ')'}` }
    else if (k.msg && !k.msg.test(e.mensaje)) { bien = false; motivo = `mensaje no coincide: ${e.mensaje}` }
  } else {
    if (r.errores.length) { bien = false; motivo = `error inesperado: ${r.errores[0]?.tipo} L${r.errores[0]?.linea}: ${r.errores[0]?.mensaje}` }
    else if (k.out && JSON.stringify(r.salida) !== JSON.stringify(k.out)) { bien = false; motivo = `salida ${JSON.stringify(r.salida)} ≠ ${JSON.stringify(k.out)}` }
    if (bien && k.warn && !r.advertencias.some((w) => k.warn?.test(w.mensaje))) { bien = false; motivo = 'faltó advertencia: ' + JSON.stringify(r.advertencias) }
    if (bien && k.tMin !== undefined && r.tiempoTotal < k.tMin) { bien = false; motivo = `tiempo ${r.tiempoTotal} < ${k.tMin}` }
    if (bien && k.tMax !== undefined && r.tiempoTotal > k.tMax) { bien = false; motivo = `tiempo ${r.tiempoTotal} > ${k.tMax}` }
  }
  if (bien) ok++
  else fallos.push(`✗ ${k.n}: ${motivo}`)
}

// validación de ejercicios
const v = validarEjercicio(
  `class Cuenta {\n  final String titular;\n  double _saldo = 0;\n  Cuenta(this.titular);\n  double get saldo => _saldo;\n  void depositar(double m) { if (m <= 0) throw ArgumentError('monto'); _saldo += m; }\n}`,
  [{ nombre: 'deposita', codigo: `var c = Cuenta('Ana'); c.depositar(50); print(c.saldo);`, esperado: '50.0' }],
)
if (v.ok) ok++
else fallos.push('✗ validarEjercicio: ' + JSON.stringify(v))

console.log(fallos.join('\n'))
console.log(`\n${ok}/${casos.length + 1} pruebas correctas`)
if (fallos.length) process.exit(1)
