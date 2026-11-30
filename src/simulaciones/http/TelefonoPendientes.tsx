/* Pantalla de la app Konrad Pendientes en el teléfono: reconstruye las tareas de la usuaria 7
   aplicando, en orden, las respuestas del servidor que ya llegaron en el instante t. */
import { CheckSquare, Square } from 'lucide-react'
import type { ResultadoDart } from '@/dart'
import { semilla } from '@/servidor/datos'

interface Fila { id: number; userId: number; title: string; completed: boolean; nueva?: boolean; cambiada?: boolean }

export function pantallaPendientes({ resultado, t }: { resultado: ResultadoDart | null; t: number }) {
  let tareas: Fila[] = semilla().todos.filter((x) => x.userId === 7) as unknown as Fila[]
  let cargadas = false
  const tocadas = new Set<number>()
  for (const p of resultado?.peticiones ?? []) {
    if (p.tRespuesta === undefined || p.tRespuesta > t || !p.ruta.startsWith('/todos') || p.error) continue
    let cuerpo: Record<string, unknown> = {}
    try { cuerpo = JSON.parse(p.cuerpoRespuesta ?? '{}') as Record<string, unknown> } catch { /* nada */ }
    const id = Number(p.ruta.split('/')[2])
    if (p.metodo === 'GET' && !id && p.status === 200) cargadas = true
    if (p.metodo === 'POST' && p.status === 201 && Number(cuerpo.userId) === 7) { tareas = [...tareas, { ...(cuerpo as unknown as Fila), nueva: true }]; tocadas.add(Number(cuerpo.id)) }
    if ((p.metodo === 'PUT' || p.metodo === 'PATCH') && p.status === 200) { tareas = tareas.map((x) => (x.id === id ? { ...x, ...(cuerpo as Partial<Fila>), cambiada: true } : x)); tocadas.add(id) }
    if (p.metodo === 'DELETE' && p.status === 200) tareas = tareas.filter((x) => x.id !== id)
  }
  const ultimas = (resultado?.salidaT ?? []).filter((l) => l.t <= t).slice(-2)
  if (!resultado) return <p className="tel-vacio">Ejecuta tu código: aquí verás la app con las tareas que devuelve el servidor.</p>
  if (!cargadas) return <p className="tel-vacio">{resultado.peticiones.length ? 'Cargando tareas…' : 'La app aún no ha pedido las tareas (GET /todos?userId=7).'}</p>
  const pendientes = tareas.filter((x) => !x.completed).length
  return (
    <div className="kp">
      <p className="kp-resumen">{pendientes} pendientes de {tareas.length}</p>
      <ul className="kp-lista">
        {tareas.map((x) => (
          <li key={x.id} className={`${x.completed ? 'hecha' : ''}${tocadas.has(x.id) ? ' tocada' : ''}`}>
            {x.completed ? <CheckSquare className="icon" aria-label="Completada" /> : <Square className="icon" aria-label="Pendiente" />}
            <span>{x.title}</span><small>#{x.id}</small>
          </li>
        ))}
      </ul>
      {ultimas.length > 0 && <div className="kp-snack">{ultimas.map((l, i) => <p key={i}>{l.texto}</p>)}</div>}
    </div>
  )
}
