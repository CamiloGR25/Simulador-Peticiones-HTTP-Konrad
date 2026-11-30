/* Visor JSON → Dart: aplica Album.fromJson (switch + patrón de mapa) con el evaluador y muestra
   qué claves coinciden y el resultado (Album o FormatException). */
import { useMemo, useState } from 'react'
import { CircleCheck, CircleX } from 'lucide-react'
import { ejecutarDart } from '@/dart'

const PRESETS: { t: string; j: string }[] = [
  { t: 'Álbum válido', j: '{\n  "userId": 1,\n  "id": 1,\n  "title": "Sesiones acústicas del campus"\n}' },
  { t: 'Falta title', j: '{\n  "userId": 1,\n  "id": 1\n}' },
  { t: 'id como texto', j: '{\n  "userId": 1,\n  "id": "1",\n  "title": "Rock en la plazoleta"\n}' },
  { t: 'Clave extra', j: '{\n  "userId": 2,\n  "id": 12,\n  "title": "Boleros",\n  "genero": "tropical"\n}' },
  { t: 'Respuesta de DELETE: {}', j: '{}' },
  { t: 'Lista (no objeto)', j: '[{"id": 1}]' },
]
const CLAVES: [string, string][] = [['userId', 'int'], ['id', 'int'], ['title', 'String']]

const programa = (json: string) => `import 'dart:convert';

class Album {
  final int userId;
  final int id;
  final String title;

  const Album({required this.userId, required this.id, required this.title});

  factory Album.fromJson(Map<String, dynamic> json) {
    return switch (json) {
      {'userId': int userId, 'id': int id, 'title': String title} => Album(userId: userId, id: id, title: title),
      _ => throw const FormatException('Failed to load album.'),
    };
  }
}

void main() {
  final album = Album.fromJson(jsonDecode(${JSON.stringify(json).replace(/\$/g, '\\$')}) as Map<String, dynamic>);
  print('Album(userId: \${album.userId}, id: \${album.id}, title: \${album.title})');
}`

export function VisorJson() {
  const [json, setJson] = useState(PRESETS[0]?.j ?? '{}')
  const r = useMemo(() => ejecutarDart(programa(json), { advertencias: false }), [json])
  let obj: unknown = null
  try { obj = JSON.parse(json) } catch { obj = undefined }
  const esObj = obj !== null && typeof obj === 'object' && !Array.isArray(obj)
  return (
    <div className="visor">
      <div className="dart-ejemplos" role="group" aria-label="Ejemplos de JSON">
        {PRESETS.map((p) => <button key={p.t} type="button" className={`dart-pill${p.j === json ? ' activa' : ''}`} aria-pressed={p.j === json} onClick={() => setJson(p.j)}>{p.t}</button>)}
      </div>
      <div className="visor-grid">
        <label className="expl-campo"><span>response.body (puedes editarlo)</span><textarea rows={8} value={json} onChange={(e) => setJson(e.target.value)} spellCheck={false} /></label>
        <div>
          <p className="srv-sub">Patrón {"{'userId': int userId, 'id': int id, 'title': String title}"}</p>
          <ul className="visor-claves">
            {CLAVES.map(([k, tipo]) => {
              const v = esObj ? (obj as Record<string, unknown>)[k] : undefined
              const tiene = esObj && k in (obj as object)
              const okTipo = tiene && (tipo === 'int' ? Number.isInteger(v) && !/\.\d/.test(JSON.stringify(v)) : typeof v === tipo.toLowerCase())
              return (
                <li key={k} className={okTipo ? 'ok' : 'err'}>
                  {okTipo ? <CircleCheck className="icon" aria-hidden /> : <CircleX className="icon" aria-hidden />}
                  <span><code>'{k}': {tipo} {k}</code> — {!esObj ? 'no hay un mapa' : !tiene ? 'la clave no está' : okTipo ? `coincide (${JSON.stringify(v)})` : `no coincide: es ${Array.isArray(v) ? 'una lista' : typeof v === 'string' ? 'String' : typeof v}`}</span>
                </li>
              )
            })}
          </ul>
          <div className={`visor-res ${r.ok ? 'ok' : 'err'}`} role="status">
            <p className="srv-sub">Resultado</p>
            <code>{r.ok ? r.salida[0] : (r.errores[0]?.mensaje ?? '').split('\n')[0]}</code>
          </div>
        </div>
      </div>
    </div>
  )
}
