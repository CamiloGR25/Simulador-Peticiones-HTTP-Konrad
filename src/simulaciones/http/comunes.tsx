/* Piezas compartidas de las simulaciones HTTP: etiqueta de método, código de estado, cuerpo formateado,
   marco de teléfono y reproducción de una ejecución en el tiempo virtual. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { RegistroHttp } from '@/servidor/tipos'

export function MetodoChip({ metodo }: { metodo: string }) {
  return <span className={`http-metodo m-${metodo.toLowerCase()}`}>{metodo}</span>
}

export function CodigoChip({ status, frase, error }: { status?: number; frase?: string; error?: string }) {
  if (error) return <span className="http-codigo c-red">Sin respuesta</span>
  if (status === undefined) return <span className="http-codigo c-espera">Esperando…</span>
  const fam = status < 300 ? 'ok' : status < 500 ? 'cli' : 'srv'
  return <span className={`http-codigo c-${fam}`}>{status}{frase ? ` ${frase}` : ''}</span>
}

/** Formatea un cuerpo: JSON con sangría si se puede; si no, el texto tal cual. */
export function formatearCuerpo(txt: string): string {
  if (!txt) return ''
  try { return JSON.stringify(JSON.parse(txt), null, 2) } catch { return txt }
}

export function Telefono({ titulo, children, cargando, etiqueta }: { titulo: string; children: ReactNode; cargando?: boolean; etiqueta?: string }) {
  return (
    <div className="tel" role="group" aria-label={etiqueta ?? `Teléfono simulado: ${titulo}`}>
      <div className="tel-pantalla">
        <div className="tel-barra"><span>9:41</span><span className="tel-isla" aria-hidden /><span>5G</span></div>
        <div className="tel-appbar">
          <span>{titulo}</span>
          {cargando && <span className="tel-spinner" role="status" aria-label="Cargando" />}
        </div>
        <div className="tel-cuerpo">{children}</div>
      </div>
    </div>
  )
}

export function prefiereMenosMovimiento(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/** Avanza un reloj de 0 a `total` ms virtuales a la velocidad indicada (0 = instantáneo). */
export function useReproduccion(total: number, clave: unknown, velocidad: number): number {
  const [t, setT] = useState(total)
  const raf = useRef(0)
  useEffect(() => {
    cancelAnimationFrame(raf.current)
    if (!velocidad || total <= 0) { setT(total); return }
    setT(0)
    const inicio = performance.now()
    const tick = (ahora: number) => {
      const v = Math.min(total, (ahora - inicio) * velocidad)
      setT(v)
      if (v < total) raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, velocidad])
  return t
}

/** Cable teléfono ↔ servidor con los paquetes en vuelo en el instante t. */
export function Cable({ peticiones, t }: { peticiones: RegistroHttp[]; t: number }) {
  const vuelo = peticiones.filter((p) => p.tEnvio <= t && t < (p.tRespuesta ?? Infinity))
  const ultima = [...peticiones].reverse().find((p) => (p.tRespuesta ?? Infinity) <= t)
  return (
    <div className="cable" aria-hidden>
      <span className="cable-linea" />
      {vuelo.map((p) => {
        const dur = Math.max(1, (p.tRespuesta ?? p.tEnvio + 1) - p.tEnvio)
        const prog = (t - p.tEnvio) / dur
        const ida = prog < 0.5
        const x = ida ? prog * 2 : 2 - prog * 2
        return (
          <span key={p.id} className={`cable-paquete ${ida ? 'ida' : 'vuelta'}`} style={{ left: `${x * 100}%` }}>
            {ida ? <MetodoChip metodo={p.metodo} /> : <CodigoChip status={p.status} error={p.error} />}
          </span>
        )
      })}
      {!vuelo.length && ultima && <span className="cable-ultimo">Última: {ultima.metodo} {ultima.ruta} → {ultima.error ? 'sin respuesta' : ultima.status}</span>}
    </div>
  )
}
