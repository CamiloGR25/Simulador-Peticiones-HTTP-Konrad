/* Árbol de sintaxis abstracta (AST) del subconjunto de Dart. */

export interface TypeNode { name: string; args: TypeNode[]; nullable: boolean; line: number; prefix?: string }

export type Expr =
  | { k: 'num'; v: number; isInt: boolean; line: number }
  | { k: 'str'; parts: (string | Expr)[]; line: number }
  | { k: 'bool'; v: boolean; line: number }
  | { k: 'null'; line: number }
  | { k: 'id'; name: string; line: number; prefix?: string }
  | { k: 'this'; line: number }
  | { k: 'super'; line: number }
  | { k: 'list'; elems: CollElem[]; typeArg?: TypeNode; isConst: boolean; line: number }
  | { k: 'mapset'; elems: CollElem[]; typeArgs?: TypeNode[]; isConst: boolean; line: number }
  | { k: 'unary'; op: '-' | '!' | '++' | '--' | '~'; e: Expr; line: number }
  | { k: 'postfix'; op: '++' | '--'; e: Expr; line: number }
  | { k: 'bin'; op: string; l: Expr; r: Expr; line: number }
  | { k: 'logic'; op: '&&' | '||' | '??'; l: Expr; r: Expr; line: number }
  | { k: 'cond'; c: Expr; a: Expr; b: Expr; line: number }
  | { k: 'assign'; op: string; target: Expr; value: Expr; line: number }
  | { k: 'is'; e: Expr; type: TypeNode; neg: boolean; line: number }
  | { k: 'as'; e: Expr; type: TypeNode; line: number }
  | { k: 'member'; obj: Expr; name: string; nullSafe: boolean; line: number }
  | { k: 'index'; obj: Expr; index: Expr; line: number }
  | { k: 'call'; callee: Expr; args: Arg[]; typeArgs?: TypeNode[]; isConst?: boolean; line: number }
  | { k: 'bang'; e: Expr; line: number }
  | { k: 'lambda'; params: Params; body: Stmt | Expr; isArrow: boolean; isAsync?: boolean; line: number }
  | { k: 'cascade'; target: Expr; sections: CascadeSec[]; nullSafe: boolean; line: number }
  | { k: 'switchExpr'; subject: Expr; cases: { pats: Pattern[]; guard?: Expr; body: Expr }[]; line: number }
  | { k: 'throw'; e: Expr; line: number }
  | { k: 'await'; e: Expr; line: number }
  /** Valor ya calculado (uso interno del intérprete asíncrono). */
  | { k: 'valor'; v: unknown; line: number }

export interface CascadeSec { name: string; kind: 'assign' | 'call' | 'get'; args?: Arg[]; value?: Expr; op?: string; line: number }
export interface Arg { name?: string; e: Expr }

export type CollElem =
  | { k: 'expr'; e: Expr }
  | { k: 'entry'; key: Expr; val: Expr }
  | { k: 'spread'; e: Expr; nullAware: boolean }
  | { k: 'if'; cond: Expr; then: CollElem; else?: CollElem }
  | { k: 'for'; name: string; type?: TypeNode; iter: Expr; body: CollElem; line: number }

export type Pattern =
  | { k: 'const'; e: Expr }
  | { k: 'wild' }
  | { k: 'type'; type: TypeNode; bind?: string }
  | { k: 'var'; bind: string; final: boolean; line: number }
  | { k: 'map'; entries: { key: Expr; pat: Pattern }[]; line: number }
  | { k: 'list'; elems: Pattern[]; line: number }
  | { k: 'nullcheck'; pat: Pattern; line: number }

export interface Param {
  name: string
  type?: TypeNode
  init: 'this' | 'super' | null
  def?: Expr
  required: boolean
  line: number
}
export interface Params { pos: Param[]; opt: Param[]; named: Param[] }

export type Stmt =
  | { k: 'block'; body: Stmt[]; line: number }
  | { k: 'vardecl'; mod: 'var' | 'final' | 'const' | null; late: boolean; type?: TypeNode; decls: VarItem[]; line: number }
  | { k: 'expr'; e: Expr; line: number }
  | { k: 'if'; cond: Expr; then: Stmt; else?: Stmt; casePats?: Pattern[]; caseGuard?: Expr; line: number }
  | { k: 'for'; init?: Stmt; cond?: Expr; update: Expr[]; body: Stmt; line: number }
  | { k: 'forin'; mod: 'var' | 'final' | null; type?: TypeNode; name: string; iter: Expr; body: Stmt; line: number }
  | { k: 'while'; cond: Expr; body: Stmt; line: number }
  | { k: 'do'; body: Stmt; cond: Expr; line: number }
  | { k: 'break'; label?: string; line: number }
  | { k: 'continue'; label?: string; line: number }
  | { k: 'return'; e?: Expr; line: number }
  | { k: 'switch'; subject: Expr; cases: SwitchCase[]; line: number }
  | { k: 'try'; body: Stmt; catches: CatchClause[]; fin?: Stmt; line: number }
  | { k: 'assert'; cond: Expr; msg?: Expr; line: number }
  | { k: 'fun'; decl: FunDecl; line: number }
  | { k: 'rethrow'; line: number }
  | { k: 'labeled'; label: string; body: Stmt; line: number }

export interface VarItem { name: string; init?: Expr; line: number; inferido?: string }
export interface SwitchCase { pats: Pattern[]; guard?: Expr; body: Stmt[]; isDefault: boolean; line: number }
export interface CatchClause { type?: TypeNode; ex?: string; st?: string; body: Stmt; line: number }

export interface FunDecl {
  name: string
  ret?: TypeNode
  params: Params
  body?: Stmt | Expr
  isArrow: boolean
  isGetter: boolean
  isSetter: boolean
  isStatic: boolean
  isAbstract: boolean
  isAsync: boolean
  line: number
}

export interface FieldDecl {
  name: string
  type?: TypeNode
  mod: 'var' | 'final' | 'const' | null
  late: boolean
  isStatic: boolean
  init?: Expr
  line: number
}

export interface CtorDecl {
  name: string | null
  params: Params
  inits: { field: string; e: Expr; line: number }[]
  asserts: { cond: Expr; msg?: Expr; line: number }[]
  superCall?: { name: string | null; args: Arg[]; line: number }
  redirect?: { name: string | null; args: Arg[]; line: number }
  body?: Stmt | Expr
  isArrow: boolean
  isConst: boolean
  isFactory: boolean
  line: number
}

export interface ClassDecl {
  name: string
  sup?: TypeNode
  ifaces: TypeNode[]
  mixins: TypeNode[]
  onTypes: TypeNode[]
  isAbstract: boolean
  isMixin: boolean
  modifiers: string[]
  fields: FieldDecl[]
  ctors: CtorDecl[]
  methods: FunDecl[]
  line: number
}

export interface EnumDecl { name: string; values: string[]; line: number }

export interface Program {
  funcs: FunDecl[]
  classes: ClassDecl[]
  enums: EnumDecl[]
  globals: Extract<Stmt, { k: 'vardecl' }>[]
  imports: string[]
  /** Prefijos de importación: prefijo → uri (import '...' as prefijo). */
  prefijos: Record<string, string>
}
