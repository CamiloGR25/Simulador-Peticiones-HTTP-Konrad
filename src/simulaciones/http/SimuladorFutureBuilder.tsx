/* FutureBuilder simulado: máquina de estados esperando → datos | error, con las variantes que
   explican las recetas (lanzar excepción vs devolver null; llamar en initState vs en build). */
import { useEffect, useRef, useState } from 'react'
import { RefreshCw, RotateCw } from 'lucide-react'
import { Codigo } from '@/konrad'
import { Telefono } from './comunes'

type Respuesta = '200' | '404' | '500' | 'red'
type Estado = 'waiting' | 'done'

export function SimuladorFutureBuilder({ modo = 'fetch' }: { modo?: 'fetch' | 'delete' }) {
  const [resp, setResp] = useState<Respuesta>('200')
  const [lanza, setLanza] = useState(true)
  const [enBuild, setEnBuild] = useState(false)
  const [lat, setLat] = useState(1200)
  const [estado, setEstado] = useState<Estado>('waiting')
  const [borrado, setBorrado] = useState(false)
  const [peticiones, setPeticiones] = useState(0)
  const [builds, setBuilds] = useState(0)
  const timer = useRef<number | undefined>(undefined)

  const lanzar = () => {
    window.clearTimeout(timer.current)
    setEstado('waiting')
    setPeticiones((p) => p + 1)
    timer.current = window.setTimeout(() => setEstado('done'), lat)
  }
  const reiniciar = () => { setPeticiones(0); setBuilds(1); setBorrado(false); lanzar() }
  // initState: una sola petición al montar o al cambiar la configuración
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reiniciar(); return () => window.clearTimeout(timer.current) }, [resp, lanza, enBuild, lat])

  const reconstruir = () => { setBuilds((b) => b + 1); if (enBuild) lanzar() }

  // snapshot
  const ok = resp === '200'
  const hasData = estado === 'done' && (ok || false)
  const hasError = estado === 'done' && !ok && lanza
  const rama = estado === 'waiting' ? 'spinner' : hasData ? 'data' : hasError ? 'error' : 'spinner'
  const errorTxt = resp === 'red' ? "ClientException: Failed host lookup: 'jsonplaceholder.typicode.com'" : `Exception: Failed to ${modo === 'delete' ? 'delete' : 'load'} album`
  const titulo = borrado ? 'Deleted' : 'Sesiones acústicas del campus'

  const codigo = `FutureBuilder<Album>(
  future: futureAlbum,
  builder: (context, snapshot) {
    if (snapshot.hasData) {                       ${rama === 'data' ? '// ← se ejecuta' : ''}
      return Text(snapshot.data!.title);
    } else if (snapshot.hasError) {               ${rama === 'error' ? '// ← se ejecuta' : ''}
      return Text('\${snapshot.error}');
    }
    return const CircularProgressIndicator();     ${rama === 'spinner' ? '// ← se ejecuta' : ''}
  },
)`
  return (
    <div className="fb">
      <div className="fb-controles">
        <fieldset>
          <legend>Respuesta del servidor</legend>
          {([['200', '200 OK'], ['404', '404 Not Found'], ['500', '500 Error'], ['red', 'Sin conexión']] as const).map(([v, t]) => (
            <label key={v} className="srv-check"><input type="radio" name={`fb-resp-${modo}`} checked={resp === v} onChange={() => setResp(v)} /><span>{t}</span></label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Si la respuesta no es 200, el Future…</legend>
          <label className="srv-check"><input type="radio" name={`fb-lanza-${modo}`} checked={lanza} onChange={() => setLanza(true)} /><span>lanza una excepción (receta)</span></label>
          <label className="srv-check"><input type="radio" name={`fb-lanza-${modo}`} checked={!lanza} onChange={() => setLanza(false)} /><span>devuelve <code>null</code></span></label>
        </fieldset>
        <fieldset>
          <legend>¿Dónde se llama a fetchAlbum()?</legend>
          <label className="srv-check"><input type="radio" name={`fb-donde-${modo}`} checked={!enBuild} onChange={() => setEnBuild(false)} /><span>en <code>initState()</code> (receta)</span></label>
          <label className="srv-check"><input type="radio" name={`fb-donde-${modo}`} checked={enBuild} onChange={() => setEnBuild(true)} /><span>dentro de <code>build()</code></span></label>
        </fieldset>
        <label className="srv-campo"><span>Latencia: <strong>{lat} ms</strong></span><input type="range" min={300} max={4000} step={100} value={lat} onChange={(e) => setLat(Number(e.target.value))} /></label>
        <div className="act-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={reconstruir}><RotateCw className="icon" aria-hidden />Reconstruir pantalla (rotar)</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={reiniciar}><RefreshCw className="icon" aria-hidden />Abrir la app de nuevo</button>
        </div>
      </div>
      <div className="fb-tel">
        <Telefono titulo={modo === 'delete' ? 'Delete Data Example' : 'Fetch Data Example'}>
          <div className="fb-centro" aria-live="polite">
            {rama === 'spinner' && <span className="fb-spinner" role="status" aria-label="CircularProgressIndicator: cargando" />}
            {rama === 'data' && (
              <>
                <p className="fb-texto">{titulo}</p>
                {modo === 'delete' && !borrado && <button type="button" className="fb-boton" onClick={() => { setBorrado(true); lanzar() }}>Delete Data</button>}
              </>
            )}
            {rama === 'error' && <p className="fb-error">{errorTxt}</p>}
          </div>
        </Telefono>
        <dl className="fb-snap">
          <div><dt>connectionState</dt><dd>{estado === 'waiting' ? 'waiting' : 'done'}</dd></div>
          <div><dt>hasData</dt><dd>{String(hasData)}</dd></div>
          <div><dt>hasError</dt><dd>{String(hasError)}</dd></div>
          <div><dt>Peticiones enviadas</dt><dd><strong>{peticiones}</strong> ({builds} build{builds === 1 ? '' : 's'})</dd></div>
        </dl>
        {estado === 'done' && !ok && !lanza && <p className="fb-alerta">El Future se completó con <code>null</code>: <code>hasData</code> es false y <code>hasError</code> también, así que el indicador gira para siempre. Por eso la receta lanza una excepción.</p>}
        {enBuild && peticiones > 1 && <p className="fb-alerta">Cada reconstrucción volvió a pedir los datos. Llama a la petición en <code>initState()</code> y guarda el Future.</p>}
      </div>
      <div className="fb-codigo"><Codigo lenguaje="dart" titulo="builder" codigo={codigo} /></div>
    </div>
  )
}
