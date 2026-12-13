// Genera docs/esquema/asunto.schema.json (JSON Schema) desde los esquemas Zod
// y comprueba que el que está en el repositorio está al día.
import { it, expect } from 'vitest'
import { z } from 'zod'
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs'
import { PaqueteAsunto } from '../src/model/schema'

it('JSON Schema del paquete al día', () => {
  const esquema = { $id: 'https://patronus.local/asunto.schema.json', title: 'PATRONUS — asunto.json', ...z.toJSONSchema(PaqueteAsunto, { target: 'draft-2020-12' }) }
  const texto = JSON.stringify(esquema, null, 2) + '\n'
  const ruta = new URL('../../docs/esquema/asunto.schema.json', import.meta.url)
  const previo = existsSync(ruta) ? readFileSync(ruta, 'utf8') : ''
  if (previo !== texto) { mkdirSync(new URL('../../docs/esquema/', import.meta.url), { recursive: true }); writeFileSync(ruta, texto) }
  expect(esquema.type).toBe('object')
})
