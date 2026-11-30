/* Analizador léxico de un subconjunto de Dart 3. */

export type TipoError = 'compilacion' | 'ejecucion'

export class DartError extends Error {
  tipo: TipoError
  linea?: number
  constructor(tipo: TipoError, mensaje: string, linea?: number) {
    super(mensaje)
    this.tipo = tipo
    this.linea = linea
  }
}

export type TokKind = 'id' | 'kw' | 'num' | 'str' | 'op' | 'eof'
export interface ParteInterp { src: string; line: number; col: number }
export interface Token {
  k: TokKind
  v: string
  line: number
  col: number
  /** Para cadenas: partes literales y expresiones interpoladas. */
  parts?: (string | ParteInterp)[]
  /** Para números: true si es double. */
  dbl?: boolean
}

export const KEYWORDS = new Set([
  'var', 'final', 'const', 'late', 'void', 'if', 'else', 'for', 'in', 'while', 'do', 'break', 'continue',
  'return', 'class', 'extends', 'implements', 'with', 'abstract', 'new', 'this', 'super', 'null', 'true',
  'false', 'is', 'as', 'switch', 'case', 'default', 'static', 'required', 'throw', 'try', 'catch', 'on',
  'finally', 'enum', 'mixin', 'assert', 'factory', 'operator', 'get', 'set', 'import', 'async', 'await',
  'rethrow', 'sealed', 'base', 'interface', 'covariant', 'yield', 'when',
])
/** Palabras que pueden usarse también como identificadores (contextuales). */
export const CONTEXTUAL = new Set(['get', 'set', 'on', 'required', 'async', 'sealed', 'base', 'interface', 'mixin', 'factory', 'operator', 'covariant', 'when', 'abstract', 'static', 'import', 'late', 'yield', 'await'])

const OPS = [
  '>>>=', '...?', '~/=', '??=', '...', '?..', '<<=', '>>=',
  '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '++', '--', '+=', '-=', '*=', '/=', '%=', '=>', '..', '~/', '<<', '|=', '&=', '^=',
  '+', '-', '*', '/', '%', '=', '<', '>', '!', '?', ':', ';', ',', '.', '(', ')', '[', ']', '{', '}', '@', '&', '|', '^', '~', '#',
]

const esIdIni = (c: string) => /[A-Za-z_$]/.test(c)
const esId = (c: string) => /[A-Za-z0-9_$]/.test(c)

export function tokenizar(src: string, lineaBase = 1, colBase = 1): Token[] {
  const toks: Token[] = []
  let i = 0
  let line = lineaBase
  let col = colBase
  const n = src.length
  const avanzar = (k = 1) => {
    for (let j = 0; j < k; j++) {
      if (src[i] === '\n') { line++; col = 1 } else col++
      i++
    }
  }
  while (i < n) {
    const c = src[i] as string
    // espacios
    if (c === ' ' || c === '\t' || c === '\r' || c === '\n') { avanzar(); continue }
    // comentarios
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') avanzar(); continue }
    if (c === '/' && src[i + 1] === '*') {
      const l0 = line
      avanzar(2)
      let prof = 1
      while (i < n && prof > 0) {
        if (src[i] === '/' && src[i + 1] === '*') { prof++; avanzar(2) } else if (src[i] === '*' && src[i + 1] === '/') { prof--; avanzar(2) } else avanzar()
      }
      if (prof > 0) throw new DartError('compilacion', 'Comentario /* sin cerrar.', l0)
      continue
    }
    const l = line, co = col
    // números
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      let s = ''
      let dbl = false
      if (c === '0' && (src[i + 1] === 'x' || src[i + 1] === 'X')) {
        avanzar(2)
        while (i < n && /[0-9a-fA-F_]/.test(src[i] as string)) { s += src[i]; avanzar() }
        toks.push({ k: 'num', v: String(parseInt(s.replace(/_/g, ''), 16)), line: l, col: co })
        continue
      }
      while (i < n && /[0-9_]/.test(src[i] as string)) { s += src[i]; avanzar() }
      if (src[i] === '.' && /[0-9]/.test(src[i + 1] ?? '')) {
        dbl = true; s += '.'; avanzar()
        while (i < n && /[0-9_]/.test(src[i] as string)) { s += src[i]; avanzar() }
      }
      if ((src[i] === 'e' || src[i] === 'E') && /[0-9+-]/.test(src[i + 1] ?? '')) {
        dbl = true; s += 'e'; avanzar()
        if (src[i] === '+' || src[i] === '-') { s += src[i]; avanzar() }
        while (i < n && /[0-9]/.test(src[i] as string)) { s += src[i]; avanzar() }
      }
      toks.push({ k: 'num', v: s.replace(/_/g, ''), line: l, col: co, dbl })
      continue
    }
    // cadenas (incluye raw r'...')
    if (c === "'" || c === '"' || (c === 'r' && (src[i + 1] === "'" || src[i + 1] === '"'))) {
      let raw = false
      if (c === 'r') { raw = true; avanzar() }
      const q = src[i] as string
      const triple = src[i + 1] === q && src[i + 2] === q
      avanzar(triple ? 3 : 1)
      const parts: (string | ParteInterp)[] = []
      let buf = ''
      let cerrada = false
      while (i < n) {
        const ch = src[i] as string
        if (triple ? (ch === q && src[i + 1] === q && src[i + 2] === q) : ch === q) { avanzar(triple ? 3 : 1); cerrada = true; break }
        if (!triple && ch === '\n') break
        if (ch === '\\' && !raw) {
          const e = src[i + 1] ?? ''
          const mapa: Record<string, string> = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', $: '$', b: '\b' }
          if (e === 'u') {
            avanzar(2)
            let hex = ''
            if (src[i] === '{') { avanzar(); while (i < n && src[i] !== '}') { hex += src[i]; avanzar() } avanzar() } else { hex = src.substr(i, 4); avanzar(4) }
            buf += String.fromCodePoint(parseInt(hex, 16) || 0)
            continue
          }
          buf += mapa[e] ?? e
          avanzar(2)
          continue
        }
        if (ch === '$' && !raw) {
          if (src[i + 1] === '{') {
            if (buf) { parts.push(buf); buf = '' }
            avanzar(2)
            const el = line, ec = col
            let prof = 1
            let exp = ''
            while (i < n) {
              const x = src[i] as string
              if (x === '{') prof++
              if (x === '}') { prof--; if (prof === 0) break }
              if (x === "'" || x === '"') { // cadena anidada simple
                exp += x; avanzar()
                while (i < n && src[i] !== x) { exp += src[i]; avanzar() }
              }
              exp += src[i]; avanzar()
            }
            avanzar()
            if (!exp.trim()) throw new DartError('compilacion', 'Interpolación vacía: ${} necesita una expresión.', el)
            parts.push({ src: exp, line: el, col: ec })
            continue
          }
          if (esIdIni(src[i + 1] ?? '') && src[i + 1] !== '$') {
            if (buf) { parts.push(buf); buf = '' }
            avanzar()
            const el = line, ec = col
            let id = ''
            while (i < n && /[A-Za-z0-9_]/.test(src[i] as string)) { id += src[i]; avanzar() }
            parts.push({ src: id, line: el, col: ec })
            continue
          }
        }
        buf += ch
        avanzar()
      }
      if (!cerrada) throw new DartError('compilacion', 'Cadena de texto sin cerrar: falta la comilla de cierre.', l)
      if (buf || parts.length === 0) parts.push(buf)
      toks.push({ k: 'str', v: '', line: l, col: co, parts })
      continue
    }
    // identificadores y palabras clave
    if (esIdIni(c)) {
      let s = ''
      while (i < n && esId(src[i] as string)) { s += src[i]; avanzar() }
      toks.push({ k: KEYWORDS.has(s) ? 'kw' : 'id', v: s, line: l, col: co })
      continue
    }
    // operadores
    const op = OPS.find((o) => src.startsWith(o, i))
    if (op) {
      avanzar(op.length)
      toks.push({ k: 'op', v: op, line: l, col: co })
      continue
    }
    throw new DartError('compilacion', `Carácter no válido: '${c}'.`, l)
  }
  toks.push({ k: 'eof', v: '', line, col })
  return toks
}
