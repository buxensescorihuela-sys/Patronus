// Prueba de extremo a extremo con el importador Python (solo si PATRONUS_PUB está definida).
import { it, expect } from 'vitest'
import { readFileSync, writeFileSync } from 'node:fs'
import { Almacen } from '../src/db/almacen'
import { Repo } from '../src/logica/repo'
import { exportarAsunto } from '../src/logica/exportar'
import { huellaClave, limpiarClave } from '../src/crypto/cripto'

const pub = process.env.PATRONUS_PUB
it.skipIf(!pub)('genera paquetes reales para el importador', async () => {
  const a = new Almacen('e2e'); await a.configurar('12345678', 1000)
  const r = new Repo(a, await a.deviceId())
  const clave = readFileSync(pub!, 'utf8')
  await r.guardarAjustes({ ...r.ajustes(), clavePublicaDespacho: limpiarClave(clave), huellaClavePublica: await huellaClave(clave) })
  const id = await r.altaRapida({ origen: 'telefonema', numero: '4321', nombre: 'Ficticio', apellidos: 'Pruebas Inventado', cuerpo: "Mossos d'Esquadra", dependencia: 'Comisaría de Les Corts', delito: { codigo: '234_1-hurto', nombre: 'Hurto', articulo: '234.1', leve: false, principal: true }, prueba: false })
  const as = r.asistencia(id)!
  await r.tocar('asistencia', { ...as, datos: { ...as.datos, 'detencion.fechaHora': '2026-12-13T08:00:00+01:00', 'der.accesoEstado': 'Parcial', 'decl.modo': 'No declara', 'decl.motivoNo': ['Sin acceso al atestado'] } })
  const c = r.cliente(r.asunto(id)!.clienteId)!
  await r.tocar('cliente', { ...c, numDocumento: 'X0000000T', nacionalidad: 'Marruecos', telefonos: ['600000000'] })
  await r.recalcular(id)
  const p1 = await exportarAsunto(r, id)
  writeFileSync('/tmp/e2e/p1.vgl.txt', p1.texto)
  // Segundo paquete del mismo asunto tras un cambio: debe actualizar sin duplicar.
  const as2 = r.asistencia(id)!
  await r.tocar('asistencia', { ...as2, datos: { ...as2.datos, 'res.tipo': 'Pase a disposición judicial' } })
  await r.recalcular(id)
  const p2 = await exportarAsunto(r, id)
  writeFileSync('/tmp/e2e/p2.vgl.txt', p2.texto)
  writeFileSync('/tmp/e2e/recibos.txt', `${p1.recibo}\n${p2.recibo}\n`)
  expect(p1.recibo).not.toBe(p2.recibo)
})
