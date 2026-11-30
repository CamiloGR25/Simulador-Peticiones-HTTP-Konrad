/* Inspector de red tipo DevTools: lista de peticiones y detalle de petición y respuesta. */
import { useState } from 'react'
import { Network } from 'lucide-react'
import type { RegistroHttp } from '@/servidor/tipos'
import { CodigoChip, MetodoChip, formatearCuerpo } from './comunes'

function Cabeceras({ h }: { h?: Record<string, string> }) {
  const e = Object.entries(h ?? {})
  if (!e.length) return <p className="insp-vacio">Sin cabeceras.</p>
  return <dl className="insp-cab">{e.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
}

export function InspectorHttp({ peticiones, vacio = 'Ejecuta el código: aquí aparecerá cada petición con su respuesta.', marcar }: { peticiones: RegistroHttp[]; vacio?: string; marcar?: (p: RegistroHttp) => string | undefined }) {
  const [sel, setSel] = useState(0)
  const [pest, setPest] = useState<'general' | 'peticion' | 'respuesta'>('general')
  if (!peticiones.length) return <p className="insp-vacio"><Network className="icon" aria-hidden /> {vacio}</p>
  const p = peticiones[Math.min(sel, peticiones.length - 1)] as RegistroHttp
  const dur = p.tRespuesta !== undefined ? `${p.tRespuesta - p.tEnvio} ms` : 'pendiente'
  return (
    <div className="insp">
      <ul className="insp-lista" aria-label="Peticiones realizadas">
        {peticiones.map((x, i) => (
          <li key={x.id}>
            <button type="button" aria-pressed={i === sel} className={i === sel ? 'activa' : ''} onClick={() => setSel(i)}>
              <MetodoChip metodo={x.metodo} />
              <span className="insp-ruta">{x.ruta}{Object.keys(x.consulta).length ? '?' + new URLSearchParams(x.consulta).toString() : ''}</span>
              <CodigoChip status={x.status} error={x.error} />
              <span className="insp-ms">{x.tRespuesta !== undefined ? `${x.tRespuesta - x.tEnvio} ms` : ''}</span>
              {marcar?.(x) && <span className="insp-marca">{marcar(x)}</span>}
            </button>
          </li>
        ))}
      </ul>
      <div className="insp-detalle">
        <div className="insp-tabs" role="tablist" aria-label="Detalle de la petición">
          {(['general', 'peticion', 'respuesta'] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={pest === k} className={pest === k ? 'activa' : ''} onClick={() => setPest(k)}>
              {k === 'general' ? 'General' : k === 'peticion' ? 'Petición' : 'Respuesta'}
            </button>
          ))}
        </div>
        <div role="tabpanel" className="insp-panel">
          {pest === 'general' && (
            <dl className="insp-cab">
              <div><dt>URL</dt><dd>{p.url}</dd></div>
              <div><dt>Método</dt><dd><MetodoChip metodo={p.metodo} /></dd></div>
              <div><dt>Código</dt><dd><CodigoChip status={p.status} frase={p.frase} error={p.error} /></dd></div>
              {p.error && <div><dt>Error</dt><dd>ClientException: {p.error}</dd></div>}
              <div><dt>Enviada</dt><dd>{p.tEnvio} ms</dd></div>
              <div><dt>Duración</dt><dd>{dur}</dd></div>
            </dl>
          )}
          {pest === 'peticion' && (
            <>
              <p className="insp-sub">Cabeceras enviadas</p>
              <Cabeceras h={p.cabeceras} />
              <p className="insp-sub">Cuerpo</p>
              {p.cuerpo ? <pre className="insp-cuerpo">{formatearCuerpo(p.cuerpo)}</pre> : <p className="insp-vacio">Sin cuerpo (normal en GET y DELETE).</p>}
            </>
          )}
          {pest === 'respuesta' && (
            p.error ? <p className="insp-vacio">No hubo respuesta: {p.error}</p> : p.status === undefined ? <p className="insp-vacio">Aún no llega la respuesta.</p> : (
              <>
                <p className="insp-sub">Cabeceras recibidas</p>
                <Cabeceras h={p.cabecerasRespuesta} />
                <p className="insp-sub">Cuerpo ({new TextEncoder().encode(p.cuerpoRespuesta ?? '').length} bytes)</p>
                <pre className="insp-cuerpo">{formatearCuerpo(p.cuerpoRespuesta ?? '') || '(vacío)'}</pre>
              </>
            )
          )}
        </div>
      </div>
    </div>
  )
}
