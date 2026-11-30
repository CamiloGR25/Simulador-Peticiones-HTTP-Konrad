/* Laboratorio HTTP: editor Dart + teléfono con la salida en el tiempo + cable al servidor +
   pestañas Consola / Red / Tiempo / Servidor. Ejemplos resueltos y reto "Tu turno" (sin puntaje). */
import { Fragment, useRef, useState, type ReactNode } from 'react'
import { BookOpen, CircleCheck, Clock, Copy, ExternalLink, Eye, Lightbulb, Network, PencilLine, Play, RotateCcw, Server, ShieldCheck, Terminal } from 'lucide-react'
import { almacen, useSimulador } from '@/konrad'
import { ejecutarDart, validarEjercicio, type ResultadoDart, type ResultadoValidacion } from '@/dart'
import type { Reto } from '@/datos/retos'
import type { Ejemplo } from '@/datos/ejemplos'
import type { Escenario } from '@/servidor/tipos'
import { ESCENARIO_BASE, ServidorSimulado } from '@/servidor/servidor'
import { EditorDart } from '../dart/EditorDart'
import { Consola } from '../dart/Consola'
import { Lista } from '../dart/EjercicioDart'
import { Cable, Telefono, prefiereMenosMovimiento, useReproduccion } from './comunes'
import { InspectorHttp } from './Inspector'
import { LineaTiempo } from './LineaTiempo'
import { PanelServidor } from './PanelServidor'

/** Convierte `texto` entre comillas invertidas en <code>. */
export function conCodigo(s: string): ReactNode {
  return s.split(/(`[^`]+`)/g).map((p, i) => (p.startsWith('`') && p.endsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : <Fragment key={i}>{p}</Fragment>))
}

type Pestana = 'consola' | 'red' | 'tiempo' | 'servidor'

/** Teléfono + cable + pestañas para mostrar una ejecución. */
export function VistaEjecucion({ resultado, clave, servidor, escenario, onEscenario, bloqueado, version, onReiniciar, telefono, tituloApp = 'Consola de la app' }: {
  resultado: ResultadoDart | null; clave: number; servidor: ServidorSimulado; escenario: Escenario; onEscenario?: (e: Escenario) => void
  bloqueado?: boolean; version: number; onReiniciar: () => void; telefono?: (t: number) => ReactNode; tituloApp?: string
}) {
  const [pest, setPest] = useState<Pestana>('consola')
  const [vel, setVel] = useState(() => (prefiereMenosMovimiento() ? 0 : 1))
  const total = resultado?.tiempoTotal ?? 0
  const t = useReproduccion(total, clave, vel)
  const visibles = resultado ? resultado.salidaT.filter((l) => l.t <= t) : []
  const enVuelo = !!resultado?.peticiones.some((p) => p.tEnvio <= t && t < (p.tRespuesta ?? Infinity))
  const terminado = !resultado || t >= total
  return (
    <div className="vista">
      <div className="vista-tel">
        <Telefono titulo={tituloApp} cargando={enVuelo}>
          {telefono ? telefono(t) : (
            !resultado ? <p className="tel-vacio">Ejecuta el código para ver la salida aquí.</p> : (
              <pre className="tel-salida" aria-live="polite">
                {visibles.map((l, i) => <div key={i}>{l.texto || ' '}</div>)}
                {terminado && resultado.errores[0] && <div className="tel-error">{resultado.errores[0].tipo === 'compilacion' ? 'No compila' : 'Error'}: ver pestaña Consola</div>}
                {!terminado && <div className="tel-cursor" aria-hidden>▌</div>}
              </pre>
            )
          )}
        </Telefono>
        <div className="vista-cable">
          <Cable peticiones={resultado?.peticiones ?? []} t={t} />
          <div className="srv-icono"><Server className="icon" aria-hidden /><span>jsonplaceholder<br />.typicode.com</span><small>simulado</small></div>
        </div>
        <div className="vista-vel">
          <span className="vista-reloj"><Clock className="icon" aria-hidden /> {Math.round(t)} / {total} ms</span>
          <label>Velocidad
            <select value={vel} onChange={(e) => setVel(Number(e.target.value))}>
              <option value={1}>Real (×1)</option><option value={0.25}>Lenta (×¼)</option><option value={4}>Rápida (×4)</option><option value={0}>Instantánea</option>
            </select>
          </label>
        </div>
      </div>
      <div className="vista-tabs" role="tablist" aria-label="Detalle de la ejecución">
        {([['consola', 'Consola', Terminal], ['red', `Red${resultado?.peticiones.length ? ` (${resultado.peticiones.length})` : ''}`, Network], ['tiempo', 'Tiempo', Clock], ['servidor', 'Servidor', Server]] as const).map(([k, txt, I]) => (
          <button key={k} type="button" role="tab" aria-selected={pest === k} className={pest === k ? 'activa' : ''} onClick={() => setPest(k)}><I className="icon" aria-hidden />{txt}</button>
        ))}
      </div>
      <div className="vista-panel" role="tabpanel">
        {pest === 'consola' && <Consola resultado={resultado} />}
        {pest === 'red' && <InspectorHttp peticiones={resultado?.peticiones ?? []} />}
        {pest === 'tiempo' && <LineaTiempo resultado={resultado} t={t} />}
        {pest === 'servidor' && <PanelServidor escenario={escenario} onCambio={(e) => onEscenario?.(e)} servidor={servidor} bloqueado={bloqueado || !onEscenario} version={version} onReiniciar={onReiniciar} />}
      </div>
    </div>
  )
}

/** Servidor propio de un laboratorio (conserva datos entre ejecuciones si hay persistencia). */
export function useServidor(inicial: Escenario) {
  const ref = useRef<ServidorSimulado | null>(null)
  if (!ref.current) ref.current = new ServidorSimulado(inicial)
  const [escenario, setEsc] = useState<Escenario>({ ...ESCENARIO_BASE, ...inicial })
  const [version, setVersion] = useState(0)
  const servidor = ref.current
  const setEscenario = (e: Escenario) => { const n = { ...ESCENARIO_BASE, ...e }; servidor.escenario = n; setEsc(n) }
  const reiniciar = () => { servidor.reiniciar(); setVersion((v) => v + 1) }
  return { servidor, escenario, setEscenario, version, setVersion, reiniciar }
}

interface EstadoReto { codigo: string; completado: boolean }

export function LaboratorioHttp({ ejemplos, reto, idReto, alto = '340px' }: { ejemplos: Ejemplo[]; reto?: Reto; idReto?: string; alto?: string }) {
  const { cfg, confirmar } = useSimulador()
  const clave = `konrad-sim:${cfg.id}:reto:${idReto ?? 'x'}`
  const [idx, setIdx] = useState(0)
  const [codigo, setCodigo] = useState(ejemplos[0]?.codigo ?? '')
  const [res, setRes] = useState<ResultadoDart | null>(null)
  const [nEjec, setNEjec] = useState(0)
  const [estadoReto, setEstadoReto] = useState<EstadoReto>(() => almacen.leer(clave, { codigo: reto?.plantilla ?? '', completado: false }))
  const [verif, setVerif] = useState<ResultadoValidacion | null>(null)
  const [pista, setPista] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const srv = useServidor(ejemplos[0]?.escenario ?? {})
  const enReto = !!reto && idx === ejemplos.length
  const ejemplo = ejemplos[idx]

  const guardarReto = (e: EstadoReto) => { setEstadoReto(e); almacen.guardar(clave, e) }
  const codigoActual = enReto ? estadoReto.codigo : codigo
  const cambiar = (v: string) => { if (enReto) guardarReto({ ...estadoReto, codigo: v }); else setCodigo(v) }
  const ejecutar = () => { setRes(ejecutarDart(codigoActual, { servidor: srv.servidor })); setNEjec((n) => n + 1); srv.setVersion((v) => v + 1) }
  const elegir = (i: number) => {
    setIdx(i); setRes(null); setVerif(null); setPista(false)
    if (i < ejemplos.length) setCodigo(ejemplos[i]?.codigo ?? '')
    srv.setEscenario(i < ejemplos.length ? (ejemplos[i]?.escenario ?? {}) : {})
    srv.reiniciar()
  }
  const verificar = () => {
    if (!reto) return
    const r = validarEjercicio(estadoReto.codigo, reto.pruebas, reto.requisitos)
    setVerif(r)
    ejecutar()
    if (r.ok && !estadoReto.completado) guardarReto({ ...estadoReto, completado: true })
  }
  const verSolucion = async () => {
    if (!reto) return
    const ok = await confirmar({
      titulo: '¿Ver la solución?',
      mensaje: <p>Intenta primero con la pista. Si cargas la solución, reemplazará tu código en el editor (este reto no da puntos, así que úsala para estudiar).</p>,
      aceptar: 'Cargar solución', cancelar: 'Seguir intentando',
    })
    if (ok) { guardarReto({ ...estadoReto, codigo: reto.solucion }); setVerif(null); setRes(null) }
  }
  const reiniciar = () => {
    if (enReto && reto) { guardarReto({ codigo: reto.plantilla, completado: estadoReto.completado }); setVerif(null) }
    else setCodigo(ejemplo?.codigo ?? '')
    setRes(null)
  }
  const copiarDartPad = async () => {
    try { await navigator.clipboard.writeText(codigoActual); setCopiado(true); setTimeout(() => setCopiado(false), 2500) } catch { setCopiado(false) }
    window.open('https://dartpad.dev', '_blank', 'noopener')
  }

  return (
    <div className="dart-lab http-lab">
      <div className="dart-ejemplos" role="group" aria-label="Ejemplos y reto">
        {ejemplos.map((e, i) => (
          <button key={e.titulo} type="button" className={`dart-pill${i === idx ? ' activa' : ''}`} aria-pressed={i === idx} onClick={() => elegir(i)}>{e.titulo}</button>
        ))}
        {reto && (
          <button type="button" className={`dart-pill dart-pill-reto${enReto ? ' activa' : ''}`} aria-pressed={enReto} onClick={() => elegir(ejemplos.length)}>
            {estadoReto.completado ? <CircleCheck className="icon" aria-hidden /> : <PencilLine className="icon" aria-hidden />}Tu turno
          </button>
        )}
      </div>

      {enReto && reto ? (
        <div className="reto-consigna">
          <p className="reto-tit"><PencilLine className="icon" aria-hidden />Tu turno{estadoReto.completado && <span className="dart-chip ok"><CircleCheck className="icon" aria-hidden />Completado</span>}</p>
          <p>{conCodigo(reto.consigna)}</p>
          <p className="reto-nota">Práctica libre: no suma puntos. <strong>Verificar</strong> prueba tu código en varios escenarios del servidor y revisa las peticiones que envías.</p>
        </div>
      ) : (
        <p className="dart-nota"><BookOpen className="icon" aria-hidden /><span><strong>Ejemplo resuelto:</strong> ejecútalo, cámbialo y observa qué pasa.{ejemplo?.nota ? ` ${ejemplo.nota}` : ''}</span></p>
      )}

      <div className="http-lab-grid">
        <EditorDart valor={codigoActual} onCambio={cambiar} onEjecutar={ejecutar} alto={alto} lineaError={res?.errores[0]?.linea} archivo={enReto ? 'tu_turno.dart' : 'main.dart'} />
        <VistaEjecucion resultado={res} clave={nEjec} servidor={srv.servidor} escenario={srv.escenario} onEscenario={srv.setEscenario} version={srv.version} onReiniciar={srv.reiniciar} />
      </div>

      <div className="act-actions" style={{ marginTop: 12 }}>
        <button type="button" className={`btn ${enReto ? 'btn-ghost' : 'btn-primary'}`} onClick={ejecutar}><Play className="icon" aria-hidden />Ejecutar</button>
        {enReto && <button type="button" className="btn btn-primary" onClick={verificar}><ShieldCheck className="icon" aria-hidden />Verificar</button>}
        {enReto && <button type="button" className="btn btn-hint" onClick={() => setPista(true)} disabled={pista}><Lightbulb className="icon" aria-hidden />Pista</button>}
        <button type="button" className="btn btn-ghost" onClick={reiniciar}><RotateCcw className="icon" aria-hidden />{enReto ? 'Volver a la plantilla' : 'Restablecer ejemplo'}</button>
        <span className="spacer" />
        <button type="button" className="btn btn-ghost btn-sm" onClick={copiarDartPad} title="Opcional: copia el código y abre DartPad (necesita internet)"><Copy className="icon" aria-hidden />{copiado ? 'Copiado' : 'Copiar y abrir DartPad'}<ExternalLink className="icon" aria-hidden /></button>
        {enReto && <button type="button" className="btn btn-reveal" onClick={verSolucion}><Eye className="icon" aria-hidden />Ver solución</button>}
      </div>

      {enReto && reto && pista && (
        <div className="hint" style={{ marginTop: 12 }}><Lightbulb className="icon" aria-hidden /><div><span className="hint-label">Pista</span>{conCodigo(reto.pista)}</div></div>
      )}

      {enReto && verif && (
        <div className={`feedback show ${verif.ok ? 'ok' : 'err'}`} role="status">
          {verif.ok ? <CircleCheck className="icon" aria-hidden /> : <ShieldCheck className="icon" aria-hidden />}
          <div>
            <p className="feedback-title">{verif.ok ? '¡Lo lograste!' : verif.compila ? 'Casi: revisa lo que falta' : 'Tu código todavía no compila'}</p>
            {!verif.compila && <p>{verif.errores[0]?.linea ? `Línea ${verif.errores[0].linea}: ` : ''}{verif.errores[0]?.mensaje}</p>}
            {verif.compila && (
              <Lista titulo="Comprobaciones" items={[
                ...verif.requisitos.map((q) => ({ texto: q.mensaje, ok: q.ok })),
                ...verif.pruebas.map((p) => ({ texto: p.nombre, ok: p.ok, detalle: p.ok ? undefined : p.detalle })),
              ]} />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
