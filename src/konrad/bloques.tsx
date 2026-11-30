/* Componentes de contenido con la identidad Konrad. Úsalos dentro de `contenido` de cada sección. */
import { useState, type ReactNode } from 'react'
import {
  ChevronDown, CircleAlert, Copy, Info, KeyRound, Layers, Lightbulb, Zap, type LucideIcon,
} from 'lucide-react'
import { useSimulador } from './estado'

/** Contenedor de texto con ritmo vertical. */
export function Prosa({ children }: { children: ReactNode }) {
  return <div className="blocks prose">{children}</div>
}

const ICONO_CALLOUT: Record<string, LucideIcon> = { info: Info, tip: Lightbulb, alerta: CircleAlert, clave: KeyRound }
export function Callout({ variante = 'info', titulo, children }: { variante?: 'info' | 'tip' | 'alerta' | 'clave'; titulo?: string; children: ReactNode }) {
  const Icono = ICONO_CALLOUT[variante] ?? Info
  return (
    <div className={`callout callout-${variante}`} role="note">
      <Icono className="icon" aria-hidden />
      <div>
        {titulo && <p className="callout-title">{titulo}</p>}
        <div>{children}</div>
      </div>
    </div>
  )
}

export function Codigo({ codigo, lenguaje, titulo }: { codigo: string; lenguaje?: string; titulo?: string }) {
  const { toast } = useSimulador()
  const copiar = () => {
    navigator.clipboard?.writeText(codigo).then(() => toast('Código copiado al portapapeles'), () => {})
  }
  return (
    <div className="code-block">
      <div className="code-head">
        <span>
          <span className="dots" aria-hidden><i /><i /><i /></span>
          {titulo ?? lenguaje ?? 'código'}
        </span>
        <button type="button" className="copy-btn" onClick={copiar}>
          <Copy className="icon" aria-hidden />
          Copiar
        </button>
      </div>
      <pre>
        <code className={lenguaje ? `language-${lenguaje}` : undefined}>{codigo}</code>
      </pre>
    </div>
  )
}

export function Tarjetas({ items, columnas }: { items: { icono?: LucideIcon; titulo: string; texto: ReactNode }[]; columnas?: 2 | 3 | 4 }) {
  const n = items.length
  const cols = columnas ?? (n % 3 === 0 ? 3 : n % 2 === 0 ? 2 : 3)
  return (
    <div className={`grid-3 cols-${cols}`}>
      {items.map((t) => {
        const Icono = t.icono ?? Layers
        return (
          <article className="feature-card" key={t.titulo}>
            <div className="fc-icon"><Icono className="icon" aria-hidden /></div>
            <h4>{t.titulo}</h4>
            <p>{t.texto}</p>
          </article>
        )
      })}
    </div>
  )
}

export function Pasos({ items }: { items: { titulo: string; texto: ReactNode }[] }) {
  return (
    <ol className="steps">
      {items.map((p) => (
        <li key={p.titulo}>
          <h4>{p.titulo}</h4>
          <p>{p.texto}</p>
        </li>
      ))}
    </ol>
  )
}

export function Tabla({ encabezados, filas }: { encabezados: ReactNode[]; filas: ReactNode[][] }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>{encabezados.map((h, i) => <th scope="col" key={i}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={i}>{f.map((c, j) => <td key={j}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Figura({ children, pie }: { children: ReactNode; pie?: ReactNode }) {
  return (
    <figure className="figure">
      {children}
      {pie && <figcaption>{pie}</figcaption>}
    </figure>
  )
}

export function Acordeon({ items, abiertoPrimero }: { items: { titulo: string; contenido: ReactNode }[]; abiertoPrimero?: boolean }) {
  return (
    <div className="accordion">
      {items.map((i, k) => (
        <details key={i.titulo} open={abiertoPrimero && k === 0}>
          <summary>
            {i.titulo}
            <ChevronDown className="icon" aria-hidden />
          </summary>
          <div className="acc-body">{i.contenido}</div>
        </details>
      ))}
    </div>
  )
}

export function Glosario({ items }: { items: { termino: string; definicion: ReactNode }[] }) {
  return (
    <dl className="glossary">
      {items.map((i) => (
        <div key={i.termino}>
          <dt>{i.termino}</dt>
          <dd>{i.definicion}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Tarjeta para demos interactivas no evaluadas dentro de la teoría. */
export function Interactivo({ titulo, icono: Icono = Zap, children }: { titulo?: string; icono?: LucideIcon; children: ReactNode }) {
  return (
    <div className="card interactivo">
      {titulo && (
        <p className="card-title">
          <Icono className="icon" aria-hidden />
          {titulo}
        </p>
      )}
      {children}
    </div>
  )
}

/** Hook de ayuda para demos con estado reiniciable. */
export function useReiniciable<T>(inicial: () => T) {
  const [v, setV] = useState<T>(inicial)
  return [v, setV, () => setV(inicial())] as const
}
