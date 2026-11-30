/* API del evaluador de Dart: ejecutar código y validar ejercicios con pruebas. */
import { DartError } from './lexer.ts'
import { parsear } from './parser.ts'
import { analizar, type Diagnostico } from './checker.ts'
import { Interprete, type EventoEjec, type VariableFinal } from './interprete.ts'
import { ServidorSimulado } from '../servidor/servidor.ts'
import type { Escenario, Metodo, RegistroHttp, ServidorHttp } from '../servidor/tipos.ts'

export interface ErrorDart { tipo: 'compilacion' | 'ejecucion'; mensaje: string; linea?: number }

export interface ResultadoDart {
  /** true si compiló y se ejecutó sin errores. */
  ok: boolean
  salida: string[]
  errores: ErrorDart[]
  advertencias: { mensaje: string; linea: number }[]
  variables: VariableFinal[]
  pasos: number
  /** Fase en la que se detuvo: 'compilacion', 'ejecucion' o 'fin'. */
  fase: 'compilacion' | 'ejecucion' | 'fin'
  /** Salida con el tiempo virtual (ms) en que se imprimió cada línea. */
  salidaT: { t: number; texto: string }[]
  /** Peticiones HTTP hechas por esta ejecución. */
  peticiones: RegistroHttp[]
  eventos: EventoEjec[]
  /** Tiempo virtual total (ms). */
  tiempoTotal: number
}

export interface OpcionesEjecucion {
  /** Función de entrada (por defecto main). */
  entrada?: string
  maxPasos?: number
  /** Si es false no se reportan advertencias. */
  advertencias?: boolean
  /** Configuración del servidor simulado (si no se pasa un servidor). */
  escenario?: Escenario
  /** Servidor a usar (para conservar datos entre ejecuciones). */
  servidor?: ServidorHttp
}

export function ejecutarDart(codigo: string, op: OpcionesEjecucion = {}): ResultadoDart {
  const base: ResultadoDart = { ok: false, salida: [], errores: [], advertencias: [], variables: [], pasos: 0, fase: 'compilacion', salidaT: [], peticiones: [], eventos: [], tiempoTotal: 0 }
  let prog
  try {
    prog = parsear(codigo)
  } catch (e) {
    if (e instanceof DartError) return { ...base, errores: [{ tipo: 'compilacion', mensaje: e.message, linea: e.linea }] }
    return { ...base, errores: [{ tipo: 'compilacion', mensaje: 'No se pudo analizar el código: ' + (e as Error).message }] }
  }
  let diags: Diagnostico[]
  try {
    diags = analizar(prog)
  } catch (e) {
    // fallo interno del analizador: no bloquear al estudiante
    console.warn('[Dart] Error interno del analizador', e)
    diags = []
  }
  const errores = diags.filter((d) => d.tipo === 'compilacion').map((d) => ({ tipo: 'compilacion' as const, mensaje: d.mensaje, linea: d.linea }))
  const advertencias = op.advertencias === false ? [] : diags.filter((d) => d.tipo === 'advertencia').map((d) => ({ mensaje: d.mensaje, linea: d.linea }))
  if (errores.length) return { ...base, errores: errores.sort((a, b) => a.linea - b.linea), advertencias }
  if (op.entrada && !prog.funcs.some((f) => f.name === op.entrada)) return { ...base, errores: [{ tipo: 'compilacion', mensaje: `No existe la función ${op.entrada}().` }], advertencias }
  const servidor = op.servidor ?? new ServidorSimulado(op.escenario)
  const inicio = servidor.registro.length
  const it = new Interprete(prog, op.maxPasos, servidor)
  const extra = () => {
    const peticiones = servidor.registro.slice(inicio)
    const ids = new Set(peticiones.map((p) => p.id))
    return {
      salidaT: it.salida.map((texto, i) => ({ t: it.tiempos[i] ?? 0, texto })),
      peticiones,
      eventos: it.eventos.filter((e) => e.tipo === 'print' || e.tipo === 'espera' || ids.has(e.id)),
      tiempoTotal: Math.max(it.reloj, ...peticiones.map((p) => p.tRespuesta ?? p.tEnvio)),
    }
  }
  try {
    const r = it.ejecutar(op.entrada ?? 'main')
    return { ok: true, salida: r.lineas, errores: [], advertencias, variables: r.variables, pasos: r.pasos, fase: 'fin', ...extra() }
  } catch (e) {
    const variables = safe(() => it.variablesFinales(), [])
    if (e instanceof DartError) return { ...base, salida: it.salida, errores: [{ tipo: 'ejecucion', mensaje: e.message, linea: e.linea }], advertencias, variables, pasos: it.numPasos, fase: 'ejecucion', ...extra() }
    console.warn('[Dart] Error interno del intérprete', e)
    return { ...base, salida: it.salida, errores: [{ tipo: 'ejecucion', mensaje: 'Error interno del evaluador: ' + (e as Error).message }], advertencias, variables, pasos: it.numPasos, fase: 'ejecucion', ...extra() }
  }
}

function safe<T>(f: () => T, d: T): T { try { return f() } catch { return d } }

/* ---------------- pruebas para ejercicios ---------------- */

export interface PruebaDart {
  /** Descripción visible para el estudiante. */
  nombre: string
  /** Instrucciones Dart que se ejecutan después del código del estudiante (pueden usar sus clases y funciones). */
  codigo?: string
  /** Salida esperada (líneas). Si se omite, solo se exige que no haya errores. */
  esperado?: string | string[]
  /** Comparación flexible: ignora mayúsculas y espacios extra. */
  flexible?: boolean
  /** Escenario del servidor simulado para esta prueba. */
  escenario?: Escenario
  /** Peticiones que el código debe hacer (cada una debe aparecer en el registro). */
  peticiones?: PeticionEsperada[]
  /** Tiempo virtual mínimo (ms) que debe durar la ejecución. */
  tiempoMin?: number
}

export interface PeticionEsperada {
  metodo: Metodo
  ruta: string
  /** Parámetros de consulta que deben estar (valor exacto). */
  consulta?: Record<string, string>
  /** Cabeceras que deben estar (nombre sin distinguir mayúsculas; valor exacto o expresión regular). */
  cabeceras?: Record<string, string | RegExp>
  /** Cuerpo JSON esperado: se compara como objeto (las claves pedidas deben coincidir). */
  cuerpo?: Record<string, unknown>
  /** Texto de la comprobación mostrado al estudiante. */
  descripcion?: string
}

function describirPeticion(p: PeticionEsperada): string {
  return p.descripcion ?? `${p.metodo} ${p.ruta}${p.consulta ? '?' + Object.entries(p.consulta).map(([k, v]) => `${k}=${v}`).join('&') : ''}`
}

/** Revisa una petición registrada contra la esperada; devuelve el problema o null. */
export function revisarPeticion(r: RegistroHttp, p: PeticionEsperada): string | null {
  if (r.metodo !== p.metodo) return `el método es ${r.metodo}, se esperaba ${p.metodo}`
  if (r.ruta.replace(/\/$/, '') !== p.ruta.replace(/\/$/, '')) return `la ruta es ${r.ruta}, se esperaba ${p.ruta}`
  for (const [k, v] of Object.entries(p.consulta ?? {})) if (r.consulta[k] !== v) return `falta el parámetro de consulta ${k}=${v}`
  for (const [k, v] of Object.entries(p.cabeceras ?? {})) {
    const real = Object.entries(r.cabeceras).find(([n]) => n.toLowerCase() === k.toLowerCase())?.[1]
    if (real === undefined) return `falta la cabecera ${k}`
    if (typeof v === 'string' ? real !== v : !v.test(real)) return `la cabecera ${k} vale «${real}»`
  }
  if (p.cuerpo) {
    let obj: unknown
    try { obj = JSON.parse(r.cuerpo) } catch { return r.cuerpo ? `el cuerpo no es JSON («${r.cuerpo.slice(0, 60)}»); ¿usaste jsonEncode?` : 'la petición no lleva cuerpo' }
    if (obj === null || typeof obj !== 'object') return 'el cuerpo no es un objeto JSON'
    for (const [k, v] of Object.entries(p.cuerpo)) {
      if (JSON.stringify((obj as Record<string, unknown>)[k]) !== JSON.stringify(v)) return `en el cuerpo, "${k}" vale ${JSON.stringify((obj as Record<string, unknown>)[k]) ?? '(no está)'} y se esperaba ${JSON.stringify(v)}`
    }
  }
  return null
}

export interface RequisitoDart {
  /** Expresión regular que debe (o no) aparecer en el código del estudiante. */
  patron: RegExp
  mensaje: string
  prohibido?: boolean
}

export interface ResultadoPrueba { nombre: string; ok: boolean; detalle?: string; obtenido?: string[]; peticiones?: RegistroHttp[] }
export interface ResultadoValidacion { ok: boolean; compila: boolean; errores: ErrorDart[]; pruebas: ResultadoPrueba[]; requisitos: { mensaje: string; ok: boolean }[] }

function normalizarLinea(s: string, flexible: boolean) {
  const t = s.replace(/\s+$/g, '')
  return flexible ? t.toLowerCase().replace(/\s+/g, ' ').trim() : t
}

/** Quita comentarios para que los requisitos no se cumplan con texto comentado. */
function sinComentarios(codigo: string): string {
  return codigo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
}

export function validarEjercicio(codigo: string, pruebas: PruebaDart[], requisitos: RequisitoDart[] = []): ResultadoValidacion {
  const limpio = sinComentarios(codigo)
  const reqs = requisitos.map((r) => ({ mensaje: r.mensaje, ok: r.prohibido ? !r.patron.test(limpio) : r.patron.test(limpio) }))
  // 1. compila el código del estudiante solo (con main si existe)
  const tieneMain = /^\s*(?:[\w<>?]+\s+)?main\s*\(/m.test(limpio)
  const comp = ejecutarDart(codigo + (tieneMain ? '' : '\nvoid main() {}'), { advertencias: false })
  if (comp.fase === 'compilacion') return { ok: false, compila: false, errores: comp.errores, pruebas: [], requisitos: reqs }
  const res: ResultadoPrueba[] = []
  for (let i = 0; i < pruebas.length; i++) {
    const p = pruebas[i] as PruebaDart
    let r: ResultadoDart
    if (p.codigo === undefined) {
      r = comp.fase === 'fin' ? comp : comp
    } else {
      const firma = /\bawait\b/.test(p.codigo) ? `Future<void> __prueba${i}() async` : `void __prueba${i}()`
      const fuente = `${codigo}\n${tieneMain ? '' : 'void main() {}\n'}${firma} {\n${p.codigo}\n}\n`
      r = ejecutarDart(fuente, { entrada: `__prueba${i}`, advertencias: false, escenario: p.escenario })
    }
    if (r.fase === 'compilacion') {
      res.push({ nombre: p.nombre, ok: false, detalle: `La prueba no compila con tu código: ${r.errores[0]?.mensaje ?? ''} Revisa que los nombres de clases, funciones y parámetros coincidan con el enunciado.` })
      continue
    }
    if (r.fase === 'ejecucion') {
      res.push({ nombre: p.nombre, ok: false, detalle: `Error al ejecutar: ${r.errores[0]?.mensaje ?? ''}`, obtenido: r.salida, peticiones: r.peticiones })
      continue
    }
    const fallasPet: string[] = []
    for (const pe of p.peticiones ?? []) {
      const candidatas = r.peticiones.filter((x) => x.metodo === pe.metodo && x.ruta.replace(/\/$/, '') === pe.ruta.replace(/\/$/, ''))
      if (!candidatas.length) { fallasPet.push(`No se hizo la petición ${describirPeticion(pe)}${r.peticiones.length ? ` (se hizo: ${r.peticiones.map((x) => x.metodo + ' ' + x.ruta).join(', ')})` : ' (no se hizo ninguna petición)'}.`); continue }
      const problemas = candidatas.map((x) => revisarPeticion(x, pe))
      if (problemas.every((x) => x !== null)) fallasPet.push(`En ${describirPeticion(pe)}: ${problemas[0]}.`)
    }
    if (p.tiempoMin !== undefined && r.tiempoTotal < p.tiempoMin) fallasPet.push(`La ejecución duró ${r.tiempoTotal} ms y debía esperar al menos ${p.tiempoMin} ms.`)
    if (fallasPet.length) { res.push({ nombre: p.nombre, ok: false, detalle: fallasPet.join(' '), obtenido: r.salida, peticiones: r.peticiones }); continue }
    if (p.esperado === undefined) { res.push({ nombre: p.nombre, ok: true, obtenido: r.salida, peticiones: r.peticiones }); continue }
    const esperado = Array.isArray(p.esperado) ? p.esperado : p.esperado.split('\n')
    const flex = !!p.flexible
    const obt = r.salida.map((l) => normalizarLinea(l, flex))
    const esp = esperado.map((l) => normalizarLinea(l, flex))
    const ok = obt.length === esp.length && obt.every((l, j) => l === esp[j])
    let detalle: string | undefined
    if (!ok) {
      const j = esp.findIndex((l, k) => obt[k] !== l)
      if (j >= 0 && obt[j] === undefined) detalle = `Faltan líneas en la salida: se esperaba «${esperado[j]}» en la línea ${j + 1}.`
      else if (j >= 0) detalle = `En la línea ${j + 1} de la salida se esperaba «${esperado[j]}» pero se obtuvo «${r.salida[j]}».`
      else detalle = `Se imprimieron líneas de más: «${r.salida[esp.length]}».`
    }
    res.push({ nombre: p.nombre, ok, detalle, obtenido: r.salida, peticiones: r.peticiones })
  }
  const ok = res.every((x) => x.ok) && reqs.every((x) => x.ok)
  return { ok, compila: true, errores: comp.fase === 'ejecucion' && pruebas.every((p) => p.codigo !== undefined) ? [] : comp.errores, pruebas: res, requisitos: reqs }
}

export type { VariableFinal }

export type { EventoEjec }
export type { Escenario, RegistroHttp } from '../servidor/tipos.ts'
