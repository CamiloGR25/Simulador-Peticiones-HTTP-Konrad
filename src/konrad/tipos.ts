/* Tipos del motor KonradSim (React). NO editar por simulador. */
import type { ComponentType, ReactNode } from 'react'

export type Resultado = { ok: boolean; mensaje?: ReactNode }
export type Validador<V> = (valor: V, normalizar: (t: string) => string) => boolean | Resultado

interface ActividadBase {
  /** Único en todo el simulador (se usa para guardar el progreso). */
  id: string
  titulo?: string
  enunciado: ReactNode
  /** Por defecto 10. */
  puntos?: number
  /** Mínimo 2, graduales: conceptual → procedimental → casi-respuesta. */
  pistas: ReactNode[]
  /** Por qué la respuesta es correcta. Se muestra al acertar o revelar. */
  explicacion?: ReactNode
  /** Texto adicional al revelar la respuesta. */
  respuestaTexto?: ReactNode
  /** Reemplaza la etiqueta del tipo ("Selección única"...). */
  etiquetaTipo?: string
}

export type ActOpcionMultiple = ActividadBase & {
  tipo: 'opcion-multiple'
  opciones: ReactNode[]
  correcta: number
  retroalimentacion?: Record<number, ReactNode>
}
export type ActSeleccionMultiple = ActividadBase & { tipo: 'seleccion-multiple'; opciones: ReactNode[]; correctas: number[] }
export type ActVerdaderoFalso = ActividadBase & { tipo: 'verdadero-falso'; correcta: boolean }
export type ActRespuestaCorta = ActividadBase & {
  tipo: 'respuesta-corta'
  aceptadas?: (string | RegExp)[]
  validar?: Validador<string>
  respuestaMostrada?: string
  placeholder?: string
  etiquetaCampo?: string
}
/** `elementos` en el ORDEN CORRECTO; el motor los baraja. */
export type ActOrdenar = ActividadBase & { tipo: 'ordenar'; elementos: ReactNode[] }
/** [término, definición en texto plano] */
export type ActEmparejar = ActividadBase & { tipo: 'emparejar'; pares: [ReactNode, string][] }
export type ActCodigo = ActividadBase & {
  tipo: 'codigo'
  lenguaje?: string
  plantilla?: string
  validar: Validador<string>
  solucion?: string
  etiquetaCampo?: string
}

/** Props que recibe el componente de una simulación evaluable (componente controlado). */
export interface PropsSimulacion<V> {
  /** Estado actual (null al inicio). Debe ser serializable a JSON. */
  valor: V | null
  onCambio: (v: V) => void
  /** true cuando la actividad ya se resolvió o reveló: deshabilitar controles. */
  bloqueado: boolean
  /** Resultado de la última comprobación (para resaltar aciertos/errores). */
  resultado: Resultado | null
  /** Pide al motor que evalúe (si la simulación tiene su propio botón). */
  comprobar: () => void
}
export type ActPersonalizada<V = unknown> = ActividadBase & {
  tipo: 'personalizada'
  componente: ComponentType<PropsSimulacion<V>>
  validar: Validador<V>
  /** Valor que deja la simulación en el estado correcto ("Ver respuesta"). */
  solucion: V
}

export type Actividad =
  | ActOpcionMultiple
  | ActSeleccionMultiple
  | ActVerdaderoFalso
  | ActRespuestaCorta
  | ActOrdenar
  | ActEmparejar
  | ActCodigo
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  | ActPersonalizada<any>

export type TipoSeccion = 'contexto' | 'teoria' | 'practica' | 'cierre'

export interface Seccion {
  id: string
  tipo: TipoSeccion
  /** Texto corto del menú lateral. */
  etiqueta?: string
  titulo: string
  descripcion?: ReactNode
  eyebrow?: string
  /** Agrupa en el menú (por defecto según el tipo). */
  grupo?: string
  /** Contenido libre en JSX: usar los componentes de '@/konrad' (Callout, Codigo, Tarjetas...). */
  contenido?: ReactNode
  actividades?: Actividad[]
  /* Solo contexto */
  objetivos?: ReactNode[]
  prerrequisitos?: ReactNode[]
  /* Solo cierre */
  resumen?: ReactNode[]
  referencias?: (string | { texto: string; url?: string })[]
}

export interface ConfigSimulador {
  /** Único: clave del progreso en localStorage. */
  id: string
  /** Súbelo si cambias actividades: invalida progresos viejos. */
  versionContenido?: number
  asignatura: string
  unidad?: string
  titulo: string
  subtitulo?: ReactNode
  duracion?: string
  nivel?: string
  docente?: string
  /** Fracción de puntos que resta cada pista (0.25 por defecto). */
  penalizacionPista?: number
  secciones: Seccion[]
}

export type EstadoActividad = {
  estado: 'pendiente' | 'correcta' | 'revelada'
  intentos: number
  pistas: number
  puntos: number
  valor: unknown
}
