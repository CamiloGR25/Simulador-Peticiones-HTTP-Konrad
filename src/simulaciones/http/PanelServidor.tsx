/* Panel del servidor simulado: latencia, persistencia, sin conexión, fallos por ruta y datos. */
import { useState } from 'react'
import { Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { Escenario, EfectoRegla, Metodo, ReglaFallo } from '@/servidor/tipos'
import { RECURSOS, type ServidorSimulado } from '@/servidor/servidor'
import type { Recurso } from '@/servidor/datos'

const EFECTOS: { v: EfectoRegla; t: string }[] = [
  { v: 404, t: '404 Not Found' }, { v: 500, t: '500 Internal Server Error' }, { v: 400, t: '400 Bad Request' },
  { v: 'json-invalido', t: 'JSON inválido (HTML)' }, { v: 'lento', t: 'Lento (5 s)' },
]

export function PanelServidor({ escenario, onCambio, servidor, bloqueado, version, onReiniciar }: {
  escenario: Escenario; onCambio: (e: Escenario) => void; servidor: ServidorSimulado; bloqueado?: boolean; version: number; onReiniciar: () => void
}) {
  const [recurso, setRecurso] = useState<Recurso>('todos')
  const [nueva, setNueva] = useState<ReglaFallo>({ metodo: undefined, ruta: '/albums/1', efecto: 500 })
  const reglas = escenario.reglas ?? []
  const datos = servidor.datos(recurso)
  void version
  const filtrados = recurso === 'todos' ? datos.filter((d) => d.userId === 7) : datos.slice(0, 10)
  return (
    <div className="srv">
      {bloqueado && <p className="srv-aviso">Escenario de la prueba: el panel muestra la configuración fija de esta actividad.</p>}
      <div className="srv-grid">
        <label className="srv-campo">
          <span>Latencia: <strong>{escenario.latenciaMs ?? 400} ms</strong></span>
          <input type="range" min={0} max={5000} step={100} value={escenario.latenciaMs ?? 400} disabled={bloqueado} onChange={(e) => onCambio({ ...escenario, latenciaMs: Number(e.target.value) })} />
        </label>
        <label className="srv-check">
          <input type="checkbox" checked={!!escenario.persistencia} disabled={bloqueado} onChange={(e) => onCambio({ ...escenario, persistencia: e.target.checked })} />
          <span><strong>Persistencia</strong>: guardar los cambios (apagado = como JSONPlaceholder, que no guarda)</span>
        </label>
        <label className="srv-check">
          <input type="checkbox" checked={!!escenario.sinConexion} disabled={bloqueado} onChange={(e) => onCambio({ ...escenario, sinConexion: e.target.checked })} />
          <span><strong>Sin conexión</strong>: toda petición falla con ClientException</span>
        </label>
      </div>
      <p className="srv-sub">Fallos forzados por ruta</p>
      {reglas.length ? (
        <ul className="srv-reglas">
          {reglas.map((r, i) => (
            <li key={i}>
              <code>{r.metodo ?? 'Cualquier método'} {r.ruta}</code> → {EFECTOS.find((x) => x.v === r.efecto)?.t ?? String(r.efecto)}
              {!bloqueado && <button type="button" className="btn btn-ghost btn-sm" aria-label={`Quitar regla ${r.ruta}`} onClick={() => onCambio({ ...escenario, reglas: reglas.filter((_, j) => j !== i) })}><Trash2 className="icon" aria-hidden /></button>}
            </li>
          ))}
        </ul>
      ) : <p className="insp-vacio">Ninguno: el servidor responde normalmente.</p>}
      {!bloqueado && (
        <div className="srv-nueva">
          <label><span className="sr-only">Método</span>
            <select value={nueva.metodo ?? ''} onChange={(e) => setNueva({ ...nueva, metodo: (e.target.value || undefined) as Metodo | undefined })}>
              <option value="">Cualquier método</option>{['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
          <label><span className="sr-only">Ruta (admite /* al final)</span>
            <input value={nueva.ruta} onChange={(e) => setNueva({ ...nueva, ruta: e.target.value })} placeholder="/albums/*" />
          </label>
          <label><span className="sr-only">Efecto</span>
            <select value={String(nueva.efecto)} onChange={(e) => { const v = e.target.value; setNueva({ ...nueva, efecto: (/^\d+$/.test(v) ? Number(v) : v) as EfectoRegla }) }}>
              {EFECTOS.map((x) => <option key={String(x.v)} value={String(x.v)}>{x.t}</option>)}
            </select>
          </label>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onCambio({ ...escenario, reglas: [...reglas, nueva] })}><Plus className="icon" aria-hidden />Agregar fallo</button>
        </div>
      )}
      <div className="srv-datos">
        <div className="srv-datos-head">
          <p className="srv-sub">Datos del servidor</p>
          <div className="dart-ejemplos" role="group" aria-label="Recurso">
            {RECURSOS.map((r) => <button key={r} type="button" className={`dart-pill${r === recurso ? ' activa' : ''}`} aria-pressed={r === recurso} onClick={() => setRecurso(r)}>/{r}</button>)}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onReiniciar} disabled={bloqueado}><RotateCcw className="icon" aria-hidden />Reiniciar servidor</button>
        </div>
        <p className="srv-nota">{recurso === 'todos' ? 'Tareas de la usuaria 7' : 'Primeros 10'} de {datos.length} registros{escenario.persistencia ? '' : ' (sin persistencia los cambios no se guardan)'}.</p>
        <div className="table-wrap">
          <table className="srv-tabla">
            <thead><tr><th scope="col">id</th><th scope="col">userId</th><th scope="col">title</th>{recurso === 'todos' && <th scope="col">completed</th>}</tr></thead>
            <tbody>{filtrados.map((d) => <tr key={d.id}><td>{d.id}</td><td>{String(d.userId ?? '')}</td><td>{String(d.title ?? '')}</td>{recurso === 'todos' && <td>{String(d.completed)}</td>}</tr>)}</tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
