// Genera docs/campos-fase1.md: los ids de campo que viajan en AsistenciaPolicial.datos.
import { it, expect } from 'vitest'
import { writeFileSync } from 'node:fs'
import { BLOQUES } from '../src/fase1/espec'

it('documenta los campos de la Fase 1', () => {
  const l = ['# Campos de la Fase 1 (asistencia en comisaría)', '', 'Generado desde `app/src/fase1/espec.ts`. Prefijo `cliente.`: ficha del cliente; resto: `AsistenciaPolicial.datos`.', '']
  for (const b of BLOQUES) {
    l.push(`## ${b.letra}. ${b.titulo}${b.sensible ? ' (sensible)' : ''}`, '')
    if (b.especial === 'delitos') l.push('- `asunto.delitos[]`: delitos del catálogo, uno marcado como principal.')
    if (b.especial === 'arraigo') l.push('- `cliente.arraigo[]`: instantáneas de arraigo (ver esquema).')
    for (const c of b.campos) l.push(`- \`${c.id}\` · ${c.etiqueta} · ${c.tipo}${c.opciones ? ' · ' + c.opciones.map((o) => `"${o}"`).join(', ') : ''}${c.critico ? ' · **crítico**' : ''}`)
    l.push('')
  }
  writeFileSync(new URL('../../docs/campos-fase1.md', import.meta.url), l.join('\n'))
  expect(l.length).toBeGreaterThan(50)
})
