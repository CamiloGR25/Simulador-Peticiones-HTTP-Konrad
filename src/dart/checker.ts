/* Analizador estático: tipos, null safety, final/const, parámetros, clases.
   Produce errores de compilación y advertencias con número de línea.
   Principio: ante la duda, el tipo es dynamic (no se reporta nada) para evitar falsos positivos. */
import type { Arg, ClassDecl, CollElem, CtorDecl, EnumDecl, Expr, FunDecl, Params, Pattern, Program, Stmt, TypeNode } from './ast.ts'
import {
  BOOL, DOUBLE, DYN, FUNCIONES_MATH, FUNCTION, INT, NULL, NUM, OBJECT_Q, STRING, TIPOS_INTEGRADOS, VOID,
  LIBRERIAS, TIPOS_LIBRERIA, URI_ASYNC, URI_CONVERT, URI_HTTP,
  asignable, elem, esSubclase, propia, firmaEstatica, firmaMiembro, fmt, isDyn, isNum, iterable, lista, lub, nonNull, nullable, t,
  type Firma, type Jerarquia, type T,
} from './tipos.ts'

export interface Diagnostico { tipo: 'compilacion' | 'advertencia'; mensaje: string; linea: number }

interface VarInfo {
  type: T
  final: boolean
  isConst: boolean
  late: boolean
  assigned: boolean
  local: boolean
  used: boolean
  line: number
  name: string
  param: boolean
}

class Scope {
  vars = new Map<string, VarInfo>()
  promo = new Map<string, T>()
  parent?: Scope
  constructor(parent?: Scope) { this.parent = parent }
  find(n: string): VarInfo | undefined { return this.vars.get(n) ?? this.parent?.find(n) }
  promoted(n: string): T | undefined {
    if (this.vars.has(n)) return this.promo.get(n)
    return this.promo.get(n) ?? this.parent?.promoted(n)
  }
}

interface ClassInfo {
  decl: ClassDecl
  fields: Map<string, { type: T; final: boolean; isStatic: boolean; late: boolean; hasInit: boolean; isConst: boolean; line: number }>
  methods: Map<string, FunDecl>
  getters: Map<string, FunDecl>
  setters: Map<string, FunDecl>
  ctors: Map<string, CtorDecl>
}

interface Ctx {
  cls?: ClassInfo
  isStatic: boolean
  ret?: T
  inInit: boolean
  inFactory: boolean
  fnName: string
  loops: number
  isAsync: boolean
}

const OBJ_MEMBERS = new Set(['toString', 'hashCode', 'runtimeType', '=='])

export class Checker implements Jerarquia {
  diags: Diagnostico[] = []
  private prog: Program
  private classes = new Map<string, ClassInfo>()
  private enums = new Map<string, EnumDecl>()
  private funcs = new Map<string, FunDecl>()
  private globals = new Scope()
  private math = false
  /** uri → prefijo ('' si se importó sin prefijo). */
  private importadas = new Map<string, string>()

  constructor(prog: Program) { this.prog = prog }

  supertipos(n: string): string[] {
    const c = this.classes.get(n)
    if (c) return [c.decl.sup?.name ?? 'Object', ...c.decl.mixins.map((x) => x.name), ...c.decl.ifaces.map((x) => x.name)].filter((x) => x !== n)
    if (this.enums.has(n)) return ['Enum']
    return []
  }

  private err(mensaje: string, linea: number) {
    if (this.diags.some((d) => d.linea === linea && d.mensaje === mensaje)) return
    if (this.diags.filter((d) => d.tipo === 'compilacion').length >= 8) return
    this.diags.push({ tipo: 'compilacion', mensaje, linea })
  }
  private warn(mensaje: string, linea: number) {
    if (this.diags.some((d) => d.linea === linea && d.mensaje === mensaje)) return
    this.diags.push({ tipo: 'advertencia', mensaje, linea })
  }

  /* ---------------- tipos desde el AST ---------------- */
  private typeOf(tn: TypeNode | undefined): T {
    if (!tn) return DYN
    const n = tn.name
    const libT = propia(TIPOS_LIBRERIA, n)
    if (libT && !this.classes.has(n)) {
      if (['Stream', 'Completer', 'FutureOr', 'Client'].includes(n)) { this.err(`El tipo '${n}' no está disponible en este simulador (solo Future, async/await y las funciones de alto nivel de http).`, tn.line); return DYN }
      const pref = this.importadas.get(libT)
      if (pref === undefined) { this.err(`El tipo '${n}' no está definido. Agrega al inicio: ${this.importSugerido(libT)}`, tn.line); return DYN }
      if (pref && tn.prefix !== pref) { this.err(`'${n}' viene de una librería importada con el prefijo '${pref}': escribe ${pref}.${n}.`, tn.line); return DYN }
      return t(n, tn.args.map((a) => this.typeOf(a)), tn.nullable)
    }
    if (tn.prefix) { this.err(`La librería '${tn.prefix}' no tiene el tipo '${n}'.`, tn.line); return DYN }
    if (!TIPOS_INTEGRADOS.has(n) && !this.classes.has(n) && !this.enums.has(n)) {
      this.err(`El tipo '${n}' no está definido. Revisa mayúsculas y minúsculas (los tipos en Dart empiezan con mayúscula, excepto int, double, num y bool).`, tn.line)
      return DYN
    }
    if (['List', 'Set', 'Iterable'].includes(n) && tn.args.length > 1) this.err(`${n} recibe un solo argumento de tipo.`, tn.line)
    if (n === 'Map' && tn.args.length === 1) this.err('Map necesita dos argumentos de tipo: Map<Clave, Valor>.', tn.line)
    if (n === 'dynamic') return DYN
    const args = tn.args.map((a) => this.typeOf(a))
    if (n === 'Null') return NULL
    return t(n, args, tn.nullable)
  }

  private importSugerido(uri: string): string {
    if (uri === URI_HTTP) return "import 'package:http/http.dart' as http;"
    return `import '${uri}';`
  }
  /** Busca una función o valor de librería (http.get, jsonDecode...). */
  private libMiembro(name: string, prefix: string | undefined): Firma | undefined {
    if (prefix) {
      const uri = this.prog.prefijos[prefix]
      return uri ? propia(LIBRERIAS[uri] ?? {}, name) : undefined
    }
    for (const [uri, pref] of this.importadas) if (pref === '') { const f = propia(LIBRERIAS[uri] ?? {}, name); if (f) return f }
    return undefined
  }
  /** Si el nombre pertenece a una librería no importada, devuelve el import que falta. */
  private faltaImport(name: string): string | undefined {
    for (const [uri, tabla] of Object.entries(LIBRERIAS)) if (propia(tabla, name) && !this.importadas.has(uri)) return this.importSugerido(uri)
    if (name === 'http' && !this.importadas.has(URI_HTTP)) return this.importSugerido(URI_HTTP)
    return undefined
  }

  /* ---------------- programa ---------------- */
  check(): Diagnostico[] {
    this.math = this.prog.imports.includes('dart:math')
    const conPrefijo = new Map(Object.entries(this.prog.prefijos).map(([p, u]) => [u, p]))
    for (const imp of this.prog.imports) {
      if ([URI_HTTP, URI_CONVERT, URI_ASYNC].includes(imp)) { this.importadas.set(imp, conPrefijo.get(imp) ?? ''); continue }
      if (imp === 'dart:io' || imp === 'dart:html') { this.warn(`'${imp}' no está disponible en este simulador. Para peticiones HTTP usa el paquete http: import 'package:http/http.dart' as http;`, 1); continue }
      if (imp.startsWith('package:flutter/') || imp.startsWith('package:material_ui/')) { this.warn(`'${imp}' (widgets de Flutter) no se ejecuta en este evaluador: aquí solo corre la lógica en Dart. Los widgets se muestran en las simulaciones del teléfono.`, 1); continue }
      if (!['dart:math', 'dart:core'].includes(imp)) this.warn(`El import '${imp}' no está disponible en este evaluador y se ignora.`, 1)
    }
    for (const e of this.prog.enums) {
      if (this.enums.has(e.name) || this.classes.has(e.name)) this.err(`El nombre '${e.name}' ya está declarado.`, e.line)
      this.enums.set(e.name, e)
    }
    for (const c of this.prog.classes) {
      if (this.classes.has(c.name) || this.enums.has(c.name)) this.err(`La clase '${c.name}' ya está declarada.`, c.line)
      this.classes.set(c.name, { decl: c, fields: new Map(), methods: new Map(), getters: new Map(), setters: new Map(), ctors: new Map() })
    }
    for (const f of this.prog.funcs) {
      if (this.funcs.has(f.name)) this.err(`La función '${f.name}' ya está declarada.`, f.line)
      this.funcs.set(f.name, f)
    }
    // miembros de clases (tipos)
    for (const ci of this.classes.values()) this.registrarMiembros(ci)
    // globales
    for (const g of this.prog.globals) this.checkVarDecl(g, this.globals, this.ctxBase('global'), false)
    if (!this.funcs.has('main') && !this.prog.funcs.some((f) => f.name.startsWith('__prueba'))) {
      this.err("Falta la función main(). Todo programa de Dart empieza en 'void main() { ... }'.", 1)
    }
    for (const ci of this.classes.values()) this.checkClass(ci)
    for (const f of this.prog.funcs) this.checkFunction(f, this.globals, this.ctxBase(f.name))
    return this.diags
  }

  private ctxBase(fnName: string): Ctx {
    return { isStatic: true, inInit: false, inFactory: false, fnName, loops: 0, isAsync: false }
  }

  private registrarMiembros(ci: ClassInfo) {
    const c = ci.decl
    for (const f of c.fields) {
      if (ci.fields.has(f.name)) this.err(`El campo '${f.name}' ya está declarado en ${c.name}.`, f.line)
      let type: T = f.type ? this.typeOf(f.type) : DYN
      if (!f.type && f.init) type = this.inferLiteralRapido(f.init)
      ci.fields.set(f.name, { type, final: f.mod === 'final' || f.mod === 'const', isStatic: f.isStatic, late: f.late, hasInit: !!f.init, isConst: f.mod === 'const', line: f.line })
      if (f.mod === 'const' && !f.isStatic) this.err(`Solo los campos static pueden ser const. Usa 'static const ${f.name}' o 'final ${f.name}'.`, f.line)
    }
    for (const m of c.methods) {
      const mapa = m.isGetter ? ci.getters : m.isSetter ? ci.setters : ci.methods
      if (mapa.has(m.name) || (!m.isSetter && ci.fields.has(m.name) && !m.isGetter)) this.err(`El miembro '${m.name}' ya está declarado en ${c.name}.`, m.line)
      mapa.set(m.name, m)
      if (m.isAbstract && !c.isAbstract && !c.isMixin) this.err(`'${c.name}.${m.name}' no tiene cuerpo. Solo las clases abstract pueden tener métodos sin implementación.`, m.line)
    }
    for (const k of c.ctors) {
      const key = k.name ?? ''
      if (ci.ctors.has(key)) this.err(`El constructor '${c.name}${k.name ? '.' + k.name : ''}' ya está declarado.`, k.line)
      ci.ctors.set(key, k)
      if (c.isMixin && !k.isFactory) this.err('Un mixin no puede declarar constructores.', k.line)
    }
  }
  /** Tipo aproximado de un inicializador sin necesidad de contexto completo (para campos var). */
  private inferLiteralRapido(e: Expr): T {
    switch (e.k) {
      case 'num': return e.isInt ? INT : DOUBLE
      case 'str': return STRING
      case 'bool': return BOOL
      case 'null': return NULL
      case 'list': return e.typeArg ? lista(this.typeOf(e.typeArg)) : lista(DYN)
      default: return DYN
    }
  }

  /* ---------------- clases ---------------- */
  private buscarMiembro(clase: string, nombre: string, visit = new Set<string>()): { kind: 'field' | 'getter' | 'setter' | 'method'; type: T; final: boolean; isStatic: boolean; decl?: FunDecl; owner: string; abstract: boolean } | undefined {
    if (visit.has(clase)) return undefined
    visit.add(clase)
    const ci = this.classes.get(clase)
    if (!ci) return undefined
    const f = ci.fields.get(nombre)
    if (f) return { kind: 'field', type: f.type, final: f.final, isStatic: f.isStatic, owner: clase, abstract: false }
    const gt = ci.getters.get(nombre)
    if (gt) return { kind: 'getter', type: this.typeOf(gt.ret), final: !ci.setters.has(nombre), isStatic: gt.isStatic, decl: gt, owner: clase, abstract: gt.isAbstract }
    const mt = ci.methods.get(nombre)
    if (mt) return { kind: 'method', type: this.typeOf(mt.ret), final: true, isStatic: mt.isStatic, decl: mt, owner: clase, abstract: mt.isAbstract }
    const st = ci.setters.get(nombre)
    if (st) return { kind: 'setter', type: this.typeOf(st.params.pos[0]?.type), final: false, isStatic: st.isStatic, decl: st, owner: clase, abstract: st.isAbstract }
    for (const mx of [...ci.decl.mixins].reverse()) { const r = this.buscarMiembro(mx.name, nombre, visit); if (r) return r }
    if (ci.decl.sup) { const r = this.buscarMiembro(ci.decl.sup.name, nombre, visit); if (r) return r }
    for (const on of ci.decl.onTypes) { const r = this.buscarMiembro(on.name, nombre, visit); if (r) return r }
    if (ci.decl.isAbstract || ci.decl.isMixin) for (const it of ci.decl.ifaces) { const r = this.buscarMiembro(it.name, nombre, visit); if (r) return { ...r, abstract: true } }
    return undefined
  }
  private setterDe(clase: string, nombre: string): boolean {
    const ci = this.classes.get(clase)
    if (!ci) return false
    if (ci.setters.has(nombre)) return true
    const f = ci.fields.get(nombre)
    if (f) return !f.final
    return [...ci.decl.mixins.map((x) => x.name), ci.decl.sup?.name].some((s) => !!s && this.setterDe(s, nombre))
  }
  /** Miembros concretos disponibles (propios + heredados). */
  private miembrosConcretos(clase: string, acc = new Map<string, string>(), visit = new Set<string>()): Map<string, string> {
    if (visit.has(clase)) return acc
    visit.add(clase)
    const ci = this.classes.get(clase)
    if (!ci) return acc
    if (ci.decl.sup) this.miembrosConcretos(ci.decl.sup.name, acc, visit)
    for (const mx of ci.decl.mixins) this.miembrosConcretos(mx.name, acc, visit)
    for (const [n] of ci.fields) acc.set(n, clase)
    for (const m of [...ci.methods.values(), ...ci.getters.values(), ...ci.setters.values()]) {
      if (!m.isAbstract) acc.set(m.name, clase)
      else if (!acc.has(m.name)) acc.set(m.name, '')
    }
    return acc
  }
  private miembrosRequeridos(clase: string, out = new Map<string, string>(), visit = new Set<string>()): Map<string, string> {
    if (visit.has(clase)) return out
    visit.add(clase)
    const ci = this.classes.get(clase)
    if (!ci) return out
    for (const m of [...ci.methods.values(), ...ci.getters.values(), ...ci.setters.values()]) if (!m.isStatic) out.set(m.name, clase)
    for (const [n, f] of ci.fields) if (!f.isStatic) out.set(n, clase)
    for (const s of [ci.decl.sup?.name, ...ci.decl.ifaces.map((x) => x.name), ...ci.decl.mixins.map((x) => x.name)]) if (s) this.miembrosRequeridos(s, out, visit)
    return out
  }

  private checkClass(ci: ClassInfo) {
    const c = ci.decl
    if (c.sup) {
      const s = c.sup.name
      if (TIPOS_INTEGRADOS.has(s) && !['Object', 'Exception', 'Error'].includes(s)) this.err(`No se puede extender el tipo integrado '${s}'.`, c.sup.line)
      else if (this.enums.has(s)) this.err('No se puede extender un enum.', c.sup.line)
      else if (!this.classes.has(s) && !TIPOS_INTEGRADOS.has(s)) this.err(`La clase '${s}' no está definida.`, c.sup.line)
      else if (this.classes.get(s)?.decl.isMixin && !this.classes.get(s)?.decl.modifiers.includes('class')) this.err(`'${s}' es un mixin: úsalo con 'with', no con 'extends'.`, c.sup.line)
      if (s === c.name) this.err('Una clase no puede extenderse a sí misma.', c.sup.line)
      // ciclos
      const vistos = new Set<string>([c.name])
      let x: string | undefined = s
      while (x && this.classes.has(x)) { if (vistos.has(x)) { this.err('Herencia circular.', c.line); break } vistos.add(x); x = this.classes.get(x)?.decl.sup?.name }
    }
    for (const mx of c.mixins) {
      const mi = this.classes.get(mx.name)
      if (!mi) { this.err(`El mixin '${mx.name}' no está definido.`, mx.line); continue }
      if (!mi.decl.isMixin) this.err(`'${mx.name}' es una clase, no un mixin. Declárala con 'mixin ${mx.name}' para usarla con 'with'.`, mx.line)
      for (const on of mi.decl.onTypes) {
        const sup = c.sup?.name ?? 'Object'
        if (!esSubclase(sup, on.name, this)) this.err(`El mixin '${mx.name}' solo puede aplicarse a subclases de '${on.name}' (declarado con 'on').`, mx.line)
      }
    }
    for (const it of c.ifaces) {
      if (!this.classes.has(it.name) && !TIPOS_INTEGRADOS.has(it.name)) this.err(`La interfaz '${it.name}' no está definida.`, it.line)
      if (it.name === c.sup?.name) this.err(`'${it.name}' no puede aparecer a la vez en extends e implements.`, it.line)
    }
    // clase concreta: implementa todo lo abstracto y lo de las interfaces
    if (!c.isAbstract && !c.isMixin) {
      const concretos = this.miembrosConcretos(c.name)
      for (const [n, owner] of concretos) if (owner === '') {
        const de = this.buscarMiembro(c.name, n)?.owner ?? '?'
        this.err(`Falta la implementación concreta de '${de}.${n}' en la clase '${c.name}'. Implementa el método o declara la clase como abstract.`, c.line)
      }
      for (const it of c.ifaces) {
        const req = this.miembrosRequeridos(it.name)
        for (const [n, de] of req) if (!concretos.get(n)) this.err(`La clase '${c.name}' implementa '${it.name}' pero no define '${de}.${n}'. Con implements debes escribir todos sus miembros.`, it.line)
      }
    }
    // campos: inicialización
    const genCtors = c.ctors.filter((k) => !k.isFactory)
    for (const f of c.fields) {
      if (f.isStatic) {
        if (!f.init && f.type && !f.type.nullable && !f.late) this.err(`El campo static no anulable '${f.name}' debe tener un valor inicial.`, f.line)
        continue
      }
      const info = ci.fields.get(f.name)
      if (!info) continue
      const necesita = !f.init && !f.late && (f.mod === 'final' || (f.type ? !f.type.nullable && f.type.name !== 'dynamic' : false))
      if (!necesita) continue
      if (!genCtors.length) {
        this.err(f.mod === 'final'
          ? `El campo final '${f.name}' debe inicializarse: en su declaración o con un constructor (p. ej. ${c.name}(this.${f.name})).`
          : `El campo no anulable '${f.name}' debe inicializarse. Agrega un valor inicial, un constructor que lo asigne (this.${f.name}) o márcalo como late.`, f.line)
        continue
      }
      for (const k of genCtors) {
        if (k.redirect) continue
        const ok = [...k.params.pos, ...k.params.opt, ...k.params.named].some((p) => p.init === 'this' && p.name === f.name) || k.inits.some((i) => i.field === f.name)
        if (!ok) this.err(`El constructor '${c.name}${k.name ? '.' + k.name : ''}' no inicializa el campo '${f.name}'. Usa this.${f.name} en los parámetros o la lista de inicializadores (asignarlo dentro de { } no cuenta${f.mod === 'final' ? ' para un campo final' : ''}).`, k.line)
      }
    }
    // inicializadores de campos
    for (const f of c.fields) {
      if (!f.init) continue
      const ctx: Ctx = { cls: ci, isStatic: f.isStatic, inInit: !f.late && !f.isStatic, inFactory: false, fnName: c.name, loops: 0, isAsync: false }
      const info = ci.fields.get(f.name)
      const tt = this.inferExpr(f.init, this.globals, ctx, info?.type)
      if (info) {
        if (f.type) this.checkAsignable(tt, info.type, f.init, `el campo '${f.name}'`)
        else if (isDyn(info.type)) info.type = f.mod === 'final' || f.mod === 'const' || tt.n !== 'Null' ? tt : DYN
      }
      if (f.mod === 'const') this.checkConst(f.init, this.globals, f.name)
    }
    // constructores
    if (c.isAbstract && !c.isMixin) { /* se valida al instanciar */ }
    for (const k of c.ctors) this.checkCtor(ci, k)
    if (!genCtors.length && c.sup && !c.isMixin) this.checkSuperDefault(ci, c.line, undefined)
    // métodos
    for (const m of c.methods) {
      const ctx: Ctx = { cls: ci, isStatic: m.isStatic, inInit: false, inFactory: false, fnName: m.name, loops: 0, isAsync: m.isAsync }
      this.checkFunction(m, this.globals, ctx)
      // override coherente
      const sup = c.sup?.name
      if (sup && !m.isStatic) {
        const base = this.buscarMiembro(sup, m.name)
        if (base?.decl && base.kind === 'method' && !m.isGetter && !m.isSetter) {
          const nb = base.decl.params.pos.length, nm = m.params.pos.length
          if (nb !== nm) this.err(`'${c.name}.${m.name}' sobrescribe '${base.owner}.${m.name}' pero cambia el número de parámetros (${nb} → ${nm}).`, m.line)
          const rb = this.typeOf(base.decl.ret), rm = this.typeOf(m.ret)
          if (m.ret && base.decl.ret && !asignable(rm, rb, this)) this.err(`El tipo de retorno de '${c.name}.${m.name}' (${fmt(rm)}) no es compatible con el de '${base.owner}.${m.name}' (${fmt(rb)}).`, m.line)
        }
      }
    }
    if (ci.methods.has('operator==') && !ci.getters.has('hashCode')) this.warn(`La clase '${c.name}' sobrescribe == pero no hashCode. Si dos objetos son iguales, deben tener el mismo hashCode.`, ci.methods.get('operator==')?.line ?? c.line)
  }

  private paramsDeCtor(ci: ClassInfo, k: CtorDecl, scope: Scope) {
    const todos = [...k.params.pos, ...k.params.opt, ...k.params.named]
    for (const p of todos) {
      let type: T = DYN
      if (p.init === 'this') {
        const f = this.buscarMiembro(ci.decl.name, p.name)
        if (!f || f.kind !== 'field' || f.owner !== ci.decl.name) this.err(`'this.${p.name}' no corresponde a ningún campo de ${ci.decl.name}. Declara primero el campo '${p.name}'.`, p.line)
        else if (f.isStatic) this.err(`'${p.name}' es static y no puede inicializarse con this.`, p.line)
        type = p.type ? this.typeOf(p.type) : f?.type ?? DYN
      } else if (p.init === 'super') {
        type = p.type ? this.typeOf(p.type) : DYN
      } else type = this.typeOf(p.type)
      this.checkParamDefault(p, type, k.params)
      scope.vars.set(p.name, { type, final: false, isConst: false, late: false, assigned: true, local: true, used: true, line: p.line, name: p.name, param: true })
    }
  }

  private checkCtor(ci: ClassInfo, k: CtorDecl) {
    const c = ci.decl
    const scope = new Scope(this.globals)
    this.paramsDeCtor(ci, k, scope)
    if (k.isConst) {
      for (const [n, f] of ci.fields) if (!f.isStatic && !f.final) this.err(`Un constructor const exige que todos los campos sean final, y '${n}' no lo es.`, k.line)
      if (k.body && !k.isFactory) this.err('Un constructor const no puede tener cuerpo { }.', k.line)
    }
    const ctxInit: Ctx = { cls: ci, isStatic: false, inInit: true, inFactory: false, fnName: c.name, loops: 0, isAsync: false }
    for (const it of k.inits) {
      const f = ci.fields.get(it.field)
      if (!f) this.err(`'${it.field}' no es un campo de ${c.name}.`, it.line)
      const tt = this.inferExpr(it.e, scope, ctxInit, f?.type)
      if (f) this.checkAsignable(tt, f.type, it.e, `el campo '${it.field}'`)
    }
    for (const a of k.asserts) { this.expectBool(this.inferExpr(a.cond, scope, ctxInit), a.cond, 'assert'); if (a.msg) this.inferExpr(a.msg, scope, ctxInit) }
    if (k.redirect) {
      const tgt = ci.ctors.get(k.redirect.name ?? '')
      if (!tgt) this.err(`No existe el constructor ${c.name}${k.redirect.name ? '.' + k.redirect.name : ''} al que se redirige.`, k.redirect.line)
      else this.checkArgs(tgt.params, k.redirect.args, scope, ctxInit, k.redirect.line, `${c.name}${tgt.name ? '.' + tgt.name : ''}`, ci)
    }
    if (!k.isFactory) {
      if (k.superCall) {
        const sup = c.sup?.name
        if (!sup) { if (k.superCall.args.length) this.err(`${c.name} no extiende ninguna clase; super(...) no admite argumentos.`, k.superCall.line) }
        else {
          const si = this.classes.get(sup)
          if (si) {
            const tgt = si.ctors.get(k.superCall.name ?? '')
            if (!tgt && (k.superCall.name || si.ctors.size)) this.err(`La superclase ${sup} no tiene el constructor ${sup}${k.superCall.name ? '.' + k.superCall.name : ''}.`, k.superCall.line)
            else if (tgt) this.checkArgs(tgt.params, k.superCall.args, scope, ctxInit, k.superCall.line, `${sup}${tgt.name ? '.' + tgt.name : ''}`, si, this.superParams(k))
          }
        }
      } else if (!k.redirect) this.checkSuperDefault(ci, k.line, k)
    }
    if (k.body) {
      const ctx: Ctx = { cls: ci, isStatic: k.isFactory, inInit: false, inFactory: k.isFactory, fnName: c.name, loops: 0, isAsync: false, ret: k.isFactory ? t(c.name) : VOID }
      const bscope = new Scope(scope)
      if (k.isArrow) {
        const tt = this.inferExpr(k.body as Expr, bscope, ctx, ctx.ret)
        if (k.isFactory) this.checkAsignable(tt, t(c.name), k.body as Expr, 'el valor devuelto por el factory')
      } else {
        this.checkStmt(k.body as Stmt, bscope, ctx)
        if (k.isFactory && !this.siempreRetorna(k.body as Stmt)) this.err(`El constructor factory debe devolver un ${c.name} con return.`, k.line)
      }
    } else if (k.isFactory) this.err('Un constructor factory necesita un cuerpo que devuelva una instancia.', k.line)
  }
  private superParams(k: CtorDecl): { pos: number; named: string[] } {
    return { pos: [...k.params.pos, ...k.params.opt].filter((p) => p.init === 'super').length, named: k.params.named.filter((p) => p.init === 'super').map((p) => p.name) }
  }
  private checkSuperDefault(ci: ClassInfo, line: number, k?: CtorDecl) {
    const sup = ci.decl.sup?.name
    if (!sup) return
    const si = this.classes.get(sup)
    if (!si || !si.ctors.size) return
    const def = si.ctors.get('')
    const sp = k ? this.superParams(k) : { pos: 0, named: [] }
    if (def && !def.isFactory) {
      const req = def.params.pos.length
      const reqNamed = def.params.named.filter((p) => p.required).map((p) => p.name)
      if (req - sp.pos > 0 || reqNamed.some((n) => !sp.named.includes(n))) {
        this.err(`La superclase '${sup}' no tiene un constructor sin argumentos. ${k ? 'Llama a super(...) en la lista de inicializadores o usa parámetros super.x.' : `Declara un constructor en ${ci.decl.name} que llame a super(...).`}`, line)
      }
      return
    }
    this.err(`La superclase '${sup}' no tiene un constructor sin nombre. ${k ? 'Llama explícitamente a super.nombre(...) en la lista de inicializadores.' : `Declara un constructor en ${ci.decl.name} que llame a super.nombre(...).`}`, line)
  }

  /* ---------------- funciones ---------------- */
  private checkParamDefault(p: { name: string; required: boolean; def?: Expr; line: number }, type: T, params: Params) {
    const esNombrado = params.named.some((x) => x.name === p.name)
    const esOpt = params.opt.some((x) => x.name === p.name)
    if ((esNombrado || esOpt) && !p.required && !p.def && !type.q && !isDyn(type) && type.n !== 'Null') {
      this.err(esNombrado
        ? `El parámetro nombrado '${p.name}' es de tipo ${fmt(type)} (no anulable) y no tiene valor por defecto. Márcalo como required, dale un valor por defecto o hazlo anulable (${fmt(type)}?).`
        : `El parámetro opcional '${p.name}' es de tipo ${fmt(type)} (no anulable) y no tiene valor por defecto. Dale un valor por defecto o hazlo anulable (${fmt(type)}?).`, p.line)
    }
    if (p.def) {
      const dt = this.inferExpr(p.def, this.globals, this.ctxBase('default'))
      this.checkAsignable(dt, type, p.def, `el parámetro '${p.name}'`)
      if (!this.esConstante(p.def, this.globals)) this.err(`El valor por defecto de '${p.name}' debe ser una constante (literal o const).`, p.line)
    }
  }

  private checkFunction(f: FunDecl, parent: Scope, ctx: Ctx) {
    const scope = new Scope(parent)
    let ret = f.isSetter ? VOID : f.ret ? this.typeOf(f.ret) : (f.name === 'main' ? VOID : DYN)
    if (f.isAsync) {
      if (ret.n === 'Future') ret = elem(ret)
      else if (ret.n !== 'void' && !isDyn(ret)) { this.err(`La función '${f.name}' es async, así que debe devolver Future<${fmt(ret)}> (no ${fmt(ret)}). Una función async siempre devuelve un Future.`, f.line); ret = DYN }
    }
    for (const p of [...f.params.pos, ...f.params.opt, ...f.params.named]) {
      const type = this.typeOf(p.type)
      this.checkParamDefault(p, type, f.params)
      if (scope.vars.has(p.name)) this.err(`El parámetro '${p.name}' está repetido.`, p.line)
      scope.vars.set(p.name, { type, final: false, isConst: false, late: false, assigned: true, local: true, used: true, line: p.line, name: p.name, param: true })
    }
    if (f.name === 'main' && !ctx.cls && (f.params.pos.length > 1 || f.params.named.length)) this.err('main() no admite esos parámetros; usa main() o main(List<String> args).', f.line)
    if (f.isAbstract || !f.body) return
    const c2: Ctx = { ...ctx, ret, fnName: f.name, isAsync: f.isAsync }
    if (f.isArrow) {
      let tt = this.inferExpr(f.body as Expr, scope, c2, ret)
      if (f.isAsync && tt.n === 'Future' && ret.n !== 'Future') tt = elem(tt)
      if (ret.n !== 'void' && !isDyn(ret)) this.checkAsignable(tt, ret, f.body as Expr, `el tipo de retorno de '${f.name}'`)
    } else {
      this.checkStmt(f.body as Stmt, scope, c2)
      if (ret.n !== 'void' && !isDyn(ret) && !ret.q && !this.siempreRetorna(f.body as Stmt)) {
        this.err(`La función '${f.name}' declara que devuelve ${fmt(ret)}, pero puede terminar sin un return. Asegúrate de devolver un valor en todos los caminos.`, f.line)
      }
    }
    this.avisarNoUsadas(scope)
  }
  private avisarNoUsadas(scope: Scope) {
    for (const v of scope.vars.values()) if (!v.used && !v.param && v.local && !v.name.startsWith('_')) this.warn(`La variable local '${v.name}' se declara pero nunca se usa.`, v.line)
  }

  private siempreRetorna(s: Stmt): boolean {
    switch (s.k) {
      case 'return': return true
      case 'expr': return s.e.k === 'throw'
      case 'rethrow': return true
      case 'block': return s.body.some((x) => this.siempreRetorna(x))
      case 'if': return !!s.else && this.siempreRetorna(s.then) && this.siempreRetorna(s.else)
      case 'while': return s.cond.k === 'bool' && s.cond.v === true
      case 'do': return this.siempreRetorna(s.body)
      case 'for': return !s.cond
      case 'switch': return s.cases.some((c) => c.isDefault || c.pats.some((p) => p.k === 'wild')) && s.cases.every((c) => c.body.length === 0 || c.body.some((x) => this.siempreRetorna(x)))
      case 'try': return (this.siempreRetorna(s.body) && s.catches.every((c) => this.siempreRetorna(c.body))) || (!!s.fin && this.siempreRetorna(s.fin))
      default: return false
    }
  }

  /* ---------------- sentencias ---------------- */
  private checkVarDecl(s: Extract<Stmt, { k: 'vardecl' }>, scope: Scope, ctx: Ctx, local: boolean) {
    const declT = s.type ? this.typeOf(s.type) : undefined
    if (s.mod === 'const' && s.late) this.err('Una variable no puede ser late y const a la vez.', s.line)
    for (const d of s.decls) {
      if (scope.vars.has(d.name)) this.err(`La variable '${d.name}' ya está declarada en este bloque.`, d.line)
      let type: T = declT ?? DYN
      if (d.init) {
        const tt = this.inferExpr(d.init, scope, ctx, declT)
        if (tt.n === 'void') this.err(`Esta expresión es de tipo void (no devuelve nada), así que su valor no se puede asignar a '${d.name}'.`, d.line)
        if (declT) this.checkAsignable(tt, declT, d.init, `'${d.name}'`)
        else type = tt.n === 'Null' ? DYN : tt
        if (s.mod === 'const') this.checkConst(d.init, scope, d.name)
      } else {
        if (s.mod === 'const') this.err(`La constante '${d.name}' debe inicializarse en su declaración.`, d.line)
        else if (s.mod === 'final' && !s.late && !local) this.err(`La variable final '${d.name}' debe inicializarse.`, d.line)
        else if (!local && declT && !declT.q && !isDyn(declT) && !s.late) this.err(`La variable global no anulable '${d.name}' debe inicializarse (o márcala como late).`, d.line)
        if (!declT && s.mod !== 'final') type = DYN
      }
      d.inferido = fmt(declT ?? type)
      scope.vars.set(d.name, {
        type: declT ?? type, final: s.mod === 'final' || s.mod === 'const', isConst: s.mod === 'const', late: s.late,
        assigned: !!d.init || (declT?.q ?? false) || isDyn(declT ?? type) && !declT && s.mod !== 'final', local, used: !local, line: d.line, name: d.name, param: false,
      })
      if (!d.init && !s.late && local && declT && !declT.q && !isDyn(declT)) {
        const v = scope.vars.get(d.name)
        if (v) v.assigned = false
      }
      if (!d.init && local && s.mod === 'final' && !s.late) {
        const v = scope.vars.get(d.name)
        if (v) v.assigned = false
      }
      // promoción por inicialización: String? s = 'a';  → s se trata como String
      if (local && d.init && declT?.q && !s.late) {
        const it = this.inferSilencioso(d.init, scope, ctx)
        if (!it.q && !isDyn(it) && it.n !== 'Null' && it.n !== 'void') scope.promo.set(d.name, nonNull(declT))
      }
    }
  }

  private checkBlock(body: Stmt[], scope: Scope, ctx: Ctx) {
    for (const st of body) {
      this.checkStmt(st, scope, ctx)
      // if (x == null) return;  → x se promueve después
      if (st.k === 'if' && !st.else && this.siempreRetorna(st.then)) {
        for (const [n, ty] of this.promociones(st.cond, scope, false)) scope.promo.set(n, ty)
      }
    }
  }

  private checkStmt(s: Stmt, scope: Scope, ctx: Ctx): void {
    switch (s.k) {
      case 'block': { const sc = new Scope(scope); this.checkBlock(s.body, sc, ctx); this.avisarNoUsadas(sc); return }
      case 'vardecl': this.checkVarDecl(s, scope, ctx, true); return
      case 'expr': {
        const e = s.e
        const tt = this.inferExpr(e, scope, ctx)
        if (ctx.isAsync && tt.n === 'Future' && e.k === 'call' && !(e.callee.k === 'id' && e.callee.name === 'unawaited')) this.warn('Este Future no se espera: el código siguiente continúa sin esperar a que termine. Si necesitas el resultado (o que termine antes de seguir), escribe await delante.', s.line)
        if (['id', 'num', 'str', 'bool', 'bin', 'member'].includes(e.k) && e.k !== 'member') this.warn('Esta instrucción no tiene ningún efecto (¿olvidaste asignar el valor o llamar a una función?).', s.line)
        if (e.k === 'member') {
          const r = this.tipoMiembroInfo(e, scope, ctx)
          if (r === 'method') this.warn(`'${e.name}' es un método: para ejecutarlo agrega paréntesis: ${e.name}().`, s.line)
        }
        return
      }
      case 'if': {
        if (s.casePats) {
          const st = this.inferExpr(s.cond, scope, ctx)
          const thenScope = new Scope(scope)
          for (const p of s.casePats) this.checkPattern(p, st, thenScope, ctx)
          if (s.caseGuard) this.expectBool(this.inferExpr(s.caseGuard, thenScope, ctx), s.caseGuard, 'when')
          this.checkStmt(s.then, thenScope, ctx)
          if (s.else) this.checkStmt(s.else, new Scope(scope), ctx)
          return
        }
        this.expectBool(this.inferExpr(s.cond, scope, ctx), s.cond, 'if')
        const thenScope = new Scope(scope)
        for (const [n, ty] of this.promociones(s.cond, scope, true)) thenScope.promo.set(n, ty)
        this.checkStmt(s.then, thenScope, ctx)
        if (s.else) {
          const elseScope = new Scope(scope)
          for (const [n, ty] of this.promociones(s.cond, scope, false)) elseScope.promo.set(n, ty)
          this.checkStmt(s.else, elseScope, ctx)
        }
        return
      }
      case 'while': case 'do': {
        if (s.k === 'while') this.expectBool(this.inferExpr(s.cond, scope, ctx), s.cond, 'while')
        const sc = new Scope(scope)
        if (s.k === 'while') for (const [n, ty] of this.promociones(s.cond, scope, true)) sc.promo.set(n, ty)
        this.checkStmt(s.body, sc, { ...ctx, loops: ctx.loops + 1 })
        if (s.k === 'do') this.expectBool(this.inferExpr(s.cond, scope, ctx), s.cond, 'do-while')
        return
      }
      case 'for': {
        const sc = new Scope(scope)
        if (s.init) this.checkStmt(s.init, sc, ctx)
        if (s.cond) this.expectBool(this.inferExpr(s.cond, sc, ctx), s.cond, 'for')
        for (const u of s.update) this.inferExpr(u, sc, ctx)
        this.checkStmt(s.body, new Scope(sc), { ...ctx, loops: ctx.loops + 1 })
        for (const v of sc.vars.values()) v.used = true
        return
      }
      case 'forin': {
        const it = this.inferExpr(s.iter, scope, ctx)
        let et: T = DYN
        if (it.n === 'Map') this.err("Un Map no se puede recorrer directamente con for-in. Usa mapa.keys, mapa.values o mapa.entries.", s.line)
        else if (it.q) this.err('No se puede recorrer un valor que puede ser null. Comprueba antes que no sea null.', s.line)
        else if (['List', 'Set', 'Iterable'].includes(it.n)) et = elem(it)
        else if (it.n === 'String') this.err('Un String no se puede recorrer con for-in. Usa texto.split(\'\') o un for con índice.', s.line)
        else if (!isDyn(it)) this.err(`El tipo ${fmt(it)} no se puede recorrer con for-in.`, s.line)
        const sc = new Scope(scope)
        const vt = s.type ? this.typeOf(s.type) : et
        if (s.type) this.checkAsignable(et, vt, s.iter, `la variable '${s.name}'`)
        sc.vars.set(s.name, { type: vt, final: s.mod === 'final', isConst: false, late: false, assigned: true, local: true, used: true, line: s.line, name: s.name, param: false })
        this.checkStmt(s.body, sc, { ...ctx, loops: ctx.loops + 1 })
        return
      }
      case 'labeled': this.checkStmt(s.body, scope, ctx); return
      case 'break': case 'continue':
        if (ctx.loops === 0 && !(s.k === 'break' && (ctx as Ctx & { enSwitch?: boolean }).enSwitch)) this.err(`'${s.k}' solo puede usarse dentro de un bucle${s.k === 'break' ? ' o un switch' : ''}.`, s.line)
        return
      case 'return': {
        if (ctx.inFactory && !s.e) this.err('Un constructor factory debe devolver un valor.', s.line)
        if (!ctx.ret) { if (s.e) this.inferExpr(s.e, scope, ctx); return }
        if (s.e) {
          let tt = this.inferExpr(s.e, scope, ctx, ctx.ret)
          if (ctx.isAsync && tt.n === 'Future' && ctx.ret.n !== 'Future') tt = elem(tt)
          if (ctx.ret.n === 'void' && tt.n !== 'void' && tt.n !== 'Null' && !isDyn(tt)) this.err(`La función '${ctx.fnName}' es void y no puede devolver un valor.`, s.line)
          else if (ctx.ret.n !== 'void') this.checkAsignable(tt, ctx.ret, s.e, `el tipo de retorno de '${ctx.fnName}'`)
        } else if (ctx.ret.n !== 'void' && !isDyn(ctx.ret) && !ctx.ret.q) this.err(`La función '${ctx.fnName}' debe devolver un valor de tipo ${fmt(ctx.ret)}.`, s.line)
        return
      }
      case 'rethrow': return
      case 'switch': {
        const st = this.inferExpr(s.subject, scope, ctx)
        const c2 = { ...ctx, enSwitch: true } as Ctx
        for (const c of s.cases) {
          const sc = new Scope(scope)
          for (const p of c.pats) this.checkPattern(p, st, sc, ctx)
          if (c.guard) this.expectBool(this.inferExpr(c.guard, sc, ctx), c.guard, 'when')
          this.checkBlock(c.body, sc, c2)
        }
        if (!s.cases.some((c) => c.isDefault || (!c.guard && c.pats.some((p) => this.irrefutable(p, st))))) this.checkExhaustivo(st, s.cases.map((c) => ({ pats: c.pats, guard: c.guard })), s.line, false)
        return
      }
      case 'try': {
        this.checkStmt(s.body, scope, ctx)
        for (const c of s.catches) {
          const sc = new Scope(scope)
          const et = c.type ? this.typeOf(c.type) : DYN
          if (c.ex) sc.vars.set(c.ex, { type: et, final: true, isConst: false, late: false, assigned: true, local: true, used: true, line: c.line, name: c.ex, param: true })
          if (c.st) sc.vars.set(c.st, { type: t('StackTrace'), final: true, isConst: false, late: false, assigned: true, local: true, used: true, line: c.line, name: c.st, param: true })
          this.checkStmt(c.body, sc, ctx)
        }
        if (s.fin) this.checkStmt(s.fin, scope, ctx)
        // on Exception antes de on FormatException
        for (let i = 0; i < s.catches.length; i++) for (let j = i + 1; j < s.catches.length; j++) {
          const a = s.catches[i]?.type?.name, b = s.catches[j]?.type?.name
          if ((s.catches[i] && !s.catches[i]?.type) || (a && b && esSubclase(b, a, this))) { this.warn(`La cláusula catch de la línea ${s.catches[j]?.line} nunca se alcanzará: una cláusula anterior ya captura ese tipo. Pon las más específicas primero.`, s.catches[j]?.line ?? s.line); break }
        }
        return
      }
      case 'assert': this.expectBool(this.inferExpr(s.cond, scope, ctx), s.cond, 'assert'); if (s.msg) this.inferExpr(s.msg, scope, ctx); return
      case 'fun': {
        const ft = this.funcType(s.decl)
        scope.vars.set(s.decl.name, { type: ft, final: true, isConst: false, late: false, assigned: true, local: true, used: true, line: s.line, name: s.decl.name, param: true })
        this.checkFunction(s.decl, scope, { ...ctx, cls: ctx.cls, loops: 0 })
        return
      }
    }
  }

  private funcType(f: FunDecl): T {
    return { ...FUNCTION, ret: f.ret ? this.typeOf(f.ret) : DYN }
  }

  private checkPattern(p: Pattern, subj: T, scope: Scope, ctx: Ctx, nombres = new Set<string>()) {
    const ligar = (name: string, type: T, line: number) => {
      if (nombres.has(name)) this.err(`La variable de patrón '${name}' está repetida en el mismo patrón.`, line)
      nombres.add(name)
      scope.vars.set(name, { type, final: false, isConst: false, late: false, assigned: true, local: true, used: true, line, name, param: true })
    }
    if (p.k === 'var') { ligar(p.bind, subj, p.line); return }
    if (p.k === 'nullcheck') { this.checkPattern(p.pat, nonNull(subj), scope, ctx, nombres); return }
    if (p.k === 'map') {
      if (!isDyn(subj) && subj.n !== 'Map' && subj.n !== 'Object') this.err(`Un patrón de mapa nunca coincidirá con un valor de tipo ${fmt(subj)}.`, p.line)
      const V = subj.n === 'Map' ? elem(subj, 1) : DYN
      for (const en of p.entries) {
        if (!this.esConstante(en.key, scope)) this.err('Las claves de un patrón de mapa deben ser constantes (por ejemplo, un texto entre comillas).', en.key.line)
        this.inferExpr(en.key, scope, ctx)
        this.checkPattern(en.pat, V, scope, ctx, nombres)
      }
      return
    }
    if (p.k === 'list') {
      if (!isDyn(subj) && !['List', 'Iterable', 'Object'].includes(subj.n)) this.err(`Un patrón de lista nunca coincidirá con un valor de tipo ${fmt(subj)}.`, p.line)
      const E = subj.n === 'List' ? elem(subj) : DYN
      for (const x of p.elems) this.checkPattern(x, E, scope, ctx, nombres)
      return
    }
    if (p.k === 'const') {
      const pt = this.inferExpr(p.e, scope, ctx)
      if (!isDyn(subj) && !isDyn(pt) && !asignable(pt, nullable(subj), this) && !asignable(subj, pt, this) && !(isNum(pt) && isNum(subj))) this.err(`El caso de tipo ${fmt(pt)} nunca coincidirá con un valor de tipo ${fmt(subj)}.`, this.lineaDe(p.e))
    }
    if (p.k === 'type') {
      const tt = this.typeOf(p.type)
      if (p.bind) ligar(p.bind, tt, p.type.line)
    }
  }

  private checkExhaustivo(st: T, cases: { pats: Pattern[]; guard?: Expr }[], line: number, esExpr: boolean) {
    const pats = cases.filter((c) => !c.guard).flatMap((c) => c.pats)
    const en = this.enums.get(st.n)
    if (en) {
      const cubiertos = new Set(pats.filter((p) => p.k === 'const').map((p) => (p.k === 'const' && p.e.k === 'member' ? p.e.name : '')))
      const faltan = en.values.filter((v) => !cubiertos.has(v))
      if (st.q && !pats.some((p) => p.k === 'const' && p.e.k === 'null')) faltan.push('null')
      if (faltan.length) this.err(`El switch no es exhaustivo para el enum ${en.name}: falta${faltan.length > 1 ? 'n' : ''} ${faltan.map((f) => (f === 'null' ? 'null' : `${en.name}.${f}`)).join(', ')}. Agrega esos casos${esExpr ? ' o un caso _' : ' o un default'}.`, line)
      return
    }
    if (st.n === 'bool') {
      const vals = new Set(pats.filter((p) => p.k === 'const' && p.e.k === 'bool').map((p) => (p.k === 'const' && p.e.k === 'bool' ? p.e.v : null)))
      if (!(vals.has(true) && vals.has(false))) this.err(`El switch sobre bool no es exhaustivo: cubre true y false${esExpr ? ' o agrega _' : ''}.`, line)
      return
    }
    const ci = this.classes.get(st.n)
    if (ci && ci.decl.modifiers.includes('sealed')) {
      const subs = [...this.classes.values()].filter((x) => x.decl.sup?.name === st.n || x.decl.ifaces.some((i) => i.name === st.n)).map((x) => x.decl.name)
      const cub = new Set(pats.filter((p) => p.k === 'type').map((p) => (p.k === 'type' ? p.type.name : '')))
      const faltan = subs.filter((s) => !cub.has(s) && !cub.has(st.n))
      if (faltan.length) this.err(`El switch no es exhaustivo para la clase sellada ${st.n}: falta cubrir ${faltan.join(', ')}.`, line)
      return
    }
    const conPatrones = pats.some((p) => p.k === 'map' || p.k === 'list')
    if (esExpr && (!isDyn(st) || conPatrones)) this.err(`La expresión switch no es exhaustiva${conPatrones ? ': un patrón de mapa o de lista no cubre todos los valores posibles' : ''}. Agrega un caso comodín _ => ... al final (por ejemplo, _ => throw const FormatException('...')).`, line)
  }

  private lineaDe(e: Expr): number { return e.line }
  private irrefutable(p: Pattern, st: T): boolean {
    if (p.k === 'wild' || p.k === 'var') return true
    if (p.k === 'type') { const tt = this.typeOf(p.type); return isDyn(tt) || (tt.n === 'Object' && tt.q) || (!isDyn(st) && asignable(st, tt, this)) }
    return false
  }

  /* ---------------- promoción de tipos ---------------- */
  private promociones(cond: Expr, scope: Scope, verdadero: boolean): [string, T][] {
    const out: [string, T][] = []
    const local = (e: Expr) => (e.k === 'id' ? scope.find(e.name) : undefined)
    if (cond.k === 'bin' && (cond.op === '!=' || cond.op === '==')) {
      const [a, b] = cond.r.k === 'null' ? [cond.l, cond.r] : [cond.r, cond.l]
      if (b.k === 'null' && a.k === 'id') {
        const v = local(a)
        const promueve = (cond.op === '!=') === verdadero
        if (v && promueve) out.push([a.name, nonNull(scope.promoted(a.name) ?? v.type)])
      }
    }
    if (cond.k === 'is' && cond.e.k === 'id' && !cond.neg === verdadero) {
      const v = local(cond.e)
      if (v) out.push([cond.e.name, this.typeOf(cond.type)])
    }
    if (cond.k === 'logic' && cond.op === '&&' && verdadero) out.push(...this.promociones(cond.l, scope, true), ...this.promociones(cond.r, scope, true))
    if (cond.k === 'logic' && cond.op === '||' && !verdadero) out.push(...this.promociones(cond.l, scope, false), ...this.promociones(cond.r, scope, false))
    if (cond.k === 'unary' && cond.op === '!') out.push(...this.promociones(cond.e, scope, !verdadero))
    return out
  }

  /* ---------------- utilidades de chequeo ---------------- */
  private expectBool(tt: T, e: Expr, donde: string) {
    if (isDyn(tt) || (tt.n === 'bool' && !tt.q)) return
    if (tt.n === 'bool' && tt.q) { this.err(`La condición de ${donde} es de tipo bool? (puede ser null). Usa == true o ?? false.`, e.line); return }
    this.err(`La condición de ${donde} debe ser de tipo bool, pero es ${fmt(tt)}. Dart no convierte otros valores a verdadero/falso: compara explícitamente (p. ej. x > 0, texto.isNotEmpty, valor != null).`, e.line)
  }

  private esLiteralEntero(e: Expr): boolean {
    return (e.k === 'num' && e.isInt) || (e.k === 'unary' && e.op === '-' && this.esLiteralEntero(e.e))
  }

  private checkAsignable(de: T, a: T, e: Expr, destino: string) {
    if (asignable(de, a, this)) return
    if (a.n === 'double' && !a.q && this.esLiteralEntero(e)) return
    if (a.n === 'double' && a.q && this.esLiteralEntero(e)) return
    let msg = `Un valor de tipo ${fmt(de)} no se puede asignar a ${destino}, que es de tipo ${fmt(a)}.`
    if (de.q && asignable(nonNull(de), a, this)) msg += ` El valor puede ser null: usa ?? para dar un valor por defecto, comprueba antes que no sea null o usa ! si estás seguro.`
    else if (de.n === 'double' && a.n === 'int') msg += ' Pista: / siempre devuelve double; usa ~/ para división entera o .toInt()/.round().'
    else if (de.n === 'int' && a.n === 'double') msg += ' Pista: usa .toDouble() para convertir un int en double.'
    else if (de.n === 'String' && isNum(a)) msg += ` Pista: para convertir texto a número usa ${a.n === 'double' ? 'double' : 'int'}.parse(texto).`
    else if (isNum(de) && a.n === 'String') msg += ' Pista: usa .toString() o interpolación \'$valor\'.'
    else if (de.n === 'Iterable' && a.n === 'List') msg += ' Pista: map() y where() devuelven un Iterable; agrega .toList() al final.'
    else if (de.n === 'Future' && asignable(elem(de), a, this)) msg += ' ¿Olvidaste await? Un Future es un valor que llegará después: escribe await delante de la llamada (y marca la función como async).'
    else if (de.n === 'String' && a.n === 'Uri') msg += " Pista: las funciones de http reciben un Uri, no un String: usa Uri.parse('https://...')."
    this.err(msg, e.line)
  }

  private esConstante(e: Expr, scope: Scope, ctxConst = false): boolean {
    switch (e.k) {
      case 'num': case 'bool': case 'null': return true
      case 'str': return e.parts.every((p) => typeof p === 'string' || this.esConstante(p, scope))
      case 'list': case 'mapset': return e.isConst || (ctxConst && e.elems.every((x) => this.elemConstante(x, scope)))
      case 'id': {
        const v = scope.find(e.name)
        if (v) return v.isConst
        return this.enums.has(e.name)
      }
      case 'member': return e.obj.k === 'id' && (this.enums.has(e.obj.name) || this.classes.get(e.obj.name)?.fields.get(e.name)?.isConst === true || ['double', 'int'].includes(e.obj.name))
      case 'bin': case 'logic': return this.esConstante(e.l, scope) && this.esConstante(e.r, scope)
      case 'unary': return this.esConstante(e.e, scope)
      case 'cond': return this.esConstante(e.c, scope) && this.esConstante(e.a, scope) && this.esConstante(e.b, scope)
      case 'call': return !!e.isConst || (ctxConst && e.args.every((a) => this.esConstante(a.e, scope, true)))
      default: return false
    }
  }
  private elemConstante(x: CollElem, scope: Scope): boolean {
    if (x.k === 'expr') return this.esConstante(x.e, scope, true)
    if (x.k === 'entry') return this.esConstante(x.key, scope, true) && this.esConstante(x.val, scope, true)
    return false
  }
  private checkConst(e: Expr, scope: Scope, nombre: string) {
    if (!this.esConstante(e, scope, true)) this.err(`'${nombre}' es const, así que su valor debe conocerse al compilar (literales u otras constantes). Si el valor se calcula al ejecutar, usa final.`, e.line)
  }

  /* ---------------- llamadas ---------------- */
  private checkArgs(params: Params, args: Arg[], scope: Scope, ctx: Ctx, line: number, nombre: string, ci?: ClassInfo, superP?: { pos: number; named: string[] }) {
    const pos = args.filter((a) => !a.name)
    const named = args.filter((a) => a.name)
    const maxPos = params.pos.length + params.opt.length - (superP?.pos ?? 0)
    const minPos = Math.max(0, params.pos.length - (superP?.pos ?? 0))
    const tipoParam = (p: { type?: TypeNode; init: 'this' | 'super' | null; name: string }): T => {
      if (p.type) return this.typeOf(p.type)
      if (p.init === 'this' && ci) return ci.fields.get(p.name)?.type ?? DYN
      return DYN
    }
    if (pos.length > maxPos) this.err(`Demasiados argumentos posicionales para ${nombre}: se esperaban ${maxPos === minPos ? maxPos : `entre ${minPos} y ${maxPos}`} pero se pasaron ${pos.length}.${params.named.length ? ` ¿Querías usar argumentos nombrados (${params.named.map((p) => p.name + ':').join(', ')})?` : ''}`, line)
    else if (pos.length < minPos) this.err(`Faltan argumentos para ${nombre}: se esperaban ${minPos} posicional${minPos > 1 ? 'es' : ''} pero se pasaron ${pos.length}.`, line)
    const todosPos = [...params.pos, ...params.opt].slice(superP?.pos ?? 0)
    pos.forEach((a, i) => {
      const p = todosPos[i]
      const pt = p ? tipoParam(p) : DYN
      const at = this.inferExpr(a.e, scope, ctx, pt)
      if (at.n === 'void') this.err('Esta expresión es de tipo void y no puede pasarse como argumento.', a.e.line)
      if (p) this.checkAsignable(at, pt, a.e, `el parámetro '${p.name}'`)
    })
    for (const a of named) {
      const p = params.named.find((x) => x.name === a.name)
      if (!p) {
        const pp = [...params.pos, ...params.opt].find((x) => x.name === a.name)
        this.err(pp ? `'${a.name}' es un parámetro posicional de ${nombre}: pásalo sin nombre, en su posición.` : `${nombre} no tiene un parámetro nombrado '${a.name}'.`, a.e.line)
        this.inferExpr(a.e, scope, ctx)
        continue
      }
      const pt = tipoParam(p)
      this.checkAsignable(this.inferExpr(a.e, scope, ctx, pt), pt, a.e, `el parámetro '${p.name}'`)
    }
    for (const p of params.named) if (p.required && !named.some((a) => a.name === p.name) && !superP?.named.includes(p.name)) this.err(`Falta el argumento nombrado requerido '${p.name}' al llamar a ${nombre}. Agrega ${p.name}: valor.`, line)
    if (named.length && new Set(named.map((a) => a.name)).size !== named.length) this.err('Un argumento nombrado está repetido.', line)
  }

  private checkFirma(f: Firma, args: Arg[], scope: Scope, ctx: Ctx, line: number, nombre: string, recv?: T, expected?: T): T {
    const pos = args.filter((a) => !a.name)
    const max = f.params?.length ?? 0
    const min = f.min ?? max
    if (pos.length > max || pos.length < min) this.err(`${nombre} espera ${min === max ? min : `entre ${min} y ${max}`} argumento${max === 1 ? '' : 's'} pero recibió ${pos.length}.`, line)
    let lambdaRet: T | undefined
    let primerArg: T | undefined
    pos.forEach((a, i) => {
      const pt = f.params?.[i] ?? DYN
      if (a.e.k === 'lambda' && f.fnParams) {
        let fp = f.fnParams
        if (f.retPrimerArg && primerArg) fp = [primerArg, ...fp.slice(1)]
        lambdaRet = this.inferLambda(a.e, scope, ctx, fp)
        return
      }
      const at = this.inferExpr(a.e, scope, ctx, pt)
      if (i === 0) primerArg = f.retPrimerArg && expected?.n === 'double' && this.esLiteralEntero(a.e) ? DOUBLE : at
      if (pt.n === 'Function') { if (!isDyn(at) && at.n !== 'Function') this.err(`${nombre} espera una función como argumento, pero recibió ${fmt(at)}.`, a.e.line); else if (at.ret) lambdaRet = at.ret }
      else this.checkAsignable(at, pt, a.e, `el argumento ${i + 1} de ${nombre}`)
    })
    for (const a of args.filter((x) => x.name)) {
      const nt = f.named ? propia(f.named, a.name as string) : undefined
      if (!nt) this.err(`${nombre} no tiene un parámetro nombrado '${a.name}'.`, a.e.line)
      if (a.e.k === 'lambda') this.inferLambda(a.e, scope, ctx, [])
      else this.inferExpr(a.e, scope, ctx, nt)
    }
    if (f.retPrimerArg && primerArg) return primerArg
    if (f.usaRetLambda === 'future' && lambdaRet) return lambdaRet.n === 'Future' ? lambdaRet : t('Future', [lambdaRet])
    if (f.usaRetLambda && lambdaRet && lambdaRet.n !== 'void') {
      if (f.usaRetLambda === 'iter') return iterable(lambdaRet)
      if (f.usaRetLambda === 'list') return lista(lambdaRet)
      return lambdaRet
    }
    if (nombre.endsWith('.map') && recv?.n === 'Map') return t('Map', [DYN, DYN])
    return f.type
  }

  private inferLambda(e: Extract<Expr, { k: 'lambda' }>, scope: Scope, ctx: Ctx, fp: T[]): T {
    const r = this.inferLambdaCuerpo(e, scope, ctx, fp)
    if (!e.isAsync) return r
    return r.n === 'Future' ? r : t('Future', [r.n === 'void' ? VOID : r])
  }
  private inferLambdaCuerpo(e: Extract<Expr, { k: 'lambda' }>, scope: Scope, ctx: Ctx, fp: T[]): T {
    const sc = new Scope(scope)
    const ps = [...e.params.pos, ...e.params.opt, ...e.params.named]
    ps.forEach((p, i) => sc.vars.set(p.name, { type: p.type ? this.typeOf(p.type) : (fp[i] ?? DYN), final: false, isConst: false, late: false, assigned: true, local: true, used: true, line: p.line, name: p.name, param: true }))
    if (e.isArrow) return this.inferExpr(e.body as Expr, sc, { ...ctx, ret: undefined, loops: 0, isAsync: !!e.isAsync })
    const c2: Ctx = { ...ctx, ret: undefined, loops: 0, fnName: 'función anónima', isAsync: !!e.isAsync }
    this.checkStmt(e.body as Stmt, sc, c2)
    const rets: T[] = []
    const visitar = (s: Stmt) => {
      if (s.k === 'return' && s.e) rets.push(this.inferExpr(s.e, sc, c2))
      if (s.k === 'block') s.body.forEach(visitar)
      if (s.k === 'if') { visitar(s.then); if (s.else) visitar(s.else) }
    }
    visitar(e.body as Stmt)
    return rets.length ? rets.reduce((a, b) => lub(a, b, this)) : VOID
  }

  /* ---------------- expresiones ---------------- */
  private tipoMiembroInfo(e: Extract<Expr, { k: 'member' }>, scope: Scope, ctx: Ctx): string | undefined {
    const ot = this.inferSilencioso(e.obj, scope, ctx)
    if (this.classes.has(ot.n)) return this.buscarMiembro(ot.n, e.name)?.kind
    const f = firmaMiembro(ot, e.name)
    return f?.kind === 'method' ? 'method' : undefined
  }
  private inferSilencioso(e: Expr, scope: Scope, ctx: Ctx): T {
    const n = this.diags.length
    const r = this.inferExpr(e, scope, ctx)
    this.diags.length = n
    return r
  }

  private lookupId(name: string, scope: Scope, ctx: Ctx, line: number, marcarUso = true): T {
    const v = scope.find(name)
    if (v) {
      if (marcarUso) v.used = true
      if (!v.assigned && v.local && !v.late && marcarUso) {
        this.err(v.final ? `La variable final '${name}' se usa antes de asignarle un valor.` : `La variable local no anulable '${name}' debe asignarse antes de usarse. Dale un valor al declararla o asígnalo antes de esta línea.`, line)
        v.assigned = true
      }
      return scope.promoted(name) ?? v.type
    }
    if (ctx.cls) {
      const m = this.buscarMiembro(ctx.cls.decl.name, name)
      if (m) {
        if (!m.isStatic && ctx.isStatic) {
          this.err(ctx.inFactory ? `Un constructor factory no puede acceder al miembro de instancia '${name}' (no existe this todavía).` : `No se puede acceder al miembro de instancia '${name}' desde un método static.`, line)
          return DYN
        }
        if (!m.isStatic && ctx.inInit) { this.err(`No se puede acceder al miembro de instancia '${name}' en un inicializador: el objeto aún no existe. Usa un parámetro, márcalo late o calcúlalo en el constructor.`, line); return DYN }
        if (m.kind === 'method') return { ...FUNCTION, ret: m.type }
        return m.type
      }
    }
    if (this.funcs.has(name)) return { ...FUNCTION, ret: this.typeOf(this.funcs.get(name)?.ret) }
    if (name === 'print') return { ...FUNCTION, ret: VOID }
    if (this.math && propia(FUNCIONES_MATH, name)) {
      const f = propia(FUNCIONES_MATH, name)
      return f?.kind === 'get' ? f.type : { ...FUNCTION, ret: f?.type ?? DYN }
    }
    if (propia(FUNCIONES_MATH, name) && !this.math) { this.err(`'${name}' no está definido. Para usarlo agrega al inicio: import 'dart:math';`, line); return DYN }
    if (this.classes.has(name) || this.enums.has(name) || TIPOS_INTEGRADOS.has(name)) return t('Type')
    const lib = this.libMiembro(name, undefined)
    if (lib) return lib.kind === 'get' ? lib.type : { ...FUNCTION, ret: lib.type }
    const falta = this.faltaImport(name)
    if (falta) { this.err(`'${name}' no está definido. Para usarlo agrega al inicio: ${falta}`, line); return DYN }
    const pref = Object.entries(this.prog.prefijos).find(([, u]) => propia(LIBRERIAS[u] ?? {}, name))
    if (pref) { this.err(`'${name}' se importó con el prefijo '${pref[0]}': escribe ${pref[0]}.${name}.`, line); return DYN }
    const sugerencia = this.sugerir(name, scope, ctx)
    const consejo = /^[A-Z]/.test(name) ? ` Si es una clase, declárala con 'class ${name} { ... }'.` : ' Declara la variable antes de usarla.'
    this.err(`El nombre '${name}' no está definido.${sugerencia ? ` ¿Quisiste decir '${sugerencia}'?` : consejo}`, line)
    return DYN
  }
  private sugerir(name: string, scope: Scope, ctx: Ctx): string | undefined {
    const cands: string[] = []
    let s: Scope | undefined = scope
    while (s) { cands.push(...s.vars.keys()); s = s.parent }
    cands.push(...this.funcs.keys(), ...this.classes.keys(), 'print')
    if (ctx.cls) { cands.push(...ctx.cls.fields.keys(), ...ctx.cls.methods.keys(), ...ctx.cls.getters.keys()) }
    const low = name.toLowerCase()
    return cands.find((c) => c.toLowerCase() === low) ?? cands.find((c) => distancia(c, name) === 1)
  }

  private marcarAsignada(e: Expr, scope: Scope, vt: T) {
    if (e.k !== 'id') return
    const v = scope.find(e.name)
    if (!v) return
    v.assigned = true
    if (v.local && v.type.q && !vt.q && vt.n !== 'Null' && !isDyn(vt)) scope.promo.set(e.name, nonNull(v.type))
    else if (v.local && (vt.q || vt.n === 'Null')) scope.promo.delete(e.name)
  }

  /** Verifica una asignación a id/member/index y devuelve el tipo del destino. */
  private checkAsignacion(e: Extract<Expr, { k: 'assign' }>, scope: Scope, ctx: Ctx): T {
    const tg = e.target
    let tt: T = DYN
    if (tg.k === 'id') {
      const v = scope.find(tg.name)
      if (v) {
        if (v.isConst) this.err(`'${tg.name}' es una constante (const) y no se le puede asignar otro valor.`, e.line)
        else if (v.final && (v.assigned || e.op !== '=') && !v.late) this.err(`'${tg.name}' es final: solo se puede asignar una vez.`, e.line)
        if (e.op !== '=') v.used = true
        tt = v.type
      } else if (ctx.cls) {
        const m = this.buscarMiembro(ctx.cls.decl.name, tg.name)
        if (!m) tt = this.lookupId(tg.name, scope, ctx, e.line)
        else {
          if (!m.isStatic && ctx.isStatic) this.err(`No se puede acceder al miembro de instancia '${tg.name}' desde un contexto static.`, e.line)
          if (m.kind === 'method') this.err(`'${tg.name}' es un método y no se le puede asignar un valor.`, e.line)
          else if (m.final && !this.setterDe(ctx.cls.decl.name, tg.name)) this.err(`'${tg.name}' es final${m.kind === 'getter' ? ' (solo tiene getter)' : ''} y no se puede modificar${ctx.fnName === ctx.cls.decl.name ? '. Los campos final se inicializan con this.' + tg.name + ' o en la lista de inicializadores, no dentro de { }' : ''}.`, e.line)
          tt = m.type
        }
      } else tt = this.lookupId(tg.name, scope, ctx, e.line)
    } else if (tg.k === 'member') {
      const ot = this.inferExpr(tg.obj, scope, ctx)
      const cname = this.claseEstatica(tg.obj, scope, ctx)
      if (cname) {
        const m = this.buscarMiembro(cname, tg.name)
        if (!m) this.err(`La clase ${cname} no tiene un miembro static '${tg.name}'.`, e.line)
        else if (m.final) this.err(`'${cname}.${tg.name}' es final o const y no se puede modificar.`, e.line)
        tt = m?.type ?? DYN
      } else if (this.classes.has(ot.n)) {
        if (ot.q && !tg.nullSafe) this.err(`No se puede asignar '${tg.name}' sin condición porque el objeto puede ser null. Usa ?. o comprueba antes.`, e.line)
        const m = this.buscarMiembro(ot.n, tg.name)
        if (!m) this.err(`La clase ${ot.n} no tiene un campo o setter '${tg.name}'.`, e.line)
        else if (m.kind === 'method') this.err(`'${tg.name}' es un método y no se le puede asignar un valor.`, e.line)
        else if (!this.setterDe(ot.n, tg.name)) this.err(`'${tg.name}' es final${m.kind === 'getter' ? ' (solo tiene getter, sin setter)' : ''} y no se puede modificar desde fuera.`, e.line)
        tt = m?.type ?? DYN
      } else if (!isDyn(ot)) {
        const f = firmaMiembro(ot, tg.name)
        if (f) this.err(`'${tg.name}' de ${fmt(ot)} es de solo lectura.`, e.line)
        else this.err(`El tipo ${fmt(ot)} no tiene un campo '${tg.name}'.`, e.line)
      }
    } else if (tg.k === 'index') {
      const ot = this.inferExpr(tg.obj, scope, ctx)
      const it = this.inferExpr(tg.index, scope, ctx)
      if (ot.q) this.err('No se puede asignar por índice sin condición porque la colección puede ser null.', e.line)
      if (ot.n === 'List') { this.checkAsignable(it, INT, tg.index, 'el índice de la lista'); tt = elem(ot); if (this.esListaConst(tg.obj, scope)) this.err('No se puede modificar una lista const.', e.line) }
      else if (ot.n === 'Map') { this.checkAsignable(it, elem(ot, 0), tg.index, 'la clave del mapa'); tt = elem(ot, 1) }
      else if (ot.n === 'String') this.err('Los String son inmutables: no se puede asignar texto[i]. Construye un String nuevo.', e.line)
      else if (!isDyn(ot)) this.err(`El tipo ${fmt(ot)} no admite asignación por índice [].`, e.line)
    }
    // valor
    let vt: T
    if (e.op === '=') vt = this.inferExpr(e.value, scope, ctx, tt)
    else if (e.op === '??=') {
      if (!tt.q && !isDyn(tt)) this.warn(`'??=' no tiene efecto: el destino no puede ser null (tipo ${fmt(tt)}).`, e.line)
      vt = this.inferExpr(e.value, scope, ctx, tt)
    } else {
      const op = e.op.slice(0, -1)
      const rt = this.inferExpr(e.value, scope, ctx)
      vt = this.tipoBinario(op, tt, rt, e, e.value)
    }
    if (vt.n === 'void') this.err('Esta expresión es de tipo void (no devuelve nada) y no puede asignarse.', e.line)
    this.checkAsignable(vt, tt, e.value, tg.k === 'id' ? `'${tg.name}'` : tg.k === 'member' ? `'${tg.name}'` : 'el elemento')
    if (e.op === '??=') vt = lub(nonNull(tt), vt, this)
    this.marcarAsignada(tg, scope, vt)
    return vt
  }
  private esListaConst(e: Expr, scope: Scope): boolean {
    if (e.k === 'list') return e.isConst
    if (e.k === 'id') return !!scope.find(e.name)?.isConst
    return false
  }

  /** Si la expresión es el nombre de una clase/enum/tipo integrado usada para acceso estático. */
  private claseEstatica(e: Expr, scope: Scope, ctx: Ctx): string | undefined {
    if (e.k !== 'id') return undefined
    if (scope.find(e.name)) return undefined
    if (ctx.cls && this.buscarMiembro(ctx.cls.decl.name, e.name)) return undefined
    if (this.classes.has(e.name) || this.enums.has(e.name) || TIPOS_INTEGRADOS.has(e.name)) return e.name
    return undefined
  }

  private tipoBinario(op: string, l: T, r: T, e: Expr, re: Expr): T {
    if (isDyn(l)) return ['==', '!=', '<', '>', '<=', '>='].includes(op) ? BOOL : DYN
    if (op === '==' || op === '!=') return BOOL
    if (l.q) { this.err(`El operador '${op}' no se puede usar porque el operando izquierdo puede ser null (tipo ${fmt(l)}). Usa ?? o comprueba que no sea null.`, e.line); return DYN }
    const ci = this.classes.get(l.n)
    if (ci) {
      const m = this.buscarMiembro(l.n, 'operator' + op)
      if (!m) { this.err(`El operador '${op}' no está definido para el tipo ${l.n}. Puedes definirlo con 'operator ${op}'.`, e.line); return DYN }
      return m.type
    }
    if (isNum(l)) {
      if (!isDyn(r) && !isNum(r)) { this.err(`El operador '${op}' de ${fmt(l)} necesita otro número, pero recibió ${fmt(r)}.${r.n === 'String' ? ' Pista: convierte con int.parse() o usa interpolación para unir texto.' : ''}`, re.line); return DYN }
      if (r.q) { this.err(`El operando derecho de '${op}' puede ser null (tipo ${fmt(r)}).`, re.line); return DYN }
      if (['<', '>', '<=', '>='].includes(op)) return BOOL
      if (op === '/') return DOUBLE
      if (op === '~/') return INT
      if (['&', '|', '^', '<<'].includes(op)) return INT
      if (l.n === 'int' && r.n === 'int') return INT
      if (l.n === 'double') return DOUBLE
      if (l.n === 'int' && r.n === 'double') return DOUBLE
      return NUM
    }
    if (l.n === 'String') {
      if (op === '+') {
        if (!isDyn(r) && !(r.n === 'String' && !r.q)) this.err(`Solo se puede sumar un String con otro String, no con ${fmt(r)}. Usa interpolación: '\${...}' o .toString().`, re.line)
        return STRING
      }
      if (op === '*') { if (!isDyn(r) && r.n !== 'int') this.err('String * necesita un int (repeticiones).', re.line); return STRING }
      if (['<', '>', '<=', '>='].includes(op)) { this.err(`El operador '${op}' no está definido para String. Para comparar textos usa a.compareTo(b).`, e.line); return BOOL }
    }
    if (l.n === 'List' && op === '+') return l
    if (l.n === 'bool' && ['&', '|', '^'].includes(op)) return BOOL
    this.err(`El operador '${op}' no está definido para el tipo ${fmt(l)}.`, e.line)
    return DYN
  }

  inferExpr(e: Expr, scope: Scope, ctx: Ctx, expected?: T): T {
    switch (e.k) {
      case 'num': return e.isInt ? (expected && expected.n === 'double' ? DOUBLE : INT) : DOUBLE
      case 'str':
        for (const p of e.parts) if (typeof p !== 'string') { const pt = this.inferExpr(p, scope, ctx); if (pt.n === 'void') this.err('No se puede interpolar una expresión void.', p.line) }
        return STRING
      case 'bool': return BOOL
      case 'null': return NULL
      case 'this':
        if (!ctx.cls || ctx.isStatic) { this.err(ctx.inFactory ? "Un constructor factory no puede usar 'this'." : "'this' solo puede usarse dentro de métodos y constructores de instancia de una clase.", e.line); return DYN }
        if (ctx.inInit) { this.err("No se puede usar 'this' en un inicializador: el objeto todavía se está construyendo.", e.line); return DYN }
        return t(ctx.cls.decl.name)
      case 'super': return ctx.cls?.decl.sup ? t(ctx.cls.decl.sup.name) : DYN
      case 'id': {
        if (e.prefix) {
          const f = this.libMiembro(e.name, e.prefix)
          if (f) return f.kind === 'get' ? f.type : { ...FUNCTION, ret: f.type }
          if (propia(TIPOS_LIBRERIA, e.name) === this.prog.prefijos[e.prefix]) return t('Type')
          this.err(`La librería importada como '${e.prefix}' no tiene '${e.name}'.`, e.line)
          return DYN
        }
        return this.lookupId(e.name, scope, ctx, e.line)
      }
      case 'valor': return DYN
      case 'await': {
        if (!ctx.isAsync) this.err(`'await' solo puede usarse dentro de una función marcada con async. Agrega async antes del cuerpo: ${ctx.fnName === 'main' ? 'Future<void> main() async { ... }' : ctx.fnName + '(...) async { ... }'}.`, e.line)
        const tt = this.inferExpr(e.e, scope, ctx, expected ? t('Future', [expected]) : undefined)
        if (tt.n === 'Future') return elem(tt)
        if (!isDyn(tt) && tt.n !== 'Null') this.warn(`'await' sobre un valor de tipo ${fmt(tt)}, que no es un Future: no hay nada que esperar.`, e.line)
        return tt
      }
      case 'throw': {
        const tt = this.inferExpr(e.e, scope, ctx)
        if (tt.n === 'String') this.warn('Lanzar un String funciona, pero en código real se lanzan objetos Exception o Error: throw Exception(\'mensaje\').', e.line)
        return t('Never')
      }
      case 'list': {
        const declE = e.typeArg ? this.typeOf(e.typeArg) : expected?.n === 'List' || expected?.n === 'Iterable' ? elem(expected) : undefined
        const ts = this.inferColl(e.elems, scope, ctx, declE, 'list')
        const et = declE ?? (ts.length ? ts.reduce((a, b) => lub(a, b, this)) : DYN)
        return lista(et)
      }
      case 'mapset': {
        const esMapa = e.elems.some((x) => this.esEntrada(x)) || (e.typeArgs?.length === 2) || (!e.typeArgs && !e.elems.length && expected?.n !== 'Set')
        if (!esMapa) {
          const declE = e.typeArgs?.[0] ? this.typeOf(e.typeArgs[0]) : expected?.n === 'Set' ? elem(expected) : undefined
          const ts = this.inferColl(e.elems, scope, ctx, declE, 'set')
          if (e.elems.some((x) => this.esEntrada(x))) this.err('No se pueden mezclar elementos y pares clave: valor.', e.line)
          return t('Set', [declE ?? (ts.length ? ts.reduce((a, b) => lub(a, b, this)) : DYN)])
        }
        let K: T | undefined = e.typeArgs?.[0] ? this.typeOf(e.typeArgs[0]) : expected?.n === 'Map' ? elem(expected, 0) : undefined
        let V: T | undefined = e.typeArgs?.[1] ? this.typeOf(e.typeArgs[1]) : expected?.n === 'Map' ? elem(expected, 1) : undefined
        const ks: T[] = [], vs: T[] = []
        this.inferEntradas(e.elems, scope, ctx, K, V, ks, vs)
        K = K ?? (ks.length ? ks.reduce((a, b) => lub(a, b, this)) : DYN)
        V = V ?? (vs.length ? vs.reduce((a, b) => lub(a, b, this)) : DYN)
        if (expected?.n === 'Set' && !e.elems.length) return expected
        return t('Map', [K, V])
      }
      case 'unary': {
        const tt = this.inferExpr(e.e, scope, ctx)
        if (e.op === '!') { this.expectBool(tt, e.e, 'el operador !'); return BOOL }
        if (e.op === '-') { if (!isDyn(tt) && (!isNum(tt) || tt.q)) { const m = this.classes.has(tt.n) ? this.buscarMiembro(tt.n, 'operator-') : undefined; if (!m) this.err(`El operador '-' no está definido para ${fmt(tt)}.`, e.line) } return tt }
        if (e.op === '~') return INT
        // ++x / --x
        this.checkIncremento(e.e, tt, scope, ctx, e.line)
        return tt
      }
      case 'postfix': {
        const tt = this.inferExpr(e.e, scope, ctx)
        this.checkIncremento(e.e, tt, scope, ctx, e.line)
        return tt
      }
      case 'bin': {
        const l = this.inferExpr(e.l, scope, ctx)
        const r = this.inferExpr(e.r, scope, ctx, isNum(l) ? undefined : undefined)
        if ((e.op === '==' || e.op === '!=') && !isDyn(l) && !isDyn(r) && !l.q && !r.q && l.n !== r.n && !isNum(l) && !isNum(r) && !esSubclase(l.n, r.n, this) && !esSubclase(r.n, l.n, this) && r.n !== 'Null') {
          this.warn(`Comparar ${fmt(l)} con ${fmt(r)} con '${e.op}' siempre da ${e.op === '==' ? 'false' : 'true'}: son tipos no relacionados.`, e.line)
        }
        if ((e.op === '==' || e.op === '!=') && r.n === 'Null' && !l.q && !isDyn(l) && l.n !== 'Null') this.warn(`El operando no puede ser null (tipo ${fmt(l)}), así que esta comparación siempre da ${e.op === '==' ? 'false' : 'true'}.`, e.line)
        return this.tipoBinario(e.op, l, r, e, e.r)
      }
      case 'logic': {
        if (e.op === '??') {
          const l = this.inferExpr(e.l, scope, ctx, expected ? nullable(expected) : undefined)
          if (!l.q && !isDyn(l) && l.n !== 'Null') this.warn(`El operando izquierdo de ?? no puede ser null (tipo ${fmt(l)}), así que el lado derecho nunca se usará.`, e.line)
          const r = this.inferExpr(e.r, scope, ctx, expected)
          return lub(nonNull(l), r, this)
        }
        const l = this.inferExpr(e.l, scope, ctx)
        this.expectBool(l, e.l, `el operador ${e.op}`)
        const sc = new Scope(scope)
        for (const [n, ty] of this.promociones(e.l, scope, e.op === '&&')) sc.promo.set(n, ty)
        const r = this.inferExpr(e.r, sc, ctx)
        this.expectBool(r, e.r, `el operador ${e.op}`)
        return BOOL
      }
      case 'cond': {
        this.expectBool(this.inferExpr(e.c, scope, ctx), e.c, 'el operador ? :')
        const sa = new Scope(scope)
        for (const [n, ty] of this.promociones(e.c, scope, true)) sa.promo.set(n, ty)
        const sb = new Scope(scope)
        for (const [n, ty] of this.promociones(e.c, scope, false)) sb.promo.set(n, ty)
        const a = this.inferExpr(e.a, sa, ctx, expected)
        const b = this.inferExpr(e.b, sb, ctx, expected)
        return lub(a, b, this)
      }
      case 'assign': return this.checkAsignacion(e, scope, ctx)
      case 'is': {
        const tt = this.inferExpr(e.e, scope, ctx)
        const it = this.typeOf(e.type)
        if (!isDyn(tt) && !tt.q && asignable(tt, it, this) && !e.neg) this.warn(`La comprobación 'is ${fmt(it)}' siempre es verdadera: el valor ya es de tipo ${fmt(tt)}.`, e.line)
        return BOOL
      }
      case 'as': { this.inferExpr(e.e, scope, ctx); return this.typeOf(e.type) }
      case 'bang': {
        const tt = this.inferExpr(e.e, scope, ctx)
        if (!tt.q && !isDyn(tt) && tt.n !== 'Null') this.warn(`El operador ! es innecesario: el valor ya no puede ser null (tipo ${fmt(tt)}).`, e.line)
        return nonNull(tt)
      }
      case 'member': return this.inferMember(e, scope, ctx)
      case 'index': {
        const ot = this.inferExpr(e.obj, scope, ctx)
        const it = this.inferExpr(e.index, scope, ctx)
        if (isDyn(ot)) return DYN
        if (ot.q) { this.err(`No se puede usar [] sin condición porque el valor puede ser null (tipo ${fmt(ot)}).`, e.line); return DYN }
        if (ot.n === 'List') { this.checkAsignable(it, INT, e.index, 'el índice de la lista'); return elem(ot) }
        if (ot.n === 'String') { this.checkAsignable(it, INT, e.index, 'el índice del texto'); return STRING }
        if (ot.n === 'Map') { this.checkAsignable(it, nullable(elem(ot, 0)), e.index, 'la clave del mapa'); return nullable(elem(ot, 1)) }
        if (ot.n === 'Set' || ot.n === 'Iterable') { this.err(`${ot.n} no admite acceso por índice []. Usa elementAt(i) o conviértelo con toList().`, e.line); return DYN }
        const m = this.classes.has(ot.n) ? this.buscarMiembro(ot.n, 'operator[]') : undefined
        if (m) return m.type
        this.err(`El tipo ${fmt(ot)} no admite el operador [].`, e.line)
        return DYN
      }
      case 'call': return this.inferCall(e, scope, ctx, expected)
      case 'lambda': {
        const ret = this.inferLambda(e, scope, ctx, [])
        return { ...FUNCTION, ret }
      }
      case 'cascade': {
        const tt = this.inferExpr(e.target, scope, ctx)
        for (const s of e.sections) {
          const fake: Expr = { k: 'member', obj: { k: 'id', name: '__cascada', line: s.line }, name: s.name, nullSafe: false, line: s.line }
          const sc = new Scope(scope)
          sc.vars.set('__cascada', { type: nonNull(tt), final: true, isConst: false, late: false, assigned: true, local: true, used: true, line: s.line, name: '__cascada', param: true })
          if (s.kind === 'call') this.inferExpr({ k: 'call', callee: fake, args: s.args ?? [], line: s.line }, sc, ctx)
          else if (s.kind === 'assign' && s.value) this.inferExpr({ k: 'assign', op: s.op ?? '=', target: fake, value: s.value, line: s.line }, sc, ctx)
          else this.inferExpr(fake, sc, ctx)
        }
        return tt
      }
      case 'switchExpr': {
        const st = this.inferExpr(e.subject, scope, ctx)
        let res: T | undefined
        for (const c of e.cases) {
          const sc = new Scope(scope)
          for (const p of c.pats) this.checkPattern(p, st, sc, ctx)
          if (c.guard) this.expectBool(this.inferExpr(c.guard, sc, ctx), c.guard, 'when')
          const bt = this.inferExpr(c.body, sc, ctx, expected)
          res = res ? lub(res, bt, this) : bt
        }
        if (!e.cases.some((c) => !c.guard && c.pats.some((p) => this.irrefutable(p, st)))) this.checkExhaustivo(st, e.cases, e.line, true)
        return res ?? DYN
      }
    }
  }

  private checkIncremento(target: Expr, tt: T, scope: Scope, ctx: Ctx, line: number) {
    if (!isDyn(tt) && (!isNum(tt) || tt.q)) this.err(`++ y -- solo funcionan con números no nulos (aquí el tipo es ${fmt(tt)}).`, line)
    if (target.k === 'id') {
      const v = scope.find(target.name)
      if (v?.isConst) this.err(`'${target.name}' es const y no se puede modificar.`, line)
      else if (v?.final) this.err(`'${target.name}' es final y no se puede modificar.`, line)
      if (!v && ctx.cls) { const m = this.buscarMiembro(ctx.cls.decl.name, target.name); if (m?.final && m.kind !== 'setter') this.err(`'${target.name}' es final y no se puede modificar.`, line) }
    } else if (target.k === 'member') {
      const ot = this.inferSilencioso(target.obj, scope, ctx)
      if (this.classes.has(ot.n) && !this.setterDe(ot.n, target.name)) this.err(`'${target.name}' es final y no se puede modificar.`, line)
    } else if (target.k !== 'index') this.err('++ y -- solo se aplican a variables.', line)
  }

  private esEntrada(x: CollElem): boolean {
    if (x.k === 'entry') return true
    if (x.k === 'if') return this.esEntrada(x.then) || (!!x.else && this.esEntrada(x.else))
    if (x.k === 'for') return this.esEntrada(x.body)
    return false
  }

  private inferColl(elems: CollElem[], scope: Scope, ctx: Ctx, declE: T | undefined, tipo: 'list' | 'set'): T[] {
    const out: T[] = []
    for (const el of elems) {
      switch (el.k) {
        case 'expr': {
          const tt = this.inferExpr(el.e, scope, ctx, declE)
          if (tt.n === 'void') this.err('Una expresión void no puede ser elemento de una colección.', el.e.line)
          if (declE) this.checkAsignable(tt, declE, el.e, `un elemento de ${tipo === 'list' ? 'la lista' : 'el conjunto'} de ${fmt(declE)}`)
          out.push(tt)
          break
        }
        case 'entry': this.err('Los pares clave: valor solo van en un Map.', el.key.line); break
        case 'spread': {
          const st = this.inferExpr(el.e, scope, ctx)
          if (st.q && !el.nullAware) this.err(`No se puede usar ... con un valor que puede ser null (tipo ${fmt(st)}). Usa ...? en su lugar.`, el.e.line)
          if (['List', 'Set', 'Iterable'].includes(st.n)) { const et = elem(st); if (declE) this.checkAsignable(et, declE, el.e, `los elementos de ${fmt(declE)}`); out.push(et) }
          else if (!isDyn(st)) this.err(`Solo se pueden expandir con ... colecciones iterables, no ${fmt(st)}.`, el.e.line)
          break
        }
        case 'if': {
          this.expectBool(this.inferExpr(el.cond, scope, ctx), el.cond, 'if dentro de la colección')
          const sc = new Scope(scope)
          for (const [n, ty] of this.promociones(el.cond, scope, true)) sc.promo.set(n, ty)
          out.push(...this.inferColl([el.then], sc, ctx, declE, tipo))
          if (el.else) out.push(...this.inferColl([el.else], scope, ctx, declE, tipo))
          break
        }
        case 'for': {
          const it = this.inferExpr(el.iter, scope, ctx)
          const sc = new Scope(scope)
          sc.vars.set(el.name, { type: el.type ? this.typeOf(el.type) : ['List', 'Set', 'Iterable'].includes(it.n) ? elem(it) : DYN, final: false, isConst: false, late: false, assigned: true, local: true, used: true, line: el.line, name: el.name, param: true })
          out.push(...this.inferColl([el.body], sc, ctx, declE, tipo))
          break
        }
      }
    }
    return out
  }
  private inferEntradas(elems: CollElem[], scope: Scope, ctx: Ctx, K: T | undefined, V: T | undefined, ks: T[], vs: T[]) {
    for (const el of elems) {
      if (el.k === 'entry') {
        const kt = this.inferExpr(el.key, scope, ctx, K)
        const vt = this.inferExpr(el.val, scope, ctx, V)
        if (K) this.checkAsignable(kt, K, el.key, `una clave del mapa (${fmt(K)})`)
        if (V) this.checkAsignable(vt, V, el.val, `un valor del mapa (${fmt(V)})`)
        ks.push(kt); vs.push(vt)
      } else if (el.k === 'if') {
        this.expectBool(this.inferExpr(el.cond, scope, ctx), el.cond, 'if dentro del mapa')
        this.inferEntradas([el.then, ...(el.else ? [el.else] : [])], scope, ctx, K, V, ks, vs)
      } else if (el.k === 'for') {
        const it = this.inferExpr(el.iter, scope, ctx)
        const sc = new Scope(scope)
        sc.vars.set(el.name, { type: ['List', 'Set', 'Iterable'].includes(it.n) ? elem(it) : DYN, final: false, isConst: false, late: false, assigned: true, local: true, used: true, line: el.line, name: el.name, param: true })
        this.inferEntradas([el.body], sc, ctx, K, V, ks, vs)
      } else if (el.k === 'spread') {
        const st = this.inferExpr(el.e, scope, ctx)
        if (st.n === 'Map') { ks.push(elem(st, 0)); vs.push(elem(st, 1)) }
      } else this.err('En un Map cada elemento debe ser clave: valor.', el.k === 'expr' ? el.e.line : 0)
    }
  }

  private inferMember(e: Extract<Expr, { k: 'member' }>, scope: Scope, ctx: Ctx): T {
    const cname = this.claseEstatica(e.obj, scope, ctx)
    if (cname) return this.miembroEstatico(cname, e.name, e.line)
    if (e.obj.k === 'super') {
      const sup = ctx.cls?.decl.sup?.name
      if (!sup) { this.err('Esta clase no extiende ninguna otra; super no tiene ese miembro.', e.line); return DYN }
      const m = this.buscarMiembro(sup, e.name)
      if (!m) { if (OBJ_MEMBERS.has(e.name)) return e.name === 'toString' ? { ...FUNCTION, ret: STRING } : INT; this.err(`La superclase ${sup} no tiene '${e.name}'.`, e.line); return DYN }
      return m.kind === 'method' ? { ...FUNCTION, ret: m.type } : m.type
    }
    const ot = this.inferExpr(e.obj, scope, ctx)
    if (isDyn(ot)) return DYN
    if (ot.n === 'Null') { this.err(`No se puede acceder a '${e.name}' en null.`, e.line); return DYN }
    if (e.nullSafe && !ot.q) this.warn(`El operador ?. es innecesario: el valor no puede ser null (tipo ${fmt(ot)}). Usa '.'.`, e.line)
    if (ot.q && !e.nullSafe && !OBJ_MEMBERS.has(e.name)) {
      this.err(`No se puede acceder a '${e.name}' sin condición porque el valor puede ser null (tipo ${fmt(ot)}). Usa ?. , comprueba antes con if (x != null) o usa ! si estás seguro de que no es null.${e.obj.k === 'member' || (e.obj.k === 'id' && !scope.find(e.obj.name)) ? ' Nota: la promoción de tipos no aplica a campos de clase; copia el valor a una variable local.' : ''}`, e.line)
      return DYN
    }
    const base = nonNull(ot)
    let r: T | undefined
    const en = this.enums.get(base.n)
    if (en) {
      if (e.name === 'name') r = STRING
      else if (e.name === 'index') r = INT
    }
    if (!r && this.classes.has(base.n)) {
      const m = this.buscarMiembro(base.n, e.name)
      if (m) {
        if (m.isStatic) this.err(`'${e.name}' es static: accede con el nombre de la clase (${m.owner}.${e.name}), no con un objeto.`, e.line)
        r = m.kind === 'method' ? { ...FUNCTION, ret: m.type } : m.type
      } else if (e.name.startsWith('_') && ctx.cls?.decl.name !== base.n) r = undefined
    }
    if (!r) {
      const f = firmaMiembro(base, e.name)
      if (f) r = f.kind === 'get' ? f.type : { ...FUNCTION, ret: f.type }
    }
    if (!r) {
      const mismo = this.classes.has(base.n) ? this.sugerirMiembro(base.n, e.name) : undefined
      this.err(`El tipo ${fmt(base)} no tiene un miembro llamado '${e.name}'.${mismo ? ` ¿Quisiste decir '${mismo}'?` : ''}${this.pistaFuture(base, e.name)}`, e.line)
      return DYN
    }
    return e.nullSafe ? nullable(r) : r
  }
  private pistaFuture(base: T, nombre: string): string {
    if (base.n !== 'Future') return ''
    const interno = elem(base)
    const lo = this.classes.has(interno.n) ? !!this.buscarMiembro(interno.n, nombre) : !!firmaMiembro(interno, nombre)
    return lo || isDyn(interno) ? ` ¿Olvidaste await? El valor es un ${fmt(base)} (llegará después); con await obtienes el ${fmt(interno)} y su '${nombre}'.` : ''
  }
  private sugerirMiembro(clase: string, nombre: string): string | undefined {
    const ci = this.classes.get(clase)
    if (!ci) return undefined
    const c = [...ci.fields.keys(), ...ci.methods.keys(), ...ci.getters.keys()]
    return c.find((x) => x.toLowerCase() === nombre.toLowerCase()) ?? c.find((x) => distancia(x, nombre) <= 1)
  }

  private miembroEstatico(cname: string, name: string, line: number): T {
    const en = this.enums.get(cname)
    if (en) {
      if (name === 'values') return lista(t(cname))
      if (en.values.includes(name)) return t(cname)
      this.err(`El enum ${cname} no tiene el valor '${name}'. Valores: ${en.values.join(', ')}.`, line)
      return DYN
    }
    if (this.classes.has(cname)) {
      const m = this.buscarMiembro(cname, name)
      if (!m) {
        if (this.classes.get(cname)?.ctors.has(name)) return { ...FUNCTION, ret: t(cname) }
        this.err(`La clase ${cname} no tiene un miembro static llamado '${name}'.`, line)
        return DYN
      }
      if (!m.isStatic) { this.err(`'${name}' es un miembro de instancia: necesitas un objeto (p. ej. ${cname.toLowerCase()}.${name}), no el nombre de la clase.`, line); return DYN }
      return m.kind === 'method' ? { ...FUNCTION, ret: m.type } : m.type
    }
    const f = firmaEstatica(cname, name)
    if (f) return f.kind === 'get' ? f.type : { ...FUNCTION, ret: f.type }
    this.err(`${cname} no tiene un miembro static '${name}' (o no está disponible en este evaluador).`, line)
    return DYN
  }

  private instanciar(cname: string, ctorName: string | null, args: Arg[], scope: Scope, ctx: Ctx, line: number, isConst: boolean, targs?: T[]): T {
    const ci = this.classes.get(cname)
    if (ci) {
      if (ci.decl.isMixin && !ci.decl.modifiers.includes('class')) { this.err(`'${cname}' es un mixin y no se puede instanciar. Úsalo con 'with' en una clase.`, line); return DYN }
      const k = ci.ctors.get(ctorName ?? '')
      if (ci.decl.isAbstract && !(k?.isFactory)) { this.err(`La clase '${cname}' es ${ci.decl.modifiers.includes('sealed') ? 'sealed' : 'abstract'} y no se puede instanciar. Crea un objeto de una subclase concreta.`, line); args.forEach((a) => this.inferExpr(a.e, scope, ctx)); return t(cname) }
      if (!k) {
        if (ctorName) this.err(`La clase ${cname} no tiene un constructor llamado '${ctorName}'.`, line)
        else if (ci.ctors.size) this.err(`La clase ${cname} no tiene un constructor sin nombre. Usa uno de: ${[...ci.ctors.keys()].map((x) => cname + (x ? '.' + x : '')).join(', ')}.`, line)
        else if (args.length) this.err(`La clase ${cname} no declara constructor, así que solo admite ${cname}() sin argumentos. Declara un constructor, p. ej. ${cname}(this.campo).`, line)
        args.forEach((a) => this.inferExpr(a.e, scope, ctx))
        return t(cname)
      }
      if (isConst && !k.isConst) this.err(`No se puede usar const: el constructor ${cname}${ctorName ? '.' + ctorName : ''} no es const.`, line)
      this.checkArgs(k.params, args, scope, ctx, line, `${cname}${ctorName ? '.' + ctorName : ''}`, ci)
      return t(cname)
    }
    const f = firmaEstatica(cname, ctorName, targs)
    if (f) return this.checkFirma(f, args, scope, ctx, line, `${cname}${ctorName ? '.' + ctorName : ''}`)
    if (this.enums.has(cname)) { this.err('Los enums no se pueden instanciar: usa uno de sus valores.', line); return DYN }
    if (TIPOS_INTEGRADOS.has(cname)) { this.err(`${cname}${ctorName ? '.' + ctorName : ''}(...) no está disponible en este evaluador.`, line); return DYN }
    return DYN
  }

  private inferCall(e: Extract<Expr, { k: 'call' }>, scope: Scope, ctx: Ctx, expected?: T): T {
    const c = e.callee
    const targs = e.typeArgs?.map((x) => this.typeOf(x))
    if (c.k === 'id' && c.prefix) {
      const uri = this.prog.prefijos[c.prefix]
      if (propia(TIPOS_LIBRERIA, c.name) === uri) return this.instanciar(c.name, null, e.args, scope, ctx, e.line, !!e.isConst, targs)
      const f = this.libMiembro(c.name, c.prefix)
      if (!f || f.kind === 'get') { this.err(`La librería importada como '${c.prefix}' no tiene la función '${c.name}'.`, e.line); e.args.forEach((a) => this.inferExpr(a.e, scope, ctx)); return DYN }
      return this.checkFirma(f, e.args, scope, ctx, e.line, `${c.prefix}.${c.name}`)
    }
    if (c.k === 'id') {
      const v = scope.find(c.name)
      if (v) {
        v.used = true
        const vt = scope.promoted(c.name) ?? v.type
        if (vt.q) this.err(`No se puede llamar a '${c.name}' porque puede ser null.`, e.line)
        if (!isDyn(vt) && vt.n !== 'Function') this.err(`'${c.name}' es de tipo ${fmt(vt)} y no es una función.`, e.line)
        e.args.forEach((a) => this.inferExpr(a.e, scope, ctx))
        return vt.ret ?? DYN
      }
      if (ctx.cls) {
        const m = this.buscarMiembro(ctx.cls.decl.name, c.name)
        if (m) {
          if (!m.isStatic && ctx.isStatic) { this.err(`No se puede llamar al método de instancia '${c.name}' desde un contexto static.`, e.line); return DYN }
          if (!m.isStatic && ctx.inInit) { this.err(`No se puede llamar al método de instancia '${c.name}' en un inicializador.`, e.line); return DYN }
          if (m.kind === 'method' && m.decl) { this.checkArgs(m.decl.params, e.args, scope, ctx, e.line, c.name); return m.type }
          if (m.kind !== 'method' && !isDyn(m.type) && m.type.n !== 'Function') { this.err(`'${c.name}' no es un método; quita los paréntesis.`, e.line); return DYN }
          e.args.forEach((a) => this.inferExpr(a.e, scope, ctx))
          return m.type.ret ?? DYN
        }
      }
      const fd = this.funcs.get(c.name)
      if (fd) { this.checkArgs(fd.params, e.args, scope, ctx, e.line, `${c.name}()`); return this.typeOf(fd.ret) }
      if (c.name === 'print') {
        if (e.args.length !== 1 || e.args[0]?.name) this.err('print() recibe exactamente un argumento. Para varios valores usa interpolación: print(\'$a $b\').', e.line)
        e.args.forEach((a) => { const at = this.inferExpr(a.e, scope, ctx); if (at.n === 'void') this.err('No se puede imprimir una expresión void (no devuelve nada).', a.e.line) })
        return VOID
      }
      if (c.name === 'identical') { e.args.forEach((a) => this.inferExpr(a.e, scope, ctx)); return BOOL }
      const lib = this.libMiembro(c.name, undefined)
      if (lib && lib.kind === 'method') return this.checkFirma(lib, e.args, scope, ctx, e.line, c.name)
      const libT = propia(TIPOS_LIBRERIA, c.name)
      if (libT && this.importadas.get(libT) === '' && !this.classes.has(c.name)) return this.instanciar(c.name, null, e.args, scope, ctx, e.line, !!e.isConst, targs)
      const falta = this.faltaImport(c.name)
      if (falta) { this.err(`'${c.name}' no está definido. Para usarlo agrega al inicio: ${falta}`, e.line); e.args.forEach((a) => this.inferExpr(a.e, scope, ctx)); return DYN }
      if (propia(FUNCIONES_MATH, c.name)) {
        if (!this.math) { this.err(`'${c.name}' no está definido. Para usarlo agrega al inicio: import 'dart:math';`, e.line); return DYN }
        const f = propia(FUNCIONES_MATH, c.name) as Firma
        const r = this.checkFirma(f, e.args, scope, ctx, e.line, c.name)
        if (c.name === 'max' || c.name === 'min') {
          const ts = e.args.map((a) => this.inferSilencioso(a.e, scope, ctx))
          return ts.length === 2 ? lub(ts[0] as T, ts[1] as T, this) : r
        }
        return r
      }
      if (this.classes.has(c.name) || TIPOS_INTEGRADOS.has(c.name) || this.enums.has(c.name)) return this.instanciar(c.name, null, e.args, scope, ctx, e.line, !!e.isConst, targs)
      this.lookupId(c.name, scope, ctx, e.line)
      e.args.forEach((a) => this.inferExpr(a.e, scope, ctx))
      return DYN
    }
    if (c.k === 'member') {
      const cname = this.claseEstatica(c.obj, scope, ctx)
      if (cname) {
        const ci = this.classes.get(cname)
        if (ci && ci.ctors.has(c.name)) return this.instanciar(cname, c.name, e.args, scope, ctx, e.line, !!e.isConst)
        if (ci) {
          const m = this.buscarMiembro(cname, c.name)
          if (m?.isStatic && m.kind === 'method' && m.decl) { this.checkArgs(m.decl.params, e.args, scope, ctx, e.line, `${cname}.${c.name}`); return m.type }
          if (m && !m.isStatic) { this.err(`'${c.name}' es un método de instancia: llámalo sobre un objeto, no sobre la clase ${cname}.`, e.line); return DYN }
          return this.instanciar(cname, c.name, e.args, scope, ctx, e.line, !!e.isConst)
        }
        if (this.enums.has(cname)) { this.miembroEstatico(cname, c.name, e.line); return DYN }
        if (cname === 'Future' && c.name === 'wait') {
          const at = e.args[0] ? this.inferExpr(e.args[0].e, scope, ctx) : DYN
          const fe = ['List', 'Iterable', 'Set'].includes(at.n) ? elem(at) : DYN
          return t('Future', [lista(fe.n === 'Future' ? elem(fe) : DYN)])
        }
        return this.instanciar(cname, c.name, e.args, scope, ctx, e.line, !!e.isConst, targs)
      }
      if (c.obj.k === 'super') {
        const sup = ctx.cls?.decl.sup?.name
        const m = sup ? this.buscarMiembro(sup, c.name) : undefined
        if (m?.decl && m.kind === 'method') { if (m.abstract) this.err(`'${sup}.${c.name}' es abstracto: no se puede llamar con super.`, e.line); this.checkArgs(m.decl.params, e.args, scope, ctx, e.line, `super.${c.name}`); return m.type }
        if (c.name === 'toString') return STRING
        if (!sup) { this.err('Esta clase no extiende ninguna otra.', e.line); return DYN }
        if (!m) this.err(`La superclase ${sup} no tiene el método '${c.name}'.`, e.line)
        e.args.forEach((a) => this.inferExpr(a.e, scope, ctx))
        return DYN
      }
      const ot = this.inferExpr(c.obj, scope, ctx)
      if (isDyn(ot)) { e.args.forEach((a) => this.inferExpr(a.e, scope, ctx)); return DYN }
      if (ot.q && !c.nullSafe && c.name !== 'toString') {
        this.err(`No se puede llamar a '${c.name}()' sin condición porque el valor puede ser null (tipo ${fmt(ot)}). Usa ?. o comprueba antes que no sea null.`, e.line)
        e.args.forEach((a) => this.inferExpr(a.e, scope, ctx))
        return DYN
      }
      if (c.nullSafe && !ot.q) this.warn(`El operador ?. es innecesario: el valor no puede ser null (tipo ${fmt(ot)}).`, e.line)
      const base = nonNull(ot)
      let r: T
      if (this.classes.has(base.n)) {
        const m = this.buscarMiembro(base.n, c.name)
        if (m) {
          if (m.isStatic) this.err(`'${c.name}' es static: llámalo con el nombre de la clase (${m.owner}.${c.name}()).`, e.line)
          if (m.kind === 'method' && m.decl) { this.checkArgs(m.decl.params, e.args, scope, ctx, e.line, `${base.n}.${c.name}`); r = m.type }
          else if (m.kind === 'getter' || m.kind === 'field') { if (!isDyn(m.type) && m.type.n !== 'Function') this.err(`'${c.name}' es ${m.kind === 'getter' ? 'un getter' : 'un campo'}, no un método: quita los paréntesis (${c.name}).`, e.line); e.args.forEach((a) => this.inferExpr(a.e, scope, ctx)); r = m.type.ret ?? DYN }
          else r = DYN
          return c.nullSafe ? nullable(r) : r
        }
      }
      const f = firmaMiembro(base, c.name)
      if (!f) {
        const s = this.classes.has(base.n) ? this.sugerirMiembro(base.n, c.name) : undefined
        this.err(`El tipo ${fmt(base)} no tiene un método llamado '${c.name}'.${s ? ` ¿Quisiste decir '${s}'?` : ''}${this.pistaFuture(base, c.name)}`, e.line)
        e.args.forEach((a) => this.inferExpr(a.e, scope, ctx))
        return DYN
      }
      if (f.kind === 'get') { this.err(`'${c.name}' es una propiedad, no un método: quita los paréntesis (${c.name}).`, e.line); return DYN }
      if (base.n === 'List' && c.name === 'add' && this.esListaConst(c.obj, scope)) this.err('No se puede modificar una lista const.', e.line)
      if (base.n === 'List' && c.name === 'cast') return lista(targs?.[0] ?? DYN)
      r = this.checkFirma(f, e.args, scope, ctx, e.line, `${fmt(base)}.${c.name}`, base, expected)
      return c.nullSafe ? nullable(r) : r
    }
    // llamada a expresión (lambda inmediata, etc.)
    const ct = this.inferExpr(c, scope, ctx)
    e.args.forEach((a) => this.inferExpr(a.e, scope, ctx))
    return ct.ret ?? DYN
  }
}

function distancia(a: string, b: string): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) (dp[0] as number[])[j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    const row = dp[i] as number[], prev = dp[i - 1] as number[]
    row[j] = Math.min((prev[j] as number) + 1, (row[j - 1] as number) + 1, (prev[j - 1] as number) + (a[i - 1] === b[j - 1] ? 0 : 1))
  }
  return (dp[a.length] as number[])[b.length] as number
}

export function analizar(prog: Program): Diagnostico[] {
  return new Checker(prog).check()
}

// re-export utilidades usadas por la UI
export { fmt }
export type { T }
export const _tipos = { INT, DOUBLE, NUM, STRING, BOOL, DYN, OBJECT_Q, lista, iterable }
