/* Tipos estáticos y firmas de las APIs integradas usadas por el analizador. */

export interface T {
  n: string
  a: T[]
  q: boolean
  /** Para tipos función: tipo de retorno conocido. */
  ret?: T
}

export const t = (n: string, a: T[] = [], q = false): T => ({ n, a, q })
export const DYN = t('dynamic')
export const INT = t('int')
export const DOUBLE = t('double')
export const NUM = t('num')
export const STRING = t('String')
export const BOOL = t('bool')
export const VOID = t('void')
export const NULL = t('Null', [], true)
export const OBJECT = t('Object')
export const OBJECT_Q = t('Object', [], true)
export const NEVER = t('Never')
export const FUNCTION = t('Function')
export const URI = t('Uri')
export const DURATION = t('Duration')

export const isDyn = (x: T) => x.n === 'dynamic'
export const nonNull = (x: T): T => (x.n === 'Null' ? NEVER : { ...x, q: false })
export const nullable = (x: T): T => (isDyn(x) || x.n === 'void' ? x : x.n === 'Null' ? x : { ...x, q: true })
export const isNum = (x: T) => ['int', 'double', 'num'].includes(x.n)
export const lista = (e: T) => t('List', [e])
export const iterable = (e: T) => t('Iterable', [e])
export const elem = (x: T, i = 0): T => x.a[i] ?? DYN

export function fmt(x: T): string {
  if (x.n === 'Null') return 'Null'
  let s = x.n
  if (x.a.length) s += '<' + x.a.map(fmt).join(', ') + '>'
  if (x.q && !isDyn(x)) s += '?'
  return s
}

/** Jerarquía de clases del programa (la provee el analizador). */
export interface Jerarquia {
  supertipos(nombre: string): string[]
}

const BUILTIN_SUPER: Record<string, string[]> = {
  int: ['num', 'Comparable'], double: ['num', 'Comparable'], num: ['Comparable'], String: ['Comparable', 'Pattern'],
  List: ['Iterable'], Set: ['Iterable'], Iterable: [], Map: [], bool: [],
  FormatException: ['Exception'], Exception: [], StateError: ['Error'], ArgumentError: ['Error'], RangeError: ['ArgumentError', 'Error'],
  UnimplementedError: ['Error'], Error: [], MapEntry: [], Function: [], Type: [], Null: [],
  Future: [], Uri: [], Duration: ['Comparable'], Response: [], ClientException: ['Exception'], TimeoutException: ['Exception'],
  JsonUnsupportedObjectError: ['Error'], TypeError: ['Error'], StackTrace: [], JsonCodec: [],
}

export function esSubclase(a: string, b: string, h?: Jerarquia): boolean {
  if (a === b) return true
  if (b === 'Object') return a !== 'Null'
  const directos = BUILTIN_SUPER[a] ?? h?.supertipos(a) ?? []
  return directos.some((s) => esSubclase(s, b, h))
}

/** ¿Se puede asignar un valor de tipo `de` a una variable de tipo `a`? */
export function asignable(de: T, a: T, h?: Jerarquia): boolean {
  if (isDyn(de) || isDyn(a)) return true
  if (de.n === 'Never') return true
  if (a.n === 'void') return true
  if (de.n === 'void') return false
  if (de.n === 'Null') return a.q
  if (de.q && !a.q) return false
  if (!esSubclase(de.n, a.n, h)) return false
  if (de.a.length && a.a.length && de.n === a.n) return de.a.every((x, i) => asignable(x, a.a[i] ?? DYN, h))
  if (de.a.length && a.a.length && (a.n === 'Iterable')) return asignable(de.a[0] ?? DYN, a.a[0] ?? DYN, h)
  return true
}

/** Tipo común más cercano (simplificado). */
export function lub(x: T, y: T, h?: Jerarquia): T {
  if (x.n === 'Never') return y
  if (y.n === 'Never') return x
  if (isDyn(x) || isDyn(y)) return DYN
  if (x.n === 'Null') return nullable(y)
  if (y.n === 'Null') return nullable(x)
  const q = x.q || y.q
  if (x.n === y.n) {
    const a = x.a.length === y.a.length ? x.a.map((ai, i) => lub(ai, y.a[i] ?? DYN, h)) : []
    return { n: x.n, a, q }
  }
  if (isNum(x) && isNum(y)) return { ...NUM, q }
  if (esSubclase(x.n, y.n, h)) return { ...y, q }
  if (esSubclase(y.n, x.n, h)) return { ...x, q }
  // superclase común de clases del usuario
  if (h) {
    const supX = [x.n, ...todosSuper(x.n, h)]
    const supY = new Set([y.n, ...todosSuper(y.n, h)])
    const comun = supX.find((s) => supY.has(s) && s !== 'Object')
    if (comun) return t(comun, [], q)
  }
  return { ...OBJECT, q }
}
function todosSuper(n: string, h: Jerarquia): string[] {
  const out: string[] = []
  const pend = [...(BUILTIN_SUPER[n] ?? h.supertipos(n))]
  while (pend.length) {
    const s = pend.shift() as string
    if (out.includes(s)) continue
    out.push(s)
    pend.push(...(BUILTIN_SUPER[s] ?? h.supertipos(s)))
  }
  return out
}

/* ---------------- Firmas de miembros integrados ---------------- */

export interface Firma {
  kind: 'get' | 'method'
  /** Tipo (get) o retorno (method). Puede depender del tipo de la lambda pasada. */
  type: T
  /** Tipos esperados de los parámetros posicionales. */
  params?: T[]
  /** Cuántos posicionales son obligatorios. */
  min?: number
  named?: Record<string, T>
  /** Tipos de parámetros de la función (lambda) que recibe como primer argumento función. */
  fnParams?: T[]
  /** El retorno usa el tipo devuelto por la lambda: 'iter' → Iterable<R>, 'list' → List<R>, 'same' → R. */
  usaRetLambda?: 'iter' | 'list' | 'same' | 'future'
  /** fold: el retorno es el tipo del primer argumento. */
  retPrimerArg?: boolean
}

const g = (type: T): Firma => ({ kind: 'get', type })
const m = (type: T, params: T[] = [], min = params.length, extra: Partial<Firma> = {}): Firma => ({ kind: 'method', type, params, min, ...extra })

const OBJETO: Record<string, Firma> = {
  toString: m(STRING),
  hashCode: g(INT),
  runtimeType: g(t('Type')),
}

export function firmaMiembro(recv: T, nombre: string): Firma | undefined {
  const E = elem(recv)
  const comunesNum: Record<string, Firma> = {
    abs: m(recv.n === 'int' ? INT : recv.n === 'double' ? DOUBLE : NUM),
    round: m(INT), floor: m(INT), ceil: m(INT), truncate: m(INT), toInt: m(INT), toDouble: m(DOUBLE),
    toStringAsFixed: m(STRING, [INT]), compareTo: m(INT, [NUM]),
    clamp: m(NUM, [NUM, NUM]), isNegative: g(BOOL), isNaN: g(BOOL), isInfinite: g(BOOL), sign: g(NUM),
    remainder: m(NUM, [NUM]),
  }
  const iterables: Record<string, Firma> = {
    length: g(INT), isEmpty: g(BOOL), isNotEmpty: g(BOOL), first: g(E), last: g(E),
    contains: m(BOOL, [OBJECT_Q]),
    map: m(iterable(DYN), [FUNCTION], 1, { fnParams: [E], usaRetLambda: 'iter' }),
    where: m(iterable(E), [FUNCTION], 1, { fnParams: [E] }),
    forEach: m(VOID, [FUNCTION], 1, { fnParams: [E] }),
    any: m(BOOL, [FUNCTION], 1, { fnParams: [E] }),
    every: m(BOOL, [FUNCTION], 1, { fnParams: [E] }),
    reduce: m(E, [FUNCTION], 1, { fnParams: [E, E] }),
    fold: m(DYN, [DYN, FUNCTION], 2, { fnParams: [DYN, E], retPrimerArg: true }),
    firstWhere: m(E, [FUNCTION], 1, { fnParams: [E], named: { orElse: FUNCTION } }),
    join: m(STRING, [STRING], 0),
    toList: m(lista(E)), toSet: m(t('Set', [E])),
    take: m(iterable(E), [INT]), skip: m(iterable(E), [INT]),
    elementAt: m(E, [INT]),
    expand: m(iterable(DYN), [FUNCTION], 1, { fnParams: [E] }),
  }
  let tabla: Record<string, Firma> = {}
  switch (recv.n) {
    case 'String':
      tabla = {
        length: g(INT), isEmpty: g(BOOL), isNotEmpty: g(BOOL),
        toUpperCase: m(STRING), toLowerCase: m(STRING), trim: m(STRING), trimLeft: m(STRING), trimRight: m(STRING),
        contains: m(BOOL, [STRING]), startsWith: m(BOOL, [STRING]), endsWith: m(BOOL, [STRING]),
        indexOf: m(INT, [STRING]), lastIndexOf: m(INT, [STRING]),
        substring: m(STRING, [INT, INT], 1), split: m(lista(STRING), [STRING]),
        replaceAll: m(STRING, [STRING, STRING]), replaceFirst: m(STRING, [STRING, STRING]),
        padLeft: m(STRING, [INT, STRING], 1), padRight: m(STRING, [INT, STRING], 1),
        compareTo: m(INT, [STRING]), codeUnitAt: m(INT, [INT]), toString: m(STRING),
      }
      break
    case 'int':
      tabla = { ...comunesNum, isEven: g(BOOL), isOdd: g(BOOL), gcd: m(INT, [INT]), toRadixString: m(STRING, [INT]) }
      break
    case 'double': case 'num':
      tabla = comunesNum
      break
    case 'bool':
      tabla = {}
      break
    case 'List':
      tabla = {
        ...iterables,
        reversed: g(iterable(E)),
        add: m(VOID, [E]), addAll: m(VOID, [iterable(E)]), insert: m(VOID, [INT, E]),
        remove: m(BOOL, [OBJECT_Q]), removeAt: m(E, [INT]), removeLast: m(E), clear: m(VOID),
        indexOf: m(INT, [E]), sort: m(VOID, [FUNCTION], 0, { fnParams: [E, E] }),
        sublist: m(lista(E), [INT, INT], 1), removeWhere: m(VOID, [FUNCTION], 1, { fnParams: [E] }),
        shuffle: m(VOID), asMap: m(t('Map', [INT, E])), cast: m(lista(DYN)),
      }
      break
    case 'Iterable':
      tabla = iterables
      break
    case 'Set':
      tabla = {
        ...iterables, add: m(BOOL, [E]), addAll: m(VOID, [iterable(E)]), remove: m(BOOL, [OBJECT_Q]), clear: m(VOID),
        union: m(t('Set', [E]), [t('Set', [E])]), intersection: m(t('Set', [E]), [t('Set', [OBJECT_Q])]), difference: m(t('Set', [E]), [t('Set', [OBJECT_Q])]),
      }
      break
    case 'Map': {
      const K = elem(recv, 0), V = elem(recv, 1)
      tabla = {
        length: g(INT), isEmpty: g(BOOL), isNotEmpty: g(BOOL),
        keys: g(iterable(K)), values: g(iterable(V)), entries: g(iterable(t('MapEntry', [K, V]))),
        containsKey: m(BOOL, [OBJECT_Q]), containsValue: m(BOOL, [OBJECT_Q]),
        remove: m(nullable(V), [OBJECT_Q]), clear: m(VOID), addAll: m(VOID, [t('Map', [K, V])]),
        forEach: m(VOID, [FUNCTION], 1, { fnParams: [K, V] }),
        putIfAbsent: m(V, [K, FUNCTION], 2, { fnParams: [] }),
        update: m(V, [K, FUNCTION], 2, { fnParams: [V] }),
        map: m(t('Map', [DYN, DYN]), [FUNCTION], 1, { fnParams: [K, V] }),
      }
      break
    }
    case 'MapEntry':
      tabla = { key: g(elem(recv, 0)), value: g(elem(recv, 1)) }
      break
    case 'Exception': case 'FormatException': case 'StateError': case 'ArgumentError': case 'RangeError': case 'Error': case 'UnimplementedError':
      tabla = { message: g(DYN) }
      break
    case 'Future': {
      const fe = t('Future', [E])
      tabla = {
        then: m(t('Future', [DYN]), [FUNCTION], 1, { fnParams: [E], usaRetLambda: 'future', named: { onError: FUNCTION } }),
        catchError: m(fe, [FUNCTION], 1, { fnParams: [DYN], named: { test: FUNCTION } }),
        whenComplete: m(fe, [FUNCTION], 1, { fnParams: [] }),
        timeout: m(fe, [DURATION], 1, { named: { onTimeout: FUNCTION } }),
      }
      break
    }
    case 'Response':
      tabla = {
        statusCode: g(INT), body: g(STRING), headers: g(t('Map', [STRING, STRING])), reasonPhrase: g(nullable(STRING)),
        contentLength: g(nullable(INT)),
      }
      break
    case 'ClientException':
      tabla = { message: g(STRING), uri: g(nullable(URI)) }
      break
    case 'TimeoutException':
      tabla = { message: g(nullable(STRING)), duration: g(nullable(DURATION)) }
      break
    case 'Uri':
      tabla = {
        scheme: g(STRING), host: g(STRING), path: g(STRING), query: g(STRING), port: g(INT), authority: g(STRING),
        pathSegments: g(lista(STRING)), queryParameters: g(t('Map', [STRING, STRING])), toString: m(STRING),
      }
      break
    case 'Duration':
      tabla = { inMilliseconds: g(INT), inSeconds: g(INT), inMicroseconds: g(INT), inMinutes: g(INT) }
      break
    case 'JsonCodec':
      tabla = { encode: m(STRING, [OBJECT_Q]), decode: m(DYN, [STRING]) }
      break
  }
  return propia(tabla, nombre) ?? propia(OBJETO, nombre)
}

/** Constructores y miembros estáticos de tipos integrados: int.parse, List.filled... */
export function firmaEstatica(clase: string, nombre: string | null, targs: T[] = []): Firma | undefined {
  const E = targs[0] ?? DYN
  const k = `${clase}.${nombre ?? ''}`
  const tabla: Record<string, Firma> = {
    'int.parse': m(INT, [STRING], 1, { named: { radix: INT } }),
    'int.tryParse': m(nullable(INT), [STRING]),
    'double.parse': m(DOUBLE, [STRING]),
    'double.tryParse': m(nullable(DOUBLE), [STRING]),
    'num.parse': m(NUM, [STRING]),
    'String.fromCharCode': m(STRING, [INT]),
    'List.filled': m(lista(E), [INT, E], 2, { named: { growable: BOOL } }),
    'List.generate': m(lista(E), [INT, FUNCTION], 2, { fnParams: [INT], usaRetLambda: targs.length ? undefined : 'list' }),
    'List.empty': m(lista(E), [], 0, { named: { growable: BOOL } }),
    'List.of': m(lista(E), [iterable(E)]),
    'List.from': m(lista(E), [iterable(DYN)]),
    'Set.of': m(t('Set', [E]), [iterable(E)]),
    'Set.from': m(t('Set', [E]), [iterable(DYN)]),
    'Map.': m(t('Map', [targs[0] ?? DYN, targs[1] ?? DYN])),
    'Set.': m(t('Set', [E])),
    'List.': m(lista(E)),
    'Exception.': m(t('Exception'), [DYN], 0),
    'FormatException.': m(t('FormatException'), [STRING, DYN], 0),
    'StateError.': m(t('StateError'), [STRING]),
    'ArgumentError.': m(t('ArgumentError'), [DYN], 0),
    'RangeError.': m(t('RangeError'), [DYN]),
    'UnimplementedError.': m(t('UnimplementedError'), [STRING], 0),
    'MapEntry.': m(t('MapEntry', [targs[0] ?? DYN, targs[1] ?? DYN]), [targs[0] ?? DYN, targs[1] ?? DYN]),
    'int.maxFinite': g(INT),
    'Future.value': m(t('Future', [E]), [DYN], 0),
    'Future.error': m(t('Future', [E]), [OBJECT_Q, DYN], 1),
    'Future.delayed': m(t('Future', [E]), [DURATION, FUNCTION], 1, { fnParams: [], usaRetLambda: targs.length ? undefined : 'future' }),
    'Future.wait': m(t('Future', [lista(DYN)]), [iterable(DYN)]),
    'Future.': m(t('Future', [E]), [FUNCTION], 1, { fnParams: [], usaRetLambda: targs.length ? undefined : 'future' }),
    'Duration.': m(DURATION, [], 0, { named: { days: INT, hours: INT, minutes: INT, seconds: INT, milliseconds: INT, microseconds: INT } }),
    'Duration.zero': g(DURATION),
    'Uri.parse': m(URI, [STRING]),
    'Uri.tryParse': m(nullable(URI), [STRING]),
    'Uri.https': m(URI, [STRING, STRING, t('Map', [STRING, DYN], true)], 1),
    'Uri.http': m(URI, [STRING, STRING, t('Map', [STRING, DYN], true)], 1),
    'Response.': m(t('Response'), [STRING, INT], 2, { named: { headers: t('Map', [STRING, STRING]), reasonPhrase: STRING } }),
    'ClientException.': m(t('ClientException'), [STRING, nullable(URI)], 1),
    'TimeoutException.': m(t('TimeoutException'), [nullable(STRING), nullable(DURATION)], 0),
    'double.infinity': g(DOUBLE), 'double.nan': g(DOUBLE), 'double.maxFinite': g(DOUBLE),
  }
  return propia(tabla, k)
}

export const TIPOS_INTEGRADOS = new Set([
  'int', 'double', 'num', 'String', 'bool', 'void', 'dynamic', 'Object', 'Null', 'Never', 'List', 'Map', 'Set', 'Iterable',
  'Function', 'MapEntry', 'Exception', 'Error', 'FormatException', 'StateError', 'ArgumentError', 'RangeError', 'UnimplementedError',
  'Type', 'Comparable', 'Future', 'Uri', 'Duration', 'StackTrace', 'TypeError',
])

/** Acceso seguro: evita leer propiedades del prototipo (toString, constructor...). */
export function propia<V>(o: Record<string, V>, k: string): V | undefined { return Object.hasOwn(o, k) ? o[k] : undefined }

export const FUNCIONES_MATH: Record<string, Firma> = {
  max: m(NUM, [NUM, NUM]), min: m(NUM, [NUM, NUM]), sqrt: m(DOUBLE, [NUM]), pow: m(NUM, [NUM, NUM]),
  pi: g(DOUBLE), e: g(DOUBLE),
}

/* ---------------- librerías importables ---------------- */
export const URI_HTTP = 'package:http/http.dart'
export const URI_CONVERT = 'dart:convert'
export const URI_ASYNC = 'dart:async'

const RESP = t('Future', [t('Response')])
const NOMBRADOS_ESCRITURA = { headers: t('Map', [STRING, STRING], true), body: OBJECT_Q, encoding: DYN }

/** Funciones de alto nivel de cada librería. */
export const LIBRERIAS: Record<string, Record<string, Firma>> = {
  [URI_HTTP]: {
    get: m(RESP, [URI], 1, { named: { headers: t('Map', [STRING, STRING], true) } }),
    head: m(RESP, [URI], 1, { named: { headers: t('Map', [STRING, STRING], true) } }),
    post: m(RESP, [URI], 1, { named: NOMBRADOS_ESCRITURA }),
    put: m(RESP, [URI], 1, { named: NOMBRADOS_ESCRITURA }),
    patch: m(RESP, [URI], 1, { named: NOMBRADOS_ESCRITURA }),
    delete: m(RESP, [URI], 1, { named: NOMBRADOS_ESCRITURA }),
    read: m(t('Future', [STRING]), [URI], 1, { named: { headers: t('Map', [STRING, STRING], true) } }),
  },
  [URI_CONVERT]: {
    jsonEncode: m(STRING, [OBJECT_Q], 1, { named: { toEncodable: FUNCTION } }),
    jsonDecode: m(DYN, [STRING], 1, { named: { reviver: FUNCTION } }),
    json: g(t('JsonCodec')),
  },
  [URI_ASYNC]: {
    unawaited: m(VOID, [t('Future', [DYN], true)]),
  },
}

/** Tipos que solo existen si se importa su librería. */
export const TIPOS_LIBRERIA: Record<string, string> = {
  Response: URI_HTTP, ClientException: URI_HTTP, Client: URI_HTTP,
  TimeoutException: URI_ASYNC, Completer: URI_ASYNC, FutureOr: URI_ASYNC, Stream: URI_ASYNC,
  JsonUnsupportedObjectError: URI_CONVERT, JsonCodec: URI_CONVERT,
}
