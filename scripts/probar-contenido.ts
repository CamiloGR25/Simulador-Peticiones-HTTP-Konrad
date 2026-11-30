/* Verifica todo el código del simulador con el evaluador:
   - cada ejemplo de laboratorio produce el resultado declarado (ok / error a propósito),
   - la solución de cada ejercicio pasa todas sus pruebas y requisitos,
   - la plantilla de cada ejercicio NO pasa (el estudiante tiene trabajo que hacer).
   Ejecutar: node scripts/probar-contenido.ts */
import { ejecutarDart, validarEjercicio } from '../src/dart/index.ts'
import { EJEMPLOS } from '../src/datos/ejemplos.ts'
import * as E from '../src/datos/ejercicios.ts'
import { RETOS } from '../src/datos/retos.ts'

let ok = 0
let total = 0
const fallos: string[] = []

for (const [sec, lista] of Object.entries(EJEMPLOS)) {
  for (const ej of lista) {
    total++
    const r = ejecutarDart(ej.codigo, { escenario: ej.escenario })
    const fase = r.fase === 'fin' ? 'ok' : r.fase
    if (fase !== ej.espera) fallos.push(`✗ [${sec}] ${ej.titulo}: esperaba ${ej.espera}, obtuvo ${fase} ${r.errores[0] ? `(L${r.errores[0].linea}: ${r.errores[0].mensaje})` : ''}`)
    else {
      ok++
      const extra = r.advertencias.length ? `  ⚠ ${r.advertencias.map((w) => w.mensaje).join(' | ')}` : ''
      console.log(`✓ [${sec}] ${ej.titulo}${fase === 'ok' ? ' → ' + JSON.stringify(r.salida) : ' → ' + r.errores[0]?.mensaje}${extra}`)
    }
  }
}

for (const [nombre, def] of Object.entries(E)) {
  if (typeof def !== 'object' || !('plantilla' in def)) continue
  total += 2
  const sol = validarEjercicio(def.solucion, def.pruebas, def.requisitos)
  if (sol.ok) { ok++; console.log(`✓ ${nombre}: la solución pasa`) }
  else fallos.push(`✗ ${nombre}: la solución NO pasa → ${JSON.stringify({ errores: sol.errores, pruebas: sol.pruebas.filter((p) => !p.ok), req: sol.requisitos.filter((q) => !q.ok) })}`)
  const pl = validarEjercicio(def.plantilla, def.pruebas, def.requisitos)
  if (!pl.ok) { ok++; console.log(`✓ ${nombre}: la plantilla no pasa (correcto)`) }
  else fallos.push(`✗ ${nombre}: ¡la plantilla ya pasa las pruebas!`)
  const rs = ejecutarDart(def.solucion, { escenario: (def as { escenario?: object }).escenario })
  if (rs.advertencias.length) console.log(`  ⚠ advertencias en la solución de ${nombre}: ${rs.advertencias.map((w) => `L${w.linea} ${w.mensaje}`).join(' | ')}`)
}

for (const [tema, reto] of Object.entries(RETOS)) {
  total += 2
  const sol = validarEjercicio(reto.solucion, reto.pruebas, reto.requisitos)
  if (sol.ok) { ok++; console.log(`✓ Tu turno [${tema}]: la solución pasa`) }
  else fallos.push(`✗ Tu turno [${tema}]: la solución NO pasa → ${JSON.stringify({ errores: sol.errores, pruebas: sol.pruebas.filter((p) => !p.ok), req: sol.requisitos.filter((q) => !q.ok) })}`)
  const pl = validarEjercicio(reto.plantilla, reto.pruebas, reto.requisitos)
  if (!pl.ok) { ok++; console.log(`✓ Tu turno [${tema}]: la plantilla no pasa (correcto)`) }
  else fallos.push(`✗ Tu turno [${tema}]: ¡la plantilla ya pasa!`)
  const rp = ejecutarDart(reto.plantilla)
  if (rp.fase === 'compilacion' && !/^\/\/ Escribe/m.test(reto.plantilla)) console.log(`  ⚠ la plantilla de ${tema} no compila: ${rp.errores[0]?.mensaje}`)
  const rs = ejecutarDart(reto.solucion)
  if (rs.advertencias.length) console.log(`  ⚠ advertencias en la solución de ${tema}: ${rs.advertencias.map((w) => `L${w.linea} ${w.mensaje}`).join(' | ')}`)
}

console.log('\n' + fallos.join('\n'))
console.log(`\n${ok}/${total} verificaciones correctas`)
if (fallos.length) process.exit(1)
