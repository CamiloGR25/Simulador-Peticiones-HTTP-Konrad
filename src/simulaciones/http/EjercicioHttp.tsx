/* Ejercicio de programación evaluado contra el servidor simulado (Práctica 2 y caso práctico). */
import { useState, type ReactNode } from 'react'
import { Play } from 'lucide-react'
import type { PropsSimulacion, Resultado } from '@/konrad'
import { ejecutarDart, validarEjercicio, type ResultadoDart } from '@/dart'
import type { DefEjercicio } from '@/datos/ejercicios'
import type { RegistroHttp } from '@/servidor/tipos'
import { EditorDart } from '../dart/EditorDart'
import { Lista } from '../dart/EjercicioDart'
import { VistaEjecucion, useServidor } from './LaboratorioHttp'
import { InspectorHttp } from './Inspector'

export type ValorEjercicio = { codigo: string }

export interface OpcionesEjercicio {
  /** Dibuja la pantalla del teléfono (por ejemplo, la app del caso) a partir de los datos del servidor. */
  telefono?: (ctx: { resultado: ResultadoDart | null; t: number; datos: () => Record<string, unknown>[] }) => ReactNode
  tituloApp?: string
}

export function crearEjercicioHttp(def: DefEjercicio, op: OpcionesEjercicio = {}) {
  function Componente({ valor, onCambio, bloqueado }: PropsSimulacion<ValorEjercicio>) {
    const codigo = valor?.codigo ?? def.plantilla
    const [res, setRes] = useState<ResultadoDart | null>(null)
    const [n, setN] = useState(0)
    const srv = useServidor(def.escenario ?? {})
    const ejecutar = () => {
      if (def.escenario?.persistencia) srv.reiniciar()
      setRes(ejecutarDart(codigo, { servidor: srv.servidor }))
      setN((x) => x + 1)
      srv.setVersion((v) => v + 1)
    }
    const telefono = op.telefono ? (t: number) => op.telefono?.({ resultado: res, t, datos: () => srv.servidor.datos('todos') }) : undefined
    return (
      <div className="dart-ejercicio">
        <Lista titulo="Lo que se va a comprobar" items={[...(def.requisitos ?? []).filter((r) => !r.prohibido).map((r) => ({ texto: r.mensaje })), ...def.pruebas.map((p) => ({ texto: p.nombre }))]} />
        <div className="http-lab-grid">
          <EditorDart valor={codigo} onCambio={(v) => onCambio({ codigo: v })} onEjecutar={ejecutar} soloLectura={bloqueado} alto={def.alto ?? '320px'} lineaError={res?.errores[0]?.linea} archivo={def.archivo} />
          <VistaEjecucion resultado={res} clave={n} servidor={srv.servidor} escenario={srv.escenario} onEscenario={def.escenario ? undefined : srv.setEscenario} version={srv.version} onReiniciar={srv.reiniciar} telefono={telefono} tituloApp={op.tituloApp} />
        </div>
        <div className="act-actions" style={{ marginTop: 10 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={ejecutar}><Play className="icon" aria-hidden />Ejecutar mi código</button>
          {!bloqueado && valor && valor.codigo !== def.plantilla && (
            <button type="button" className="btn btn-reveal btn-sm" onClick={() => { onCambio({ codigo: def.plantilla }); setRes(null) }}>Volver a la plantilla</button>
          )}
        </div>
      </div>
    )
  }

  const validar = (v: ValorEjercicio | null): Resultado => {
    const codigo = v?.codigo ?? def.plantilla
    const r = validarEjercicio(codigo, def.pruebas, def.requisitos)
    if (!r.compila) {
      const e = r.errores[0]
      return { ok: false, mensaje: <>Tu código no compila{e?.linea ? ` (línea ${e.linea})` : ''}: {e?.mensaje} Corrígelo antes de comprobar.</> }
    }
    const items = [
      ...r.requisitos.map((q) => ({ texto: q.mensaje, ok: q.ok })),
      ...r.pruebas.map((p) => ({ texto: p.nombre, ok: p.ok, detalle: p.ok ? undefined : p.detalle })),
    ]
    const bien = items.filter((x) => x.ok).length
    const fallida = r.pruebas.find((p) => !p.ok && p.peticiones?.length)
    return {
      ok: r.ok,
      mensaje: (
        <>
          {!r.ok && <span>Superaste {bien} de {items.length} comprobaciones.</span>}
          <Lista titulo="Resultado de las comprobaciones" items={items} />
          {fallida && <details className="insp-detalles"><summary>Ver las peticiones de la prueba «{fallida.nombre}»</summary><InspectorHttp peticiones={fallida.peticiones as RegistroHttp[]} /></details>}
        </>
      ),
    }
  }

  return { componente: Componente, validar, solucion: { codigo: def.solucion } as ValorEjercicio }
}
