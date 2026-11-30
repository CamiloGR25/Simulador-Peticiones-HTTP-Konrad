/* Tarjeta de actividad: comprobar, pistas graduales, ver respuesta, puntaje. NO editar por simulador. */
import { useState, type ReactNode } from 'react'
import { Check, CircleCheck, CircleX, Eye, Lightbulb, SquareCheckBig } from 'lucide-react'
import { puntosDe, useSimulador } from '../estado'
import type { Actividad as TActividad, ActOrdenar, Resultado } from '../tipos'
import { TIPOS, ordenInicial } from './tipos-actividad'

export function Actividad({ act, numero }: { act: TActividad; numero: number }) {
  const { estadoDe, actualizar, toast, confirmar, cfg } = useSimulador()
  const st = estadoDe(act.id)
  const def = TIPOS[act.tipo]
  const pistas = act.pistas ?? []
  const cerrada = st.estado !== 'pendiente'
  const penal = cfg.penalizacionPista ?? 0.25

  const valorInicial = () => (st.valor ?? (act.tipo === 'ordenar' ? ordenInicial(act as ActOrdenar) : null))
  const [valor, setValor] = useState<unknown>(valorInicial)
  const [revisado, setRevisado] = useState(cerrada)
  const [resultado, setResultado] = useState<Resultado | null>(cerrada ? { ok: true } : null)
  const [faltaRespuesta, setFaltaRespuesta] = useState(false)

  const cambiar = (v: unknown) => {
    if (cerrada) return
    setValor(v)
    setRevisado(false)
    setFaltaRespuesta(false)
  }

  const comprobar = () => {
    if (cerrada) return
    if (def.vacio(valor, act)) { setFaltaRespuesta(true); return }
    const res = def.evaluar(act, valor)
    setResultado(res)
    setRevisado(true)
    if (res.ok) {
      const max = puntosDe(act)
      const puntos = Math.max(Math.round(max * (1 - penal * st.pistas)), Math.round(max * 0.25))
      actualizar(act.id, { estado: 'correcta', intentos: st.intentos + 1, puntos, valor })
      toast(`¡Bien hecho! +${puntos} puntos`)
    } else {
      actualizar(act.id, { intentos: st.intentos + 1, valor })
    }
  }

  const pedirPista = () => {
    if (st.pistas < pistas.length) actualizar(act.id, { pistas: st.pistas + 1 })
  }

  const revelar = async () => {
    const ok = await confirmar({
      titulo: '¿Ver la respuesta?',
      mensaje: (
        <p>
          Intentarlo un poco más ayuda a aprender. Si ves la respuesta, la actividad quedará como <strong>resuelta con ayuda</strong> y no sumará puntos.
          {st.pistas < pistas.length && ' Aún tienes pistas disponibles.'}
        </p>
      ),
      aceptar: 'Ver respuesta',
      cancelar: 'Seguir intentando',
    })
    if (!ok) return
    const sol = def.solucion(act)
    setValor(sol)
    setRevisado(true)
    setResultado({ ok: true })
    actualizar(act.id, { estado: 'revelada', puntos: 0, valor: sol })
  }

  const quedan = pistas.length - st.pistas
  const estadoTxt =
    st.estado === 'correcta' ? <><Check className="icon" aria-hidden />+{st.puntos} pts</> :
    st.estado === 'revelada' ? <><Eye className="icon" aria-hidden />Resuelta con ayuda</> :
    st.intentos ? `${st.intentos} intento(s)` : 'Pendiente'

  return (
    <article
      className={`card activity${st.estado === 'correcta' ? ' is-correct' : ''}${st.estado === 'revelada' ? ' is-revealed' : ''}`}
      id={`act-${act.id}`}
      aria-labelledby={`act-t-${act.id}`}
    >
      <div className="act-head">
        <span className="act-tag">
          <SquareCheckBig className="icon" aria-hidden />
          <b>Actividad {numero}</b> · {act.etiquetaTipo ?? def.etiqueta} · {puntosDe(act)} pts
        </span>
        <span className={`act-status${st.estado === 'correcta' ? ' ok' : st.estado === 'revelada' ? ' rev' : ''}`} aria-live="polite">
          {estadoTxt}
        </span>
      </div>
      <div className="act-body">
        {act.titulo ? <h3 id={`act-t-${act.id}`}>{act.titulo}</h3> : <span className="sr-only" id={`act-t-${act.id}`}>Actividad {numero}</span>}
        <div className="act-prompt">{act.enunciado}</div>
        {def.ayuda && <p className="nav-meta" style={{ margin: '-8px 0 10px' }}>{def.ayuda}</p>}
        <def.Entrada act={act} valor={valor} onCambio={cambiar} bloqueado={cerrada} revisado={revisado} resultado={resultado} comprobar={comprobar} />

        <div className="act-actions">
          <button type="button" className="btn btn-primary" onClick={comprobar} disabled={cerrada}>
            <Check className="icon" aria-hidden />
            Comprobar
          </button>
          {pistas.length > 0 && (
            <button type="button" className="btn btn-hint" onClick={pedirPista} disabled={cerrada || quedan <= 0}>
              <Lightbulb className="icon" aria-hidden />
              {quedan > 0 ? `Pedir pista (${quedan})` : 'Sin más pistas'}
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn btn-reveal" onClick={revelar} disabled={cerrada}>
            <Eye className="icon" aria-hidden />
            Ver respuesta
          </button>
        </div>

        {st.pistas > 0 && (
          <div className="hints" aria-live="polite">
            {pistas.slice(0, st.pistas).map((p, i) => (
              <div className="hint" key={i}>
                <Lightbulb className="icon" aria-hidden />
                <div>
                  <span className="hint-label">Pista {i + 1} de {pistas.length}</span>
                  {p}
                </div>
              </div>
            ))}
          </div>
        )}

        <Retro st={st.estado} revisado={revisado} resultado={resultado} faltaRespuesta={faltaRespuesta}
          pistasUsadas={st.pistas} quedanPistas={quedan} intentos={st.intentos}
          explicacion={act.explicacion} respuestaTexto={act.respuestaTexto} />
      </div>
    </article>
  )
}

function Retro(p: {
  st: 'pendiente' | 'correcta' | 'revelada'
  revisado: boolean
  resultado: Resultado | null
  faltaRespuesta: boolean
  pistasUsadas: number
  quedanPistas: number
  intentos: number
  explicacion?: ReactNode
  respuestaTexto?: ReactNode
}) {
  let clase = '', titulo = '', cuerpo: ReactNode = null
  if (p.st === 'revelada') {
    clase = 'rev'; titulo = 'Respuesta'
    cuerpo = <>{p.respuestaTexto && <p>{p.respuestaTexto}</p>}{p.explicacion}</>
  } else if (p.st === 'correcta') {
    clase = 'ok'
    titulo = '¡Correcto!' + (p.pistasUsadas ? ` (usaste ${p.pistasUsadas} pista${p.pistasUsadas > 1 ? 's' : ''})` : '')
    cuerpo = <>{p.resultado?.mensaje && <p>{p.resultado.mensaje}</p>}{p.explicacion}</>
  } else if (p.faltaRespuesta) {
    clase = 'err'; titulo = 'Falta tu respuesta'; cuerpo = <p>Completa la actividad antes de comprobar.</p>
  } else if (p.revisado && p.resultado && !p.resultado.ok) {
    clase = 'err'; titulo = 'Aún no es correcto'
    cuerpo = (
      <>
        {p.resultado.mensaje && <p>{p.resultado.mensaje}</p>}
        {p.quedanPistas > 0 ? <p>¿Te sientes atascado? Pide una pista.</p> : p.intentos >= 2 && <p>Si ya intentaste varias veces, puedes ver la respuesta con su explicación.</p>}
      </>
    )
  }
  if (!clase) return <div className="feedback" role="status" />
  const Icono = clase === 'ok' ? CircleCheck : clase === 'err' ? CircleX : Eye
  return (
    <div className={`feedback show ${clase}`} role="status">
      <Icono className="icon" aria-hidden />
      <div>
        <p className="feedback-title">{titulo}</p>
        <div>{cuerpo}</div>
      </div>
    </div>
  )
}
