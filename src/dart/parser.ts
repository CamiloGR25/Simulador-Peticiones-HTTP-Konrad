/* Analizador sintáctico (descenso recursivo) del subconjunto de Dart. */
import { CONTEXTUAL, DartError, tokenizar, type Token } from './lexer.ts'
import type {
  Arg, CascadeSec, CatchClause, ClassDecl, CollElem, CtorDecl, EnumDecl, Expr, FunDecl, Param, Params,
  Pattern, Program, Stmt, SwitchCase, TypeNode, VarItem,
} from './ast.ts'

const ASIGNACIONES = new Set(['=', '+=', '-=', '*=', '/=', '~/=', '%=', '??=', '|=', '&=', '^=', '<<=', '>>='])

function desc(t: Token): string {
  if (t.k === 'eof') return 'el final del código'
  if (t.k === 'str') return 'una cadena de texto'
  return `'${t.v}'`
}

export class Parser {
  private t: Token[]
  private p = 0
  private prefijos: Set<string>
  constructor(tokens: Token[], prefijos?: Set<string>) { this.t = tokens; this.prefijos = prefijos ?? new Set() }

  /* ---------- utilidades ---------- */
  private get cur(): Token { return this.t[this.p] as Token }
  private esFin(): boolean { return this.cur.k === 'eof' }
  private peek(o = 1): Token { return (this.t[this.p + o] ?? this.t[this.t.length - 1]) as Token }
  private is(v: string, o = 0): boolean { const t = this.peek(o); return (t.k === 'op' || t.k === 'kw') && t.v === v }
  private isId(o = 0): boolean { const t = this.peek(o); return t.k === 'id' || (t.k === 'kw' && CONTEXTUAL.has(t.v)) }
  private eat(v: string): boolean { if (this.is(v)) { this.p++; return true } return false }
  private err(msg: string, t: Token = this.cur): never { throw new DartError('compilacion', msg, t.line) }
  private expect(v: string, contexto?: string): Token {
    if (this.is(v)) return this.t[this.p++] as Token
    if (v === ';') {
      const prev = this.t[this.p - 1] as Token
      this.err(`Falta ';' al final de la instrucción${contexto ? ` (${contexto})` : ''}. En Dart cada instrucción termina con punto y coma.`, prev)
    }
    this.err(`Se esperaba '${v}' pero se encontró ${desc(this.cur)}${contexto ? ` (${contexto})` : ''}.`)
  }
  private ident(contexto = 'un nombre'): string {
    if (this.isId()) return (this.t[this.p++] as Token).v
    if (this.cur.k === 'kw') this.err(`'${this.cur.v}' es una palabra reservada de Dart y no puede usarse como ${contexto}.`)
    this.err(`Se esperaba ${contexto} pero se encontró ${desc(this.cur)}.`)
  }

  /* ---------- tipos ---------- */
  private tryType(): TypeNode | null {
    const save = this.p
    try {
      const t = this.parseType()
      return t
    } catch {
      this.p = save
      return null
    }
  }
  parseType(): TypeNode {
    const tk = this.cur
    let name: string
    if (this.is('void')) { this.p++; name = 'void' } else if (this.isId()) { name = (this.t[this.p++] as Token).v } else throw new DartError('compilacion', 'tipo', tk.line)
    // prefijo de librería p.ej. http.Response → nombre Response con prefijo http
    let prefix: string | undefined
    if (this.prefijos.has(name) && this.is('.') && this.isId(1)) { this.p++; prefix = name; name = (this.t[this.p++] as Token).v }
    const args: TypeNode[] = []
    if (this.is('<')) {
      this.p++
      args.push(this.parseType())
      while (this.eat(',')) args.push(this.parseType())
      if (!this.eat('>')) throw new DartError('compilacion', 'tipo', tk.line)
    }
    let nullable = false
    if (this.is('?') && !this.is('.', 1)) {
      // evitar confundir con el ternario: "T? x" sí, "a ? b : c" no aplica aquí porque exigimos identificador después
      this.p++
      nullable = true
    }
    if (name === 'Function' && this.is('(')) {
      // tipo función simple: Function(int) → se trata como Function
      let prof = 0
      do { if (this.is('(')) prof++; if (this.is(')')) prof--; this.p++ } while (prof > 0 && this.cur.k !== 'eof')
    }
    return prefix ? { name, args, nullable, line: tk.line, prefix } : { name, args, nullable, line: tk.line }
  }
  /** ¿Empieza aquí "Tipo nombre"? (sin consumir) */
  private looksTypedDecl(): boolean {
    if (this.is('await')) return false
    const save = this.p
    const t = this.tryType()
    const ok = !!t && this.isId() && !(this.cur.k === 'kw' && ['in', 'is', 'as'].includes(this.cur.v))
    this.p = save
    return ok
  }

  /* ---------- programa ---------- */
  parseProgram(): Program {
    const prog: Program = { funcs: [], classes: [], enums: [], globals: [], imports: [], prefijos: {} }
    while (this.cur.k !== 'eof') {
      this.skipAnnotations()
      if (this.is('import')) {
        this.p++
        const s = this.cur
        const uri = s.k === 'str' ? String(s.parts?.[0] ?? '') : ''
        if (s.k === 'str') prog.imports.push(uri)
        while (!this.is(';') && !this.esFin()) {
          if (this.is('as') && this.isId(1)) {
            this.p++
            const pref = this.ident('el prefijo del import')
            prog.prefijos[pref] = uri
            this.prefijos.add(pref)
            continue
          }
          this.p++
        }
        this.expect(';')
        continue
      }
      const MODS = ['abstract', 'sealed', 'base', 'interface', 'final', 'mixin']
      let j = 0
      while (this.peek(j).k === 'kw' && MODS.includes(this.peek(j).v)) j++
      if (this.is('class', j)) {
        const mods: string[] = []
        for (let x = 0; x < j; x++) mods.push(this.peek(x).v)
        this.p += j
        prog.classes.push(this.parseClass(mods))
        continue
      }
      if (this.is('mixin') && this.isId(1)) { this.p++; prog.classes.push(this.parseClass(['mixin'], true)); continue }
      if (this.is('enum')) { prog.enums.push(this.parseEnum()); continue }
      if (this.is('var') || this.is('final') || this.is('const') || this.is('late')) {
        prog.globals.push(this.parseVarDecl() as Extract<Stmt, { k: 'vardecl' }>)
        continue
      }
      // función o variable con tipo
      const save = this.p
      const ret = this.tryType()
      if (ret && this.isId() && this.is('(', 1)) { prog.funcs.push(this.parseFunctionRest(ret)); continue }
      if (ret && this.is('get') && this.isId(1)) { this.p++; prog.funcs.push(this.parseFunctionRest(ret, { getter: true })); continue }
      if (ret && this.isId()) {
        this.p = save
        prog.globals.push(this.parseVarDecl() as Extract<Stmt, { k: 'vardecl' }>)
        continue
      }
      this.p = save
      if (this.isId() && this.is('(', 1)) { prog.funcs.push(this.parseFunctionRest(undefined)); continue }
      this.err(`No se esperaba ${desc(this.cur)} aquí. En el nivel superior solo puede haber funciones (como main), clases, enums o variables.`)
    }
    return prog
  }

  private skipAnnotations() {
    while (this.is('@')) {
      this.p++
      this.ident('una anotación')
      if (this.is('(')) { let prof = 0; do { if (this.is('(')) prof++; if (this.is(')')) prof--; this.p++ } while (prof > 0) }
    }
  }

  private parseEnum(): EnumDecl {
    const line = this.cur.line
    this.expect('enum')
    const name = this.ident('el nombre del enum')
    this.expect('{')
    const values: string[] = []
    while (!this.is('}')) {
      values.push(this.ident('un valor del enum'))
      if (this.is('(')) this.err('Este evaluador solo admite enums simples (sin constructor). Los enums mejorados se explican en la teoría.')
      if (this.is(';')) this.err('Este evaluador solo admite enums simples (sin campos ni métodos).')
      if (!this.eat(',')) break
    }
    this.expect('}')
    if (!values.length) this.err('Un enum debe tener al menos un valor.')
    return { name, values, line }
  }

  private parseClass(mods: string[], isMixin = false): ClassDecl {
    const line = this.cur.line
    if (!isMixin) this.expect('class')
    const name = this.ident('el nombre de la clase')
    if (this.is('<')) this.err('Este evaluador no admite clases genéricas propias (Clase<T>). Puedes usar List<T>, Map<K, V> y Set<T>.')
    const c: ClassDecl = { name, ifaces: [], mixins: [], onTypes: [], isAbstract: mods.includes('abstract') || mods.includes('sealed'), isMixin: isMixin || mods.includes('mixin'), modifiers: mods, fields: [], ctors: [], methods: [], line }
    if (this.eat('extends')) c.sup = this.parseType()
    if (this.eat('on')) { c.onTypes.push(this.parseType()); while (this.eat(',')) c.onTypes.push(this.parseType()) }
    if (this.eat('with')) { c.mixins.push(this.parseType()); while (this.eat(',')) c.mixins.push(this.parseType()) }
    if (this.eat('implements')) { c.ifaces.push(this.parseType()); while (this.eat(',')) c.ifaces.push(this.parseType()) }
    this.expect('{', `cuerpo de la clase ${name}`)
    while (!this.is('}')) {
      if (this.cur.k === 'eof') this.err(`Falta '}' para cerrar la clase ${name}.`)
      this.parseMember(c)
    }
    this.expect('}')
    return c
  }

  private parseMember(c: ClassDecl) {
    this.skipAnnotations()
    let isStatic = false
    if (this.eat('static')) isStatic = true
    const line = this.cur.line
    // constructores
    const isConst = this.is('const') && this.cur.k === 'kw' && this.peek(1).v === c.name
    const isFactory = this.is('factory')
    if (isConst || isFactory) this.p++
    if (this.cur.v === c.name && (this.is('(', 1) || this.is('.', 1))) {
      this.p++
      let cname: string | null = null
      if (this.eat('.')) cname = this.ident('el nombre del constructor')
      c.ctors.push(this.parseCtorRest(cname, isConst, isFactory, line))
      return
    }
    if (isConst || isFactory) this.err('Se esperaba el nombre de la clase después de const/factory para declarar un constructor.')
    // campos con modificador
    if (this.is('var') || this.is('final') || this.is('const') || this.is('late')) {
      const d = this.parseVarDecl() as Extract<Stmt, { k: 'vardecl' }>
      for (const it of d.decls) c.fields.push({ name: it.name, type: d.type, mod: d.mod, late: d.late, isStatic, init: it.init, line: it.line })
      return
    }
    // tipo opcional
    const save = this.p
    let ret: TypeNode | undefined = this.tryType() ?? undefined
    if (ret && !(this.isId() || this.is('operator'))) { this.p = save; ret = undefined }
    if (ret && (ret.name === 'get' || ret.name === 'set' || ret.name === 'operator') && this.isId() ) {
      // "get nombre" sin tipo: el parser leyó get como tipo
      this.p = save; ret = undefined
    }
    if (this.is('get') && this.isId(1) && !this.is('(', 1)) {
      this.p++
      c.methods.push(this.parseFunctionRest(ret, { getter: true, isStatic }))
      return
    }
    if (this.is('set') && this.isId(1) && this.is('(', 2)) {
      this.p++
      c.methods.push(this.parseFunctionRest(ret, { setter: true, isStatic }))
      return
    }
    if (this.is('operator')) {
      this.p++
      const op = this.cur.v
      if (!['==', '+', '-', '*', '/', '<', '>', '<=', '>=', '[]', '%', '~/'].includes(op) && !(op === '[' && this.is(']', 1))) this.err(`Operador no soportado para sobrecarga: ${op}`)
      this.p++
      let nombre = 'operator' + op
      if (op === '[') { this.expect(']'); nombre = 'operator[]' }
      const f = this.parseFunctionRest(ret, { name: nombre, isStatic })
      c.methods.push(f)
      return
    }
    if (this.isId() && this.is('(', 1)) {
      c.methods.push(this.parseFunctionRest(ret, { isStatic }))
      return
    }
    if (ret && this.isId()) {
      // campo con tipo: Tipo nombre [= valor], ...;
      this.p = save
      const d = this.parseVarDecl() as Extract<Stmt, { k: 'vardecl' }>
      for (const it of d.decls) c.fields.push({ name: it.name, type: d.type, mod: d.mod, late: d.late, isStatic, init: it.init, line: it.line })
      return
    }
    this.err(`No se esperaba ${desc(this.cur)} dentro de la clase ${c.name}. Se esperaba un campo, un constructor o un método.`)
  }

  private parseCtorRest(name: string | null, isConst: boolean, isFactory: boolean, line: number): CtorDecl {
    const params = this.parseParams(true)
    const ctor: CtorDecl = { name, params, inits: [], asserts: [], isArrow: false, isConst, isFactory, line }
    if (isFactory && this.eat('=')) this.err('Los constructores factory redirigidos (= Clase) no están soportados en este evaluador.')
    if (this.eat(':')) {
      do {
        const l = this.cur.line
        if (this.is('super')) {
          this.p++
          let n: string | null = null
          if (this.eat('.')) n = this.ident()
          ctor.superCall = { name: n, args: this.parseArgs(), line: l }
        } else if (this.is('this') && (this.is('(', 1) || (this.is('.', 1) && this.is('(', 3)))) {
          this.p++
          let n: string | null = null
          if (this.eat('.')) n = this.ident()
          ctor.redirect = { name: n, args: this.parseArgs(), line: l }
        } else if (this.is('assert')) {
          this.p++
          this.expect('(')
          const cond = this.parseExpr()
          let msg: Expr | undefined
          if (this.eat(',')) msg = this.parseExpr()
          this.expect(')')
          ctor.asserts.push({ cond, msg, line: l })
        } else {
          if (this.is('this')) { this.p++; this.expect('.') }
          const f = this.ident('el campo a inicializar')
          this.expect('=', 'lista de inicializadores')
          ctor.inits.push({ field: f, e: this.parseNoCascade(), line: l })
        }
      } while (this.eat(','))
    }
    if (this.eat(';')) return ctor
    if (this.is('=>')) {
      this.p++
      ctor.body = this.parseExpr()
      ctor.isArrow = true
      this.expect(';')
      return ctor
    }
    if (this.is('{')) { ctor.body = this.parseBlock(); return ctor }
    this.err(`Se esperaba ';' o '{' después del constructor.`)
  }

  private parseFunctionRest(ret: TypeNode | undefined, o: { getter?: boolean; setter?: boolean; isStatic?: boolean; name?: string } = {}): FunDecl {
    const line = this.cur.line
    const name = o.name ?? this.ident('el nombre de la función')
    const params: Params = o.getter ? { pos: [], opt: [], named: [] } : this.parseParams(false)
    const f: FunDecl = { name, ret, params, isArrow: false, isGetter: !!o.getter, isSetter: !!o.setter, isStatic: !!o.isStatic, isAbstract: false, isAsync: false, line }
    if (this.is('async')) { this.p++; f.isAsync = true; if (this.is('*')) this.err('Las funciones async* (Streams) no están soportadas en este evaluador. Usa Future con async/await.') }
    if (this.is('sync')) this.p++
    if (this.eat('=>')) {
      f.body = this.parseExpr()
      f.isArrow = true
      this.expect(';')
    } else if (this.is('{')) {
      f.body = this.parseBlock()
    } else if (this.eat(';')) {
      f.isAbstract = true
    } else {
      this.err(`Se esperaba '{' o '=>' para el cuerpo de ${name}.`)
    }
    return f
  }

  private parseParams(isCtor: boolean): Params {
    const ps: Params = { pos: [], opt: [], named: [] }
    this.expect('(')
    let modo: 'pos' | 'opt' | 'named' = 'pos'
    while (!this.is(')')) {
      if (this.is('[')) { if (modo !== 'pos') this.err('No se pueden mezclar parámetros opcionales [] y nombrados {} en la misma función.'); this.p++; modo = 'opt'; continue }
      if (this.is('{')) { if (modo !== 'pos') this.err('No se pueden mezclar parámetros opcionales [] y nombrados {} en la misma función.'); this.p++; modo = 'named'; continue }
      if (this.is(']') || this.is('}')) { this.p++; if (this.is(',')) this.p++; continue }
      this.skipAnnotations()
      const line = this.cur.line
      let required = false
      if (this.is('required')) {
        if (modo !== 'named') this.err("'required' solo puede usarse en parámetros nombrados (entre llaves {}).")
        this.p++
        required = true
      }
      if (this.is('final') || this.is('var')) this.err(`Los modificadores '${this.cur.v}' no se permiten en parámetros de funciones.`)
      let p: Param
      if (this.is('this') || this.is('super')) {
        const init = this.cur.v as 'this' | 'super'
        if (!isCtor) this.err(`'${init}.campo' solo puede usarse en parámetros de un constructor.`)
        this.p++
        this.expect('.')
        p = { name: this.ident('el nombre del campo'), init, required, line }
      } else if (this.looksTypedDecl()) {
        const type = this.parseType()
        p = { name: this.ident('el nombre del parámetro'), type, init: null, required, line }
      } else {
        p = { name: this.ident('el nombre del parámetro'), init: null, required, line }
      }
      if (this.eat('=') || (modo === 'named' && this.eat(':'))) {
        if (modo === 'pos') this.err('Solo los parámetros opcionales [] o nombrados {} pueden tener valor por defecto.')
        p.def = this.parseNoCascade()
      }
      ps[modo].push(p)
      if (!this.is(')') && !this.is(']') && !this.is('}')) this.expect(',', 'lista de parámetros')
    }
    this.expect(')')
    return ps
  }

  /* ---------- sentencias ---------- */
  parseBlock(): Stmt {
    const line = this.cur.line
    this.expect('{')
    const body: Stmt[] = []
    while (!this.is('}')) {
      if (this.cur.k === 'eof') this.err("Falta '}' para cerrar un bloque.", this.t[this.t.length - 1])
      body.push(this.parseStmt())
    }
    this.expect('}')
    return { k: 'block', body, line }
  }

  parseVarDecl(requireSemi = true): Stmt {
    const line = this.cur.line
    let late = false
    if (this.eat('late')) late = true
    let mod: 'var' | 'final' | 'const' | null = null
    if (this.is('var') || this.is('final') || this.is('const')) { mod = this.cur.v as 'var' | 'final' | 'const'; this.p++ }
    let type: TypeNode | undefined
    if (mod !== 'var' && this.looksTypedDecl()) type = this.parseType()
    if (mod === 'var' && this.looksTypedDecl()) this.err("No se puede usar 'var' junto con un tipo. Usa 'var x' o 'int x', no ambos.")
    if (!mod && !type) this.err('Se esperaba una declaración de variable.')
    const decls: VarItem[] = []
    do {
      const l = this.cur.line
      const name = this.ident('el nombre de la variable')
      let init: Expr | undefined
      if (this.eat('=')) init = this.parseExpr()
      decls.push({ name, init, line: l })
    } while (this.eat(','))
    if (requireSemi) this.expect(';')
    return { k: 'vardecl', mod, late, type, decls, line }
  }

  parseStmt(): Stmt {
    const t = this.cur
    const line = t.line
    if (this.is('{')) return this.parseBlock()
    if (this.is('var') || this.is('final') || this.is('const') || this.is('late')) return this.parseVarDecl()
    if (this.isId() && this.is(':', 1) && (this.is('for', 2) || this.is('while', 2) || this.is('do', 2))) {
      const label = this.ident()
      this.p++
      return { k: 'labeled', label, body: this.parseStmt(), line }
    }
    if (t.k === 'kw') {
      switch (t.v) {
        case 'if': {
          this.p++
          this.expect('(')
          const cond = this.parseExpr()
          let casePats: Pattern[] | undefined
          let caseGuard: Expr | undefined
          if (this.eat('case')) {
            casePats = this.parsePatterns()
            if (this.eat('when')) caseGuard = this.parseExpr()
          }
          this.expect(')')
          const then = this.parseStmt()
          let els: Stmt | undefined
          if (this.eat('else')) els = this.parseStmt()
          return casePats ? { k: 'if', cond, then, else: els, casePats, caseGuard, line } : { k: 'if', cond, then, else: els, line }
        }
        case 'for': return this.parseFor()
        case 'while': {
          this.p++
          this.expect('(')
          const cond = this.parseExpr()
          this.expect(')')
          return { k: 'while', cond, body: this.parseStmt(), line }
        }
        case 'do': {
          this.p++
          const body = this.parseStmt()
          this.expect('while')
          this.expect('(')
          const cond = this.parseExpr()
          this.expect(')')
          this.expect(';')
          return { k: 'do', body, cond, line }
        }
        case 'break': case 'continue': {
          this.p++
          let label: string | undefined
          if (this.isId()) label = this.ident()
          this.expect(';')
          return { k: t.v, label, line }
        }
        case 'return': {
          this.p++
          if (this.eat(';')) return { k: 'return', line }
          const e = this.parseExpr()
          this.expect(';')
          return { k: 'return', e, line }
        }
        case 'rethrow': this.p++; this.expect(';'); return { k: 'rethrow', line }
        case 'switch': return this.parseSwitchStmt()
        case 'try': return this.parseTry()
        case 'assert': {
          this.p++
          this.expect('(')
          const cond = this.parseExpr()
          let msg: Expr | undefined
          if (this.eat(',')) msg = this.parseExpr()
          this.expect(')')
          this.expect(';')
          return { k: 'assert', cond, msg, line }
        }
        case 'class': this.err('Las clases deben declararse fuera de las funciones (en el nivel superior del archivo).')
        // eslint-disable-next-line no-fallthrough
        case 'else': this.err("'else' sin un 'if' previo. Revisa las llaves.")
      }
    }
    // declaración con tipo o función local
    if (this.looksTypedDecl()) {
      const save = this.p
      const type = this.parseType()
      if (this.isId() && this.is('(', 1)) return { k: 'fun', decl: this.parseFunctionRest(type), line }
      this.p = save
      return this.parseVarDecl()
    }
    const e = this.parseExpr()
    this.expect(';')
    return { k: 'expr', e, line }
  }

  private parseFor(): Stmt {
    const line = this.cur.line
    this.expect('for')
    if (this.is('await')) this.err('await for no está soportado en este evaluador.')
    this.expect('(')
    // for-in
    const save = this.p
    let mod: 'var' | 'final' | null = null
    if (this.is('var') || this.is('final')) { mod = this.cur.v as 'var' | 'final'; this.p++ }
    let type: TypeNode | undefined
    if (this.looksTypedDecl()) type = this.parseType()
    if (this.isId() && this.is('in', 1) && (mod || type)) {
      const name = this.ident()
      this.p++
      const iter = this.parseExpr()
      this.expect(')')
      return { k: 'forin', mod, type, name, iter, body: this.parseStmt(), line }
    }
    if (this.isId() && this.is('in', 1)) this.err('En un for-in debes declarar la variable: for (var x in lista).')
    this.p = save
    let init: Stmt | undefined
    if (!this.is(';')) {
      if (this.is('var') || this.is('final') || this.looksTypedDecl()) init = this.parseVarDecl(false)
      else init = { k: 'expr', e: this.parseExpr(), line }
    }
    this.expect(';', 'for: inicialización')
    let cond: Expr | undefined
    if (!this.is(';')) cond = this.parseExpr()
    this.expect(';', 'for: condición')
    const update: Expr[] = []
    if (!this.is(')')) { update.push(this.parseExpr()); while (this.eat(',')) update.push(this.parseExpr()) }
    this.expect(')')
    return { k: 'for', init, cond, update, body: this.parseStmt(), line }
  }

  private parsePattern(): Pattern {
    const p = this.parsePatternPrimario()
    // patrón null-check: subpatrón?
    if (this.is('?') && ['=>', ',', '}', ']', ')', ':', 'when', '||'].some((v) => this.is(v, 1))) {
      const line = this.cur.line
      this.p++
      return { k: 'nullcheck', pat: p, line }
    }
    return p
  }
  private parsePatternPrimario(): Pattern {
    const line = this.cur.line
    if (this.isId() && this.cur.v === '_' ) { this.p++; return { k: 'wild' } }
    // patrón de mapa: {'clave': subpatrón, ...}
    if (this.is('{')) {
      this.p++
      const entries: { key: Expr; pat: Pattern }[] = []
      while (!this.is('}')) {
        if (this.is('...')) this.err('El patrón de resto (...) en mapas no está soportado en este evaluador.')
        const key = this.parseAdditive()
        this.expect(':', 'patrón de mapa (clave: subpatrón)')
        entries.push({ key, pat: this.parsePattern() })
        if (!this.is('}')) this.expect(',', 'patrón de mapa')
      }
      this.expect('}')
      return { k: 'map', entries, line }
    }
    // patrón de lista: [p1, p2]
    if (this.is('[')) {
      this.p++
      const elems: Pattern[] = []
      while (!this.is(']')) {
        if (this.is('...')) this.err('El patrón de resto (...) en listas no está soportado en este evaluador.')
        elems.push(this.parsePattern())
        if (!this.is(']')) this.expect(',', 'patrón de lista')
      }
      this.expect(']')
      return { k: 'list', elems, line }
    }
    // var x / final x / final Tipo x
    if (this.is('var') || this.is('final')) {
      const fin = this.cur.v === 'final'
      this.p++
      if (this.looksTypedDecl()) {
        const type = this.parseType()
        const b = this.ident('el nombre de la variable del patrón')
        return b === '_' ? { k: 'type', type } : { k: 'type', type, bind: b }
      }
      return { k: 'var', bind: this.ident('el nombre de la variable del patrón'), final: fin, line }
    }
    // patrón de tipo: int n / String s / int _
    if (this.looksTypedDecl()) {
      const save = this.p
      const type = this.parseType()
      if (this.isId() && !this.is('.', 1)) { const b = this.ident(); return b === '_' ? { k: 'type', type } : { k: 'type', type, bind: b } }
      this.p = save
    }
    return { k: 'const', e: this.parseAdditive() }
  }
  private parsePatterns(): Pattern[] {
    const pats = [this.parsePattern()]
    while (this.eat('||')) pats.push(this.parsePattern())
    return pats
  }

  private parseSwitchStmt(): Stmt {
    const line = this.cur.line
    this.expect('switch')
    this.expect('(')
    const subject = this.parseExpr()
    this.expect(')')
    this.expect('{')
    const cases: SwitchCase[] = []
    while (!this.is('}')) {
      const l = this.cur.line
      let pats: Pattern[] = []
      let isDefault = false
      let guard: Expr | undefined
      if (this.eat('default')) { isDefault = true }
      else {
        this.expect('case')
        pats = this.parsePatterns()
        if (this.eat('when')) guard = this.parseExpr()
      }
      this.expect(':', 'switch')
      const body: Stmt[] = []
      while (!this.is('case') && !this.is('default') && !this.is('}')) body.push(this.parseStmt())
      cases.push({ pats, guard, body, isDefault, line: l })
    }
    this.expect('}')
    return { k: 'switch', subject, cases, line }
  }

  private parseTry(): Stmt {
    const line = this.cur.line
    this.expect('try')
    const body = this.parseBlock()
    const catches: CatchClause[] = []
    while (this.is('on') || this.is('catch')) {
      const l = this.cur.line
      const cc: CatchClause = { body: { k: 'block', body: [], line: l }, line: l }
      if (this.eat('on')) cc.type = this.parseType()
      if (this.eat('catch')) {
        this.expect('(')
        cc.ex = this.ident()
        if (this.eat(',')) cc.st = this.ident()
        this.expect(')')
      }
      cc.body = this.parseBlock()
      catches.push(cc)
    }
    let fin: Stmt | undefined
    if (this.eat('finally')) fin = this.parseBlock()
    if (!catches.length && !fin) this.err("Un 'try' necesita al menos un 'catch', 'on' o 'finally'.")
    return { k: 'try', body, catches, fin, line }
  }

  /* ---------- expresiones ---------- */
  parseExpr(): Expr {
    if (this.is('throw')) {
      const line = this.cur.line
      this.p++
      return { k: 'throw', e: this.parseExpr(), line }
    }
    const left = this.parseConditional()
    if (this.is('..') || this.is('?..')) return this.parseCascade(left)
    const t = this.cur
    if (t.k === 'op' && ASIGNACIONES.has(t.v)) {
      if (!['id', 'member', 'index'].includes(left.k)) this.err('El lado izquierdo de la asignación no es asignable.')
      this.p++
      return { k: 'assign', op: t.v, target: left, value: this.parseExpr(), line: t.line }
    }
    return left
  }
  private parseNoCascade(): Expr {
    const left = this.parseConditional()
    const t = this.cur
    if (t.k === 'op' && ASIGNACIONES.has(t.v) && ['id', 'member', 'index'].includes(left.k)) {
      this.p++
      return { k: 'assign', op: t.v, target: left, value: this.parseNoCascade(), line: t.line }
    }
    return left
  }
  private parseCascade(target: Expr): Expr {
    const line = this.cur.line
    const nullSafe = this.is('?..')
    const sections: CascadeSec[] = []
    while (this.is('..') || this.is('?..')) {
      this.p++
      const l = this.cur.line
      const name = this.ident('un miembro después de ..')
      if (this.is('(')) sections.push({ name, kind: 'call', args: this.parseArgs(), line: l })
      else if (this.cur.k === 'op' && ASIGNACIONES.has(this.cur.v)) {
        const op = this.cur.v
        this.p++
        sections.push({ name, kind: 'assign', op, value: this.parseConditional(), line: l })
      } else sections.push({ name, kind: 'get', line: l })
    }
    return { k: 'cascade', target, sections, nullSafe, line }
  }
  private parseConditional(): Expr {
    const c = this.parseIfNull()
    if (this.is('?')) {
      const line = this.cur.line
      this.p++
      const a = this.parseNoCascade()
      this.expect(':', 'operador ternario ? :')
      const b = this.parseNoCascade()
      return { k: 'cond', c, a, b, line }
    }
    return c
  }
  private parseIfNull(): Expr {
    let l = this.parseOr()
    while (this.is('??')) { const line = this.cur.line; this.p++; l = { k: 'logic', op: '??', l, r: this.parseOr(), line } }
    return l
  }
  private parseOr(): Expr {
    let l = this.parseAnd()
    while (this.is('||')) { const line = this.cur.line; this.p++; l = { k: 'logic', op: '||', l, r: this.parseAnd(), line } }
    return l
  }
  private parseAnd(): Expr {
    let l = this.parseEquality()
    while (this.is('&&')) { const line = this.cur.line; this.p++; l = { k: 'logic', op: '&&', l, r: this.parseEquality(), line } }
    return l
  }
  private parseEquality(): Expr {
    let l = this.parseRelational()
    while (this.is('==') || this.is('!=')) { const t = this.cur; this.p++; l = { k: 'bin', op: t.v, l, r: this.parseRelational(), line: t.line } }
    return l
  }
  private parseRelational(): Expr {
    let l = this.parseBitOr()
    for (;;) {
      const t = this.cur
      if (this.is('<') || this.is('>') || this.is('<=') || this.is('>=')) { this.p++; l = { k: 'bin', op: t.v, l, r: this.parseBitOr(), line: t.line }; continue }
      if (this.is('is')) {
        this.p++
        const neg = this.eat('!')
        l = { k: 'is', e: l, type: this.parseType(), neg, line: t.line }
        continue
      }
      if (this.is('as')) { this.p++; l = { k: 'as', e: l, type: this.parseType(), line: t.line }; continue }
      return l
    }
  }
  private parseBitOr(): Expr {
    let l = this.parseAdditive()
    while ((this.is('|') || this.is('&') || this.is('^') || this.is('<<')) ) { const t = this.cur; this.p++; l = { k: 'bin', op: t.v, l, r: this.parseAdditive(), line: t.line } }
    return l
  }
  private parseAdditive(): Expr {
    let l = this.parseMultiplicative()
    while (this.is('+') || this.is('-')) { const t = this.cur; this.p++; l = { k: 'bin', op: t.v, l, r: this.parseMultiplicative(), line: t.line } }
    return l
  }
  private parseMultiplicative(): Expr {
    let l = this.parseUnary()
    while (this.is('*') || this.is('/') || this.is('%') || this.is('~/')) { const t = this.cur; this.p++; l = { k: 'bin', op: t.v, l, r: this.parseUnary(), line: t.line } }
    return l
  }
  private parseUnary(): Expr {
    const t = this.cur
    if (this.is('-') || this.is('!') || this.is('~')) { this.p++; return { k: 'unary', op: t.v as '-' | '!' | '~', e: this.parseUnary(), line: t.line } }
    if (this.is('++') || this.is('--')) { this.p++; return { k: 'unary', op: t.v as '++' | '--', e: this.parseUnary(), line: t.line } }
    if (this.is('await')) { this.p++; return { k: 'await', e: this.parseUnary(), line: t.line } }
    return this.parsePostfix(this.parsePrimary())
  }
  private parsePostfix(e: Expr): Expr {
    for (;;) {
      const t = this.cur
      if (this.is('(')) { e = { k: 'call', callee: e, args: this.parseArgs(), line: t.line }; continue }
      if (this.is('.')) {
        this.p++
        e = { k: 'member', obj: e, name: this.ident('un miembro después del punto'), nullSafe: false, line: t.line }
        // método genérico: lista.cast<Tipo>()
        if (this.is('<')) {
          const save = this.p
          try {
            this.p++
            const targs = [this.parseType()]
            while (this.eat(',')) targs.push(this.parseType())
            if (this.eat('>') && this.is('(')) { e = { k: 'call', callee: e, args: this.parseArgs(), typeArgs: targs, line: t.line }; continue }
          } catch { /* no era genérico */ }
          this.p = save
        }
        continue
      }
      if (this.is('?.')) { this.p++; e = { k: 'member', obj: e, name: this.ident('un miembro después de ?.'), nullSafe: true, line: t.line }; continue }
      if (this.is('[')) { this.p++; const index = this.parseExpr(); this.expect(']'); e = { k: 'index', obj: e, index, line: t.line }; continue }
      if (this.is('!') && !this.is('=', 1)) { this.p++; e = { k: 'bang', e, line: t.line }; continue }
      if (this.is('++') || this.is('--')) { this.p++; e = { k: 'postfix', op: t.v as '++' | '--', e, line: t.line }; continue }
      return e
    }
  }
  private parseArgs(): Arg[] {
    this.expect('(')
    const args: Arg[] = []
    while (!this.is(')')) {
      if (this.isId() && this.is(':', 1)) {
        const name = this.ident()
        this.p++
        args.push({ name, e: this.parseExpr() })
      } else args.push({ e: this.parseExpr() })
      if (!this.is(')')) this.expect(',', 'lista de argumentos')
    }
    this.expect(')')
    return args
  }
  private isLambdaAhead(): boolean {
    // estamos en '(' : buscar ')' correspondiente y ver si sigue => o {
    let prof = 0
    let j = this.p
    for (; j < this.t.length; j++) {
      const tk = this.t[j] as Token
      if (tk.k === 'op' && (tk.v === '(')) prof++
      if (tk.k === 'op' && (tk.v === ')')) { prof--; if (prof === 0) break }
      if (tk.k === 'eof') return false
    }
    const nx = this.t[j + 1]
    return !!nx && ((nx.k === 'op' && (nx.v === '=>' || nx.v === '{')) || (nx.k === 'kw' && nx.v === 'async'))
  }
  private parsePrimary(): Expr {
    const t = this.cur
    const line = t.line
    if (t.k === 'num') { this.p++; return { k: 'num', v: Number(t.v), isInt: !t.dbl, line } }
    if (t.k === 'str') {
      const parts: (string | Expr)[] = []
      const pushStr = (tok: Token) => {
        for (const pt of tok.parts ?? []) {
          if (typeof pt === 'string') parts.push(pt)
          else {
            const sub = new Parser(tokenizar(pt.src, pt.line, pt.col), this.prefijos)
            const e = sub.parseExpr()
            if (sub.cur.k !== 'eof') throw new DartError('compilacion', `Expresión no válida dentro de \${...}.`, pt.line)
            parts.push(e)
          }
        }
      }
      this.p++
      pushStr(t)
      while (this.cur.k === 'str') { pushStr(this.cur); this.p++ } // concatenación de literales adyacentes
      return { k: 'str', parts, line }
    }
    if (t.k === 'kw') {
      switch (t.v) {
        case 'true': case 'false': this.p++; return { k: 'bool', v: t.v === 'true', line }
        case 'null': this.p++; return { k: 'null', line }
        case 'this': this.p++; return { k: 'this', line }
        case 'super': this.p++; return { k: 'super', line }
        case 'new': this.p++; return this.parsePrimary()
        case 'const': {
          this.p++
          const e = this.parsePostfixNoCallChain()
          if (e.k === 'list' || e.k === 'mapset') e.isConst = true
          if (e.k === 'call') e.isConst = true
          return e
        }
        case 'switch': return this.parseSwitchExpr()
      }
    }
    if (this.is('(')) {
      if (this.isLambdaAhead()) return this.parseLambda()
      this.p++
      const e = this.parseExpr()
      if (this.is(',')) this.err('Los records (a, b) no están soportados en este evaluador.')
      this.expect(')')
      return e
    }
    if (this.is('[')) return this.parseList()
    if (this.is('{')) return this.parseMapSet()
    if (this.is('<')) {
      // literal con tipo: <int>[...] o <String, int>{...}
      this.p++
      const args = [this.parseType()]
      while (this.eat(',')) args.push(this.parseType())
      this.expect('>')
      if (this.is('[')) { const l = this.parseList(); if (l.k === 'list') l.typeArg = args[0]; return l }
      if (this.is('{')) { const m = this.parseMapSet(); if (m.k === 'mapset') m.typeArgs = args; return m }
      this.err('Se esperaba [ o { después de los argumentos de tipo.')
    }
    if (this.isId()) {
      const name = this.ident()
      // miembro de una librería importada con prefijo: http.get, http.Response
      if (this.prefijos.has(name) && this.is('.') && this.isId(1)) {
        this.p++
        const miembro = this.ident()
        return { k: 'id', name: miembro, prefix: name, line }
      }
      // Constructor/llamada genérica: List<int>.filled(...), Set<String>()
      if (this.is('<')) {
        const save = this.p
        try {
          this.p++
          const targs = [this.parseType()]
          while (this.eat(',')) targs.push(this.parseType())
          if (this.eat('>') && (this.is('(') || this.is('.'))) {
            let callee: Expr = { k: 'id', name, line }
            if (this.eat('.')) callee = { k: 'member', obj: callee, name: this.ident(), nullSafe: false, line }
            return { k: 'call', callee, args: this.parseArgs(), typeArgs: targs, line }
          }
        } catch { /* no era genérico */ }
        this.p = save
      }
      return { k: 'id', name, line }
    }
    if (this.is('.')) this.err('La sintaxis abreviada .valor (dot shorthand) no está soportada; escribe el nombre completo, p. ej. Color.rojo.')
    this.err(`Se esperaba una expresión pero se encontró ${desc(t)}.`)
  }
  private parsePostfixNoCallChain(): Expr {
    return this.parsePostfix(this.parsePrimary())
  }
  private parseLambda(): Expr {
    const line = this.cur.line
    const params = this.parseParams(false)
    let isAsync = false
    if (this.is('async')) { this.p++; isAsync = true; if (this.is('*')) this.err('Las funciones async* (Streams) no están soportadas en este evaluador.') }
    if (this.eat('=>')) return { k: 'lambda', params, body: this.parseNoCascade(), isArrow: true, isAsync, line }
    return { k: 'lambda', params, body: this.parseBlock(), isArrow: false, isAsync, line }
  }
  private parseList(): Expr {
    const line = this.cur.line
    this.expect('[')
    const elems: CollElem[] = []
    while (!this.is(']')) {
      elems.push(this.parseCollElem(false))
      if (!this.is(']')) this.expect(',', 'lista')
    }
    this.expect(']')
    return { k: 'list', elems, isConst: false, line }
  }
  private parseMapSet(): Expr {
    const line = this.cur.line
    this.expect('{')
    const elems: CollElem[] = []
    while (!this.is('}')) {
      elems.push(this.parseCollElem(true))
      if (!this.is('}')) this.expect(',', 'mapa o conjunto')
    }
    this.expect('}')
    return { k: 'mapset', elems, isConst: false, line }
  }
  private parseCollElem(allowEntry: boolean): CollElem {
    const line = this.cur.line
    if (this.is('...') || this.is('...?')) { const nullAware = this.cur.v === '...?'; this.p++; return { k: 'spread', e: this.parseExpr(), nullAware } }
    if (this.is('if')) {
      this.p++
      this.expect('(')
      const cond = this.parseExpr()
      this.expect(')')
      const then = this.parseCollElem(allowEntry)
      let els: CollElem | undefined
      if (this.eat('else')) els = this.parseCollElem(allowEntry)
      return { k: 'if', cond, then, else: els }
    }
    if (this.is('for')) {
      this.p++
      this.expect('(')
      if (this.is('var') || this.is('final')) this.p++
      let type: TypeNode | undefined
      if (this.looksTypedDecl()) type = this.parseType()
      const name = this.ident()
      this.expect('in', 'for dentro de una colección (solo se admite for-in)')
      const iter = this.parseExpr()
      this.expect(')')
      return { k: 'for', name, type, iter, body: this.parseCollElem(allowEntry), line }
    }
    const e = this.parseExpr()
    if (allowEntry && this.eat(':')) return { k: 'entry', key: e, val: this.parseExpr() }
    return { k: 'expr', e }
  }
  private parseSwitchExpr(): Expr {
    const line = this.cur.line
    this.expect('switch')
    this.expect('(')
    const subject = this.parseExpr()
    this.expect(')')
    this.expect('{')
    const cases: { pats: Pattern[]; guard?: Expr; body: Expr }[] = []
    while (!this.is('}')) {
      if (this.is('case')) this.err("En una expresión switch no se escribe 'case': usa patrón => valor.")
      if (this.is('default')) this.err("En una expresión switch el caso por defecto se escribe '_ =>', no 'default'.")
      const pats = this.parsePatterns()
      let guard: Expr | undefined
      if (this.eat('when')) guard = this.parseExpr()
      this.expect('=>', 'expresión switch')
      cases.push({ pats, guard, body: this.parseExpr() })
      if (!this.is('}')) this.expect(',', 'expresión switch')
    }
    this.expect('}')
    return { k: 'switchExpr', subject, cases, line }
  }
}

export function parsear(src: string): Program {
  const p = new Parser(tokenizar(src))
  return p.parseProgram()
}
