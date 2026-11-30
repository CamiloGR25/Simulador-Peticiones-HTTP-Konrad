/* Datos semilla deterministas del servidor simulado (en español, con la forma de JSONPlaceholder). */

export type Recurso = 'albums' | 'posts' | 'todos'
export type Registro = Record<string, unknown> & { id: number }

const ALBUMES_USUARIO_1 = [
  'Sesiones acústicas del campus', 'Rock en la plazoleta', 'Boleros para estudiar', 'Cumbia en la cafetería',
  'Jazz de la biblioteca', 'Vallenatos del bienestar', 'Salsa en Chapinero', 'Electrónica para programar',
  'Coro Konrad en vivo', 'Pop de la semana de inducción',
]
const GENEROS = ['Baladas', 'Rock', 'Cumbias', 'Jazz', 'Salsa', 'Vallenatos', 'Boleros', 'Bambucos', 'Electrónica', 'Pop', 'Joropos', 'Currulaos']
const LUGARES = ['del campus', 'de la radio universitaria', 'para la sesión de estudio', 'del auditorio', 'de los parciales', 'en la terraza', 'del semillero', 'de la cafetería', 'de la feria de proyectos', 'del laboratorio']

const POSTS_FIJOS: Record<number, [string, string]> = {
  1: ['Bienvenidos a Desarrollo Móvil', 'En este espacio compartimos apuntes de la asignatura.\nHoy empezamos con peticiones HTTP.'],
  2: ['Qué es una API REST', 'Una API REST expone recursos con URL y se usa con métodos como GET, POST, PUT y DELETE.'],
  3: ['Cómo leer un código de estado', 'Los 2xx indican éxito, los 4xx un error del cliente y los 5xx un error del servidor.'],
  4: ['Notas sobre FutureBuilder', 'FutureBuilder dibuja la pantalla según el estado del Future: esperando, con datos o con error.'],
  5: ['JSON en cinco minutos', 'JSON representa objetos con llaves y listas con corchetes; dart:convert lo traduce a Map y List.'],
}
const TEMAS = ['widgets', 'estado', 'navegación', 'null safety', 'async y await', 'formularios', 'listas', 'temas y estilos', 'pruebas', 'persistencia local']

const TAREAS_USUARIA_7: [string, boolean][] = [
  ['Entregar el taller de widgets', true],
  ['Repasar async y await', false],
  ['Instalar el paquete http', true],
  ['Probar la API en el simulador', false],
  ['Preparar la exposición de Flutter', false],
]
const TAREAS = ['Leer la receta', 'Resolver el quiz', 'Subir el proyecto a GitHub', 'Revisar los comentarios', 'Practicar con DartPad', 'Estudiar para el parcial', 'Actualizar el README', 'Probar en el emulador']

export function semilla(): Record<Recurso, Registro[]> {
  const albums: Registro[] = []
  for (let id = 1; id <= 100; id++) {
    const userId = Math.ceil(id / 10)
    const title = id <= 10 ? (ALBUMES_USUARIO_1[id - 1] as string) : `${GENEROS[(id * 7) % GENEROS.length]} ${LUGARES[(id * 3) % LUGARES.length]} vol. ${((id - 1) % 10) + 1}`
    albums.push({ userId, id, title })
  }
  const posts: Registro[] = []
  for (let id = 1; id <= 100; id++) {
    const userId = Math.ceil(id / 10)
    const fijo = POSTS_FIJOS[id]
    const tema = TEMAS[id % TEMAS.length] as string
    posts.push({ userId, id, title: fijo ? fijo[0] : `Apunte ${id}: ${tema}`, body: fijo ? fijo[1] : `Resumen de la clase sobre ${tema}.\nIncluye ejemplos y preguntas para repasar.` })
  }
  const todos: Registro[] = []
  for (let id = 1; id <= 50; id++) {
    const userId = Math.ceil(id / 5)
    if (userId === 7) {
      const [title, completed] = TAREAS_USUARIA_7[id - 31] as [string, boolean]
      todos.push({ userId, id, title, completed })
    } else {
      todos.push({ userId, id, title: `${TAREAS[(id * 5) % TAREAS.length]} (${TEMAS[id % TEMAS.length]})`, completed: id % 3 === 0 })
    }
  }
  return { albums, posts, todos }
}
