/* Consola del evaluador: salida, errores con línea y explicación, advertencias e inspector de variables. */
import { useState } from 'react'
import { AlertTriangle, CircleCheck, CircleX, Database, Terminal } from 'lucide-react'
import type { ResultadoDart } from '@/dart'

export function Consola({ resultado, vacia = 'Presiona Ejecutar para ver la salida de tu programa.' }: { resultado: ResultadoDart | null; vacia?: string }) {
  const [pestana, setPestana] = useState<'salida' | 'variables'>('salida')
  const r = resultado
  const estado = !r ? null : r.fase === 'compilacion' ? 'compilacion' : r.fase === 'ejecucion' ? 'ejecucion' : 'ok'
  return (
    <div className="dart-consola" aria-live="polite">
      <div className="dart-consola-head" role="tablist" aria-label="Resultado de la ejecución">
        <button type="button" role="tab" aria-selected={pestana === 'salida'} className={pestana === 'salida' ? 'activa' : ''} onClick={() => setPestana('salida')}>
          <Terminal className="icon" aria-hidden /> Consola
        </button>
        <button type="button" role="tab" aria-selected={pestana === 'variables'} className={pestana === 'variables' ? 'activa' : ''} onClick={() => setPestana('variables')} disabled={!r}>
          <Database className="icon" aria-hidden /> Variables{r && r.variables.length ? ` (${r.variables.length})` : ''}
        </button>
        <span className="dart-consola-spacer" />
        {estado === 'ok' && <span className="dart-chip ok"><CircleCheck className="icon" aria-hidden />Ejecutado</span>}
        {estado === 'compilacion' && <span className="dart-chip err"><CircleX className="icon" aria-hidden />Error de compilación</span>}
        {estado === 'ejecucion' && <span className="dart-chip warn"><CircleX className="icon" aria-hidden />Error de ejecución</span>}
      </div>
      <div className="dart-consola-body" role="tabpanel">
        {!r && <p className="dart-vacio">{vacia}</p>}
        {r && pestana === 'salida' && (
          <>
            {r.salida.length > 0 && (
              <pre className="dart-salida">{r.salida.map((l, i) => <div key={i}>{l === '' ? ' ' : l}</div>)}</pre>
            )}
            {r.fase === 'fin' && r.salida.length === 0 && <p className="dart-vacio">El programa terminó sin imprimir nada. Usa print() para mostrar resultados.</p>}
            {r.errores.map((e, i) => (
              <div key={i} className={`dart-error ${e.tipo}`}>
                <p className="dart-error-tit">
                  {e.tipo === 'compilacion' ? 'Error de compilación' : 'Error de ejecución'}
                  {e.linea ? <span className="dart-linea">línea {e.linea}</span> : null}
                </p>
                <p>{e.mensaje}</p>
                <p className="dart-error-nota">
                  {e.tipo === 'compilacion'
                    ? 'El analizador de Dart lo detecta antes de ejecutar: el programa no corre hasta corregirlo.'
                    : 'El programa compiló, pero falló mientras se ejecutaba. Lo impreso antes del error se muestra arriba.'}
                </p>
              </div>
            ))}
            {r.advertencias.map((w, i) => (
              <div key={i} className="dart-warn">
                <AlertTriangle className="icon" aria-hidden />
                <span><strong>Advertencia</strong> (línea {w.linea}, no impide ejecutar): {w.mensaje}</span>
              </div>
            ))}
          </>
        )}
        {r && pestana === 'variables' && (
          r.variables.length ? (
            <div className="table-wrap dart-vars">
              <table>
                <thead><tr><th scope="col">Variable</th><th scope="col">Tipo</th><th scope="col">Modificador</th><th scope="col">Valor final</th></tr></thead>
                <tbody>
                  {r.variables.map((v) => (
                    <tr key={v.nombre + v.modificador}>
                      <td><code>{v.nombre}</code></td>
                      <td><code>{v.tipo}</code></td>
                      <td>{v.modificador || '—'}</td>
                      <td><code>{v.valor}</code></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="dart-vacio">No hay variables locales en main() para mostrar.</p>
        )}
      </div>
    </div>
  )
}
