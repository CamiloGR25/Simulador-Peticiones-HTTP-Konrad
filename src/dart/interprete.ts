/* Intérprete del subconjunto de Dart. Ejecuta el AST ya validado por el analizador. */
import type { Arg, ClassDecl, CollElem, CtorDecl, EnumDecl, Expr, FunDecl, Params, Pattern, Program, Stmt, TypeNode } from './ast.ts'
import { DartError } from './lexer.ts'
import type { Metodo, ServidorHttp } from '../servidor/tipos.ts'

/* ---------------- valores ---------------- */
export interface VInt { t: 'int'; v: number }
export interface VDouble { t: 'double'; v: number }
export interface VList { t: 'list'; items: Val[]; iter?: boolean; fixed?: boolean; isConst?: boolean; elem?: string; estricta?: boolean }
export interface VMap { t: 'map'; m: Map<string, { k: Val; v: Val }>; isConst?: boolean; kt?: string; vt?: string }
export interface VSet { t: 'set'; m: Map<string, Val>; isConst?: boolean }
export interface VObj { t: 'obj'; cls: ClaseRT; f: Map<string, Val>; id: number; late: Set<string> }
export interface VFun { t: 'fun'; name: string; params: Params; body?: Stmt | Expr; isArrow: boolean; env: Env; self?: VObj; owner?: ClaseRT; ret?: TypeNode; isAsync?: boolean; native?: (args: Val[], named: Map<string, Val>, line: number) => Val }
export interface VEnum { t: 'enum'; en: string; name: string; index: number }
export interface VExc { t: 'exc'; tipo: string; msg: Val; id: number; extra?: Record<string, Val> }
export interface VEntry { t: 'entry'; k: Val; v: Val }
export interface VType { t: 'type'; name: string }
/** Future de Dart: pendiente o completado con valor o con error. */
export interface VFuture { t: 'future'; id: number; estado: 'pendiente' | 'valor' | 'error'; valor: Val; error?: unknown; oyentes: (() => void)[]; manejado: boolean; arg: string }
/** Objetos nativos de librerías: Response, Uri, Duration, JsonCodec. */
export interface VNat { t: 'nat'; clase: 'Response' | 'Uri' | 'Duration' | 'JsonCodec'; d: Record<string, unknown> }
export type Val = null | boolean | string | VInt | VDouble | VList | VMap | VSet | VObj | VFun | VEnum | VExc | VEntry | VType | VFuture | VNat

export const int = (v: number): VInt => ({ t: 'int', v: Math.trunc(v) })
export const dbl = (v: number): VDouble => ({ t: 'double', v })

interface ClaseRT { decl: ClassDecl; sup?: ClaseRT; mixins: ClaseRT[]; statics: Map<string, Val>; staticsInit: Set<string> }

class Env {
  vars = new Map<string, { v: Val; late?: boolean; unset?: boolean; tipo?: string; mod?: string; line?: number; tn?: TypeNode }>()
  parent?: Env
  constructor(parent?: Env) { this.parent = parent }
  get(n: string): { v: Val; late?: boolean; unset?: boolean; tipo?: string; tn?: TypeNode } | undefined { return this.vars.get(n) ?? this.parent?.get(n) }
  def(n: string, v: Val, extra: { late?: boolean; unset?: boolean; tipo?: string; mod?: string; line?: number; tn?: TypeNode } = {}) { this.vars.set(n, { v, ...extra }) }
  set(n: string, v: Val): boolean {
    const e = this.vars.get(n)
    if (e) { e.v = v; e.unset = false; return true }
    return this.parent ? this.parent.set(n, v) : false
  }
}

class Break { label?: string; constructor(l?: string) { this.label = l } }
class Continue { label?: string; constructor(l?: string) { this.label = l } }
class Return { v: Val; constructor(v: Val) { this.v = v } }
export class DartThrow { v: Val; line: number; constructor(v: Val, line: number) { this.v = v; this.line = line } }

export interface Salida { lineas: string[]; variables: VariableFinal[]; pasos: number }
export type EventoEjec =
  | { t: number; tipo: 'print'; texto: string }
  | { t: number; tipo: 'envio' | 'respuesta'; id: number }
  | { t: number; tipo: 'espera'; linea: number }
export interface VariableFinal { nombre: string; tipo: string; valor: string; modificador: string }

let idSeq = 1

/* ---------------- utilidades de valores ---------------- */
function fmtDouble(v: number): string {
  if (Number.isNaN(v)) return 'NaN'
  if (v === Infinity) return 'Infinity'
  if (v === -Infinity) return '-Infinity'
  if (Number.isInteger(v) && Math.abs(v) < 1e21) return (Object.is(v, -0) ? '-0' : String(v)) + '.0'
  const s = String(v)
  return s.replace('e+', 'e+')
}

export function tipoRT(v: Val): string {
  if (v === null) return 'Null'
  if (typeof v === 'boolean') return 'bool'
  if (typeof v === 'string') return 'String'
  switch (v.t) {
    case 'int': return 'int'
    case 'double': return 'double'
    case 'list': return v.iter ? 'Iterable' : `List<${v.elem ?? 'dynamic'}>`
    case 'map': return v.vt ? `_Map<${v.kt ?? 'dynamic'}, ${v.vt}>` : 'Map'
    case 'set': return 'Set'
    case 'obj': return v.cls.decl.name
    case 'fun': return 'Function'
    case 'enum': return v.en
    case 'exc': return v.tipo
    case 'entry': return 'MapEntry'
    case 'type': return 'Type'
    case 'future': return `Future<${v.arg}>`
    case 'nat': return v.clase
  }
}

function claveDe(v: Val): string {
  if (v === null) return 'n'
  if (typeof v === 'boolean') return 'b' + v
  if (typeof v === 'string') return 's' + v
  if (v.t === 'int' || v.t === 'double') return 'd' + v.v
  if (v.t === 'enum') return 'e' + v.en + '.' + v.name
  if (v.t === 'obj') return 'o' + v.id
  return 'x' + Math.random()
}

/* ---------------- intérprete ---------------- */
export class Interprete {
  private prog: Program
  private globals = new Env()
  private clases = new Map<string, ClaseRT>()
  private enums = new Map<string, EnumDecl>()
  private funcs = new Map<string, FunDecl>()
  private out: string[] = []
  private pasos = 0
  private maxPasos: number
  private profundidad = 0
  private mainEnv?: Env
  private lineaActual = 0
  private canonicos = new Map<string, Val>()
  /* asincronía: reloj virtual, microtareas y temporizadores */
  reloj = 0
  private micro: (() => void)[] = []
  private timers: { t: number; seq: number; fn: () => void }[] = []
  private seqT = 0
  tiempos: number[] = []
  eventos: EventoEjec[] = []
  private servidor?: ServidorHttp
  private static LIMITE_TIEMPO = 120000

  constructor(prog: Program, maxPasos = 400000, servidor?: ServidorHttp) {
    this.prog = prog
    this.maxPasos = maxPasos
    this.servidor = servidor
  }

  get salida() { return this.out }
  get numPasos() { return this.pasos }

  private rtErr(msg: string, line?: number): never {
    throw new DartError('ejecucion', msg, line ?? this.lineaActual)
  }
  private paso(line: number) {
    this.lineaActual = line
    if (++this.pasos > this.maxPasos) this.rtErr('La ejecución se detuvo porque superó el límite de pasos. ¿Hay un bucle infinito? Revisa que la condición del bucle llegue a ser falsa.', line)
  }

  /* ---------- conversión a texto (toString de Dart) ---------- */
  str(v: Val, prof = 0): string {
    if (prof > 20) return '...'
    if (v === null) return 'null'
    if (typeof v === 'boolean') return v ? 'true' : 'false'
    if (typeof v === 'string') return v
    switch (v.t) {
      case 'int': return String(v.v)
      case 'double': return fmtDouble(v.v)
      case 'list': return v.iter ? '(' + v.items.map((x) => this.str(x, prof + 1)).join(', ') + ')' : '[' + v.items.map((x) => this.str(x, prof + 1)).join(', ') + ']'
      case 'set': return '{' + [...v.m.values()].map((x) => this.str(x, prof + 1)).join(', ') + '}'
      case 'map': return '{' + [...v.m.values()].map((e) => this.str(e.k, prof + 1) + ': ' + this.str(e.v, prof + 1)).join(', ') + '}'
      case 'enum': return `${v.en}.${v.name}`
      case 'entry': return `MapEntry(${this.str(v.k, prof + 1)}: ${this.str(v.v, prof + 1)})`
      case 'type': return v.name
      case 'fun': return `Closure: ${v.name === '' ? 'función anónima' : v.name}`
      case 'exc': {
        const m = v.msg === null ? null : this.str(v.msg, prof + 1)
        switch (v.tipo) {
          case 'Exception': return m === null ? 'Exception' : `Exception: ${m}`
          case 'FormatException': return m === null ? 'FormatException' : `FormatException: ${m}`
          case 'StateError': return `Bad state: ${m}`
          case 'ArgumentError': return m === null ? 'Invalid argument(s)' : `Invalid argument(s): ${m}`
          case 'RangeError': return `RangeError: ${m}`
          case 'UnimplementedError': return m === null ? 'UnimplementedError' : `UnimplementedError: ${m}`
          case 'ClientException': { const u = v.extra?.uri; return `ClientException: ${m}${u ? ', uri=' + this.str(u, prof + 1) : ''}` }
          case 'TimeoutException': { const d = v.extra?.duration; return `TimeoutException${d ? ' after ' + this.str(d, prof + 1) : ''}: ${m ?? 'Future not completed'}` }
          case 'JsonUnsupportedObjectError': return `Converting object to an encodable object failed: ${m}`
          default: return m ?? v.tipo
        }
      }
      case 'future': return `Instance of 'Future<${v.arg}>'`
      case 'nat':
        if (v.clase === 'Uri') return uriTexto(v)
        if (v.clase === 'Duration') return duracionTexto(v.d.us as number)
        return `Instance of '${v.clase}'`
      case 'obj': {
        const m = this.buscarMetodo(v.cls, 'toString')
        if (m) return this.str(this.llamar(this.ligar(m.f, v, m.owner), [], new Map(), this.lineaActual), prof + 1)
        return `Instance of '${v.cls.decl.name}'`
      }
    }
  }

  private num(v: Val, line: number, op = ''): number {
    if (v !== null && typeof v === 'object' && (v.t === 'int' || v.t === 'double')) return v.v
    if (v === null) this.rtErr(`No se puede usar null en una operación numérica${op ? ` (${op})` : ''}.`, line)
    this.rtErr(`Se esperaba un número pero se obtuvo ${tipoRT(v)}.`, line)
  }
  private esNum(v: Val): v is VInt | VDouble { return v !== null && typeof v === 'object' && (v.t === 'int' || v.t === 'double') }
  private bool(v: Val, line: number): boolean {
    if (typeof v === 'boolean') return v
    if (v === null) this.rtErr('Se usó null como condición: se esperaba true o false.', line)
    this.rtErr(`La condición debe ser bool, pero es ${tipoRT(v)}.`, line)
  }

  igual(a: Val, b: Val): boolean {
    if (a === null || b === null) return a === b
    if (this.esNum(a) && this.esNum(b)) return a.v === b.v
    if (typeof a !== 'object' || typeof b !== 'object') return a === b
    if (a.t === 'obj') {
      const m = this.buscarMetodo(a.cls, 'operator==')
      if (m) return this.bool(this.llamar(this.ligar(m.f, a, m.owner), [b], new Map(), this.lineaActual), this.lineaActual)
      return a === b
    }
    if (a.t === 'enum' && b.t === 'enum') return a.en === b.en && a.name === b.name
    return a === b
  }

  /* ---------- tipos en tiempo de ejecución ---------- */
  esInstancia(v: Val, tn: TypeNode): boolean {
    if (v === null) return tn.nullable || tn.name === 'dynamic' || tn.name === 'Null' || tn.name === 'void'
    const n = tn.name
    if (n === 'dynamic' || n === 'Object') return true
    if (typeof v === 'boolean') return n === 'bool'
    if (typeof v === 'string') return n === 'String' || n === 'Comparable' || n === 'Pattern'
    switch (v.t) {
      case 'int': return ['int', 'num', 'Comparable'].includes(n)
      case 'double': return ['double', 'num', 'Comparable'].includes(n)
      case 'list': {
        if (n === 'Iterable') return true
        if (n !== 'List' || v.iter) return false
        const a0 = tn.args[0]
        if (a0 && v.elem && a0.name !== 'dynamic' && a0.name !== v.elem && v.elem !== 'dynamic') return false
        if (a0 && v.estricta && !['dynamic', 'Object'].includes(a0.name) && (v.elem ?? 'dynamic') !== a0.name) return false
        return true
      }
      case 'set': return n === 'Set' || n === 'Iterable'
      case 'map': {
        if (n !== 'Map') return false
        const libre = (x?: TypeNode) => !x || x.name === 'dynamic' || (x.name === 'Object' && x.nullable)
        if (v.vt && !libre(tn.args[1]) && v.vt !== tn.args[1]?.name) return false
        if (v.kt && !libre(tn.args[0]) && v.kt !== tn.args[0]?.name) return false
        return true
      }
      case 'future': return n === 'Future'
      case 'nat': return n === v.clase
      case 'fun': return n === 'Function'
      case 'enum': return n === v.en || n === 'Enum'
      case 'exc': return n === v.tipo || (n === 'Exception' && ['Exception', 'FormatException', 'ClientException', 'TimeoutException'].includes(v.tipo)) || (n === 'Error' && ['StateError', 'ArgumentError', 'RangeError', 'UnimplementedError', 'JsonUnsupportedObjectError', 'TypeError', 'AssertionError'].includes(v.tipo)) || (n === 'ArgumentError' && v.tipo === 'RangeError')
      case 'entry': return n === 'MapEntry'
      case 'type': return n === 'Type'
      case 'obj': return this.esSubclaseRT(v.cls, n)
    }
  }
  private esSubclaseRT(c: ClaseRT | undefined, n: string): boolean {
    if (!c) return n === 'Object'
    if (c.decl.name === n) return true
    if (c.decl.ifaces.some((i) => i.name === n || this.esSubclaseRT(this.clases.get(i.name), n))) return true
    if (c.mixins.some((m) => this.esSubclaseRT(m, n))) return true
    if (c.decl.sup && ['Exception', 'Error'].includes(c.decl.sup.name) && c.decl.sup.name === n) return true
    return this.esSubclaseRT(c.sup, n)
  }

  /* ---------- arranque ---------- */
  ejecutar(entrada = 'main'): Salida {
    for (const e of this.prog.enums) this.enums.set(e.name, e)
    for (const c of this.prog.classes) this.clases.set(c.name, { decl: c, mixins: [], statics: new Map(), staticsInit: new Set() })
    for (const c of this.clases.values()) {
      if (c.decl.sup) c.sup = this.clases.get(c.decl.sup.name)
      c.mixins = c.decl.mixins.map((m) => this.clases.get(m.name)).filter((x): x is ClaseRT => !!x)
    }
    for (const f of this.prog.funcs) this.funcs.set(f.name, f)
    for (const g of this.prog.globals) for (const d of g.decls) {
      // inicialización perezosa de globales
      this.globals.def(d.name, null, { late: true, unset: true, tipo: d.inferido, mod: g.mod ?? '' })
    }
    const f = this.funcs.get(entrada)
    if (!f) this.rtErr(`No se encontró la función ${entrada}().`, 1)
    try {
      const fn: VFun = { t: 'fun', name: entrada, params: f.params, body: f.body, isArrow: f.isArrow, env: this.globals, ret: f.ret, isAsync: f.isAsync }
      const r = this.llamar(fn, f.params.pos.length ? [{ t: 'list', items: [], elem: 'String' }] : [], new Map(), f.line, true)
      if (esFuture(r)) this.escuchar(r, () => { if (r.estado === 'error') this.noManejado(r.error) })
      this.bucleEventos()
    } catch (ex) {
      if (ex instanceof DartThrow) {
        const desc = this.str(ex.v)
        throw new DartError('ejecucion', `Excepción no capturada (Unhandled exception): ${desc}`, ex.line)
      }
      if (ex instanceof RangeError && /call stack/i.test(ex.message)) throw new DartError('ejecucion', 'Desbordamiento de pila (Stack Overflow): una función se llama a sí misma sin fin. Revisa el caso base de la recursión.', this.lineaActual)
      throw ex
    }
    return { lineas: this.out, variables: this.variablesFinales(), pasos: this.pasos }
  }

  variablesFinales(): VariableFinal[] {
    const out: VariableFinal[] = []
    const agregar = (env: Env | undefined) => {
      if (!env) return
      for (const [n, e] of env.vars) {
        if (n.startsWith('__')) continue
        out.push({ nombre: n, tipo: e.tipo ?? tipoRT(e.v), valor: e.unset ? (e.late ? '(sin asignar)' : '(sin asignar)') : this.strSeguro(e.v), modificador: e.mod ?? '' })
      }
    }
    agregar(this.mainEnv)
    for (const [n, e] of this.globals.vars) if (!e.unset) out.push({ nombre: n, tipo: e.tipo ?? tipoRT(e.v), valor: this.strSeguro(e.v), modificador: (e.mod ?? '') + ' (global)' })
    return out
  }
  private strSeguro(v: Val): string {
    try {
      const s = typeof v === 'string' ? `'${v}'` : this.str(v)
      return s.length > 120 ? s.slice(0, 117) + '...' : s
    } catch { return '?' }
  }

  /* ---------- funciones ---------- */
  private ligar(f: FunDecl, self: VObj | undefined, owner: ClaseRT): VFun {
    return { t: 'fun', name: f.name, params: f.params, body: f.body, isArrow: f.isArrow, env: this.globals, self, owner, ret: f.ret, isAsync: f.isAsync }
  }

  llamar(fn: VFun, args: Val[], named: Map<string, Val>, line: number, esMain = false): Val {
    if (fn.native) return fn.native(args, named, line)
    if (fn.isAsync) return this.llamarAsync(fn, args, named, line, esMain)
    if (++this.profundidad > 2000) this.rtErr('Desbordamiento de pila (Stack Overflow): demasiadas llamadas anidadas. ¿Una recursión sin caso base?', line)
    try {
      const env = new Env(fn.env)
      if (fn.self) env.def('this', fn.self)
      if (fn.owner) env.def('__owner', { t: 'type', name: fn.owner.decl.name })
      this.ligarParams(fn.params, args, named, env, line, fn.self)
      if (esMain) this.mainEnv = env
      if (!fn.body) return null
      if (fn.isArrow) return this.coercer(this.eval(fn.body as Expr, env), fn.ret)
      try {
        this.execBlockSinScope(fn.body as Stmt, env)
      } catch (r) {
        if (r instanceof Return) return this.coercer(r.v, fn.ret)
        throw r
      }
      return null
    } finally {
      this.profundidad--
    }
  }
  private execBlockSinScope(s: Stmt, env: Env) {
    if (s.k === 'block') for (const x of s.body) this.exec(x, env)
    else this.exec(s, env)
  }

  private ligarParams(ps: Params, args: Val[], named: Map<string, Val>, env: Env, line: number, self?: VObj, superArgs?: { pos: Val[]; named: Map<string, Val> }) {
    const posTodos = [...ps.pos, ...ps.opt]
    posTodos.forEach((p, i) => {
      let v: Val = i < args.length ? (args[i] as Val) : null
      if (i >= args.length && p.def) v = this.eval(p.def, this.globals)
      this.asignarParam(p, v, env, self, superArgs, false)
    })
    for (const p of ps.named) {
      let v: Val = null
      if (named.has(p.name)) v = named.get(p.name) as Val
      else if (p.def) v = this.eval(p.def, this.globals)
      this.asignarParam(p, v, env, self, superArgs, true)
    }
    void line
  }
  private asignarParam(p: { name: string; init: 'this' | 'super' | null; type?: TypeNode }, v: Val, env: Env, self: VObj | undefined, superArgs: { pos: Val[]; named: Map<string, Val> } | undefined, nombrado: boolean) {
    if (p.init === 'this' && self) { v = this.coercer(v, p.type ?? this.buscarCampoDecl(self.cls, p.name)?.type); self.f.set(p.name, v); self.late.delete(p.name); env.def(p.name, v) }
    else if (p.init === 'super' && superArgs) { if (nombrado) superArgs.named.set(p.name, v); else superArgs.pos.push(v); env.def(p.name, v) }
    else {
      v = this.coercer(v, p.type)
      if (p.type && !this.esInstancia(v, p.type) && v !== null) this.rtErr(`Error de tipos: el valor ${this.strSeguro(v)} (${tipoRT(v)}) no es de tipo ${p.type.name}.`, p.type.line)
      env.def(p.name, this.coercer(v, p.type), { tn: p.type })
    }
  }

  /* ---------- clases ---------- */
  private buscarMetodo(c: ClaseRT | undefined, n: string, tipo: 'method' | 'getter' | 'setter' | 'any' = 'any'): { f: FunDecl; owner: ClaseRT } | undefined {
    if (!c) return undefined
    const f = c.decl.methods.find((m) => m.name === n && !m.isAbstract && (tipo === 'any' ? !m.isSetter : tipo === 'getter' ? m.isGetter : tipo === 'setter' ? m.isSetter : !m.isGetter && !m.isSetter))
    if (f) return { f, owner: c }
    for (const mx of [...c.mixins].reverse()) { const r = this.buscarMetodo(mx, n, tipo); if (r) return r }
    return this.buscarMetodo(c.sup, n, tipo)
  }
  private tieneCampo(c: ClaseRT | undefined, n: string): boolean {
    if (!c) return false
    if (c.decl.fields.some((f) => f.name === n && !f.isStatic)) return true
    return c.mixins.some((m) => this.tieneCampo(m, n)) || this.tieneCampo(c.sup, n)
  }
  private buscarStatic(c: ClaseRT | undefined, n: string): { cls: ClaseRT; kind: 'field' | 'method' | 'getter' } | undefined {
    if (!c) return undefined
    if (c.decl.fields.some((f) => f.isStatic && f.name === n)) return { cls: c, kind: 'field' }
    const m = c.decl.methods.find((x) => x.isStatic && x.name === n)
    if (m) return { cls: c, kind: m.isGetter ? 'getter' : 'method' }
    return undefined
  }
  private leerStatic(c: ClaseRT, n: string, line: number): Val {
    if (!c.staticsInit.has(n)) {
      c.staticsInit.add(n)
      const f = c.decl.fields.find((x) => x.isStatic && x.name === n)
      c.statics.set(n, f?.init ? this.eval(f.init, this.globals) : null)
    }
    void line
    return c.statics.get(n) as Val
  }

  private instanciar(c: ClaseRT, ctorName: string | null, args: Val[], named: Map<string, Val>, line: number): Val {
    if (c.decl.isAbstract) {
      const k = c.decl.ctors.find((x) => (x.name ?? null) === ctorName)
      if (!k?.isFactory) this.rtErr(`No se puede instanciar la clase abstracta ${c.decl.name}.`, line)
    }
    const k = c.decl.ctors.find((x) => (x.name ?? null) === ctorName)
    if (k?.isFactory) {
      const env = new Env(this.globals)
      env.def('__owner', { t: 'type', name: c.decl.name })
      this.ligarParams(k.params, args, named, env, line)
      if (k.isArrow) return this.eval(k.body as Expr, env)
      try { this.execBlockSinScope(k.body as Stmt, env) } catch (r) { if (r instanceof Return) return r.v; throw r }
      this.rtErr('El constructor factory terminó sin devolver un objeto.', line)
    }
    const obj: VObj = { t: 'obj', cls: c, f: new Map(), id: idSeq++, late: new Set() }
    this.construir(c, obj, ctorName, args, named, line)
    return obj
  }

  private inicializarCampos(c: ClaseRT, obj: VObj) {
    for (const mx of c.mixins) this.inicializarCampos(mx, obj)
    for (const f of c.decl.fields) {
      if (f.isStatic) continue
      if (f.late && f.init) { obj.late.add(f.name); continue }
      if (f.init) obj.f.set(f.name, this.coercer(this.eval(f.init, this.globals), f.type))
      else { obj.f.set(f.name, null); if (f.late || (f.type && !f.type.nullable)) obj.late.add(f.name) }
    }
  }

  private construir(c: ClaseRT, obj: VObj, ctorName: string | null, args: Val[], named: Map<string, Val>, line: number) {
    const k: CtorDecl | undefined = c.decl.ctors.find((x) => (x.name ?? null) === ctorName)
    if (!k && (ctorName || c.decl.ctors.length)) this.rtErr(`La clase ${c.decl.name} no tiene el constructor ${ctorName ?? 'sin nombre'}.`, line)
    // 1. inicializadores de campos declarados
    this.inicializarCampos(c, obj)
    if (!k) { if (c.sup) this.construir(c.sup, obj, null, [], new Map(), line); return }
    const env = new Env(this.globals)
    const superArgs = { pos: [] as Val[], named: new Map<string, Val>() }
    // 2. parámetros (this.x asigna campos)
    this.ligarParams(k.params, args, named, env, line, obj, superArgs)
    // redirección
    if (k.redirect) {
      const ra = this.evalArgs(k.redirect.args, env)
      this.construirSinCampos(c, obj, k.redirect.name, ra.pos, ra.named, line)
      return
    }
    // 3. lista de inicializadores
    for (const it of k.inits) { obj.f.set(it.field, this.coercer(this.eval(it.e, env), this.buscarCampoDecl(c, it.field)?.type)); obj.late.delete(it.field) }
    for (const a of k.asserts) if (!this.bool(this.eval(a.cond, env), a.line)) this.rtErr(`Falló la aserción${a.msg ? ': ' + this.str(this.eval(a.msg, env)) : '.'}`, a.line)
    // 4. constructor de la superclase
    if (c.sup) {
      let sa = { pos: superArgs.pos, named: superArgs.named }
      let sname: string | null = null
      if (k.superCall) {
        const ea = this.evalArgs(k.superCall.args, env)
        sa = { pos: [...superArgs.pos, ...ea.pos], named: new Map([...superArgs.named, ...ea.named]) }
        sname = k.superCall.name
      }
      this.construirSinCamposSuper(c.sup, obj, sname, sa.pos, sa.named, line)
    }
    // 5. cuerpo
    if (k.body) {
      const benv = new Env(env)
      benv.def('this', obj)
      benv.def('__owner', { t: 'type', name: c.decl.name })
      if (k.isArrow) this.eval(k.body as Expr, benv)
      else try { this.execBlockSinScope(k.body as Stmt, benv) } catch (r) { if (!(r instanceof Return)) throw r }
    }
  }
  private construirSinCamposSuper(c: ClaseRT, obj: VObj, name: string | null, args: Val[], named: Map<string, Val>, line: number) {
    this.construir(c, obj, name, args, named, line)
  }
  private construirSinCampos(c: ClaseRT, obj: VObj, name: string | null, args: Val[], named: Map<string, Val>, line: number) {
    this.construir(c, obj, name, args, named, line)
  }

  private leerCampo(obj: VObj, n: string, line: number): Val {
    if (obj.late.has(n)) {
      // late con inicializador: perezoso
      const decl = this.buscarCampoDecl(obj.cls, n)
      if (decl?.late && decl.init) {
        const env = new Env(this.globals)
        env.def('this', obj)
        const v = this.eval(decl.init, env)
        obj.f.set(n, v)
        obj.late.delete(n)
        return v
      }
      this.rtErr(`LateInitializationError: el campo '${n}' no se ha inicializado. Una variable late debe asignarse antes de leerse.`, line)
    }
    return obj.f.get(n) as Val
  }
  private buscarCampoDecl(c: ClaseRT | undefined, n: string): ClassDecl['fields'][number] | undefined {
    if (!c) return undefined
    return c.decl.fields.find((f) => f.name === n) ?? c.mixins.map((m) => this.buscarCampoDecl(m, n)).find(Boolean) ?? this.buscarCampoDecl(c.sup, n)
  }

  /** Lee obj.name (campo, getter, método como tear-off o miembro integrado). */
  private getMiembro(o: Val, name: string, line: number, desdeClase?: ClaseRT): Val {
    if (o === null) {
      if (name === 'toString') return this.nativa('toString', () => 'null')
      if (name === 'hashCode') return int(0)
      if (name === 'runtimeType') return { t: 'type', name: 'Null' }
      this.rtErr(`No se puede leer '${name}' de null (NoSuchMethodError). El valor era null en tiempo de ejecución.`, line)
    }
    if (typeof o === 'object' && o.t === 'obj') {
      const inicio = desdeClase ?? o.cls
      const g = this.buscarMetodo(inicio, name, 'getter')
      if (g) return this.llamar(this.ligar(g.f, o, g.owner), [], new Map(), line)
      if (this.tieneCampo(o.cls, name) && !desdeClase) return this.leerCampo(o, name, line)
      if (this.tieneCampo(inicio, name)) return this.leerCampo(o, name, line)
      const m = this.buscarMetodo(inicio, name, 'method')
      if (m) return this.ligar(m.f, o, m.owner)
      if (name === 'runtimeType') return { t: 'type', name: o.cls.decl.name }
      if (name === 'hashCode') return int(o.id)
      if (name === 'toString') return this.nativa('toString', () => this.str(o))
      this.rtErr(`El objeto ${o.cls.decl.name} no tiene el miembro '${name}'.`, line)
    }
    return this.miembroIntegrado(o, name, line)
  }

  private setMiembro(o: Val, name: string, v: Val, line: number) {
    if (o === null) this.rtErr(`No se puede asignar '${name}' en null.`, line)
    if (typeof o === 'object' && o.t === 'obj') {
      const s = this.buscarMetodo(o.cls, name, 'setter')
      if (s) { this.llamar(this.ligar(s.f, o, s.owner), [v], new Map(), line); return }
      if (this.tieneCampo(o.cls, name)) { o.f.set(name, this.coercer(v, this.buscarCampoDecl(o.cls, name)?.type)); o.late.delete(name); return }
      this.rtErr(`El objeto ${o.cls.decl.name} no tiene un campo '${name}'.`, line)
    }
    this.rtErr(`No se puede asignar '${name}' en un valor de tipo ${tipoRT(o)}.`, line)
  }

  /* ---------- miembros integrados ---------- */
  private nativa(name: string, fn: (args: Val[], named: Map<string, Val>, line: number) => Val): VFun {
    return { t: 'fun', name, params: { pos: [], opt: [], named: [] }, isArrow: true, env: this.globals, native: fn }
  }
  private lista(items: Val[], iter = false, elem?: string): VList { return { t: 'list', items, iter, elem } }
  private iterItems(v: Val, line: number): Val[] {
    if (v !== null && typeof v === 'object') {
      if (v.t === 'list') return v.items
      if (v.t === 'set') return [...v.m.values()]
    }
    if (v === null) this.rtErr('No se puede recorrer null.', line)
    this.rtErr(`No se puede recorrer un valor de tipo ${tipoRT(v)}.`, line)
  }
  private fnArg(v: Val, line: number): VFun {
    if (v !== null && typeof v === 'object' && v.t === 'fun') return v
    this.rtErr('Se esperaba una función como argumento.', line)
  }
  private call1(f: Val, args: Val[], line: number): Val { return this.llamar(this.fnArg(f, line), args, new Map(), line) }

  private comparar(a: Val, b: Val, line: number): number {
    if (this.esNum(a) && this.esNum(b)) return a.v < b.v ? -1 : a.v > b.v ? 1 : 0
    if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0
    if (a !== null && typeof a === 'object' && a.t === 'obj') {
      const m = this.buscarMetodo(a.cls, 'compareTo')
      if (m) return this.num(this.llamar(this.ligar(m.f, a, m.owner), [b], new Map(), line), line)
    }
    this.rtErr(`No se pueden comparar valores de tipo ${tipoRT(a)} para ordenar. Pasa una función a sort((a, b) => ...).`, line)
  }

  private miembroIntegrado(o: Val, name: string, line: number): Val {
    const N = (fn: (args: Val[], named: Map<string, Val>) => Val) => this.nativa(name, (a, nm) => fn(a, nm))
    const s = (v: Val) => this.str(v)
    if (typeof o === 'string') {
      switch (name) {
        case 'length': return int(o.length)
        case 'isEmpty': return o.length === 0
        case 'isNotEmpty': return o.length > 0
        case 'toUpperCase': return N(() => o.toUpperCase())
        case 'toLowerCase': return N(() => o.toLowerCase())
        case 'trim': return N(() => o.trim())
        case 'trimLeft': return N(() => o.trimStart())
        case 'trimRight': return N(() => o.trimEnd())
        case 'contains': return N((a) => o.includes(s(a[0] as Val)))
        case 'startsWith': return N((a) => o.startsWith(s(a[0] as Val)))
        case 'endsWith': return N((a) => o.endsWith(s(a[0] as Val)))
        case 'indexOf': return N((a) => int(o.indexOf(s(a[0] as Val))))
        case 'lastIndexOf': return N((a) => int(o.lastIndexOf(s(a[0] as Val))))
        case 'substring': return N((a) => {
          const i = this.num(a[0] as Val, line), j = a[1] === undefined || a[1] === null ? o.length : this.num(a[1] as Val, line)
          if (i < 0 || j > o.length || i > j) this.rtErr(`RangeError: substring(${i}${a[1] !== undefined ? ', ' + j : ''}) fuera de rango para un texto de longitud ${o.length}.`, line)
          return o.substring(i, j)
        })
        case 'split': return N((a) => this.lista(o.split(s(a[0] as Val)), false, 'String'))
        case 'replaceAll': return N((a) => o.split(s(a[0] as Val)).join(s(a[1] as Val)))
        case 'replaceFirst': return N((a) => o.replace(s(a[0] as Val), s(a[1] as Val)))
        case 'padLeft': return N((a) => o.padStart(this.num(a[0] as Val, line), a[1] !== undefined ? s(a[1] as Val) : ' '))
        case 'padRight': return N((a) => o.padEnd(this.num(a[0] as Val, line), a[1] !== undefined ? s(a[1] as Val) : ' '))
        case 'compareTo': return N((a) => int(this.comparar(o, a[0] as Val, line)))
        case 'codeUnitAt': return N((a) => int(o.charCodeAt(this.num(a[0] as Val, line))))
        case 'toString': return N(() => o)
        case 'hashCode': return int(o.length)
        case 'runtimeType': return { t: 'type', name: 'String' }
      }
    }
    if (typeof o === 'boolean') {
      if (name === 'toString') return N(() => s(o))
      if (name === 'runtimeType') return { t: 'type', name: 'bool' }
      if (name === 'hashCode') return int(o ? 1 : 0)
    }
    if (o !== null && typeof o === 'object') {
      if (o.t === 'int' || o.t === 'double') {
        const v = o.v
        const esInt = o.t === 'int'
        switch (name) {
          case 'isEven': return v % 2 === 0
          case 'isOdd': return Math.abs(v % 2) === 1
          case 'isNegative': return v < 0
          case 'isNaN': return Number.isNaN(v)
          case 'isInfinite': return !Number.isFinite(v) && !Number.isNaN(v)
          case 'sign': return esInt ? int(Math.sign(v)) : dbl(Math.sign(v))
          case 'abs': return N(() => (esInt ? int(Math.abs(v)) : dbl(Math.abs(v))))
          case 'round': return N(() => { if (!Number.isFinite(v)) this.rtErr('No se puede redondear Infinity o NaN a int (UnsupportedError).', line); return int(v < 0 ? -Math.round(-v) : Math.round(v)) })
          case 'floor': return N(() => int(Math.floor(v)))
          case 'ceil': return N(() => int(Math.ceil(v)))
          case 'truncate': case 'toInt': return N(() => { if (!Number.isFinite(v)) this.rtErr('No se puede convertir Infinity o NaN a int (UnsupportedError).', line); return int(Math.trunc(v)) })
          case 'toDouble': return N(() => dbl(v))
          case 'toStringAsFixed': return N((a) => v.toFixed(this.num(a[0] as Val, line)))
          case 'toString': return N(() => s(o))
          case 'compareTo': return N((a) => int(this.comparar(o, a[0] as Val, line)))
          case 'clamp': return N((a) => { const lo = a[0] as VInt | VDouble, hi = a[1] as VInt | VDouble; const r = Math.min(Math.max(v, lo.v), hi.v); return esInt && lo.t === 'int' && hi.t === 'int' ? int(r) : dbl(r) })
          case 'remainder': return N((a) => { const d = a[0] as VInt | VDouble; const r = v % d.v; return esInt && d.t === 'int' ? int(r) : dbl(r) })
          case 'gcd': return N((a) => { let x = Math.abs(v), y = Math.abs(this.num(a[0] as Val, line)); while (y) [x, y] = [y, x % y]; return int(x) })
          case 'toRadixString': return N((a) => v.toString(this.num(a[0] as Val, line)))
          case 'hashCode': return int(v)
          case 'runtimeType': return { t: 'type', name: o.t }
        }
      }
      if (o.t === 'list' || o.t === 'set') {
        const items = o.t === 'list' ? o.items : [...o.m.values()]
        const it = (arr: Val[]) => this.lista(arr, true)
        const comun = (): Val | undefined => {
          switch (name) {
            case 'length': return int(items.length)
            case 'isEmpty': return items.length === 0
            case 'isNotEmpty': return items.length > 0
            case 'first': if (!items.length) this.rtErr('StateError: Bad state: No element (la colección está vacía y no tiene first).', line); return items[0] as Val
            case 'last': if (!items.length) this.rtErr('StateError: Bad state: No element (la colección está vacía y no tiene last).', line); return items[items.length - 1] as Val
            case 'contains': return N((a) => items.some((x) => this.igual(x, a[0] as Val)))
            case 'map': return N((a) => it(items.map((x) => this.call1(a[0] as Val, [x], line))))
            case 'where': return N((a) => it(items.filter((x) => this.bool(this.call1(a[0] as Val, [x], line), line))))
            case 'forEach': return N((a) => { for (const x of items) this.call1(a[0] as Val, [x], line); return null })
            case 'any': return N((a) => items.some((x) => this.bool(this.call1(a[0] as Val, [x], line), line)))
            case 'every': return N((a) => items.every((x) => this.bool(this.call1(a[0] as Val, [x], line), line)))
            case 'reduce': return N((a) => { if (!items.length) this.rtErr('StateError: Bad state: No element (reduce sobre una colección vacía).', line); return items.slice(1).reduce((acc, x) => this.call1(a[0] as Val, [acc, x], line), items[0] as Val) })
            case 'fold': return N((a) => items.reduce((acc, x) => this.call1(a[1] as Val, [acc, x], line), a[0] as Val))
            case 'firstWhere': return N((a, nm) => {
              const r = items.find((x) => this.bool(this.call1(a[0] as Val, [x], line), line))
              if (r !== undefined) return r
              if (nm.has('orElse')) return this.call1(nm.get('orElse') as Val, [], line)
              this.rtErr('StateError: Bad state: No element (firstWhere no encontró ningún elemento; usa orElse).', line)
            })
            case 'join': return N((a) => items.map((x) => s(x)).join(a[0] !== undefined ? s(a[0] as Val) : ''))
            case 'toList': return N(() => this.lista([...items], false, o.t === 'list' ? o.elem : undefined))
            case 'toSet': return N(() => { const m = new Map<string, Val>(); for (const x of items) m.set(claveDe(x), x); return { t: 'set', m } })
            case 'take': return N((a) => it(items.slice(0, this.num(a[0] as Val, line))))
            case 'skip': return N((a) => it(items.slice(this.num(a[0] as Val, line))))
            case 'elementAt': return N((a) => { const i = this.num(a[0] as Val, line); if (i < 0 || i >= items.length) this.rtErr(`RangeError: índice ${i} fuera de rango (0..${items.length - 1}).`, line); return items[i] as Val })
            case 'expand': return N((a) => it(items.flatMap((x) => this.iterItems(this.call1(a[0] as Val, [x], line), line))))
            case 'toString': return N(() => s(o))
            case 'hashCode': return int(items.length)
            case 'runtimeType': return { t: 'type', name: tipoRT(o) }
          }
          return undefined
        }
        if (o.t === 'list') {
          const mod = () => { if (o.isConst) this.rtErr('UnsupportedError: no se puede modificar una lista const (inmutable).', line); if (o.iter) this.rtErr('Un Iterable no se puede modificar; conviértelo con toList().', line) }
          const growable = () => { mod(); if (o.fixed) this.rtErr('UnsupportedError: no se puede cambiar el tamaño de una lista de longitud fija.', line) }
          switch (name) {
            case 'reversed': return it([...items].reverse())
            case 'add': return N((a) => { growable(); o.items.push(a[0] as Val); return null })
            case 'addAll': return N((a) => { growable(); o.items.push(...this.iterItems(a[0] as Val, line)); return null })
            case 'insert': return N((a) => { growable(); const i = this.num(a[0] as Val, line); if (i < 0 || i > o.items.length) this.rtErr(`RangeError: índice ${i} fuera de rango para insert.`, line); o.items.splice(i, 0, a[1] as Val); return null })
            case 'remove': return N((a) => { growable(); const i = o.items.findIndex((x) => this.igual(x, a[0] as Val)); if (i >= 0) o.items.splice(i, 1); return i >= 0 })
            case 'removeAt': return N((a) => { growable(); const i = this.num(a[0] as Val, line); if (i < 0 || i >= o.items.length) this.rtErr(`RangeError (index): índice ${i} fuera de rango; la lista tiene ${o.items.length} elementos (índices válidos 0..${o.items.length - 1}).`, line); return o.items.splice(i, 1)[0] as Val })
            case 'removeLast': return N(() => { growable(); if (!o.items.length) this.rtErr('RangeError: la lista está vacía.', line); return o.items.pop() as Val })
            case 'removeWhere': return N((a) => { growable(); o.items = o.items.filter((x) => !this.bool(this.call1(a[0] as Val, [x], line), line)); return null })
            case 'clear': return N(() => { growable(); o.items.length = 0; return null })
            case 'indexOf': return N((a) => int(o.items.findIndex((x) => this.igual(x, a[0] as Val))))
            case 'sort': return N((a) => { mod(); o.items.sort((x, y) => (a[0] !== undefined && a[0] !== null ? this.num(this.call1(a[0] as Val, [x, y], line), line) : this.comparar(x, y, line))); return null })
            case 'shuffle': return N(() => { mod(); return null })
            case 'sublist': return N((a) => { const i = this.num(a[0] as Val, line), j = a[1] !== undefined && a[1] !== null ? this.num(a[1] as Val, line) : o.items.length; if (i < 0 || j > o.items.length || i > j) this.rtErr(`RangeError: sublist(${i}, ${j}) fuera de rango.`, line); return this.lista(o.items.slice(i, j), false, o.elem) })
            case 'asMap': return N(() => { const m = new Map<string, { k: Val; v: Val }>(); o.items.forEach((x, i) => m.set(claveDe(int(i)), { k: int(i), v: x })); return { t: 'map', m } })
          }
        } else {
          const ss = o
          switch (name) {
            case 'add': return N((a) => { if (ss.isConst) this.rtErr('UnsupportedError: no se puede modificar un Set const.', line); const k = claveDe(a[0] as Val); const nuevo = !ss.m.has(k); ss.m.set(k, a[0] as Val); return nuevo })
            case 'addAll': return N((a) => { for (const x of this.iterItems(a[0] as Val, line)) ss.m.set(claveDe(x), x); return null })
            case 'remove': return N((a) => ss.m.delete(claveDe(a[0] as Val)))
            case 'clear': return N(() => { ss.m.clear(); return null })
            case 'union': return N((a) => { const m = new Map(ss.m); for (const x of this.iterItems(a[0] as Val, line)) m.set(claveDe(x), x); return { t: 'set', m } })
            case 'intersection': return N((a) => { const otros = new Set(this.iterItems(a[0] as Val, line).map(claveDe)); return { t: 'set', m: new Map([...ss.m].filter(([k]) => otros.has(k))) } })
            case 'difference': return N((a) => { const otros = new Set(this.iterItems(a[0] as Val, line).map(claveDe)); return { t: 'set', m: new Map([...ss.m].filter(([k]) => !otros.has(k))) } })
          }
        }
        const r = comun()
        if (r !== undefined) return r
      }
      if (o.t === 'map') {
        const mp = o
        const mod = () => { if (mp.isConst) this.rtErr('UnsupportedError: no se puede modificar un Map const.', line) }
        switch (name) {
          case 'length': return int(mp.m.size)
          case 'isEmpty': return mp.m.size === 0
          case 'isNotEmpty': return mp.m.size > 0
          case 'keys': return this.lista([...mp.m.values()].map((e) => e.k), true)
          case 'values': return this.lista([...mp.m.values()].map((e) => e.v), true)
          case 'entries': return this.lista([...mp.m.values()].map((e): VEntry => ({ t: 'entry', k: e.k, v: e.v })), true)
          case 'containsKey': return N((a) => mp.m.has(claveDe(a[0] as Val)))
          case 'containsValue': return N((a) => [...mp.m.values()].some((e) => this.igual(e.v, a[0] as Val)))
          case 'remove': return N((a) => { mod(); const k = claveDe(a[0] as Val); const e = mp.m.get(k); mp.m.delete(k); return e ? e.v : null })
          case 'clear': return N(() => { mod(); mp.m.clear(); return null })
          case 'addAll': return N((a) => { mod(); const otro = a[0] as VMap; for (const [k, e] of otro.m) mp.m.set(k, e); return null })
          case 'forEach': return N((a) => { for (const e of [...mp.m.values()]) this.call1(a[0] as Val, [e.k, e.v], line); return null })
          case 'putIfAbsent': return N((a) => { const k = claveDe(a[0] as Val); if (!mp.m.has(k)) { mod(); mp.m.set(k, { k: a[0] as Val, v: this.call1(a[1] as Val, [], line) }) } return (mp.m.get(k) as { v: Val }).v })
          case 'update': return N((a) => { const k = claveDe(a[0] as Val); const e = mp.m.get(k); if (!e) this.rtErr(`ArgumentError: la clave ${this.strSeguro(a[0] as Val)} no está en el mapa (update).`, line); mod(); e.v = this.call1(a[1] as Val, [e.v], line); return e.v })
          case 'map': return N((a) => { const m = new Map<string, { k: Val; v: Val }>(); for (const e of mp.m.values()) { const r = this.call1(a[0] as Val, [e.k, e.v], line) as VEntry; m.set(claveDe(r.k), { k: r.k, v: r.v }) } return { t: 'map', m } })
          case 'toString': return N(() => s(o))
          case 'hashCode': return int(mp.m.size)
          case 'runtimeType': return { t: 'type', name: tipoRT(o) }
        }
      }
      if (o.t === 'entry') { if (name === 'key') return o.k; if (name === 'value') return o.v; if (name === 'toString') return N(() => s(o)) }
      if (o.t === 'enum') {
        if (name === 'name') return o.name
        if (name === 'index') return int(o.index)
        if (name === 'toString') return N(() => s(o))
        if (name === 'hashCode') return int(o.index)
        if (name === 'runtimeType') return { t: 'type', name: o.en }
      }
      if (o.t === 'future' || o.t === 'nat') return this.miembroNativo(o, name, line)
      if (o.t === 'exc') {
        if (name === 'message') return o.msg
        if (name === 'toString') return N(() => s(o))
        if (o.extra && Object.hasOwn(o.extra, name)) return o.extra[name] as Val
        if (name === 'runtimeType') return { t: 'type', name: o.tipo }
        if (['uri', 'duration'].includes(name)) return null
      }
      if (o.t === 'fun') { if (name === 'call') return o; if (name === 'toString') return N(() => s(o)) }
      if (o.t === 'type') { if (name === 'toString') return N(() => o.name); if (name === 'name') return o.name }
    }
    this.rtErr(`NoSuchMethodError: el tipo ${tipoRT(o)} no tiene el miembro '${name}'.`, line)
  }

  /* ---------- estáticos integrados ---------- */
  private estaticoIntegrado(cls: string, name: string | null, args: Val[], named: Map<string, Val>, line: number, targs?: TypeNode[]): Val {
    const s = (v: Val) => this.str(v)
    const elemT = targs?.[0]?.name
    switch (`${cls}.${name ?? ''}`) {
      case 'int.parse': case 'int.tryParse': {
        const txt = s(args[0] as Val).trim()
        const radix = named.has('radix') ? this.num(named.get('radix') as Val, line) : 10
        const ok = radix === 10 ? /^[+-]?\d+$/.test(txt) : /^[+-]?[0-9a-zA-Z]+$/.test(txt)
        const n = parseInt(txt, radix)
        if (!ok || Number.isNaN(n)) { if (name === 'tryParse') return null; throw new DartThrow({ t: 'exc', tipo: 'FormatException', msg: `Invalid radix-${radix} number (at character 1)\n${txt}`, id: idSeq++ }, line) }
        return int(n)
      }
      case 'double.parse': case 'double.tryParse': case 'num.parse': {
        const txt = s(args[0] as Val).trim()
        const ok = /^[+-]?(\d+\.?\d*([eE][+-]?\d+)?|\.\d+([eE][+-]?\d+)?|Infinity|NaN)$/.test(txt)
        if (!ok) { if (name === 'tryParse') return null; throw new DartThrow({ t: 'exc', tipo: 'FormatException', msg: `Invalid double\n${txt}`, id: idSeq++ }, line) }
        if (cls === 'num' && /^[+-]?\d+$/.test(txt)) return int(parseInt(txt, 10))
        return dbl(parseFloat(txt))
      }
      case 'String.fromCharCode': return String.fromCharCode(this.num(args[0] as Val, line))
      case 'List.filled': { const n = this.num(args[0] as Val, line); const l = this.lista(Array.from({ length: n }, () => args[1] as Val), false, elemT); l.fixed = named.get('growable') !== true; return l }
      case 'List.generate': { const n = this.num(args[0] as Val, line); return this.lista(Array.from({ length: n }, (_, i) => this.call1(args[1] as Val, [int(i)], line)), false, elemT) }
      case 'List.empty': { const l = this.lista([], false, elemT); l.fixed = named.get('growable') !== true; return l }
      case 'List.of': case 'List.from': return this.lista([...this.iterItems(args[0] as Val, line)], false, elemT)
      case 'List.': return this.lista([], false, elemT)
      case 'Set.of': case 'Set.from': case 'Set.': { const m = new Map<string, Val>(); for (const x of args[0] !== undefined ? this.iterItems(args[0] as Val, line) : []) m.set(claveDe(x), x); return { t: 'set', m } }
      case 'Map.': return { t: 'map', m: new Map() }
      case 'MapEntry.': return { t: 'entry', k: args[0] as Val, v: args[1] as Val }
      case 'Exception.': case 'FormatException.': case 'StateError.': case 'ArgumentError.': case 'RangeError.': case 'UnimplementedError.':
        return { t: 'exc', tipo: cls, msg: args[0] === undefined ? null : (args[0] as Val), id: idSeq++ }
      case 'double.infinity': return dbl(Infinity)
      case 'double.nan': return dbl(NaN)
      case 'double.maxFinite': return dbl(Number.MAX_VALUE)
      case 'int.maxFinite': return int(Number.MAX_SAFE_INTEGER)
    }
    const r = this.estaticoAsync(cls, name, args, named, line, targs)
    if (r !== undefined) return r
    this.rtErr(`${cls}.${name ?? ''} no está disponible en este evaluador.`, line)
  }

  /* ---------- sentencias ---------- */
  private exec(s: Stmt, env: Env): void {
    this.paso(s.line)
    switch (s.k) {
      case 'block': { const e2 = new Env(env); for (const x of s.body) this.exec(x, e2); return }
      case 'vardecl':
        for (const d of s.decls) {
          const tipo = d.inferido ?? (s.type ? s.type.name : 'dynamic')
          if (d.init) {
            if (s.late) { env.def(d.name, null, { late: true, unset: true, tipo, mod: this.modTxt(s), line: d.line }); const ent = env.vars.get(d.name); if (ent) (ent as { lazy?: Expr; lazyEnv?: Env }).lazy = d.init, (ent as { lazyEnv?: Env }).lazyEnv = env; continue }
            const v = this.coercer(this.eval(d.init, env), s.type)
            if (s.mod === 'const' && v !== null && typeof v === 'object' && (v.t === 'list' || v.t === 'map' || v.t === 'set')) v.isConst = true
            if (s.type && !this.esInstancia(v, s.type)) this.rtErr(`Error de tipos: no se puede guardar ${this.strSeguro(v)} (${tipoRT(v)}) en '${d.name}', que es de tipo ${s.type.name}${s.type.nullable ? '?' : ''}.`, d.line)
            env.def(d.name, this.etiquetarLista(v, s.type), { tipo, mod: this.modTxt(s), line: d.line, tn: s.type })
          } else env.def(d.name, null, { late: s.late || !(s.type?.nullable ?? true) || s.mod === 'final', unset: true, tipo, mod: this.modTxt(s), line: d.line, tn: s.type })
        }
        return
      case 'expr': this.eval(s.e, env); return
      case 'if':
        if (s.casePats) {
          const b = this.coincide(s.casePats, this.eval(s.cond, env), env, s.caseGuard)
          if (b) this.exec(s.then, this.envCon(env, b))
          else if (s.else) this.exec(s.else, new Env(env))
          return
        }
        if (this.bool(this.eval(s.cond, env), s.cond.line)) this.exec(s.then, new Env(env))
        else if (s.else) this.exec(s.else, new Env(env))
        return
      case 'while':
        while (this.bool(this.eval(s.cond, env), s.cond.line)) {
          try { this.exec(s.body, new Env(env)) } catch (c) { if (c instanceof Break && !c.label) break; if (c instanceof Continue && !c.label) continue; throw c }
        }
        return
      case 'do':
        do {
          try { this.exec(s.body, new Env(env)) } catch (c) { if (c instanceof Break && !c.label) break; if (c instanceof Continue && !c.label) continue; throw c }
        } while (this.bool(this.eval(s.cond, env), s.cond.line))
        return
      case 'for': {
        const fe = new Env(env)
        if (s.init) this.exec(s.init, fe)
        for (;;) {
          this.paso(s.line)
          if (s.cond && !this.bool(this.eval(s.cond, fe), s.cond.line)) break
          // cada iteración captura su propio valor (como Dart)
          const iterEnv = new Env(fe)
          try { this.exec(s.body, iterEnv) } catch (c) { if (c instanceof Break && !c.label) break; if (!(c instanceof Continue && !c.label)) throw c }
          for (const u of s.update) this.eval(u, fe)
        }
        return
      }
      case 'forin': {
        const it = this.eval(s.iter, env)
        const items = this.iterItems(it, s.line)
        const copia = [...items]
        const lenIni = items.length
        for (const x of copia) {
          if (it !== null && typeof it === 'object' && it.t === 'list' && it.items.length !== lenIni) this.rtErr('ConcurrentModificationError: se modificó la lista mientras se recorría con for-in.', s.line)
          const e2 = new Env(env)
          e2.def(s.name, x, { tipo: s.type?.name })
          try { this.exec(s.body, e2) } catch (c) { if (c instanceof Break && !c.label) break; if (c instanceof Continue && !c.label) continue; throw c }
        }
        return
      }
      case 'labeled':
        try { this.execEtiquetado(s.label, s.body, env) } catch (c) { if (c instanceof Break && c.label === s.label) return; throw c }
        return
      case 'break': throw new Break(s.label)
      case 'continue': throw new Continue(s.label)
      case 'return': throw new Return(s.e ? this.eval(s.e, env) : null)
      case 'rethrow': {
        const ex = env.get('__excepcion')
        throw new DartThrow(ex?.v ?? null, s.line)
      }
      case 'switch': {
        const v = this.eval(s.subject, env)
        let binds: Map<string, Val> | null = null
        let i = s.cases.findIndex((c) => !c.isDefault && (binds = this.coincide(c.pats, v, env, c.guard)) !== null)
        if (i < 0) i = s.cases.findIndex((c) => c.isDefault)
        if (i < 0) return
        // casos vacíos caen al siguiente
        while (i < s.cases.length && (s.cases[i]?.body.length ?? 0) === 0) i++
        const c = s.cases[i]
        if (!c) return
        const e2 = this.envCon(env, binds)
        try { for (const x of c.body) this.exec(x, e2) } catch (b) { if (b instanceof Break && !b.label) return; throw b }
        return
      }
      case 'try': {
        try {
          try {
            this.exec(s.body, new Env(env))
          } catch (ex) {
            let valor: Val
            let linea = s.line
            if (ex instanceof DartThrow) { valor = ex.v; linea = ex.line }
            else if (ex instanceof DartError && ex.tipo === 'ejecucion') valor = this.errorComoValor(ex)
            else throw ex
            const c = s.catches.find((cc) => !cc.type || this.esInstancia(valor, cc.type))
            if (!c) throw ex instanceof DartThrow ? ex : new DartThrow(valor, linea)
            const e2 = new Env(env)
            if (c.ex) e2.def(c.ex, valor)
            if (c.st) e2.def(c.st, `#0 main (línea ${linea})`)
            e2.def('__excepcion', valor)
            this.exec(c.body, e2)
          }
        } finally {
          if (s.fin) this.exec(s.fin, new Env(env))
        }
        return
      }
      case 'assert':
        if (!this.bool(this.eval(s.cond, env), s.line)) {
          throw new DartThrow({ t: 'exc', tipo: 'AssertionError', msg: s.msg ? this.eval(s.msg, env) : `Failed assertion: '${'condición'}' is not true.`, id: idSeq++ }, s.line)
        }
        return
      case 'fun': {
        const f = s.decl
        env.def(f.name, { t: 'fun', name: f.name, params: f.params, body: f.body, isArrow: f.isArrow, env, self: env.get('this')?.v as VObj | undefined, ret: f.ret, isAsync: f.isAsync }, { tipo: 'Function', mod: '' })
        return
      }
    }
  }
  private execEtiquetado(label: string, s: Stmt, env: Env) {
    // bucles etiquetados: break/continue con etiqueta
    if (s.k === 'for') {
      const fe = new Env(env)
      if (s.init) this.exec(s.init, fe)
      for (;;) {
        this.paso(s.line)
        if (s.cond && !this.bool(this.eval(s.cond, fe), s.cond.line)) break
        try { this.exec(s.body, new Env(fe)) } catch (c) {
          if (c instanceof Break && (!c.label || c.label === label)) break
          if (!(c instanceof Continue && (!c.label || c.label === label))) throw c
        }
        for (const u of s.update) this.eval(u, fe)
      }
      return
    }
    if (s.k === 'forin') {
      const items = [...this.iterItems(this.eval(s.iter, env), s.line)]
      for (const x of items) {
        const e2 = new Env(env)
        e2.def(s.name, x)
        try { this.exec(s.body, e2) } catch (c) {
          if (c instanceof Break && (!c.label || c.label === label)) break
          if (!(c instanceof Continue && (!c.label || c.label === label))) throw c
        }
      }
      return
    }
    if (s.k === 'while') {
      while (this.bool(this.eval(s.cond, env), s.line)) {
        try { this.exec(s.body, new Env(env)) } catch (c) {
          if (c instanceof Break && (!c.label || c.label === label)) break
          if (!(c instanceof Continue && (!c.label || c.label === label))) throw c
        }
      }
      return
    }
    this.exec(s, env)
  }
  /** Dart compila un literal entero como double cuando el destino es double (double d = 5 → 5.0). */
  coercer(v: Val, tn?: TypeNode): Val {
    if (!tn || v === null || typeof v !== 'object') return v
    if (tn.name === 'double' && v.t === 'int') return dbl(v.v)
    if (tn.name === 'List' && tn.args[0]?.name === 'double' && v.t === 'list') v.items = v.items.map((x) => (x !== null && typeof x === 'object' && x.t === 'int' ? dbl(x.v) : x))
    return v
  }
  private modTxt(s: Extract<Stmt, { k: 'vardecl' }>): string { return [s.late ? 'late' : '', s.mod ?? ''].filter(Boolean).join(' ') }
  private etiquetarLista(v: Val, tn?: TypeNode): Val {
    if (tn && v !== null && typeof v === 'object' && v.t === 'list' && !v.iter && tn.name === 'List' && tn.args[0]) {
      if (!v.elem || v.elem === 'dynamic') v.elem = tn.args[0].name
      if (tn.args[0].name === 'double') v.items = v.items.map((x) => this.coercer(x, tn.args[0]))
    }
    return v
  }
  private errorComoValor(e: DartError): Val {
    const m = e.message
    let tipo = 'Error'
    if (m.startsWith('RangeError')) tipo = 'RangeError'
    else if (m.startsWith('StateError')) tipo = 'StateError'
    else if (m.includes('FormatException')) tipo = 'FormatException'
    else if (m.includes('LateInitializationError')) tipo = 'LateInitializationError'
    else if (m.includes('Null check') || m.includes('TypeError')) tipo = 'TypeError'
    return { t: 'exc', tipo, msg: m, id: idSeq++ }
  }

  /** Devuelve las variables ligadas si algún patrón coincide (y pasa la guarda), o null. */
  coincide(pats: Pattern[], v: Val, env: Env, guard?: Expr): Map<string, Val> | null {
    for (const p of pats) {
      const b = new Map<string, Val>()
      if (!this.coincidePat(p, v, env, b)) continue
      if (guard && !this.bool(this.eval(guard, this.envCon(env, b)), guard.line)) continue
      return b
    }
    return null
  }
  private coincidePat(p: Pattern, v: Val, env: Env, b: Map<string, Val>): boolean {
    switch (p.k) {
      case 'wild': return true
      case 'var': b.set(p.bind, v); return true
      case 'type': if (!this.esInstancia(v, p.type)) return false; if (p.bind) b.set(p.bind, v); return true
      case 'const': return this.igual(this.eval(p.e, env), v)
      case 'nullcheck': return v !== null && this.coincidePat(p.pat, v, env, b)
      case 'map': {
        if (v === null || typeof v !== 'object' || v.t !== 'map') return false
        for (const en of p.entries) {
          const e = v.m.get(claveDe(this.eval(en.key, env)))
          if (!e || !this.coincidePat(en.pat, e.v, env, b)) return false
        }
        return true
      }
      case 'list': {
        if (v === null || typeof v !== 'object' || v.t !== 'list' || v.iter || v.items.length !== p.elems.length) return false
        return p.elems.every((x, i) => this.coincidePat(x, v.items[i] as Val, env, b))
      }
    }
  }
  private envCon(env: Env, b: Map<string, Val> | null): Env {
    const e2 = new Env(env)
    if (b) for (const [n, x] of b) e2.def(n, x)
    return e2
  }

  /* ---------- expresiones ---------- */
  private evalArgs(args: Arg[], env: Env): { pos: Val[]; named: Map<string, Val> } {
    const pos: Val[] = []
    const named = new Map<string, Val>()
    for (const a of args) { const v = this.eval(a.e, env); if (a.name) named.set(a.name, v); else pos.push(v) }
    return { pos, named }
  }

  private lookup(name: string, env: Env, line: number): Val {
    const e = env.get(name)
    if (e) {
      if (e.unset) {
        const lz = e as { lazy?: Expr; lazyEnv?: Env; v: Val; unset?: boolean }
        if (lz.lazy) { lz.v = this.eval(lz.lazy, lz.lazyEnv ?? env); lz.unset = false; lz.lazy = undefined; return lz.v }
        // global perezosa
        const g = this.prog.globals.find((x) => x.decls.some((d) => d.name === name))
        if (g && this.globals.vars.get(name) === e) {
          const d = g.decls.find((x) => x.name === name)
          if (d?.init) { const v = this.eval(d.init, this.globals); e.v = v; e.unset = false; return v }
          if (!g.type || g.type.nullable) { e.unset = false; return null }
        }
        if (e.late) this.rtErr(`LateInitializationError: la variable '${name}' no se ha inicializado. Una variable late debe recibir un valor antes de leerse.`, line)
      }
      return e.v
    }
    const self = env.get('this')?.v as VObj | undefined
    const owner = this.ownerDe(env)
    if (self && self.t === 'obj') {
      if (this.tieneCampo(self.cls, name) || this.buscarMetodo(self.cls, name)) return this.getMiembro(self, name, line)
    }
    if (owner) {
      const st = this.staticEnJerarquia(owner, name)
      if (st) return st.kind === 'field' ? this.leerStatic(st.cls, name, line) : this.miembroStaticVal(st.cls, name, line)
    }
    const f = this.funcs.get(name)
    if (f) return { t: 'fun', name, params: f.params, body: f.body, isArrow: f.isArrow, env: this.globals, ret: f.ret, isAsync: f.isAsync }
    if (name === 'print') return this.nativa('print', (a) => { this.imprimir(a[0] as Val); return null })
    const math = this.math(name, line)
    if (math !== undefined) return math
    if (this.clases.has(name) || this.enums.has(name)) return { t: 'type', name }
    if (['int', 'double', 'String', 'bool', 'num', 'List', 'Map', 'Set', 'Object', 'dynamic', 'Future', 'Uri', 'Duration'].includes(name)) return { t: 'type', name }
    const lib = this.libreria(name, undefined, line)
    if (lib !== undefined) return lib
    this.rtErr(`El nombre '${name}' no está definido.`, line)
  }
  private ownerDe(env: Env): ClaseRT | undefined {
    const o = env.get('__owner')?.v
    return o && typeof o === 'object' && o.t === 'type' ? this.clases.get(o.name) : undefined
  }
  private staticEnJerarquia(c: ClaseRT | undefined, n: string): { cls: ClaseRT; kind: 'field' | 'method' | 'getter' } | undefined {
    if (!c) return undefined
    return this.buscarStatic(c, n) ?? this.staticEnJerarquia(c.sup, n)
  }
  private miembroStaticVal(c: ClaseRT, n: string, line: number): Val {
    const m = c.decl.methods.find((x) => x.isStatic && x.name === n)
    if (!m) this.rtErr(`${c.decl.name}.${n} no existe.`, line)
    const fn: VFun = { t: 'fun', name: n, params: m.params, body: m.body, isArrow: m.isArrow, env: this.globals, owner: c, ret: m.ret, isAsync: m.isAsync }
    if (m.isGetter) return this.llamar(fn, [], new Map(), line)
    return fn
  }
  private math(name: string, line: number): Val | undefined {
    if (!this.prog.imports.includes('dart:math')) return undefined
    const N = (fn: (a: Val[]) => Val) => this.nativa(name, (a) => fn(a))
    const resNum = (a: Val, b: Val, r: number): Val => ((a as VInt).t === 'int' && (b as VInt).t === 'int' ? int(r) : dbl(r))
    switch (name) {
      case 'pi': return dbl(Math.PI)
      case 'e': return dbl(Math.E)
      case 'max': return N((a) => resNum(a[0] as Val, a[1] as Val, Math.max(this.num(a[0] as Val, line), this.num(a[1] as Val, line))))
      case 'min': return N((a) => resNum(a[0] as Val, a[1] as Val, Math.min(this.num(a[0] as Val, line), this.num(a[1] as Val, line))))
      case 'sqrt': return N((a) => dbl(Math.sqrt(this.num(a[0] as Val, line))))
      case 'pow': return N((a) => resNum(a[0] as Val, a[1] as Val, Math.pow(this.num(a[0] as Val, line), this.num(a[1] as Val, line))))
    }
    return undefined
  }

  private imprimir(v: Val) {
    const s = this.str(v)
    for (const l of s.split('\n')) {
      this.out.push(l)
      this.tiempos.push(this.reloj)
      this.eventos.push({ t: this.reloj, tipo: 'print', texto: l })
      if (this.out.length > 1000) this.rtErr('Demasiada salida: se imprimieron más de 1000 líneas. ¿Hay un bucle infinito?')
    }
  }

  private asignar(target: Expr, v: Val, env: Env) {
    if (target.k === 'id') {
      const e = env.get(target.name)
      if (e) {
        env.set(target.name, this.coercer(v, e.tn))
        return
      }
      const self = env.get('this')?.v as VObj | undefined
      if (self && self.t === 'obj' && (this.tieneCampo(self.cls, target.name) || this.buscarMetodo(self.cls, target.name, 'setter'))) { this.setMiembro(self, target.name, v, target.line); return }
      const owner = this.ownerDe(env)
      const st = this.staticEnJerarquia(owner, target.name)
      if (st && st.kind === 'field') { st.cls.staticsInit.add(target.name); st.cls.statics.set(target.name, v); return }
      this.rtErr(`No se puede asignar '${target.name}': no está definido.`, target.line)
    }
    if (target.k === 'member') {
      const o = this.evalObjStatic(target.obj, env)
      if (o && typeof o === 'object' && o.t === 'type') {
        const c = this.clases.get(o.name)
        const st = c ? this.staticEnJerarquia(c, target.name) : undefined
        if (st) { st.cls.staticsInit.add(target.name); st.cls.statics.set(target.name, v); return }
        this.rtErr(`${o.name}.${target.name} no se puede asignar.`, target.line)
      }
      if (o === null && target.nullSafe) return
      this.setMiembro(o, target.name, v, target.line)
      return
    }
    if (target.k === 'index') {
      const o = this.eval(target.obj, env)
      const i = this.eval(target.index, env)
      this.setIndex(o, i, v, target.line)
      return
    }
    this.rtErr('Destino de asignación no válido.', target.line)
  }
  private setIndex(o: Val, i: Val, v: Val, line: number) {
    if (o !== null && typeof o === 'object') {
      if (o.t === 'list') {
        if (o.isConst) this.rtErr('UnsupportedError: no se puede modificar una lista const.', line)
        const n = this.num(i, line)
        if (n < 0 || n >= o.items.length) this.rtErr(`RangeError (index): índice ${n} fuera de rango; la lista tiene ${o.items.length} elementos (índices válidos 0..${o.items.length - 1}). Para agregar al final usa add().`, line)
        o.items[n] = v
        return
      }
      if (o.t === 'map') { if (o.isConst) this.rtErr('UnsupportedError: no se puede modificar un Map const.', line); o.m.set(claveDe(i), { k: i, v }); return }
      if (o.t === 'obj') { const m = this.buscarMetodo(o.cls, 'operator[]='); if (m) { this.llamar(this.ligar(m.f, o, m.owner), [i, v], new Map(), line); return } }
    }
    if (o === null) this.rtErr('No se puede usar [] en null.', line)
    this.rtErr(`El tipo ${tipoRT(o)} no admite asignación por índice.`, line)
  }
  private getIndex(o: Val, i: Val, line: number): Val {
    if (o !== null && typeof o === 'object') {
      if (o.t === 'list') {
        const n = this.num(i, line)
        if (!Number.isInteger(n) || n < 0 || n >= o.items.length) this.rtErr(`RangeError (index): índice ${n} fuera de rango; la lista tiene ${o.items.length} elemento${o.items.length === 1 ? '' : 's'} (índices válidos ${o.items.length ? `0..${o.items.length - 1}` : 'ninguno: está vacía'}).`, line)
        return o.items[n] as Val
      }
      if (o.t === 'map') { const e = o.m.get(claveDe(i)); return e ? e.v : null }
      if (o.t === 'obj') { const m = this.buscarMetodo(o.cls, 'operator[]'); if (m) return this.llamar(this.ligar(m.f, o, m.owner), [i], new Map(), line) }
    }
    if (typeof o === 'string') {
      const n = this.num(i, line)
      if (n < 0 || n >= o.length) this.rtErr(`RangeError (index): índice ${n} fuera de rango para un texto de longitud ${o.length}.`, line)
      return o[n] as string
    }
    if (o === null) this.rtErr('No se puede usar [] en null.', line)
    this.rtErr(`El tipo ${tipoRT(o)} no admite el operador [].`, line)
  }

  private evalObjStatic(e: Expr, env: Env): Val {
    if (e.k === 'id' && !env.get(e.name)) {
      const self = env.get('this')?.v as VObj | undefined
      if (!(self && self.t === 'obj' && (this.tieneCampo(self.cls, e.name) || this.buscarMetodo(self.cls, e.name)))) {
        if (this.clases.has(e.name) || this.enums.has(e.name) || ['int', 'double', 'String', 'num', 'List', 'Map', 'Set', 'MapEntry', 'Future', 'Uri', 'Duration'].includes(e.name)) return { t: 'type', name: e.name }
      }
    }
    return this.eval(e, env)
  }

  private aritmetica(op: string, a: Val, b: Val, line: number): Val {
    if (a !== null && typeof a === 'object' && a.t === 'obj') {
      const m = this.buscarMetodo(a.cls, 'operator' + op)
      if (!m) this.rtErr(`El operador ${op} no está definido para ${a.cls.decl.name}.`, line)
      return this.llamar(this.ligar(m.f, a, m.owner), [b], new Map(), line)
    }
    if (typeof a === 'string') {
      if (op === '+') { if (typeof b !== 'string') this.rtErr(`No se puede sumar String + ${tipoRT(b)}.`, line); return a + b }
      if (op === '*') return a.repeat(Math.max(0, this.num(b, line)))
      this.rtErr(`El operador ${op} no está definido para String.`, line)
    }
    if (a !== null && typeof a === 'object' && a.t === 'list' && op === '+') return this.lista([...a.items, ...this.iterItems(b, line)], false, a.elem)
    if (typeof a === 'boolean' && typeof b === 'boolean') {
      if (op === '&') return a && b
      if (op === '|') return a || b
      if (op === '^') return a !== b
    }
    const x = this.num(a, line, op), y = this.num(b, line, op)
    const ambosInt = (a as VInt).t === 'int' && (b as VInt).t === 'int'
    switch (op) {
      case '+': return ambosInt ? int(x + y) : dbl(x + y)
      case '-': return ambosInt ? int(x - y) : dbl(x - y)
      case '*': return ambosInt ? int(x * y) : dbl(x * y)
      case '/': return dbl(x / y)
      case '~/': {
        if (y === 0) throw new DartThrow({ t: 'exc', tipo: 'IntegerDivisionByZeroException', msg: 'IntegerDivisionByZeroException', id: idSeq++ }, line)
        return int(Math.trunc(x / y))
      }
      case '%': {
        if (y === 0 && ambosInt) throw new DartThrow({ t: 'exc', tipo: 'IntegerDivisionByZeroException', msg: 'IntegerDivisionByZeroException', id: idSeq++ }, line)
        const r = x % y
        const m = r < 0 ? r + Math.abs(y) : r
        return ambosInt ? int(m) : dbl(m)
      }
      case '<': return x < y
      case '>': return x > y
      case '<=': return x <= y
      case '>=': return x >= y
      case '&': return int(x & y)
      case '|': return int(x | y)
      case '^': return int(x ^ y)
      case '<<': return int(x << y)
    }
    this.rtErr(`Operador no soportado: ${op}`, line)
  }

  eval(e: Expr, env: Env): Val {
    this.paso(e.line)
    switch (e.k) {
      case 'num': return e.isInt ? int(e.v) : dbl(e.v)
      case 'str': return e.parts.map((p) => (typeof p === 'string' ? p : this.str(this.eval(p, env)))).join('')
      case 'bool': return e.v
      case 'null': return null
      case 'this': return env.get('this')?.v ?? null
      case 'super': return env.get('this')?.v ?? null
      case 'id': {
        if (e.prefix) { const v = this.libreria(e.name, e.prefix, e.line); if (v === undefined) this.rtErr(`La librería '${e.prefix}' no tiene '${e.name}'.`, e.line); return v }
        return this.lookup(e.name, env, e.line)
      }
      case 'valor': return e.v as Val
      case 'await': this.rtErr("'await' solo puede usarse dentro de una función async.", e.line)
      // eslint-disable-next-line no-fallthrough
      case 'throw': {
        const v = this.eval(e.e, env)
        if (v === null) this.rtErr('No se puede lanzar null (throw null).', e.line)
        throw new DartThrow(v, e.line)
      }
      case 'list': {
        const items: Val[] = []
        this.evalColl(e.elems, env, items, null)
        const l = this.lista(e.typeArg?.name === 'double' ? items.map((x) => this.coercer(x, e.typeArg)) : items, false, e.typeArg?.name)
        l.isConst = e.isConst
        return l
      }
      case 'mapset': {
        const esMapa = e.elems.some((x) => this.tieneEntrada(x)) || e.typeArgs?.length === 2 || (!e.typeArgs && !e.elems.length)
        if (esMapa) {
          const m = new Map<string, { k: Val; v: Val }>()
          this.evalColl(e.elems, env, null, m)
          if (e.typeArgs?.length === 2) return { t: 'map', m, isConst: e.isConst, kt: fmtTN(e.typeArgs[0] as TypeNode), vt: fmtTN(e.typeArgs[1] as TypeNode) }
          return { t: 'map', m, isConst: e.isConst }
        }
        const items: Val[] = []
        this.evalColl(e.elems, env, items, null)
        const m = new Map<string, Val>()
        for (const x of items) m.set(claveDe(x), x)
        return { t: 'set', m, isConst: e.isConst }
      }
      case 'unary': {
        if (e.op === '++' || e.op === '--') {
          const v = this.eval(e.e, env)
          const nv = this.aritmetica(e.op === '++' ? '+' : '-', v, int(1), e.line)
          this.asignar(e.e, nv, env)
          return nv
        }
        const v = this.eval(e.e, env)
        if (e.op === '!') return !this.bool(v, e.line)
        if (e.op === '~') return int(~this.num(v, e.line))
        if (v !== null && typeof v === 'object' && v.t === 'obj') {
          const m = this.buscarMetodo(v.cls, 'operator-')
          if (m) return this.llamar(this.ligar(m.f, v, m.owner), [], new Map(), e.line)
        }
        const n = this.num(v, e.line, '-')
        return (v as VInt).t === 'int' ? int(-n) : dbl(-n)
      }
      case 'postfix': {
        const v = this.eval(e.e, env)
        this.asignar(e.e, this.aritmetica(e.op === '++' ? '+' : '-', v, int(1), e.line), env)
        return v
      }
      case 'bin': {
        const a = this.eval(e.l, env)
        const b = this.eval(e.r, env)
        if (e.op === '==') return this.igual(a, b)
        if (e.op === '!=') return !this.igual(a, b)
        if (['<', '>', '<=', '>='].includes(e.op) && a !== null && typeof a === 'object' && a.t === 'obj') return this.aritmetica(e.op, a, b, e.line)
        return this.aritmetica(e.op, a, b, e.line)
      }
      case 'logic': {
        if (e.op === '??') { const a = this.eval(e.l, env); return a !== null ? a : this.eval(e.r, env) }
        const a = this.bool(this.eval(e.l, env), e.l.line)
        if (e.op === '&&') return a ? this.bool(this.eval(e.r, env), e.r.line) : false
        return a ? true : this.bool(this.eval(e.r, env), e.r.line)
      }
      case 'cond': return this.bool(this.eval(e.c, env), e.c.line) ? this.eval(e.a, env) : this.eval(e.b, env)
      case 'assign': {
        if (e.op === '=') { const v = this.eval(e.value, env); this.asignar(e.target, v, env); return v }
        const actual = this.evalTarget(e.target, env)
        if (e.op === '??=') { if (actual !== null) return actual; const v = this.eval(e.value, env); this.asignar(e.target, v, env); return v }
        const v = this.aritmetica(e.op.slice(0, -1), actual, this.eval(e.value, env), e.line)
        this.asignar(e.target, v, env)
        return v
      }
      case 'is': { const v = this.eval(e.e, env); const r = this.esInstancia(v, e.type); return e.neg ? !r : r }
      case 'as': {
        const v = this.eval(e.e, env)
        if (!this.esInstancia(v, e.type)) this.rtErr(`Error de tipos (TypeError): type '${tipoRT(v)}' is not a subtype of type '${fmtTN(e.type)}' in type cast. El valor ${this.strSeguro(v)} no se puede convertir con 'as ${fmtTN(e.type)}'.`, e.line)
        return v
      }
      case 'bang': {
        const v = this.eval(e.e, env)
        if (v === null) this.rtErr('Null check operator used on a null value: se usó ! sobre un valor que era null. El operador ! solo es seguro si estás seguro de que el valor no es null.', e.line)
        return v
      }
      case 'member': {
        if (e.obj.k === 'super') {
          const self = env.get('this')?.v as VObj
          const owner = this.ownerDe(env)
          return this.getMiembro(self, e.name, e.line, owner?.sup)
        }
        const o = this.evalObjStatic(e.obj, env)
        if (o === null && e.nullSafe) return null
        if (o !== null && typeof o === 'object' && o.t === 'type') return this.staticGet(o.name, e.name, e.line)
        return this.getMiembro(o, e.name, e.line)
      }
      case 'index': return this.getIndex(this.eval(e.obj, env), this.eval(e.index, env), e.line)
      case 'call': return this.evalCall(e, env)
      case 'lambda': return { t: 'fun', name: '', params: e.params, body: e.body, isArrow: e.isArrow, env, self: env.get('this')?.v as VObj | undefined, isAsync: !!e.isAsync }
      case 'cascade': {
        const o = this.eval(e.target, env)
        if (o === null && e.nullSafe) return null
        for (const s of e.sections) {
          if (s.kind === 'call') { const a = this.evalArgs(s.args ?? [], env); const f = this.getMiembro(o, s.name, s.line); this.llamar(this.fnArg(f, s.line), a.pos, a.named, s.line) }
          else if (s.kind === 'assign' && s.value) {
            const v = this.eval(s.value, env)
            if (s.op && s.op !== '=') { const act = this.getMiembro(o, s.name, s.line); this.setMiembro(o, s.name, s.op === '??=' ? (act ?? v) : this.aritmetica(s.op.slice(0, -1), act, v, s.line), s.line) }
            else this.setMiembro(o, s.name, v, s.line)
          } else this.getMiembro(o, s.name, s.line)
        }
        return o
      }
      case 'switchExpr': {
        const v = this.eval(e.subject, env)
        for (const c of e.cases) {
          const b = this.coincide(c.pats, v, env, c.guard)
          if (b) return this.eval(c.body, this.envCon(env, b))
        }
        this.rtErr(`Ningún caso del switch coincidió con ${this.strSeguro(v)}.`, e.line)
      }
    }
  }
  private evalTarget(t: Expr, env: Env): Val {
    if (t.k === 'member') { const o = this.evalObjStatic(t.obj, env); if (o !== null && typeof o === 'object' && o.t === 'type') return this.staticGet(o.name, t.name, t.line); return this.getMiembro(o, t.name, t.line) }
    return this.eval(t, env)
  }
  private tieneEntrada(x: CollElem): boolean {
    if (x.k === 'entry') return true
    if (x.k === 'if') return this.tieneEntrada(x.then) || (!!x.else && this.tieneEntrada(x.else))
    if (x.k === 'for') return this.tieneEntrada(x.body)
    return false
  }
  private evalColl(elems: CollElem[], env: Env, items: Val[] | null, mapa: Map<string, { k: Val; v: Val }> | null) {
    for (const el of elems) {
      switch (el.k) {
        case 'expr': items?.push(this.eval(el.e, env)); break
        case 'entry': { const k = this.eval(el.key, env); mapa?.set(claveDe(k), { k, v: this.eval(el.val, env) }); break }
        case 'spread': {
          const v = this.eval(el.e, env)
          if (v === null) { if (el.nullAware) break; this.rtErr('No se puede expandir (...) un valor null. Usa ...?', el.e.line) }
          if (typeof v === 'object' && v.t === 'map') { for (const [k, x] of v.m) mapa?.set(k, x); break }
          items?.push(...this.iterItems(v, el.e.line))
          break
        }
        case 'if':
          if (this.bool(this.eval(el.cond, env), el.cond.line)) this.evalColl([el.then], env, items, mapa)
          else if (el.else) this.evalColl([el.else], env, items, mapa)
          break
        case 'for':
          for (const x of [...this.iterItems(this.eval(el.iter, env), el.line)]) {
            const e2 = new Env(env)
            e2.def(el.name, x)
            this.evalColl([el.body], e2, items, mapa)
          }
          break
      }
    }
  }

  private staticGet(cls: string, name: string, line: number): Val {
    const en = this.enums.get(cls)
    if (en) {
      if (name === 'values') return this.lista(en.values.map((v, i): VEnum => ({ t: 'enum', en: cls, name: v, index: i })), false, cls)
      const i = en.values.indexOf(name)
      if (i < 0) this.rtErr(`El enum ${cls} no tiene el valor ${name}.`, line)
      return { t: 'enum', en: cls, name, index: i }
    }
    const c = this.clases.get(cls)
    if (c) {
      const st = this.staticEnJerarquia(c, name)
      if (st) return st.kind === 'field' ? this.leerStatic(st.cls, name, line) : this.miembroStaticVal(st.cls, name, line)
      if (c.decl.ctors.some((k) => k.name === name)) return this.nativa(name, (a, nm, l) => this.instanciar(c, name, a, nm, l))
      this.rtErr(`${cls}.${name} no existe.`, line)
    }
    if (['double', 'int'].includes(cls)) return this.estaticoIntegrado(cls, name, [], new Map(), line)
    if (cls === 'Duration' && name === 'zero') return duracion(0)
    return this.nativa(name, (a, nm, l) => this.estaticoIntegrado(cls, name, a, nm, l))
  }

  private evalCall(e: Extract<Expr, { k: 'call' }>, env: Env): Val {
    const c = e.callee
    if (c.k === 'id' && (c.prefix || (!env.get(c.name) && ['Response', 'ClientException', 'TimeoutException'].includes(c.name) && !this.clases.has(c.name)))) {
      const v = c.prefix ? this.libreria(c.name, c.prefix, e.line) : this.libreria(c.name, undefined, e.line)
      if (v === undefined) this.rtErr(`'${c.name}' no está definido.`, e.line)
      const a = this.evalArgs(e.args, env)
      if (v !== null && typeof v === 'object' && v.t === 'type') return this.estaticoIntegrado(v.name, null, a.pos, a.named, e.line, e.typeArgs)
      return this.llamar(this.fnArg(v, e.line), a.pos, a.named, e.line)
    }
    if (c.k === 'member' && c.name === 'cast' && e.typeArgs?.length) {
      const o = this.eval(c.obj, env)
      if (o !== null && typeof o === 'object' && o.t === 'list') {
        const tn = e.typeArgs[0] as TypeNode
        o.items.forEach((x) => { if (!this.esInstancia(x, tn)) this.rtErr(`TypeError: type '${tipoRT(x)}' is not a subtype of type '${fmtTN(tn)}' in type cast (cast<${fmtTN(tn)}>() encontró un elemento de otro tipo).`, e.line) })
        return this.lista([...o.items], false, tn.name)
      }
    }
    // super.metodo(...)
    if (c.k === 'member' && c.obj.k === 'super') {
      const self = env.get('this')?.v as VObj
      const owner = this.ownerDe(env)
      const a = this.evalArgs(e.args, env)
      const m = this.buscarMetodo(owner?.sup, c.name, 'method')
      if (m) return this.llamar(this.ligar(m.f, self, m.owner), a.pos, a.named, e.line)
      if (c.name === 'toString') return `Instance of '${self.cls.decl.name}'`
      this.rtErr(`La superclase no tiene el método ${c.name}.`, e.line)
    }
    // Clase.nombre(...) / Clase.metodoStatic(...) / int.parse(...)
    if (c.k === 'member') {
      const o = this.evalObjStatic(c.obj, env)
      if (o !== null && typeof o === 'object' && o.t === 'type') {
        const a = this.evalArgs(e.args, env)
        const cls = this.clases.get(o.name)
        if (cls) {
          if (cls.decl.ctors.some((k) => k.name === c.name)) return this.instanciar(cls, c.name, a.pos, a.named, e.line)
          const f = this.staticGet(o.name, c.name, e.line)
          return this.llamar(this.fnArg(f, e.line), a.pos, a.named, e.line)
        }
        return this.estaticoIntegrado(o.name, c.name, a.pos, a.named, e.line, e.typeArgs)
      }
      if (o === null && c.nullSafe) return null
      const a = this.evalArgs(e.args, env)
      const f = this.getMiembro(o, c.name, e.line)
      if (f === null) this.rtErr(`No se puede llamar a '${c.name}' porque es null.`, e.line)
      return this.llamar(this.fnArg(f, e.line), a.pos, a.named, e.line)
    }
    if (c.k === 'id') {
      const local = env.get(c.name)
      if (!local) {
        const self = env.get('this')?.v as VObj | undefined
        const esMiembro = self && self.t === 'obj' && (this.buscarMetodo(self.cls, c.name) || this.tieneCampo(self.cls, c.name))
        if (!esMiembro) {
          const cls = this.clases.get(c.name)
          if (cls) {
            const a = this.evalArgs(e.args, env)
            if (e.isConst) {
              // objetos const canónicos: mismos argumentos → misma instancia
              const clave = `${c.name}|${a.pos.map((x) => tipoRT(x) + ':' + this.strSeguro(x)).join(',')}|${[...a.named].map(([k, x]) => k + '=' + this.strSeguro(x)).join(',')}`
              const previo = this.canonicos.get(clave)
              if (previo) return previo
              const nuevo = this.instanciar(cls, null, a.pos, a.named, e.line)
              this.canonicos.set(clave, nuevo)
              return nuevo
            }
            return this.instanciar(cls, null, a.pos, a.named, e.line)
          }
          if (['Exception', 'FormatException', 'StateError', 'ArgumentError', 'RangeError', 'UnimplementedError', 'MapEntry', 'List', 'Map', 'Set', 'Duration', 'Future'].includes(c.name)) {
            const a = this.evalArgs(e.args, env)
            return this.estaticoIntegrado(c.name, null, a.pos, a.named, e.line, e.typeArgs)
          }
          if (c.name === 'identical') { const a = this.evalArgs(e.args, env); const x = a.pos[0] as Val, y = a.pos[1] as Val; return x === y || (this.esNum(x) && this.esNum(y) && x.v === y.v && x.t === y.t) || (typeof x === 'string' && x === y) }
        }
      }
    }
    const f = this.eval(c, env)
    const a = this.evalArgs(e.args, env)
    if (f === null) this.rtErr('No se puede llamar a null como si fuera una función.', e.line)
    return this.llamar(this.fnArg(f, e.line), a.pos, a.named, e.line)
  }
  /* =====================================================================
     Asincronía: Future, bucle de eventos y reloj virtual
     ===================================================================== */
  private nuevoFuture(arg = 'dynamic'): VFuture {
    return { t: 'future', id: idSeq++, estado: 'pendiente', valor: null, oyentes: [], manejado: false, arg }
  }
  private microtarea(fn: () => void) { this.micro.push(fn) }
  private programar(ms: number, fn: () => void) {
    this.timers.push({ t: this.reloj + Math.max(0, ms), seq: this.seqT++, fn })
  }
  /** Llama a cb (siempre de forma asíncrona) cuando el Future se complete. */
  private escuchar(f: VFuture, cb: () => void) {
    f.manejado = true
    if (f.estado === 'pendiente') f.oyentes.push(() => this.microtarea(cb))
    else this.microtarea(cb)
  }
  private completar(f: VFuture, v: Val) {
    if (f.estado !== 'pendiente') return
    if (esFuture(v)) {
      this.escuchar(v, () => { if (v.estado === 'valor') this.completar(f, v.valor); else this.fallar(f, v.error) })
      return
    }
    f.estado = 'valor'
    f.valor = v
    const oy = f.oyentes
    f.oyentes = []
    for (const o of oy) o()
  }
  private fallar(f: VFuture, err: unknown) {
    if (f.estado !== 'pendiente') return
    if (this.esFatal(err)) throw err
    f.estado = 'error'
    f.error = err
    const oy = f.oyentes
    f.oyentes = []
    if (!oy.length) this.microtarea(() => { if (!f.manejado) this.noManejado(err) })
    for (const o of oy) o()
  }
  private esFatal(ex: unknown): boolean {
    if (ex instanceof DartThrow) return false
    if (ex instanceof DartError) return ex.tipo === 'compilacion' || /límite de pasos|Demasiada salida|Desbordamiento|tiempo virtual/.test(ex.message)
    return true
  }
  private noManejado(err: unknown): never {
    if (err instanceof DartThrow) throw new DartError('ejecucion', `Excepción no capturada (Unhandled exception): ${this.str(err.v)}`, err.line)
    if (err instanceof DartError) throw new DartError('ejecucion', `Excepción no capturada (Unhandled exception): ${err.message}`, err.linea)
    throw err
  }
  private bucleEventos() {
    for (;;) {
      while (this.micro.length) (this.micro.shift() as () => void)()
      if (!this.timers.length) break
      this.timers.sort((a, b) => a.t - b.t || a.seq - b.seq)
      const tm = this.timers.shift() as { t: number; fn: () => void }
      if (tm.t > Interprete.LIMITE_TIEMPO) this.rtErr('La ejecución se detuvo: superó 120 segundos de tiempo virtual esperando Futures. ¿Hay una espera demasiado larga?')
      this.reloj = Math.max(this.reloj, tm.t)
      tm.fn()
    }
  }
  /** Convierte un error JS del evaluador en el error con que se completa un Future. */
  private comoError(ex: unknown): unknown {
    if (this.esFatal(ex)) throw ex
    return ex
  }

  private llamarAsync(fn: VFun, args: Val[], named: Map<string, Val>, line: number, esMain: boolean): VFuture {
    const inner = fn.ret?.name === 'Future' ? fn.ret.args[0] : undefined
    const F = this.nuevoFuture(inner ? fmtTN(inner) : fn.ret?.name === 'void' ? 'void' : 'dynamic')
    const env = new Env(fn.env)
    if (fn.self) env.def('this', fn.self)
    if (fn.owner) env.def('__owner', { t: 'type', name: fn.owner.decl.name })
    this.ligarParams(fn.params, args, named, env, line, fn.self)
    if (esMain) this.mainEnv = env
    const yo = this
    function* cuerpo(): Generator<Val, Val, Val> {
      if (!fn.body) return null
      if (fn.isArrow) return yield* yo.evalG(fn.body as Expr, env)
      try {
        const b = fn.body as Stmt
        if (b.k === 'block') { for (const x of b.body) yield* yo.execG(x, env) }
        else yield* yo.execG(b, env)
      } catch (r) {
        if (r instanceof Return) return r.v
        throw r
      }
      return null
    }
    this.avanzar(cuerpo(), F, { valor: null }, inner)
    return F
  }
  private avanzar(gen: Generator<Val, Val, Val>, F: VFuture, entrada: { valor: Val } | { error: unknown }, inner?: TypeNode) {
    let r: IteratorResult<Val, Val>
    try {
      r = 'error' in entrada ? gen.throw(entrada.error) : gen.next(entrada.valor)
    } catch (ex) {
      if (ex instanceof RangeError && /call stack/i.test(ex.message)) throw new DartError('ejecucion', 'Desbordamiento de pila (Stack Overflow): demasiadas llamadas anidadas.', this.lineaActual)
      this.fallar(F, this.comoError(ex))
      return
    }
    if (r.done) { this.completar(F, this.coercer(r.value, inner)); return }
    const v = r.value
    if (esFuture(v)) this.escuchar(v, () => this.avanzar(gen, F, v.estado === 'valor' ? { valor: v.valor } : { error: v.error }, inner))
    else this.microtarea(() => this.avanzar(gen, F, { valor: v }, inner))
  }

  /* ---------- evaluación con await (generadores) ---------- */
  private *execG(s: Stmt, env: Env): Generator<Val, void, Val> {
    if (!contieneAwait(s)) { this.exec(s, env); return }
    this.paso(s.line)
    switch (s.k) {
      case 'block': { const e2 = new Env(env); for (const x of s.body) yield* this.execG(x, e2); return }
      case 'vardecl':
        for (const d of s.decls) {
          if (d.init && contieneAwait(d.init) && !s.late) {
            const v = yield* this.evalG(d.init, env)
            this.exec({ ...s, decls: [{ ...d, init: { k: 'valor', v, line: d.line } }] }, env)
          } else this.exec({ ...s, decls: [d] }, env)
        }
        return
      case 'expr': yield* this.evalG(s.e, env); return
      case 'if': {
        const v = yield* this.evalG(s.cond, env)
        if (s.casePats) {
          const b = this.coincide(s.casePats, v, env, s.caseGuard)
          if (b) yield* this.execG(s.then, this.envCon(env, b))
          else if (s.else) yield* this.execG(s.else, new Env(env))
          return
        }
        if (this.bool(v, s.cond.line)) yield* this.execG(s.then, new Env(env))
        else if (s.else) yield* this.execG(s.else, new Env(env))
        return
      }
      case 'while':
        while (this.bool(yield* this.evalG(s.cond, env), s.cond.line)) {
          try { yield* this.execG(s.body, new Env(env)) } catch (c) { if (c instanceof Break && !c.label) break; if (c instanceof Continue && !c.label) continue; throw c }
        }
        return
      case 'do':
        do {
          try { yield* this.execG(s.body, new Env(env)) } catch (c) { if (c instanceof Break && !c.label) break; if (c instanceof Continue && !c.label) continue; throw c }
        } while (this.bool(yield* this.evalG(s.cond, env), s.cond.line))
        return
      case 'for': {
        const fe = new Env(env)
        if (s.init) yield* this.execG(s.init, fe)
        for (;;) {
          this.paso(s.line)
          if (s.cond && !this.bool(yield* this.evalG(s.cond, fe), s.cond.line)) break
          try { yield* this.execG(s.body, new Env(fe)) } catch (c) { if (c instanceof Break && !c.label) break; if (!(c instanceof Continue && !c.label)) throw c }
          for (const u of s.update) yield* this.evalG(u, fe)
        }
        return
      }
      case 'forin': {
        const it = yield* this.evalG(s.iter, env)
        for (const x of [...this.iterItems(it, s.line)]) {
          const e2 = new Env(env)
          e2.def(s.name, x, { tipo: s.type?.name })
          try { yield* this.execG(s.body, e2) } catch (c) { if (c instanceof Break && !c.label) break; if (c instanceof Continue && !c.label) continue; throw c }
        }
        return
      }
      case 'labeled':
        try { yield* this.execG(s.body, env) } catch (c) { if (c instanceof Break && c.label === s.label) return; throw c }
        return
      case 'return': throw new Return(s.e ? yield* this.evalG(s.e, env) : null)
      case 'switch': {
        const v = yield* this.evalG(s.subject, env)
        let binds: Map<string, Val> | null = null
        let i = s.cases.findIndex((c) => !c.isDefault && (binds = this.coincide(c.pats, v, env, c.guard)) !== null)
        if (i < 0) i = s.cases.findIndex((c) => c.isDefault)
        if (i < 0) return
        while (i < s.cases.length && (s.cases[i]?.body.length ?? 0) === 0) i++
        const c = s.cases[i]
        if (!c) return
        const e2 = this.envCon(env, binds)
        try { for (const x of c.body) yield* this.execG(x, e2) } catch (b) { if (b instanceof Break && !b.label) return; throw b }
        return
      }
      case 'try': {
        try {
          try {
            yield* this.execG(s.body, new Env(env))
          } catch (ex) {
            let valor: Val
            let linea = s.line
            if (ex instanceof DartThrow) { valor = ex.v; linea = ex.line }
            else if (ex instanceof DartError && ex.tipo === 'ejecucion' && !this.esFatal(ex)) valor = this.errorComoValor(ex)
            else throw ex
            const c = s.catches.find((cc) => !cc.type || this.esInstancia(valor, cc.type))
            if (!c) throw ex instanceof DartThrow ? ex : new DartThrow(valor, linea)
            const e2 = new Env(env)
            if (c.ex) e2.def(c.ex, valor)
            if (c.st) e2.def(c.st, `#0 main (línea ${linea})`)
            e2.def('__excepcion', valor)
            yield* this.execG(c.body, e2)
          }
        } finally {
          if (s.fin) yield* this.execG(s.fin, new Env(env))
        }
        return
      }
      default: this.exec(s, env)
    }
  }

  private *evalG(e: Expr, env: Env): Generator<Val, Val, Val> {
    if (!contieneAwait(e)) return this.eval(e, env)
    this.paso(e.line)
    const V = (v: Val, line: number): Expr => ({ k: 'valor', v, line })
    switch (e.k) {
      case 'await': {
        const v = yield* this.evalG(e.e, env)
        this.eventos.push({ t: this.reloj, tipo: 'espera', linea: e.line })
        return yield v
      }
      case 'str': {
        const parts: (string | Expr)[] = []
        for (const p of e.parts) parts.push(typeof p === 'string' ? p : V(yield* this.evalG(p, env), p.line))
        return this.eval({ ...e, parts }, env)
      }
      case 'bin': { const a = yield* this.evalG(e.l, env); const b = yield* this.evalG(e.r, env); return this.eval({ ...e, l: V(a, e.line), r: V(b, e.line) }, env) }
      case 'logic': {
        const a = yield* this.evalG(e.l, env)
        if (e.op === '??') return a !== null ? a : yield* this.evalG(e.r, env)
        const x = this.bool(a, e.l.line)
        if (e.op === '&&') return x ? this.bool(yield* this.evalG(e.r, env), e.r.line) : false
        return x ? true : this.bool(yield* this.evalG(e.r, env), e.r.line)
      }
      case 'cond': return this.bool(yield* this.evalG(e.c, env), e.c.line) ? yield* this.evalG(e.a, env) : yield* this.evalG(e.b, env)
      case 'assign': { const v = yield* this.evalG(e.value, env); return this.eval({ ...e, value: V(v, e.line) }, env) }
      case 'unary': { const v = yield* this.evalG(e.e, env); return this.eval({ ...e, e: V(v, e.line) }, env) }
      case 'is': { const v = yield* this.evalG(e.e, env); return this.eval({ ...e, e: V(v, e.line) }, env) }
      case 'as': { const v = yield* this.evalG(e.e, env); return this.eval({ ...e, e: V(v, e.line) }, env) }
      case 'bang': { const v = yield* this.evalG(e.e, env); return this.eval({ ...e, e: V(v, e.line) }, env) }
      case 'throw': { const v = yield* this.evalG(e.e, env); return this.eval({ ...e, e: V(v, e.line) }, env) }
      case 'member': { const o = yield* this.evalG(e.obj, env); return this.eval({ ...e, obj: V(o, e.line) }, env) }
      case 'index': { const o = yield* this.evalG(e.obj, env); const i = yield* this.evalG(e.index, env); return this.eval({ ...e, obj: V(o, e.line), index: V(i, e.line) }, env) }
      case 'call': {
        let callee = e.callee
        if (callee.k === 'member' && contieneAwait(callee.obj)) callee = { ...callee, obj: V(yield* this.evalG(callee.obj, env), e.line) }
        else if (contieneAwait(callee)) callee = V(yield* this.evalG(callee, env), e.line)
        const args: Arg[] = []
        for (const a of e.args) args.push({ ...a, e: V(yield* this.evalG(a.e, env), a.e.line) })
        return this.eval({ ...e, callee, args }, env)
      }
      case 'list': case 'mapset': {
        const elems: CollElem[] = []
        for (const el of e.elems) {
          if (el.k === 'expr') elems.push({ k: 'expr', e: V(yield* this.evalG(el.e, env), e.line) })
          else if (el.k === 'entry') { const k = yield* this.evalG(el.key, env); const v = yield* this.evalG(el.val, env); elems.push({ k: 'entry', key: V(k, e.line), val: V(v, e.line) }) }
          else if (el.k === 'spread') elems.push({ ...el, e: V(yield* this.evalG(el.e, env), e.line) })
          else if (contieneAwait(el)) this.rtErr('await dentro de un if/for de colección no está soportado en este evaluador; calcula el valor antes en una variable.', e.line)
          else elems.push(el)
        }
        return this.eval({ ...e, elems } as Expr, env)
      }
      case 'switchExpr': {
        const v = yield* this.evalG(e.subject, env)
        for (const c of e.cases) {
          const b = this.coincide(c.pats, v, env, c.guard)
          if (b) return yield* this.evalG(c.body, this.envCon(env, b))
        }
        this.rtErr(`Ningún caso del switch coincidió con ${this.strSeguro(v)}.`, e.line)
      }
      // eslint-disable-next-line no-fallthrough
      default:
        this.rtErr('Este uso de await no está soportado en este evaluador; guarda el resultado del await en una variable y úsala después.', e.line)
    }
  }

  /* =====================================================================
     Librerías: dart:convert, dart:async y package:http
     ===================================================================== */
  private uriDe(prefix: string | undefined, name: string): string | undefined {
    if (prefix) return this.prog.prefijos[prefix]
    const sinPrefijo = this.prog.imports.filter((u) => !Object.values(this.prog.prefijos).includes(u))
    return sinPrefijo.find((u) => (LIB_NOMBRES[u] ?? []).includes(name))
  }
  /** Valor de un nombre de librería (función nativa o tipo), o undefined si no existe. */
  private libreria(name: string, prefix: string | undefined, line: number): Val | undefined {
    const uri = this.uriDe(prefix, name)
    if (!uri) return undefined
    const N = (fn: (a: Val[], nm: Map<string, Val>, l: number) => Val) => this.nativa(name, fn)
    if (uri === 'package:http/http.dart') {
      if (['Response', 'ClientException'].includes(name)) return { t: 'type', name }
      const met = ({ get: 'GET', head: 'HEAD', post: 'POST', put: 'PUT', patch: 'PATCH', delete: 'DELETE', read: 'GET' } as Record<string, Metodo>)[name]
      if (met) return N((a, nm, l) => this.peticionHttp(met, a[0] as Val, nm, l, name === 'read'))
    }
    if (uri === 'dart:convert') {
      if (name === 'jsonEncode') return N((a, _nm, l) => this.jsonEncode(a[0] as Val, l))
      if (name === 'jsonDecode') return N((a, _nm, l) => this.jsonDecode(a[0] as Val, l))
      if (name === 'json') return { t: 'nat', clase: 'JsonCodec', d: {} }
    }
    if (uri === 'dart:async') {
      if (name === 'unawaited') return N(() => null)
      if (name === 'TimeoutException') return { t: 'type', name }
    }
    void line
    return undefined
  }

  private peticionHttp(metodo: Metodo, uriV: Val, named: Map<string, Val>, line: number, soloCuerpo: boolean): VFuture {
    if (!esNat(uriV, 'Uri')) this.rtErr(`Las funciones de http reciben un Uri. Usa Uri.parse('https://...').`, line)
    const u = uriV.d as unknown as DatosUri
    const cab: Record<string, string> = {}
    const h = named.get('headers') ?? null
    if (h !== null && typeof h === 'object' && h.t === 'map') {
      for (const { k, v } of h.m.values()) {
        if (typeof v !== 'string') this.rtErr(`TypeError: las cabeceras deben ser Map<String, String>, pero '${this.str(k)}' tiene un valor de tipo ${tipoRT(v)}.`, line)
        cab[this.str(k)] = v
      }
    }
    const ctKey = Object.keys(cab).find((k) => k.toLowerCase() === 'content-type')
    let cuerpo = ''
    const b = named.has('body') ? (named.get('body') as Val) : null
    if (b !== null) {
      if (typeof b === 'string') {
        cuerpo = b
        if (!ctKey) cab['content-type'] = 'text/plain; charset=utf-8'
      } else if (typeof b === 'object' && b.t === 'map') {
        const ct = ctKey ? (cab[ctKey] as string) : undefined
        const mime = ct?.split(';')[0]?.trim()
        if (mime && mime !== 'application/x-www-form-urlencoded') throw new DartThrow(exc('StateError', `Cannot set the body fields of a Request with content-type "${mime}".`), line)
        const partes: string[] = []
        for (const { k, v } of b.m.values()) {
          if (typeof v !== 'string') this.rtErr(`TypeError: type '${tipoRT(v)}' is not a subtype of type 'String' in type cast. Un body de tipo Map debe ser Map<String, String> (se envía como formulario); para JSON usa jsonEncode(mapa).`, line)
          partes.push(`${codificarConsulta(this.str(k))}=${codificarConsulta(v)}`)
        }
        cuerpo = partes.join('&')
        if (!ctKey) cab['content-type'] = 'application/x-www-form-urlencoded; charset=utf-8'
      } else {
        throw new DartThrow(exc('ArgumentError', `Invalid request body "${this.str(b)}".`), line)
      }
    }
    const F = this.nuevoFuture(soloCuerpo ? 'String' : 'Response')
    const srv = this.servidor
    if (!srv) { this.programar(0, () => this.fallar(F, new DartThrow(clientException('No hay servidor disponible', uriV), line))); return F }
    const env = srv.enviar({ metodo, url: uriTexto(uriV), scheme: u.scheme, host: u.host, ruta: u.path || '/', consulta: parsearConsulta(u.query), cabeceras: cab, cuerpo }, this.reloj)
    this.eventos.push({ t: this.reloj, tipo: 'envio', id: env.id })
    this.programar(env.latenciaMs, () => {
      const r = srv.resolver(env.id, this.reloj)
      this.eventos.push({ t: this.reloj, tipo: 'respuesta', id: env.id })
      if ('error' in r) { this.fallar(F, new DartThrow(clientException(r.error, uriV), line)); return }
      if (soloCuerpo) {
        if (r.status >= 400) this.fallar(F, new DartThrow(clientException(`Request to ${uriTexto(uriV)} failed with status ${r.status}: ${r.frase}.`, uriV), line))
        else this.completar(F, r.cuerpo)
        return
      }
      this.completar(F, { t: 'nat', clase: 'Response', d: { statusCode: r.status, body: r.cuerpo, headers: { ...r.cabeceras }, reasonPhrase: r.frase } })
    })
    return F
  }

  /* ---------- JSON ---------- */
  private jsonEncode(v: Val, line: number): string {
    const enc = (x: Val, prof: number): string => {
      if (prof > 60) throw new DartThrow(exc('JsonCyclicError', 'Cyclic error in JSON stringify'), line)
      if (x === null) return 'null'
      if (typeof x === 'boolean') return x ? 'true' : 'false'
      if (typeof x === 'string') return JSON.stringify(x)
      switch (x.t) {
        case 'int': return String(x.v)
        case 'double':
          if (!Number.isFinite(x.v)) throw new DartThrow(exc('JsonUnsupportedObjectError', this.str(x)), line)
          return fmtDouble(x.v)
        case 'list': return '[' + x.items.map((y) => enc(y, prof + 1)).join(',') + ']'
        case 'map': return '{' + [...x.m.values()].map(({ k, v: y }) => {
          if (typeof k !== 'string') throw new DartThrow(exc('JsonUnsupportedObjectError', this.strSeguro(x)), line)
          return JSON.stringify(k) + ':' + enc(y, prof + 1)
        }).join(',') + '}'
        case 'obj': {
          const m = this.buscarMetodo(x.cls, 'toJson')
          if (m) return enc(this.llamar(this.ligar(m.f, x, m.owner), [], new Map(), line), prof + 1)
          throw new DartThrow(exc('JsonUnsupportedObjectError', `Instance of '${x.cls.decl.name}'`), line)
        }
        default: throw new DartThrow(exc('JsonUnsupportedObjectError', this.strSeguro(x)), line)
      }
    }
    return enc(v, 0)
  }
  private jsonDecode(v: Val, line: number): Val {
    if (typeof v !== 'string') this.rtErr(`jsonDecode recibe un String (el texto JSON), pero recibió ${tipoRT(v)}. ¿Querías pasar response.body?`, line)
    const r = parsearJson(v)
    if ('error' in r) throw new DartThrow(exc('FormatException', r.error), line)
    return r.valor
  }

  /* ---------- miembros de Future y objetos nativos ---------- */
  private miembroNativo(o: VFuture | VNat, name: string, line: number): Val {
    const N = (fn: (a: Val[], nm: Map<string, Val>) => Val) => this.nativa(name, (a, nm) => fn(a, nm))
    if (name === 'toString') return N(() => this.str(o))
    if (name === 'runtimeType') return { t: 'type', name: tipoRT(o) }
    if (name === 'hashCode') return int(o.t === 'future' ? o.id : 0)
    if (o.t === 'future') {
      const F = o
      switch (name) {
        case 'then': return N((a, nm) => {
          const G = this.nuevoFuture()
          this.escuchar(F, () => {
            try {
              if (F.estado === 'valor') this.completar(G, this.call1(a[0] as Val, [F.valor], line))
              else if (nm.has('onError')) this.completar(G, this.call1(nm.get('onError') as Val, [this.valorError(F.error)], line))
              else this.fallar(G, F.error)
            } catch (ex) { this.fallar(G, this.comoError(ex)) }
          })
          return G
        })
        case 'catchError': return N((a) => {
          const G = this.nuevoFuture(F.arg)
          this.escuchar(F, () => {
            if (F.estado === 'valor') { this.completar(G, F.valor); return }
            try { this.completar(G, this.call1(a[0] as Val, [this.valorError(F.error)], line)) } catch (ex) { this.fallar(G, this.comoError(ex)) }
          })
          return G
        })
        case 'whenComplete': return N((a) => {
          const G = this.nuevoFuture(F.arg)
          this.escuchar(F, () => {
            try { this.call1(a[0] as Val, [], line) } catch (ex) { this.fallar(G, this.comoError(ex)); return }
            if (F.estado === 'valor') this.completar(G, F.valor); else this.fallar(G, F.error)
          })
          return G
        })
        case 'timeout': return N((a, nm) => {
          const G = this.nuevoFuture(F.arg)
          const d = a[0] as Val
          const us = esNat(d, 'Duration') ? (d.d.us as number) : 0
          this.escuchar(F, () => { if (F.estado === 'valor') this.completar(G, F.valor); else this.fallar(G, F.error) })
          this.programar(us / 1000, () => {
            if (G.estado !== 'pendiente') return
            if (nm.has('onTimeout')) { try { this.completar(G, this.call1(nm.get('onTimeout') as Val, [], line)) } catch (ex) { this.fallar(G, this.comoError(ex)) } return }
            this.fallar(G, new DartThrow({ t: 'exc', tipo: 'TimeoutException', msg: 'Future not completed', id: idSeq++, extra: { duration: d } }, line))
          })
          return G
        })
      }
    } else {
      const d = o.d
      switch (o.clase) {
        case 'Response':
          switch (name) {
            case 'statusCode': return int(d.statusCode as number)
            case 'body': return d.body as string
            case 'reasonPhrase': return (d.reasonPhrase as string | undefined) ?? null
            case 'contentLength': return int(new TextEncoder().encode(d.body as string).length)
            case 'headers': return mapaTexto(d.headers as Record<string, string>)
          }
          break
        case 'Uri': {
          const u = d as unknown as DatosUri
          switch (name) {
            case 'scheme': return u.scheme
            case 'host': return u.host
            case 'port': return int(u.port ?? (u.scheme === 'https' ? 443 : u.scheme === 'http' ? 80 : 0))
            case 'path': return u.path
            case 'authority': return u.host + (u.port ? ':' + u.port : '')
            case 'query': return u.query ?? ''
            case 'pathSegments': return this.lista(u.path.split('/').filter(Boolean).map(decodeURIComponent), false, 'String')
            case 'queryParameters': return mapaTexto(parsearConsulta(u.query))
          }
          break
        }
        case 'Duration': {
          const us = d.us as number
          switch (name) {
            case 'inMicroseconds': return int(us)
            case 'inMilliseconds': return int(Math.trunc(us / 1000))
            case 'inSeconds': return int(Math.trunc(us / 1e6))
            case 'inMinutes': return int(Math.trunc(us / 6e7))
          }
          break
        }
        case 'JsonCodec':
          if (name === 'encode') return this.nativa(name, (a, _nm, l) => this.jsonEncode(a[0] as Val, l))
          if (name === 'decode') return this.nativa(name, (a, _nm, l) => this.jsonDecode(a[0] as Val, l))
          break
      }
    }
    this.rtErr(`NoSuchMethodError: el tipo ${tipoRT(o)} no tiene el miembro '${name}'.${o.t === 'future' ? ' ¿Olvidaste await?' : ''}`, line)
  }
  private valorError(err: unknown): Val {
    if (err instanceof DartThrow) return err.v
    if (err instanceof DartError) return this.errorComoValor(err)
    return null
  }

  /** Constructores y estáticos de Future, Duration, Uri y tipos de http. */
  private estaticoAsync(cls: string, name: string | null, args: Val[], named: Map<string, Val>, line: number, targs?: TypeNode[]): Val | undefined {
    const arg = targs?.[0] ? fmtTN(targs[0]) : undefined
    switch (`${cls}.${name ?? ''}`) {
      case 'Duration.': {
        const n = (k: string) => (named.has(k) ? this.num(named.get(k) as Val, line) : 0)
        return duracion(n('microseconds') + n('milliseconds') * 1e3 + n('seconds') * 1e6 + n('minutes') * 6e7 + n('hours') * 3.6e9 + n('days') * 8.64e10)
      }
      case 'Uri.parse': case 'Uri.tryParse': {
        const txt = this.str(args[0] as Val)
        const d = parsearUri(txt)
        if (!d) { if (name === 'tryParse') return null; throw new DartThrow(exc('FormatException', `Invalid URI\n${txt}`), line) }
        return { t: 'nat', clase: 'Uri', d: d as unknown as Record<string, unknown> }
      }
      case 'Uri.https': case 'Uri.http': {
        let path = this.str(args[1] ?? '')
        if (path && !path.startsWith('/')) path = '/' + path
        let query: string | null = null
        const q = args[2] ?? null
        if (q !== null && typeof q === 'object' && q.t === 'map') {
          const partes: string[] = []
          for (const { k, v } of q.m.values()) {
            const vals = typeof v === 'string' ? [v] : v !== null && typeof v === 'object' && v.t === 'list' ? v.items : null
            if (!vals || vals.some((x) => typeof x !== 'string')) this.rtErr(`TypeError: los valores de queryParameters deben ser String (o List<String>), pero '${this.str(k)}' es ${tipoRT(v)}. Pista: usa '$valor' o valor.toString().`, line)
            for (const x of vals) partes.push(`${codificarConsulta(this.str(k))}=${codificarConsulta(x as string)}`)
          }
          query = partes.join('&')
        }
        const [host, port] = this.str(args[0] as Val).split(':')
        return { t: 'nat', clase: 'Uri', d: { scheme: name as string, host: host ?? '', port: port ? Number(port) : undefined, path, query } }
      }
      case 'Future.value': { const F = this.nuevoFuture(arg ?? (args[0] === undefined ? 'dynamic' : tipoRT(args[0] as Val))); this.completar(F, args[0] ?? null); return F }
      case 'Future.error': { const F = this.nuevoFuture(arg); this.fallar(F, new DartThrow(args[0] ?? null, line)); return F }
      case 'Future.delayed': case 'Future.': {
        const F = this.nuevoFuture(arg)
        const d = name === 'delayed' ? (args[0] as Val) : null
        const fn = name === 'delayed' ? args[1] : args[0]
        const ms = esNat(d, 'Duration') ? (d.d.us as number) / 1000 : 0
        this.programar(ms, () => {
          if (fn === undefined || fn === null) { this.completar(F, null); return }
          try { this.completar(F, this.call1(fn, [], line)) } catch (ex) { this.fallar(F, this.comoError(ex)) }
        })
        return F
      }
      case 'Future.wait': {
        const fs = this.iterItems(args[0] as Val, line)
        const F = this.nuevoFuture('List<dynamic>')
        const res: Val[] = new Array(fs.length).fill(null)
        let faltan = fs.length
        if (!faltan) { this.completar(F, this.lista([])); return F }
        fs.forEach((x, i) => {
          if (!esFuture(x)) { res[i] = x; if (--faltan === 0) this.completar(F, this.lista(res)); return }
          this.escuchar(x, () => {
            if (x.estado === 'error') { this.fallar(F, x.error); return }
            res[i] = x.valor
            if (--faltan === 0) this.completar(F, this.lista(res))
          })
        })
        return F
      }
      case 'Response.': {
        const hs = named.get('headers') ?? null
        const headers: Record<string, string> = {}
        if (hs !== null && typeof hs === 'object' && hs.t === 'map') for (const { k, v } of hs.m.values()) headers[this.str(k).toLowerCase()] = this.str(v)
        return { t: 'nat', clase: 'Response', d: { body: this.str(args[0] as Val), statusCode: this.num(args[1] as Val, line), headers, reasonPhrase: named.has('reasonPhrase') ? this.str(named.get('reasonPhrase') as Val) : undefined } }
      }
      case 'ClientException.': return clientException(this.str(args[0] as Val), args[1] ?? null)
      case 'TimeoutException.': return { t: 'exc', tipo: 'TimeoutException', msg: args[0] ?? null, id: idSeq++, extra: { duration: args[1] ?? null } }
    }
    return undefined
  }
}

/* =====================================================================
   Utilidades de módulo para la asincronía y las librerías
   ===================================================================== */
export function esFuture(v: Val | undefined): v is VFuture { return v !== null && v !== undefined && typeof v === 'object' && v.t === 'future' }
function esNat(v: Val | undefined, clase: VNat['clase']): v is VNat { return v !== null && v !== undefined && typeof v === 'object' && v.t === 'nat' && v.clase === clase }
function exc(tipo: string, msg: Val): VExc { return { t: 'exc', tipo, msg, id: idSeq++ } }
function clientException(msg: string, uri: Val): VExc { return { t: 'exc', tipo: 'ClientException', msg, id: idSeq++, extra: { uri } } }
function duracion(us: number): VNat { return { t: 'nat', clase: 'Duration', d: { us: Math.trunc(us) } } }
export function duracionTexto(us: number): string {
  const neg = us < 0
  let x = Math.abs(us)
  const h = Math.floor(x / 3.6e9); x -= h * 3.6e9
  const m = Math.floor(x / 6e7); x -= m * 6e7
  const s = Math.floor(x / 1e6); x -= s * 1e6
  return `${neg ? '-' : ''}${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(x).padStart(6, '0')}`
}

/** Nombres que exporta cada librería (para resolver nombres sin prefijo). */
const LIB_NOMBRES: Record<string, string[]> = {
  'package:http/http.dart': ['get', 'head', 'post', 'put', 'patch', 'delete', 'read', 'Response', 'ClientException'],
  'dart:convert': ['jsonEncode', 'jsonDecode', 'json'],
  'dart:async': ['unawaited', 'TimeoutException'],
}

export interface DatosUri { scheme: string; host: string; port?: number; path: string; query: string | null }
function parsearUri(txt: string): DatosUri | null {
  if (/\s/.test(txt)) return null
  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/([^/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$/.exec(txt)
  if (m) {
    const [host, port] = (m[2] ?? '').split(':')
    if (port !== undefined && !/^\d*$/.test(port)) return null
    return { scheme: (m[1] ?? '').toLowerCase(), host: (host ?? '').toLowerCase(), port: port ? Number(port) : undefined, path: m[3] ?? '', query: m[4] ? m[4].slice(1) : null }
  }
  const r = /^([^?#]*)(\?[^#]*)?(#.*)?$/.exec(txt)
  if (!r) return null
  return { scheme: '', host: '', path: r[1] ?? '', query: r[2] ? r[2].slice(1) : null }
}
function uriTexto(v: VNat): string {
  const u = v.d as unknown as DatosUri
  const base = u.scheme ? `${u.scheme}://${u.host}${u.port ? ':' + u.port : ''}` : ''
  return `${base}${u.path}${u.query !== null && u.query !== undefined && u.query !== '' ? '?' + u.query : ''}`
}
function codificarConsulta(s: string): string { return encodeURIComponent(s).replace(/%20/g, '+') }
function parsearConsulta(q: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (!q) return out
  for (const par of q.split('&')) {
    if (!par) continue
    const i = par.indexOf('=')
    const dec = (x: string) => { try { return decodeURIComponent(x.replace(/\+/g, ' ')) } catch { return x } }
    const k = dec(i < 0 ? par : par.slice(0, i))
    if (!(k in out)) out[k] = dec(i < 0 ? '' : par.slice(i + 1))
  }
  return out
}
function mapaTexto(o: Record<string, string>): VMap {
  const m = new Map<string, { k: Val; v: Val }>()
  for (const [k, v] of Object.entries(o)) m.set(claveDe(k), { k, v })
  return { t: 'map', m, kt: 'String', vt: 'String' }
}

/** Texto de un tipo del AST: Map<String, dynamic>, Album?... */
export function fmtTN(tn: TypeNode): string {
  return tn.name + (tn.args.length ? '<' + tn.args.map(fmtTN).join(', ') + '>' : '') + (tn.nullable ? '?' : '')
}

/** ¿El nodo contiene un await (sin entrar en funciones anidadas)? */
const memoAwait = new WeakMap<object, boolean>()
function contieneAwait(n: unknown): boolean {
  if (n === null || typeof n !== 'object') return false
  const o = n as Record<string, unknown>
  const memo = memoAwait.get(o)
  if (memo !== undefined) return memo
  let r = false
  if (o.k === 'await') r = true
  else if (o.k === 'lambda' || (o.k === 'fun' && 'decl' in o) || o.k === 'valor') r = false
  else if (Array.isArray(n)) r = n.some(contieneAwait)
  else for (const key in o) { if (key === 'line' || key === 'type' || key === 'typeArg' || key === 'typeArgs') continue; if (contieneAwait(o[key])) { r = true; break } }
  memoAwait.set(o, r)
  return r
}

/* ---------- JSON con distinción int/double, como dart:convert ---------- */
function parsearJson(src: string): { valor: Val } | { error: string } {
  let i = 0
  const fallo = (msg: string, pos = i): never => {
    throw new ErrorJson(`${msg} (at character ${pos + 1})\n${src.length > 80 ? src.slice(0, 80) + '...' : src}\n${' '.repeat(Math.min(pos, 80))}^`)
  }
  const ws = () => { while (i < src.length && ' \t\n\r'.includes(src[i] as string)) i++ }
  const valor = (): Val => {
    ws()
    if (i >= src.length) fallo('Unexpected end of input')
    const c = src[i] as string
    if (c === '{') {
      i++
      const m = new Map<string, { k: Val; v: Val }>()
      ws()
      if (src[i] === '}') { i++; return { t: 'map', m, kt: 'String', vt: 'dynamic' } }
      for (;;) {
        ws()
        if (src[i] !== '"') fallo('Unexpected character')
        const k = cadena()
        ws()
        if (src[i] !== ':') fallo('Unexpected character')
        i++
        const v = valor()
        m.set(claveDe(k), { k, v })
        ws()
        if (src[i] === ',') { i++; continue }
        if (src[i] === '}') { i++; break }
        fallo(i >= src.length ? 'Unexpected end of input' : 'Unexpected character')
      }
      return { t: 'map', m, kt: 'String', vt: 'dynamic' }
    }
    if (c === '[') {
      i++
      const items: Val[] = []
      ws()
      if (src[i] === ']') { i++; return { t: 'list', items, elem: 'dynamic', estricta: true } }
      for (;;) {
        items.push(valor())
        ws()
        if (src[i] === ',') { i++; continue }
        if (src[i] === ']') { i++; break }
        fallo(i >= src.length ? 'Unexpected end of input' : 'Unexpected character')
      }
      return { t: 'list', items, elem: 'dynamic', estricta: true }
    }
    if (c === '"') return cadena()
    if (src.startsWith('true', i)) { i += 4; return true }
    if (src.startsWith('false', i)) { i += 5; return false }
    if (src.startsWith('null', i)) { i += 4; return null }
    const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(src.slice(i))
    if (m && m[0] !== '-') {
      i += m[0].length
      const esDouble = !!(m[2] || m[3])
      return esDouble ? dbl(Number(m[0])) : int(Number(m[0]))
    }
    return fallo('Unexpected character')
  }
  const cadena = (): string => {
    i++
    let out = ''
    for (;;) {
      if (i >= src.length) fallo('Unterminated string')
      const c = src[i] as string
      if (c === '"') { i++; return out }
      if (c === '\\') {
        const n = src[i + 1]
        const esc: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' }
        if (n === 'u') { out += String.fromCharCode(parseInt(src.slice(i + 2, i + 6), 16)); i += 6; continue }
        if (n === undefined || !(n in esc)) fallo('Unrecognized string escape', i + 1)
        out += esc[n as string]
        i += 2
        continue
      }
      if (c.charCodeAt(0) < 0x20) fallo('Control character in string')
      out += c
      i++
    }
  }
  try {
    const v = valor()
    ws()
    if (i < src.length) fallo('Unexpected character')
    return { valor: v }
  } catch (e) {
    if (e instanceof ErrorJson) return { error: e.message }
    throw e
  }
}
class ErrorJson extends Error {}
