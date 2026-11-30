/* API pública del motor KonradSim para React. Importar desde '@/konrad'. */
export { Simulador } from './Simulador'
export { useSimulador, normalizar, mezclar, almacen } from './estado'
export { Prosa, Callout, Codigo, Tarjetas, Pasos, Tabla, Figura, Acordeon, Glosario, Interactivo, useReiniciable } from './bloques'
export type {
  ConfigSimulador, Seccion, Actividad, PropsSimulacion, Resultado, Validador,
} from './tipos'

import type { ConfigSimulador } from './tipos'
/** Ayuda de tipado para el contenido: `export default definirSimulador({...})`. */
export const definirSimulador = (c: ConfigSimulador) => c
