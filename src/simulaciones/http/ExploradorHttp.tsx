/* Explorador HTTP (tipo cliente REST, sin escribir código): arma una petición, la envía al servidor
   simulado, muestra el viaje por el cable, el inspector y el código Dart equivalente. */
import { useState } from 'react'
import { Send } from 'lucide-react'
import { Codigo } from '@/konrad'
import { HOST, ServidorSimulado } from '@/servidor/servidor'
import type { Metodo, RegistroHttp } from '@/servidor/tipos'
import { Cable, CodigoChip, Telefono, formatearCuerpo, prefiereMenosMovimiento, useReproduccion } from './comunes'
import { InspectorHttp } from './Inspector'

const METODOS: Metodo[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
const RUTAS: Record<Metodo, string> = { GET: '/albums/1', POST: '/albums', PUT: '/albums/1', PATCH: '/todos/32', DELETE: '/albums/1', HEAD: '/albums/1' }
const CUERPOS: Record<string, string> = { POST: '{\n  "title": "Grabaciones del coro"\n}', PUT: '{\n  "title": "Sesiones acústicas (2026)"\n}', PATCH: '{\n  "completed": true\n}' }

function codigoDart(m: Metodo, ruta: string, ct: boolean, cuerpo: string): string {
  const fn = m.toLowerCase()
  const lineas = [`final response = await http.${fn}(`, `  Uri.parse('https://${HOST}${ruta}'),`]
  if (ct) lineas.push("  headers: <String, String>{'Content-Type': 'application/json; charset=UTF-8'},")
  if (cuerpo.trim() && m !== 'GET') {
    let mapa = cuerpo.trim()
    try { mapa = JSON.stringify(JSON.parse(cuerpo)).replace(/"/g, "'").replace(/:/g, ': ').replace(/,/g, ', ') } catch { /* se deja el texto */ }
    lineas.push(`  body: jsonEncode(${mapa}),`)
  }
  lineas.push(');', 'print(response.statusCode);', 'print(response.body);')
  return lineas.join('\n')
}

export function ExploradorHttp() {
  const [srv] = useState(() => new ServidorSimulado({ latenciaMs: 700 }))
  const [metodo, setMetodo] = useState<Metodo>('GET')
  const [ruta, setRuta] = useState(RUTAS.GET)
  const [ct, setCt] = useState(true)
  const [cuerpo, setCuerpo] = useState('')
  const [lat, setLat] = useState(700)
  const [regs, setRegs] = useState<RegistroHttp[]>([])
  const [n, setN] = useState(0)
  const ultimo = regs[regs.length - 1]
  const total = ultimo ? (ultimo.tRespuesta ?? 0) : 0
  const t = useReproduccion(total, n, prefiereMenosMovimiento() ? 0 : 1)
  const llego = ultimo && t >= total

  const elegir = (m: Metodo) => { setMetodo(m); setRuta(RUTAS[m]); setCuerpo(CUERPOS[m] ?? '') }
  const enviar = () => {
    const [path, q] = ruta.split('?')
    const consulta = Object.fromEntries(new URLSearchParams(q ?? ''))
    const cab: Record<string, string> = ct ? { 'Content-Type': 'application/json; charset=UTF-8' } : {}
    const body = ['GET', 'DELETE'].includes(metodo) ? '' : cuerpo
    if (body && !ct) cab['content-type'] = 'text/plain; charset=utf-8'
    srv.escenario.latenciaMs = lat
    srv.registro.length = 0
    const { id, latenciaMs } = srv.enviar({ metodo, url: `https://${HOST}${ruta}`, scheme: 'https', host: HOST, ruta: path || '/', consulta, cabeceras: cab, cuerpo: body }, 0)
    srv.resolver(id, latenciaMs)
    setRegs([...srv.registro])
    setN((x) => x + 1)
  }

  return (
    <div className="explorador">
      <div className="expl-form">
        <div className="dart-ejemplos" role="radiogroup" aria-label="Método HTTP">
          {METODOS.map((m) => (
            <label key={m} className={`dart-pill${m === metodo ? ' activa' : ''}`}><input type="radio" name="expl-metodo" checked={m === metodo} onChange={() => elegir(m)} />{m}</label>
          ))}
        </div>
        <label className="expl-campo"><span>Ruta en https://{HOST}</span><input value={ruta} onChange={(e) => setRuta(e.target.value)} spellCheck={false} /></label>
        <label className="srv-check"><input type="checkbox" checked={ct} onChange={(e) => setCt(e.target.checked)} /><span>Cabecera <code>Content-Type: application/json; charset=UTF-8</code></span></label>
        {!['GET', 'DELETE'].includes(metodo) && (
          <label className="expl-campo"><span>Cuerpo (JSON)</span><textarea rows={4} value={cuerpo} onChange={(e) => setCuerpo(e.target.value)} spellCheck={false} /></label>
        )}
        <label className="srv-campo"><span>Latencia: <strong>{lat} ms</strong></span><input type="range" min={0} max={3000} step={100} value={lat} onChange={(e) => setLat(Number(e.target.value))} /></label>
        <button type="button" className="btn btn-primary" onClick={enviar}><Send className="icon" aria-hidden />Enviar petición</button>
        <p className="expl-ayuda">Prueba: GET <code>/albums/1000</code> (404), POST sin la cabecera, o GET <code>/todos?userId=7</code>.</p>
      </div>
      <div className="expl-res">
        <div className="vista-tel">
          <Telefono titulo="Explorador HTTP" cargando={!!ultimo && !llego}>
            {!ultimo ? <p className="tel-vacio">Arma una petición y presiona Enviar.</p> : !llego ? <p className="tel-vacio">Esperando respuesta…</p> : (
              <div className="tel-resp"><CodigoChip status={ultimo.status} frase={ultimo.frase} error={ultimo.error} /><pre>{formatearCuerpo(ultimo.cuerpoRespuesta ?? '').slice(0, 600)}</pre></div>
            )}
          </Telefono>
          <div className="vista-cable"><Cable peticiones={regs} t={t} /></div>
        </div>
        {llego && <InspectorHttp peticiones={regs} />}
        <Codigo lenguaje="dart" titulo="El mismo pedido en Dart" codigo={codigoDart(metodo, ruta, ct, cuerpo)} />
      </div>
    </div>
  )
}
