/* Pruebas del servidor REST simulado (contrato de la sección 8 del GUION).
   Ejecutar con: node scripts/probar-servidor.ts */
import { HOST, ServidorSimulado } from '../src/servidor/servidor.ts'
import type { Escenario, Metodo, PeticionHttp, RespuestaHttp } from '../src/servidor/tipos.ts'

const JSON_CT = { 'Content-Type': 'application/json; charset=UTF-8' }

function pet(metodo: Metodo, ruta: string, extra: Partial<PeticionHttp> = {}): PeticionHttp {
  const [path, q] = ruta.split('?')
  const consulta: Record<string, string> = {}
  for (const par of (q ?? '').split('&').filter(Boolean)) { const [k, v] = par.split('='); consulta[k as string] = v ?? '' }
  return { metodo, url: `https://${HOST}${ruta}`, scheme: 'https', host: HOST, ruta: path ?? '/', consulta, cabeceras: {}, cuerpo: '', ...extra }
}
const cuerpo = (r: RespuestaHttp | { error: string }) => ('error' in r ? null : JSON.parse(r.cuerpo || 'null'))
const status = (r: RespuestaHttp | { error: string }) => ('error' in r ? 'ERROR' : r.status)

interface Caso { n: string; f: () => boolean | string }
const nuevo = (e: Escenario = {}) => new ServidorSimulado(e)

const casos: Caso[] = [
  { n: 'GET /albums devuelve 100', f: () => cuerpo(nuevo().atender(pet('GET', '/albums'))).length === 100 },
  { n: 'GET /posts devuelve 100', f: () => cuerpo(nuevo().atender(pet('GET', '/posts'))).length === 100 },
  { n: 'GET /todos devuelve 50', f: () => cuerpo(nuevo().atender(pet('GET', '/todos'))).length === 50 },
  { n: 'albums/1 fijo', f: () => JSON.stringify(cuerpo(nuevo().atender(pet('GET', '/albums/1')))) === '{"userId":1,"id":1,"title":"Sesiones acústicas del campus"}' },
  { n: 'albums/2 fijo', f: () => cuerpo(nuevo().atender(pet('GET', '/albums/2'))).title === 'Rock en la plazoleta' },
  { n: 'posts/3 fijo', f: () => cuerpo(nuevo().atender(pet('GET', '/posts/3'))).title === 'Cómo leer un código de estado' },
  { n: 'todos de la usuaria 7', f: () => JSON.stringify(cuerpo(nuevo().atender(pet('GET', '/todos?userId=7'))).map((t: { id: number; completed: boolean }) => [t.id, t.completed])) === '[[31,true],[32,false],[33,true],[34,false],[35,false]]' },
  { n: 'filtro userId=1 en albums da 10', f: () => cuerpo(nuevo().atender(pet('GET', '/albums?userId=1'))).length === 10 },
  { n: 'GET inexistente → 404 {}', f: () => { const r = nuevo().atender(pet('GET', '/albums/1000')); return status(r) === 404 && JSON.stringify(cuerpo(r)) === '{}' } },
  { n: 'recurso desconocido → 404', f: () => status(nuevo().atender(pet('GET', '/usuarios'))) === 404 },
  { n: 'id no numérico → 404', f: () => status(nuevo().atender(pet('GET', '/albums/id'))) === 404 },
  { n: 'POST JSON → 201 con id 101', f: () => { const r = nuevo().atender(pet('POST', '/albums', { cabeceras: JSON_CT, cuerpo: '{"title":"x"}' })); return status(r) === 201 && cuerpo(r).id === 101 && cuerpo(r).title === 'x' } },
  { n: 'POST /todos sin persistencia → id 51', f: () => cuerpo(nuevo().atender(pet('POST', '/todos', { cabeceras: JSON_CT, cuerpo: '{"title":"x"}' }))).id === 51 },
  { n: 'POST sin Content-Type → solo id', f: () => JSON.stringify(cuerpo(nuevo().atender(pet('POST', '/albums', { cabeceras: { 'content-type': 'text/plain; charset=utf-8' }, cuerpo: '{"title":"x"}' })))) === '{"id":101}' },
  { n: 'POST JSON mal formado → 400', f: () => status(nuevo().atender(pet('POST', '/albums', { cabeceras: JSON_CT, cuerpo: "{'a':1}" }))) === 400 },
  { n: 'POST formulario se interpreta', f: () => cuerpo(nuevo().atender(pet('POST', '/posts', { cabeceras: { 'content-type': 'application/x-www-form-urlencoded' }, cuerpo: 'title=Hola+mundo' }))).title === 'Hola mundo' },
  { n: 'PUT → 200 con id de la ruta', f: () => { const r = nuevo().atender(pet('PUT', '/albums/7', { cabeceras: JSON_CT, cuerpo: '{"title":"n"}' })); return status(r) === 200 && JSON.stringify(cuerpo(r)) === '{"title":"n","id":7}' } },
  { n: 'PUT inexistente → 404', f: () => status(nuevo().atender(pet('PUT', '/albums/5000', { cabeceras: JSON_CT, cuerpo: '{}' }))) === 404 },
  { n: 'PATCH fusiona', f: () => { const c = cuerpo(nuevo().atender(pet('PATCH', '/todos/32', { cabeceras: JSON_CT, cuerpo: '{"completed":true}' }))); return c.title === 'Repasar async y await' && c.completed === true } },
  { n: 'DELETE → 200 {}', f: () => { const r = nuevo().atender(pet('DELETE', '/albums/1')); return status(r) === 200 && JSON.stringify(cuerpo(r)) === '{}' } },
  { n: 'DELETE inexistente → 404', f: () => status(nuevo().atender(pet('DELETE', '/posts/999'))) === 404 },
  { n: 'sin persistencia no guarda', f: () => { const s = nuevo(); s.atender(pet('DELETE', '/albums/1')); s.atender(pet('POST', '/albums', { cabeceras: JSON_CT, cuerpo: '{}' })); return status(s.atender(pet('GET', '/albums/1'))) === 200 && cuerpo(s.atender(pet('GET', '/albums'))).length === 100 } },
  { n: 'persistencia: POST agrega con id consecutivo', f: () => { const s = nuevo({ persistencia: true }); const a = cuerpo(s.atender(pet('POST', '/todos', { cabeceras: JSON_CT, cuerpo: '{"userId":7,"title":"x","completed":false}' }))); const b = cuerpo(s.atender(pet('POST', '/todos', { cabeceras: JSON_CT, cuerpo: '{}' }))); return a.id === 51 && b.id === 52 && cuerpo(s.atender(pet('GET', '/todos?userId=7'))).length === 6 } },
  { n: 'persistencia: DELETE y luego 404', f: () => { const s = nuevo({ persistencia: true }); s.atender(pet('DELETE', '/todos/35')); return status(s.atender(pet('GET', '/todos/35'))) === 404 } },
  { n: 'persistencia: PUT reemplaza', f: () => { const s = nuevo({ persistencia: true }); s.atender(pet('PUT', '/todos/32', { cabeceras: JSON_CT, cuerpo: '{"userId":7,"title":"Repasar async y await","completed":true}' })); return cuerpo(s.atender(pet('GET', '/todos/32'))).completed === true } },
  { n: 'reiniciar restaura la semilla', f: () => { const s = nuevo({ persistencia: true }); s.atender(pet('DELETE', '/albums/1')); s.reiniciar(); return status(s.atender(pet('GET', '/albums/1'))) === 200 } },
  { n: 'sin conexión → error de red', f: () => 'error' in nuevo({ sinConexion: true }).atender(pet('GET', '/albums/1')) },
  { n: 'host desconocido → error de red', f: () => { const r = nuevo().atender({ ...pet('GET', '/x'), host: 'api.ejemplo.com' }); return 'error' in r && r.error.includes("'api.ejemplo.com'") } },
  { n: 'regla 500 con comodín', f: () => status(nuevo({ reglas: [{ ruta: '/albums/*', efecto: 500 }] }).atender(pet('GET', '/albums/3'))) === 500 },
  { n: 'regla por método', f: () => { const s = nuevo({ reglas: [{ metodo: 'POST', ruta: '/posts', efecto: 400 }] }); return status(s.atender(pet('GET', '/posts'))) === 200 && status(s.atender(pet('POST', '/posts', { cabeceras: JSON_CT, cuerpo: '{}' }))) === 400 } },
  { n: 'regla 404 forzada', f: () => status(nuevo({ reglas: [{ ruta: '/posts/1', efecto: 404 }] }).atender(pet('GET', '/posts/1'))) === 404 },
  { n: 'regla json-invalido → HTML', f: () => { const r = nuevo({ reglas: [{ ruta: '/posts/1', efecto: 'json-invalido' }] }).atender(pet('GET', '/posts/1')); return !('error' in r) && r.cabeceras['content-type']?.startsWith('text/html') === true && r.cuerpo.startsWith('<html>') } },
  { n: 'latencia por defecto 400', f: () => nuevo().enviar(pet('GET', '/albums/1'), 0).latenciaMs === 400 },
  { n: 'latencia configurable', f: () => nuevo({ latenciaMs: 1500 }).enviar(pet('GET', '/albums/1'), 0).latenciaMs === 1500 },
  { n: 'regla lento cambia la latencia', f: () => nuevo({ reglas: [{ ruta: '/posts/1', efecto: 'lento', latenciaMs: 5000 }] }).enviar(pet('GET', '/posts/1'), 0).latenciaMs === 5000 },
  { n: 'registro guarda petición y respuesta', f: () => { const s = nuevo(); const { id } = s.enviar(pet('POST', '/albums', { cabeceras: JSON_CT, cuerpo: '{"title":"r"}' }), 10); s.resolver(id, 410); const r = s.registro[0]; return !!r && r.tEnvio === 10 && r.tRespuesta === 410 && r.status === 201 && r.frase === 'Created' && r.cuerpo === '{"title":"r"}' } },
  { n: 'cabeceras de respuesta en minúsculas', f: () => { const r = nuevo().atender(pet('GET', '/posts/1')); return !('error' in r) && r.cabeceras['content-type'] === 'application/json; charset=utf-8' } },
  { n: 'datos deterministas entre instancias', f: () => JSON.stringify(nuevo().datos('albums')) === JSON.stringify(nuevo().datos('albums')) },
]

let ok = 0
const fallos: string[] = []
for (const c of casos) {
  let r: boolean | string
  try { r = c.f() } catch (e) { r = 'excepción: ' + (e as Error).message }
  if (r === true) ok++
  else fallos.push(`✗ ${c.n}${typeof r === 'string' ? ': ' + r : ''}`)
}
console.log(fallos.join('\n'))
console.log(`\n${ok}/${casos.length} pruebas del servidor correctas`)
if (fallos.length) process.exit(1)
