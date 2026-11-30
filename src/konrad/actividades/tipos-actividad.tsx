/* Tipos de actividad integrados. Cada uno define cómo se responde, evalúa y resuelve. NO editar por simulador. */
import { useMemo, useRef, type ComponentType, type ReactNode } from 'react'
import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react'
import { mezclar, normalizar } from '../estado'
import type {
  ActCodigo, ActEmparejar, ActOpcionMultiple, ActOrdenar, ActPersonalizada, ActRespuestaCorta,
  ActSeleccionMultiple, ActVerdaderoFalso, Actividad, Resultado, Validador,
} from '../tipos'

export interface PropsEntrada<A, V> {
  act: A
  valor: V | null
  onCambio: (v: V) => void
  bloqueado: boolean
  /** true tras comprobar (o resolver): pintar aciertos/errores. */
  revisado: boolean
  resultado: Resultado | null
  comprobar: () => void
}
export interface DefTipo<A, V> {
  etiqueta: string
  ayuda?: string
  vacio: (v: V | null, act: A) => boolean
  evaluar: (act: A, v: V) => Resultado
  solucion: (act: A) => V
  Entrada: ComponentType<PropsEntrada<A, V>>
}

function aplicar<V>(fn: Validador<V>, v: V): Resultado {
  try {
    const r = fn(v, normalizar)
    return typeof r === 'boolean' ? { ok: r } : r
  } catch (e) {
    return { ok: false, mensaje: `Error al evaluar: ${(e as Error).message}` }
  }
}

const LETRAS = 'ABCDEFGHIJ'
function Opciones(props: {
  nombre: string
  opciones: ReactNode[]
  multiple: boolean
  seleccion: number[]
  correctas: number[]
  revisado: boolean
  bloqueado: boolean
  onCambio: (s: number[]) => void
  sinLetra?: boolean
  clase?: string
}) {
  const { opciones, multiple, seleccion, correctas, revisado, bloqueado } = props
  return (
    <div className={`options ${props.clase ?? ''}`} role={multiple ? 'group' : 'radiogroup'} aria-label="Opciones de respuesta">
      {opciones.map((op, i) => {
        const sel = seleccion.includes(i)
        const marca = revisado && sel ? (correctas.includes(i) ? ' is-right' : ' is-wrong') : ''
        return (
          <label className={`option${marca}`} key={i}>
            <input
              type={multiple ? 'checkbox' : 'radio'}
              name={props.nombre}
              checked={sel}
              disabled={bloqueado}
              onChange={() => props.onCambio(multiple ? (sel ? seleccion.filter((x) => x !== i) : [...seleccion, i]) : [i])}
            />
            {!props.sinLetra && <span className="option-key" aria-hidden>{LETRAS[i]}</span>}
            <span>{op}</span>
          </label>
        )
      })}
    </div>
  )
}

const opcionMultiple: DefTipo<ActOpcionMultiple, number> = {
  etiqueta: 'Selección única',
  vacio: (v) => v == null,
  evaluar: (a, v) => ({ ok: v === a.correcta, mensaje: a.retroalimentacion?.[v] }),
  solucion: (a) => a.correcta,
  Entrada: ({ act, valor, onCambio, bloqueado, revisado }) => (
    <Opciones nombre={act.id} opciones={act.opciones} multiple={false} seleccion={valor == null ? [] : [valor]} correctas={[act.correcta]}
      revisado={revisado} bloqueado={bloqueado} onCambio={(s) => onCambio(s[0] as number)} />
  ),
}

const seleccionMultiple: DefTipo<ActSeleccionMultiple, number[]> = {
  etiqueta: 'Selección múltiple',
  ayuda: 'Selecciona todas las opciones correctas.',
  vacio: (v) => !v || v.length === 0,
  evaluar: (a, v) => {
    const sobran = v.filter((i) => !a.correctas.includes(i)).length
    const faltan = a.correctas.filter((i) => !v.includes(i)).length
    const ok = sobran === 0 && faltan === 0
    return { ok, mensaje: ok ? undefined : `Tienes ${sobran} opción(es) que sobran y te faltan ${faltan}.` }
  },
  solucion: (a) => a.correctas.slice(),
  Entrada: ({ act, valor, onCambio, bloqueado, revisado }) => (
    <Opciones nombre={act.id} opciones={act.opciones} multiple seleccion={valor ?? []} correctas={act.correctas}
      revisado={revisado} bloqueado={bloqueado} onCambio={onCambio} />
  ),
}

const verdaderoFalso: DefTipo<ActVerdaderoFalso, boolean> = {
  etiqueta: 'Verdadero o falso',
  vacio: (v) => v == null,
  evaluar: (a, v) => ({ ok: v === a.correcta }),
  solucion: (a) => a.correcta,
  Entrada: ({ act, valor, onCambio, bloqueado, revisado }) => (
    <Opciones nombre={act.id} opciones={['Verdadero', 'Falso']} multiple={false} sinLetra clase="tf"
      seleccion={valor == null ? [] : [valor ? 0 : 1]} correctas={[act.correcta ? 0 : 1]}
      revisado={revisado} bloqueado={bloqueado} onCambio={(s) => onCambio(s[0] === 0)} />
  ),
}

const respuestaCorta: DefTipo<ActRespuestaCorta, string> = {
  etiqueta: 'Respuesta abierta',
  vacio: (v) => !String(v ?? '').trim(),
  evaluar: (a, v) => {
    if (a.validar) return aplicar(a.validar, v)
    const n = normalizar(v)
    return { ok: (a.aceptadas ?? []).some((x) => (x instanceof RegExp ? x.test(v.trim()) : normalizar(x) === n)) }
  },
  solucion: (a) => a.respuestaMostrada ?? String(a.aceptadas?.[0] ?? ''),
  Entrada: ({ act, valor, onCambio, bloqueado, revisado, resultado, comprobar }) => (
    <div className="field">
      <label htmlFor={`in-${act.id}`}>{act.etiquetaCampo ?? 'Tu respuesta'}</label>
      <input
        id={`in-${act.id}`}
        className={`input${revisado && resultado ? (resultado.ok ? ' is-right' : ' is-wrong') : ''}`}
        type="text" autoComplete="off" spellCheck={false}
        placeholder={act.placeholder ?? 'Escribe aquí…'}
        value={valor ?? ''} disabled={bloqueado}
        onChange={(e) => onCambio(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); comprobar() } }}
      />
    </div>
  ),
}

function OrdenarEntrada({ act, valor, onCambio, bloqueado, revisado }: PropsEntrada<ActOrdenar, number[]>) {
  const orden = valor ?? []
  const arrastrado = useRef<number | null>(null)
  const mover = (de: number, a: number) => {
    if (a < 0 || a >= orden.length) return
    const n = orden.slice()
    const [x] = n.splice(de, 1)
    n.splice(a, 0, x as number)
    onCambio(n)
  }
  return (
    <ol className="order-list">
      {orden.map((idx, pos) => (
        <li
          key={idx}
          className={`order-item${revisado ? (idx === pos ? ' is-right' : ' is-wrong') : ''}`}
          draggable={!bloqueado}
          onDragStart={() => { arrastrado.current = pos }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); if (arrastrado.current != null) mover(arrastrado.current, pos); arrastrado.current = null }}
        >
          <GripVertical className="icon grip" aria-hidden />
          <span className="ord-n">{pos + 1}</span>
          <span className="ord-text">{act.elementos[idx]}</span>
          <span className="ord-btns">
            <button type="button" aria-label="Subir" disabled={bloqueado || pos === 0} onClick={() => mover(pos, pos - 1)}>
              <ChevronUp className="icon" aria-hidden />
            </button>
            <button type="button" aria-label="Bajar" disabled={bloqueado || pos === orden.length - 1} onClick={() => mover(pos, pos + 1)}>
              <ChevronDown className="icon" aria-hidden />
            </button>
          </span>
        </li>
      ))}
    </ol>
  )
}
const ordenar: DefTipo<ActOrdenar, number[]> = {
  etiqueta: 'Ordenar',
  ayuda: 'Arrastra los elementos o usa las flechas para ordenarlos.',
  vacio: () => false,
  evaluar: (_a, v) => {
    const bien = v.filter((x, i) => x === i).length
    return { ok: bien === v.length, mensaje: bien === v.length ? undefined : `${bien} de ${v.length} elementos están en su posición correcta.` }
  },
  solucion: (a) => a.elementos.map((_, i) => i),
  Entrada: OrdenarEntrada,
}
/** Orden inicial barajado (nunca el correcto). */
export function ordenInicial(a: ActOrdenar): number[] {
  const base = a.elementos.map((_, i) => i)
  const m = mezclar(base, a.id)
  return m.join() === base.join() ? m.reverse() : m
}

function EmparejarEntrada({ act, valor, onCambio, bloqueado, revisado }: PropsEntrada<ActEmparejar, (number | null)[]>) {
  const defs = useMemo(() => mezclar(act.pares.map((_, i) => i), act.id + 'm'), [act])
  const v = valor ?? act.pares.map(() => null)
  return (
    <div className="match">
      {act.pares.map(([termino], i) => (
        <div className="match-row" key={i}>
          <label className="match-term" htmlFor={`m-${act.id}-${i}`}>{termino}</label>
          <select
            id={`m-${act.id}-${i}`}
            className={`select${revisado ? (v[i] === i ? ' is-right' : ' is-wrong') : ''}`}
            value={v[i] ?? ''} disabled={bloqueado}
            onChange={(e) => { const n = v.slice(); n[i] = e.target.value === '' ? null : Number(e.target.value); onCambio(n) }}
          >
            <option value="">— Selecciona —</option>
            {defs.map((d) => <option value={d} key={d}>{act.pares[d]?.[1]}</option>)}
          </select>
        </div>
      ))}
    </div>
  )
}
const emparejar: DefTipo<ActEmparejar, (number | null)[]> = {
  etiqueta: 'Emparejar',
  vacio: (v, a) => !v || v.length < a.pares.length || v.some((x) => x == null),
  evaluar: (_a, v) => {
    const bien = v.filter((x, i) => x === i).length
    return { ok: bien === v.length, mensaje: bien === v.length ? undefined : `${bien} de ${v.length} parejas son correctas.` }
  },
  solucion: (a) => a.pares.map((_, i) => i),
  Entrada: EmparejarEntrada,
}

const codigo: DefTipo<ActCodigo, string> = {
  etiqueta: 'Código',
  vacio: (v) => !String(v ?? '').trim(),
  evaluar: (a, v) => aplicar(a.validar, v),
  solucion: (a) => a.solucion ?? '',
  Entrada: ({ act, valor, onCambio, bloqueado }) => (
    <div className="field">
      <label htmlFor={`cod-${act.id}`}>{act.etiquetaCampo ?? `Escribe tu código${act.lenguaje ? ` (${act.lenguaje})` : ''}`}</label>
      <textarea
        id={`cod-${act.id}`} className="textarea code" spellCheck={false} autoCapitalize="off" autoComplete="off"
        value={valor ?? act.plantilla ?? ''} readOnly={bloqueado}
        onChange={(e) => onCambio(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Tab' && !e.shiftKey) {
            e.preventDefault()
            const t = e.currentTarget
            t.setRangeText('  ', t.selectionStart, t.selectionEnd, 'end')
            onCambio(t.value)
          }
        }}
      />
    </div>
  ),
}

const personalizada: DefTipo<ActPersonalizada, unknown> = {
  etiqueta: 'Simulación',
  vacio: () => false,
  evaluar: (a, v) => aplicar(a.validar, v),
  solucion: (a) => a.solucion,
  Entrada: ({ act, valor, onCambio, bloqueado, resultado, comprobar }) => {
    const C = act.componente
    return <C valor={valor} onCambio={onCambio} bloqueado={bloqueado} resultado={resultado} comprobar={comprobar} />
  },
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const TIPOS: Record<Actividad['tipo'], DefTipo<any, any>> = {
  'opcion-multiple': opcionMultiple,
  'seleccion-multiple': seleccionMultiple,
  'verdadero-falso': verdaderoFalso,
  'respuesta-corta': respuestaCorta,
  ordenar,
  emparejar,
  codigo,
  personalizada,
}
