/* Ejercicio de programación evaluado: el estudiante escribe Dart, lo ejecuta y el motor lo valida con pruebas ocultas. */
import { useState } from 'react'
import { Check, ClipboardList, Play, X } from 'lucide-react'
import type { PropsSimulacion, Resultado } from '@/konrad'
import { ejecutarDart, validarEjercicio, type PruebaDart, type RequisitoDart, type ResultadoDart } from '@/dart'
import { EditorDart } from './EditorDart'
import { Consola } from './Consola'

export type ValorEjercicio = { codigo: string }

export interface ConfigEjercicio {
  plantilla: string
  solucion: string
  pruebas: PruebaDart[]
  requisitos?: RequisitoDart[]
  alto?: string
  archivo?: string
}

export function Lista({ titulo, items }: { titulo: string; items: { texto: string; ok?: boolean; detalle?: string }[] }) {
  return (
    <div className="dart-pruebas">
      <p className="dart-pruebas-tit"><ClipboardList className="icon" aria-hidden />{titulo}</p>
      <ul>
        {items.map((it, i) => (
          <li key={i} className={it.ok === undefined ? '' : it.ok ? 'ok' : 'err'}>
            {it.ok === undefined ? <span className="dart-punto" aria-hidden /> : it.ok ? <Check className="icon" aria-label="Superada" /> : <X className="icon" aria-label="No superada" />}
            <span>{it.texto}{it.detalle && <small>{it.detalle}</small>}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Crea los campos `componente`, `validar` y `solucion` de una actividad personalizada de código Dart. */
export function crearEjercicioDart(cfg: ConfigEjercicio) {
  function Componente({ valor, onCambio, bloqueado }: PropsSimulacion<ValorEjercicio>) {
    const codigo = valor?.codigo ?? cfg.plantilla
    const [res, setRes] = useState<ResultadoDart | null>(null)
    const ejecutar = () => setRes(ejecutarDart(codigo))
    return (
      <div className="dart-ejercicio">
        <Lista titulo="Lo que se va a comprobar" items={[...(cfg.requisitos ?? []).filter((r) => !r.prohibido).map((r) => ({ texto: r.mensaje })), ...cfg.pruebas.map((p) => ({ texto: p.nombre }))]} />
        <div className="dart-lab-grid">
          <EditorDart valor={codigo} onCambio={(v) => onCambio({ codigo: v })} onEjecutar={ejecutar} soloLectura={bloqueado} alto={cfg.alto ?? '260px'} lineaError={res?.errores[0]?.linea} archivo={cfg.archivo} />
          <Consola resultado={res} vacia="Ejecuta tu código para probarlo. Cuando estés listo, presiona Comprobar." />
        </div>
        <div className="act-actions" style={{ marginTop: 10 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={ejecutar}><Play className="icon" aria-hidden />Ejecutar mi código</button>
          {!bloqueado && valor && valor.codigo !== cfg.plantilla && (
            <button type="button" className="btn btn-reveal btn-sm" onClick={() => { onCambio({ codigo: cfg.plantilla }); setRes(null) }}>Volver a la plantilla</button>
          )}
        </div>
      </div>
    )
  }

  const validar = (v: ValorEjercicio | null): Resultado => {
    const codigo = v?.codigo ?? cfg.plantilla
    const r = validarEjercicio(codigo, cfg.pruebas, cfg.requisitos)
    if (!r.compila) {
      const e = r.errores[0]
      return { ok: false, mensaje: <>Tu código no compila{e?.linea ? ` (línea ${e.linea})` : ''}: {e?.mensaje} Corrígelo antes de comprobar.</> }
    }
    const items = [
      ...r.requisitos.map((q) => ({ texto: q.mensaje, ok: q.ok })),
      ...r.pruebas.map((p) => ({ texto: p.nombre, ok: p.ok, detalle: p.ok ? undefined : p.detalle })),
    ]
    const total = items.length
    const bien = items.filter((x) => x.ok).length
    return {
      ok: r.ok,
      mensaje: (
        <>
          {!r.ok && <span>Superaste {bien} de {total} comprobaciones.</span>}
          <Lista titulo="Resultado de las comprobaciones" items={items} />
        </>
      ),
    }
  }

  return { componente: Componente, validar, solucion: { codigo: cfg.solucion } as ValorEjercicio }
}
