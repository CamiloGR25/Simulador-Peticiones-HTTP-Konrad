/* Progreso, puntaje, toasts y diálogos de confirmación. NO editar por simulador. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CircleCheck, TriangleAlert } from 'lucide-react'
import type { Actividad, ConfigSimulador, EstadoActividad } from './tipos'

export const almacen = {
  leer<T>(k: string, d: T): T {
    try {
      const v = localStorage.getItem(k)
      return v ? (JSON.parse(v) as T) : d
    } catch {
      return d
    }
  },
  guardar(k: string, v: unknown) {
    try {
      localStorage.setItem(k, JSON.stringify(v))
    } catch {
      /* modo privado o almacenamiento bloqueado */
    }
  },
}

/** Minúsculas, sin tildes y espacios colapsados: para comparar respuestas. */
export function normalizar(t: string): string {
  return String(t ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Barajado determinista (mismo orden en cada recarga). */
export function mezclar<T>(arr: T[], semilla: string): T[] {
  const a = arr.slice()
  let s = 0
  for (let i = 0; i < semilla.length; i++) s = (s * 31 + semilla.charCodeAt(i)) >>> 0
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j] as T, a[i] as T]
  }
  return a
}

type Progreso = { actividades: Record<string, EstadoActividad>; visitadas: Record<string, boolean> }
const VACIO: EstadoActividad = { estado: 'pendiente', intentos: 0, pistas: 0, puntos: 0, valor: null }

interface Ctx {
  cfg: ConfigSimulador
  progreso: Progreso
  estadoDe: (id: string) => EstadoActividad
  actualizar: (id: string, cambio: Partial<EstadoActividad>) => void
  visitar: (seccionId: string) => void
  reiniciar: () => void
  toast: (msg: string, tipo?: 'ok' | 'info') => void
  confirmar: (o: { titulo: string; mensaje: ReactNode; aceptar?: string; cancelar?: string }) => Promise<boolean>
  resumen: { total: number; resueltas: number; correctas: number; reveladas: number; puntos: number; maximo: number; pistas: number }
  todas: Actividad[]
}

const Contexto = createContext<Ctx | null>(null)
export function useSimulador(): Ctx {
  const c = useContext(Contexto)
  if (!c) throw new Error('useSimulador debe usarse dentro de <Simulador>')
  return c
}
export const puntosDe = (a: Actividad) => a.puntos ?? 10

export function ProveedorSimulador({ cfg, children }: { cfg: ConfigSimulador; children: ReactNode }) {
  const clave = `konrad-sim:${cfg.id}:v${cfg.versionContenido ?? 1}`
  const [progreso, setProgreso] = useState<Progreso>(() => almacen.leer(clave, { actividades: {}, visitadas: {} }))
  useEffect(() => almacen.guardar(clave, progreso), [clave, progreso])

  const todas = useMemo(() => cfg.secciones.flatMap((s) => s.actividades ?? []), [cfg])
  const estadoDe = useCallback((id: string) => progreso.actividades[id] ?? VACIO, [progreso])
  const actualizar = useCallback((id: string, cambio: Partial<EstadoActividad>) => {
    setProgreso((p) => ({ ...p, actividades: { ...p.actividades, [id]: { ...(p.actividades[id] ?? VACIO), ...cambio } } }))
  }, [])
  const visitar = useCallback((sid: string) => {
    setProgreso((p) => (p.visitadas[sid] ? p : { ...p, visitadas: { ...p.visitadas, [sid]: true } }))
  }, [])
  const reiniciar = useCallback(() => {
    // Borra también el estado guardado por simulaciones propias (claves konrad-sim:<id>:...)
    try {
      Object.keys(localStorage).filter((k) => k.startsWith(`konrad-sim:${cfg.id}:`) && k !== clave).forEach((k) => localStorage.removeItem(k))
    } catch { /* almacenamiento bloqueado */ }
    setProgreso({ actividades: {}, visitadas: {} })
  }, [cfg.id, clave])

  const resumen = useMemo(() => {
    const r = { total: 0, resueltas: 0, correctas: 0, reveladas: 0, puntos: 0, maximo: 0, pistas: 0 }
    for (const a of todas) {
      const st = progreso.actividades[a.id] ?? VACIO
      r.total++
      r.maximo += puntosDe(a)
      r.pistas += st.pistas
      if (st.estado === 'correcta') { r.resueltas++; r.correctas++; r.puntos += st.puntos }
      if (st.estado === 'revelada') { r.resueltas++; r.reveladas++ }
    }
    return r
  }, [todas, progreso])

  /* Toast */
  const [msg, setMsg] = useState<{ texto: string; tipo: 'ok' | 'info'; n: number } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const toast = useCallback((texto: string, tipo: 'ok' | 'info' = 'ok') => {
    setMsg({ texto, tipo, n: Date.now() })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMsg(null), 2600)
  }, [])

  /* Diálogo de confirmación */
  const dlg = useRef<HTMLDialogElement>(null)
  const [conf, setConf] = useState<{ titulo: string; mensaje: ReactNode; aceptar?: string; cancelar?: string; resolver: (b: boolean) => void } | null>(null)
  const confirmar: Ctx['confirmar'] = useCallback(
    (o) => new Promise<boolean>((resolver) => setConf({ ...o, resolver })),
    [],
  )
  useEffect(() => {
    if (conf && dlg.current && !dlg.current.open) dlg.current.showModal()
  }, [conf])
  const cerrar = (r: boolean) => {
    dlg.current?.close()
    conf?.resolver(r)
    setConf(null)
  }

  const valor = useMemo<Ctx>(
    () => ({ cfg, progreso, estadoDe, actualizar, visitar, reiniciar, toast, confirmar, resumen, todas }),
    [cfg, progreso, estadoDe, actualizar, visitar, reiniciar, toast, confirmar, resumen, todas],
  )

  return (
    <Contexto.Provider value={valor}>
      {children}
      <div className={`toast${msg ? ' show' : ''}`} role="status" aria-live="polite">
        {msg && (
          <>
            <CircleCheck className="icon" aria-hidden />
            <span>{msg.texto}</span>
          </>
        )}
      </div>
      <dialog ref={dlg} className="dialog" onCancel={(e) => { e.preventDefault(); cerrar(false) }}>
        {conf && (
          <div className="dialog-body">
            <h3>
              <TriangleAlert className="icon" aria-hidden />
              {conf.titulo}
            </h3>
            <div style={{ color: 'var(--text-2)' }}>{conf.mensaje}</div>
            <div className="dialog-actions">
              <button type="button" className="btn btn-ghost" onClick={() => cerrar(false)}>
                {conf.cancelar ?? 'Cancelar'}
              </button>
              <button type="button" className="btn btn-primary" onClick={() => cerrar(true)} autoFocus>
                {conf.aceptar ?? 'Aceptar'}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </Contexto.Provider>
  )
}
