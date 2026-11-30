/* Línea de tiempo de una ejecución: print (puntos), await (pausas) y peticiones (barras de latencia),
   todo sobre el reloj virtual del evaluador. */
import type { ReactNode } from 'react'
import type { RegistroHttp, ResultadoDart } from '@/dart'
import { MetodoChip } from './comunes'

export function LineaTiempo({ resultado, t }: { resultado: ResultadoDart | null; t?: number }) {
  if (!resultado || resultado.fase === 'compilacion') return <p className="insp-vacio">Ejecuta el código para ver qué ocurre en el tiempo.</p>
  const total = Math.max(resultado.tiempoTotal, 1)
  const pct = (x: number) => `${Math.min(100, (x / total) * 100)}%`
  const prints = resultado.salidaT
  const filas: { t: number; k: string; el: ReactNode; p?: RegistroHttp }[] = [
    ...prints.map((p, i) => ({ t: p.t, k: 'p' + i, el: <><span className="lt2-punto" aria-hidden /><code>print</code> {p.texto || ' '}</> })),
    ...resultado.peticiones.map((p) => ({ t: p.tEnvio, k: 'r' + p.id, el: <><MetodoChip metodo={p.metodo} /> {p.ruta} → {p.error ? 'sin respuesta' : p.status} <small>({(p.tRespuesta ?? p.tEnvio) - p.tEnvio} ms)</small></>, p })),
  ].sort((a, b) => a.t - b.t)
  return (
    <div className="lt2">
      <p className="lt2-resumen">Duración total: <strong>{resultado.tiempoTotal} ms</strong> de tiempo simulado · {resultado.peticiones.length} petición(es) · {prints.length} línea(s) impresas</p>
      <ol className="lt2-lista">
        {filas.map((f) => (
          <li key={f.k}>
            <span className="lt2-t">{Math.round(f.t)} ms</span>
            <span className="lt2-pista">
              {f.p ? (
                <span className={`lt2-barra${f.p.error ? ' err' : ''}`} style={{ left: pct(f.p.tEnvio), width: `max(4px, ${pct((f.p.tRespuesta ?? f.p.tEnvio) - f.p.tEnvio)})` }} />
              ) : <span className="lt2-marca" style={{ left: pct(f.t) }} />}
              {t !== undefined && <span className="lt2-ahora" style={{ left: pct(t) }} aria-hidden />}
            </span>
            <span className="lt2-txt">{f.el}</span>
          </li>
        ))}
      </ol>
      <p className="lt2-nota">Mientras una petición viaja (barra), el resto del programa puede seguir corriendo: por eso algunos print aparecen antes de que llegue la respuesta.</p>
    </div>
  )
}
