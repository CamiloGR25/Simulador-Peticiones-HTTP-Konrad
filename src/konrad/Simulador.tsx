/* Shell del simulador: encabezado con logo, menú, secciones, navegación, cierre. NO editar por simulador. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import {
  ArrowLeft, ArrowRight, BookOpen, Check, CircleCheck, Clock, Lightbulb, Link as LinkIcon, Menu, Moon,
  Printer, RotateCcw, SignalHigh, SquareCheckBig, Sun, Target, Trophy, User,
} from 'lucide-react'
import { ProveedorSimulador, almacen, useSimulador } from './estado'
import { Actividad } from './actividades/Actividad'
import type { ConfigSimulador, Seccion } from './tipos'

const LOGO_CLARO = `${import.meta.env.BASE_URL}img/logo-konrad.png`
const LOGO_OSCURO = `${import.meta.env.BASE_URL}img/logo-konrad-blanco.png`
const GRUPOS: Record<string, string> = { contexto: 'Inicio', teoria: 'Explicación', practica: 'Práctica', cierre: 'Cierre' }

function validar(cfg: ConfigSimulador): string[] {
  const e: string[] = []
  const ids = new Set<string>()
  if (!cfg.id || !cfg.titulo || !cfg.asignatura) e.push('Faltan id, titulo o asignatura.')
  if (!cfg.secciones.length) e.push('Debe haber al menos una sección.')
  for (const s of cfg.secciones) {
    if (ids.has(s.id)) e.push(`Id de sección repetido: ${s.id}`)
    ids.add(s.id)
    for (const a of s.actividades ?? []) {
      if (ids.has('a:' + a.id)) e.push(`Id de actividad repetido: ${a.id}`)
      ids.add('a:' + a.id)
      if ((a.pistas?.length ?? 0) < 2) console.warn(`[KonradSim] La actividad ${a.id} tiene menos de 2 pistas.`)
      if (!a.explicacion) console.warn(`[KonradSim] La actividad ${a.id} no tiene explicación.`)
    }
  }
  return e
}

function useHash() {
  return useSyncExternalStore(
    (cb) => { window.addEventListener('hashchange', cb); return () => window.removeEventListener('hashchange', cb) },
    () => decodeURIComponent(window.location.hash.replace(/^#\/?/, '')),
  )
}

export function Simulador({ cfg }: { cfg: ConfigSimulador }) {
  const errores = useMemo(() => validar(cfg), [cfg])
  if (errores.length) {
    return (
      <div className="card" style={{ maxWidth: 720, margin: '60px auto' }}>
        <h2>Error en el contenido del simulador</h2>
        <ul>{errores.map((e) => <li key={e}>{e}</li>)}</ul>
      </div>
    )
  }
  return (
    <ProveedorSimulador cfg={cfg}>
      <Marco />
    </ProveedorSimulador>
  )
}

function Marco() {
  const { cfg, resumen, reiniciar, confirmar, toast, visitar, progreso, estadoDe } = useSimulador()
  const hash = useHash()
  const indice = Math.max(0, cfg.secciones.findIndex((s) => s.id === hash))
  const sec = cfg.secciones[indice] as Seccion
  const [menu, setMenu] = useState(false)
  const [tema, setTema] = useState(() => document.documentElement.getAttribute('data-theme') ?? 'light')
  const main = useRef<HTMLElement>(null)
  const primera = useRef(true)

  useEffect(() => { document.documentElement.setAttribute('data-theme', tema) }, [tema])
  useEffect(() => {
    visitar(sec.id)
    document.title = `${sec.titulo} · ${cfg.titulo} | Konrad Lorenz`
    if (primera.current) { primera.current = false; return }
    main.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [sec.id, sec.titulo, cfg.titulo, visitar])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [])

  const numeros = useMemo(() => {
    const m: Record<string, number> = {}
    let n = 0
    cfg.secciones.forEach((s) => (s.actividades ?? []).forEach((a) => { m[a.id] = ++n }))
    return m
  }, [cfg])

  const completa = (s: Seccion) => {
    const acts = s.actividades ?? []
    return acts.length ? acts.every((a) => estadoDe(a.id).estado !== 'pendiente') : !!progreso.visitadas[s.id]
  }
  const pct = Math.round((cfg.secciones.filter(completa).length / cfg.secciones.length) * 100)
  const ir = (i: number) => { const s = cfg.secciones[i]; if (s) window.location.hash = '#/' + s.id }

  const cambiarTema = () => {
    const t = tema === 'dark' ? 'light' : 'dark'
    setTema(t)
    almacen.guardar('konrad-sim-tema', t)
  }
  const pedirReinicio = async () => {
    const ok = await confirmar({
      titulo: '¿Reiniciar el simulador?',
      mensaje: <p>Se borrarán tus respuestas, pistas usadas y puntaje. Esta acción no se puede deshacer.</p>,
      aceptar: 'Sí, reiniciar',
    })
    if (!ok) return
    reiniciar()
    ir(0)
    toast('Progreso reiniciado', 'info')
    window.setTimeout(() => window.location.reload(), 300)
  }

  let grupoPrevio = ''
  return (
    <>
      <header className="topbar">
        <button className="icon-btn menu-btn" type="button" aria-label="Abrir menú de secciones" aria-expanded={menu} aria-controls="sidebar" onClick={() => setMenu(!menu)}>
          <Menu className="icon" aria-hidden />
        </button>
        <a className="brand" href={'#/' + cfg.secciones[0]?.id} aria-label="Inicio del simulador">
          <img className="brand-logo" src={LOGO_OSCURO} alt="Fundación Universitaria Konrad Lorenz" width={132} height={44} />
          <span className="brand-sep" aria-hidden />
          <span className="brand-text">
            <p className="brand-eyebrow">{cfg.asignatura}</p>
            <p className="brand-title">{cfg.titulo}</p>
          </span>
        </a>
        <div className="topbar-actions">
          <span className="score-chip" aria-live="polite" title={`${resumen.resueltas} de ${resumen.total} actividades resueltas`}>
            <Trophy className="icon" aria-hidden />
            <span>{resumen.puntos}<span className="txt"> / {resumen.maximo} pts</span></span>
          </span>
          <button className="icon-btn" type="button" onClick={cambiarTema} aria-label={tema === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}>
            {tema === 'dark' ? <Sun className="icon" aria-hidden /> : <Moon className="icon" aria-hidden />}
          </button>
          <button className="icon-btn" type="button" onClick={pedirReinicio} aria-label="Reiniciar progreso" title="Reiniciar progreso">
            <RotateCcw className="icon" aria-hidden />
          </button>
        </div>
      </header>
      <div className="progress" role="progressbar" aria-label="Progreso del simulador" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <div className="progress-fill" style={{ width: pct + '%' }} />
      </div>

      <div className="layout">
        <nav className={`sidebar${menu ? ' open' : ''}`} id="sidebar" aria-label="Secciones del simulador">
          {cfg.secciones.map((s, i) => {
            const g = s.grupo ?? GRUPOS[s.tipo] ?? 'Contenido'
            const label = g !== grupoPrevio ? <p className="nav-group-label">{g}</p> : null
            grupoPrevio = g
            const acts = s.actividades ?? []
            const hechas = acts.filter((a) => estadoDe(a.id).estado !== 'pendiente').length
            const done = completa(s)
            return (
              <div key={s.id}>
                {label}
                <button type="button" className={`nav-item${done ? ' is-done' : ''}`} aria-current={s.id === sec.id ? 'page' : undefined}
                  onClick={() => { ir(i); setMenu(false) }}>
                  <span className="nav-num">{done ? <Check className="icon" aria-hidden /> : String(i + 1).padStart(2, '0')}</span>
                  <span className="nav-label">{s.etiqueta ?? s.titulo}</span>
                  {acts.length > 0 && <span className="nav-meta">{hechas}/{acts.length}</span>}
                </button>
              </div>
            )
          })}
          <div className="sidebar-foot">
            <img className="logo-claro" src={LOGO_CLARO} alt="Fundación Universitaria Konrad Lorenz" width={198} height={34} />
            <img className="logo-oscuro" src={LOGO_OSCURO} alt="Fundación Universitaria Konrad Lorenz" width={102} height={34} />
            {cfg.asignatura}
          </div>
        </nav>
        <div className={`scrim${menu ? ' show' : ''}`} onClick={() => setMenu(false)} />

        <main className="main" id="contenido" tabIndex={-1} ref={main}>
          <div className="section" key={sec.id}>
            {sec.tipo === 'contexto' ? <Contexto sec={sec} alComenzar={() => ir(indice + 1)} /> : <Cabecera sec={sec} indice={indice} />}
            {sec.tipo === 'cierre' && <Resultado />}
            {sec.contenido && <div className="blocks">{sec.contenido}</div>}
            {(sec.actividades ?? []).map((a) => <Actividad key={a.id} act={a} numero={numeros[a.id] ?? 0} />)}
            {sec.tipo === 'cierre' && <CierreExtra sec={sec} />}
            <nav className="pager" aria-label="Navegación entre secciones">
              {indice > 0 ? (
                <button type="button" className="btn btn-ghost" onClick={() => ir(indice - 1)}>
                  <ArrowLeft className="icon" aria-hidden /><span>{cfg.secciones[indice - 1]?.etiqueta ?? cfg.secciones[indice - 1]?.titulo}</span>
                </button>
              ) : <span />}
              {indice < cfg.secciones.length - 1 && (
                <button type="button" className="btn btn-primary" onClick={() => ir(indice + 1)}>
                  <span>{cfg.secciones[indice + 1]?.etiqueta ?? cfg.secciones[indice + 1]?.titulo}</span><ArrowRight className="icon" aria-hidden />
                </button>
              )}
            </nav>
          </div>
        </main>

        <footer className="footer">
          <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img className="logo-claro" src={LOGO_CLARO} alt="" width={174} height={30} />
            <img className="logo-oscuro" src={LOGO_OSCURO} alt="" width={90} height={30} />
            <span>Fundación Universitaria Konrad Lorenz · Vigilada Mineducación</span>
          </span>
          <span>{cfg.asignatura}{cfg.docente ? ` · ${cfg.docente}` : ''} · {new Date().getFullYear()}</span>
        </footer>
      </div>
    </>
  )
}

function Cabecera({ sec, indice }: { sec: Seccion; indice: number }) {
  return (
    <header className="section-head">
      <span className="eyebrow">{sec.eyebrow ?? `${GRUPOS[sec.tipo] ?? 'Sección'} · ${String(indice + 1).padStart(2, '0')}`}</span>
      <h2>{sec.titulo}</h2>
      {sec.descripcion && <p className="lead">{sec.descripcion}</p>}
    </header>
  )
}

function Lista({ items, icono }: { items: ReactNode[]; icono: 'circulo' | 'check' }) {
  const I = icono === 'circulo' ? CircleCheck : Check
  return <ul className="check-list">{items.map((o, i) => <li key={i}><I className="icon" aria-hidden /><span>{o}</span></li>)}</ul>
}

function Contexto({ sec, alComenzar }: { sec: Seccion; alComenzar: () => void }) {
  const { cfg, todas } = useSimulador()
  return (
    <>
      <section className="hero">
        <span className="eyebrow">{cfg.asignatura}{cfg.unidad ? ` · ${cfg.unidad}` : ''}</span>
        <h1>{cfg.titulo}</h1>
        {cfg.subtitulo && <p className="lead">{cfg.subtitulo}</p>}
        <div className="hero-meta">
          {cfg.duracion && <span className="meta-chip"><Clock className="icon" aria-hidden />{cfg.duracion}</span>}
          {cfg.nivel && <span className="meta-chip"><SignalHigh className="icon" aria-hidden />{cfg.nivel}</span>}
          <span className="meta-chip"><SquareCheckBig className="icon" aria-hidden />{todas.length} actividades prácticas</span>
          {cfg.docente && <span className="meta-chip"><User className="icon" aria-hidden />{cfg.docente}</span>}
        </div>
        <div className="hero-cta">
          <button type="button" className="btn btn-lima" onClick={alComenzar}>Comenzar<ArrowRight className="icon" aria-hidden /></button>
        </div>
      </section>
      <div className="grid-2">
        {sec.objetivos?.length ? (
          <div className="card">
            <p className="card-title"><Target className="icon" aria-hidden />Objetivos de aprendizaje</p>
            <Lista items={sec.objetivos} icono="circulo" />
          </div>
        ) : null}
        <div style={{ display: 'grid', gap: 16 }}>
          {sec.prerrequisitos?.length ? (
            <div className="card">
              <p className="card-title"><BookOpen className="icon" aria-hidden />Antes de empezar</p>
              <Lista items={sec.prerrequisitos} icono="check" />
            </div>
          ) : null}
          <div className="card">
            <p className="card-title"><Lightbulb className="icon" aria-hidden />Cómo funciona</p>
            <p style={{ margin: 0, color: 'var(--text-2)' }}>
              Lee la explicación y resuelve las actividades. Si te atascas, pide <strong>pistas</strong> (cada una reduce
              {' '}{Math.round((cfg.penalizacionPista ?? 0.25) * 100)} % los puntos de la actividad) o usa <strong>Ver respuesta</strong> para
              estudiar la solución. Tu progreso se guarda en este navegador.
            </p>
          </div>
        </div>
      </div>
    </>
  )
}

function Resultado() {
  const { resumen: r } = useSimulador()
  const pct = r.maximo ? Math.round((r.puntos / r.maximo) * 100) : 0
  const mensaje =
    r.resueltas < r.total ? 'Aún tienes actividades pendientes. Puedes volver a ellas desde el menú.' :
    pct >= 90 ? '¡Excelente dominio del tema!' :
    pct >= 70 ? 'Buen trabajo: repasa las actividades en las que usaste ayuda.' :
    'Te recomendamos repasar la explicación y repetir el simulador.'
  return (
    <section className="card summary" aria-label="Resultado" style={{ marginBottom: 28 }}>
      <div className="ring" style={{ ['--p' as string]: pct }} role="img" aria-label={`Puntaje ${pct} por ciento`}>
        <div className="ring-value"><strong>{pct}%</strong><span>{r.puntos} / {r.maximo} pts</span></div>
      </div>
      <div>
        <h3>{mensaje}</h3>
        <div className="stats">
          <div className="stat"><b>{r.correctas}</b><span>Resueltas por ti</span></div>
          <div className="stat"><b>{r.reveladas}</b><span>Con respuesta revelada</span></div>
          <div className="stat"><b>{r.pistas}</b><span>Pistas usadas</span></div>
          <div className="stat"><b>{r.total - r.resueltas}</b><span>Pendientes</span></div>
        </div>
        <div className="act-actions">
          <button type="button" className="btn btn-ghost" onClick={() => window.print()}><Printer className="icon" aria-hidden />Imprimir / PDF</button>
        </div>
      </div>
    </section>
  )
}

function CierreExtra({ sec }: { sec: Seccion }) {
  return (
    <div className="blocks" style={{ marginTop: 28 }}>
      {sec.resumen?.length ? (<><h3>Ideas clave</h3><Lista items={sec.resumen} icono="circulo" /></>) : null}
      {sec.referencias?.length ? (
        <>
          <h3>Referencias y recursos</h3>
          <ul className="ref-list">
            {sec.referencias.map((ref, i) => {
              const r = typeof ref === 'string' ? { texto: ref } : ref
              return (
                <li key={i}>
                  {r.url ? <LinkIcon className="icon" aria-hidden /> : <BookOpen className="icon" aria-hidden />}
                  <span>{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.texto}</a> : r.texto}</span>
                </li>
              )
            })}
          </ul>
        </>
      ) : null}
    </div>
  )
}
