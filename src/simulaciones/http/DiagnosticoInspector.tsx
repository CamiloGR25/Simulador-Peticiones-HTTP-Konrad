/* Actividad p8: el inspector muestra tres peticiones con problemas; el estudiante elige la causa de cada una. */
import { useMemo } from 'react'
import type { PropsSimulacion, Resultado } from '@/konrad'
import { ServidorSimulado, HOST } from '@/servidor/servidor'
import type { PeticionHttp, RegistroHttp } from '@/servidor/tipos'
import { InspectorHttp } from './Inspector'

type Valor = Record<string, string>

const CAUSAS = [
  { v: 'sin-ct', t: 'Falta la cabecera Content-Type: application/json, así que el servidor ignoró el cuerpo' },
  { v: 'ruta', t: 'La URL no tiene el id real: se escribió el texto «id» en lugar de interpolar $id' },
  { v: 'codigo', t: 'La respuesta fue correcta (201), pero el código compara con 200 y lanza la excepción' },
  { v: 'red', t: 'No hubo conexión con el servidor (ClientException)' },
]
const CASOS = [
  { id: 'a', titulo: 'Petición A: createAlbum lanzó FormatException', correcta: 'sin-ct' },
  { id: 'b', titulo: 'Petición B: updateAlbum lanzó «Failed to update album.»', correcta: 'ruta' },
  { id: 'c', titulo: 'Petición C: createAlbum lanzó «Failed to create album.»', correcta: 'codigo' },
]

function capturas(): RegistroHttp[] {
  const s = new ServidorSimulado({ latenciaMs: 420 })
  const p = (metodo: PeticionHttp['metodo'], ruta: string, cab: Record<string, string>, cuerpo: string): PeticionHttp => ({ metodo, url: `https://${HOST}${ruta}`, scheme: 'https', host: HOST, ruta, consulta: {}, cabeceras: cab, cuerpo })
  const env = [
    p('POST', '/albums', { 'content-type': 'text/plain; charset=utf-8' }, '{"title":"Grabaciones del coro"}'),
    p('PUT', '/albums/id', { 'Content-Type': 'application/json; charset=UTF-8' }, '{"title":"Nuevo título"}'),
    p('POST', '/albums', { 'Content-Type': 'application/json; charset=UTF-8' }, '{"title":"Salsa en Chapinero"}'),
  ]
  env.forEach((x, i) => { const { id, latenciaMs } = s.enviar(x, i * 600); s.resolver(id, i * 600 + latenciaMs) })
  return [...s.registro]
}

export function DiagnosticoInspector({ valor, onCambio, bloqueado }: PropsSimulacion<Valor>) {
  const regs = useMemo(capturas, [])
  const v = valor ?? {}
  return (
    <div className="diag">
      <InspectorHttp peticiones={regs} marcar={(r) => ['A', 'B', 'C'][regs.indexOf(r)]} />
      <div className="diag-preguntas">
        {CASOS.map((c) => (
          <label key={c.id} className="expl-campo">
            <span>{c.titulo}</span>
            <select value={v[c.id] ?? ''} disabled={bloqueado} onChange={(e) => onCambio({ ...v, [c.id]: e.target.value })}>
              <option value="">Elige la causa…</option>
              {CAUSAS.map((x) => <option key={x.v} value={x.v}>{x.t}</option>)}
            </select>
          </label>
        ))}
      </div>
    </div>
  )
}

export const validarDiagnostico = (v: Valor | null): Resultado => {
  const bien = CASOS.filter((c) => v?.[c.id] === c.correcta).length
  if (CASOS.some((c) => !v?.[c.id])) return { ok: false, mensaje: 'Elige una causa para cada petición.' }
  return { ok: bien === CASOS.length, mensaje: bien === CASOS.length ? 'Diagnóstico correcto.' : `Acertaste ${bien} de ${CASOS.length}. Revisa las cabeceras y la URL de cada petición en el inspector.` }
}
export const solucionDiagnostico: Valor = Object.fromEntries(CASOS.map((c) => [c.id, c.correcta]))
