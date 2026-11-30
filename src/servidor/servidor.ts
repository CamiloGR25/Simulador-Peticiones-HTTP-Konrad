/* Servidor REST simulado en el navegador, con el contrato de JSONPlaceholder.
   Determinista: mismos datos y respuestas en cada ejecución. Sin red real. */
import { semilla, type Recurso, type Registro } from './datos.ts'
import type { Escenario, PeticionHttp, RegistroHttp, ReglaFallo, RespuestaHttp, ServidorHttp } from './tipos.ts'

export const HOST = 'jsonplaceholder.typicode.com'
export const URL_BASE = `https://${HOST}`
export const RECURSOS: Recurso[] = ['albums', 'posts', 'todos']

export const FRASES: Record<number, string> = {
  200: 'OK', 201: 'Created', 204: 'No Content', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden',
  404: 'Not Found', 500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable',
}

const CABECERAS_JSON = { 'content-type': 'application/json; charset=utf-8', 'x-servidor': 'simulador-konrad' }

export const ESCENARIO_BASE: Required<Omit<Escenario, 'reglas'>> & { reglas: ReglaFallo[] } = {
  latenciaMs: 400, persistencia: false, sinConexion: false, reglas: [],
}

function json(status: number, cuerpo: unknown): RespuestaHttp {
  return { status, frase: FRASES[status] ?? '', cabeceras: { ...CABECERAS_JSON }, cuerpo: JSON.stringify(cuerpo, null, 2) }
}

function coincideRuta(patron: string, ruta: string): boolean {
  const limpia = (r: string) => (r.length > 1 && r.endsWith('/') ? r.slice(0, -1) : r)
  if (patron.endsWith('/*')) return limpia(ruta).startsWith(patron.slice(0, -1)) || limpia(ruta) === patron.slice(0, -2)
  if (patron === '*') return true
  return limpia(patron) === limpia(ruta)
}

export class ServidorSimulado implements ServidorHttp {
  escenario: Escenario
  readonly registro: RegistroHttp[] = []
  private db: Record<Recurso, Registro[]>
  private pendientes = new Map<number, PeticionHttp>()
  private seq = 1

  constructor(escenario: Escenario = {}) {
    this.escenario = { ...ESCENARIO_BASE, ...escenario }
    this.db = semilla()
  }

  configurar(escenario: Escenario) { this.escenario = { ...this.escenario, ...escenario } }
  reiniciar() { this.db = semilla(); this.registro.length = 0; this.pendientes.clear() }
  /** Copia de los datos de un recurso (para la tabla del panel y el teléfono del caso). */
  datos(recurso: Recurso): Registro[] { return this.db[recurso].map((x) => ({ ...x })) }

  private regla(p: { metodo: string; ruta: string }): ReglaFallo | undefined {
    return (this.escenario.reglas ?? []).find((r) => (!r.metodo || r.metodo === p.metodo) && coincideRuta(r.ruta, p.ruta))
  }

  enviar(p: PeticionHttp, t: number): { id: number; latenciaMs: number } {
    const id = this.seq++
    this.pendientes.set(id, p)
    const r = this.regla(p)
    const base = this.escenario.latenciaMs ?? 400
    const latenciaMs = this.escenario.sinConexion || p.host !== HOST ? Math.min(base, 60) : r?.efecto === 'lento' ? (r.latenciaMs ?? 5000) : base
    this.registro.push({ id, metodo: p.metodo, url: p.url, ruta: p.ruta, consulta: p.consulta, cabeceras: p.cabeceras, cuerpo: p.cuerpo, tEnvio: t })
    return { id, latenciaMs }
  }

  resolver(id: number, t: number): RespuestaHttp | { error: string } {
    const p = this.pendientes.get(id)
    const reg = this.registro.find((x) => x.id === id)
    if (!p) return { error: 'Connection closed before full header was received' }
    this.pendientes.delete(id)
    const r = this.atender(p)
    if (reg) {
      reg.tRespuesta = t
      if ('error' in r) reg.error = r.error
      else { reg.status = r.status; reg.frase = r.frase; reg.cabecerasRespuesta = r.cabeceras; reg.cuerpoRespuesta = r.cuerpo }
    }
    return r
  }

  /** Procesa una petición (sin latencia). Útil también para el explorador y las pruebas. */
  atender(p: PeticionHttp): RespuestaHttp | { error: string } {
    if (this.escenario.sinConexion) return { error: `Failed host lookup: '${p.host || HOST}' (sin conexión a internet)` }
    if (p.host !== HOST || !['http', 'https'].includes(p.scheme)) return { error: `Failed host lookup: '${p.host}'` }
    const regla = this.regla(p)
    if (regla && regla.efecto !== 'lento') {
      if (regla.efecto === 'json-invalido') return { status: 200, frase: 'OK', cabeceras: { 'content-type': 'text/html; charset=utf-8', 'x-servidor': 'simulador-konrad' }, cuerpo: '<html><body><h1>502 Bad Gateway</h1></body></html>' }
      if (regla.efecto === 404) return json(404, {})
      return json(regla.efecto, { error: regla.efecto === 500 ? 'Error interno del servidor' : 'Petición inválida' })
    }
    const partes = p.ruta.split('/').filter(Boolean)
    const recurso = partes[0] as Recurso | undefined
    if (!recurso || !RECURSOS.includes(recurso) || partes.length > 2) return json(404, {})
    const tabla = this.db[recurso]
    const idTxt = partes[1]
    const id = idTxt !== undefined ? Number(idTxt) : undefined
    if (idTxt !== undefined && !/^\d+$/.test(idTxt)) return json(404, {})
    const persistir = !!this.escenario.persistencia

    // cuerpo
    let datos: Record<string, unknown> = {}
    if (['POST', 'PUT', 'PATCH'].includes(p.metodo)) {
      const ct = Object.entries(p.cabeceras).find(([k]) => k.toLowerCase() === 'content-type')?.[1]?.toLowerCase() ?? ''
      if (ct.includes('application/json')) {
        if (p.cuerpo.trim()) {
          try {
            const v: unknown = JSON.parse(p.cuerpo)
            if (v === null || typeof v !== 'object' || Array.isArray(v)) return json(400, { error: 'El cuerpo debe ser un objeto JSON' })
            datos = v as Record<string, unknown>
          } catch { return json(400, { error: 'JSON inválido' }) }
        }
      } else if (ct.includes('application/x-www-form-urlencoded')) {
        for (const par of p.cuerpo.split('&').filter(Boolean)) {
          const [k, v] = par.split('=')
          datos[decodeURIComponent((k ?? '').replace(/\+/g, ' '))] = decodeURIComponent((v ?? '').replace(/\+/g, ' '))
        }
      }
    }
    const existente = id !== undefined ? tabla.find((x) => x.id === id) : undefined

    switch (p.metodo) {
      case 'GET': case 'HEAD': {
        let r: RespuestaHttp
        if (id === undefined) {
          const filtros = Object.entries(p.consulta)
          r = json(200, tabla.filter((x) => filtros.every(([k, v]) => String(x[k]) === v)))
        } else r = existente ? json(200, existente) : json(404, {})
        return p.metodo === 'HEAD' ? { ...r, cuerpo: '' } : r
      }
      case 'POST': {
        if (id !== undefined) return json(404, {})
        const nuevoId = persistir ? Math.max(0, ...tabla.map((x) => x.id)) + 1 : tabla.length + 1
        const obj = { ...datos, id: nuevoId }
        if (persistir) tabla.push(obj)
        return json(201, obj)
      }
      case 'PUT': case 'PATCH': {
        if (id === undefined || !existente) return json(404, {})
        const obj = p.metodo === 'PUT' ? { ...datos, id } : { ...existente, ...datos, id }
        if (persistir) tabla.splice(tabla.indexOf(existente), 1, obj)
        return json(200, obj)
      }
      case 'DELETE': {
        if (id === undefined || !existente) return json(404, {})
        if (persistir) tabla.splice(tabla.indexOf(existente), 1)
        return json(200, {})
      }
    }
    return json(404, {})
  }
}
