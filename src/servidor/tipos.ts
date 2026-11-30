/* Tipos compartidos entre el evaluador de Dart y el servidor REST simulado. */

export type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD'

/** Petición tal como la arma el paquete http del evaluador. */
export interface PeticionHttp {
  metodo: Metodo
  url: string
  scheme: string
  host: string
  ruta: string
  consulta: Record<string, string>
  cabeceras: Record<string, string>
  cuerpo: string
}

export interface RespuestaHttp {
  status: number
  frase: string
  cabeceras: Record<string, string>
  cuerpo: string
}

/** Registro de una petición para el inspector, la línea de tiempo y las pruebas. */
export interface RegistroHttp {
  id: number
  metodo: Metodo
  url: string
  ruta: string
  consulta: Record<string, string>
  cabeceras: Record<string, string>
  cuerpo: string
  tEnvio: number
  tRespuesta?: number
  status?: number
  frase?: string
  cabecerasRespuesta?: Record<string, string>
  cuerpoRespuesta?: string
  /** Fallo de red (sin respuesta): mensaje de la ClientException. */
  error?: string
}

export type EfectoRegla = 400 | 404 | 500 | 'json-invalido' | 'lento'

export interface ReglaFallo {
  metodo?: Metodo
  /** Ruta exacta (/albums/1) o con comodín final (/albums/*). */
  ruta: string
  efecto: EfectoRegla
  latenciaMs?: number
}

export interface Escenario {
  latenciaMs?: number
  persistencia?: boolean
  sinConexion?: boolean
  reglas?: ReglaFallo[]
}

/** Lo que el evaluador necesita de un servidor. */
export interface ServidorHttp {
  /** Registra la petición y devuelve su id y la latencia (ms virtuales). */
  enviar(p: PeticionHttp, t: number): { id: number; latenciaMs: number }
  /** Procesa la petición al llegar (t = tiempo virtual) y devuelve la respuesta o un fallo de red. */
  resolver(id: number, t: number): RespuestaHttp | { error: string }
  /** Peticiones registradas en orden. */
  readonly registro: RegistroHttp[]
}
