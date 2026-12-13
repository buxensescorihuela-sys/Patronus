import { describe, it, expect } from 'vitest'
import { Almacen } from '../src/db/almacen'
import { Repo } from '../src/logica/repo'
import { PaqueteAsunto } from '../src/model/schema'
import { construirZip, resumenMarkdown } from '../src/logica/exportar'
import JSZip from 'jszip'

async function nuevo() {
  const a = new Almacen('t' + Math.random())
  await a.configurar('12345678', 1000)
  const r = new Repo(a, await a.deviceId())
  return { a, r }
}

describe('repositorio y reglas', () => {
  it('alta rápida crea cliente, asunto, asistencia y el plazo de 3 horas', async () => {
    const { r } = await nuevo()
    await r.iniciarGuardia()
    const id = await r.altaRapida({ origen: 'telefonema', numero: '1234', nombre: 'Ficticio', apellidos: 'Pérez Prueba', cuerpo: "Mossos d'Esquadra", dependencia: 'Comisaría de Sants-Montjuïc', delito: { codigo: 'x', nombre: 'Hurto', articulo: '234.1', leve: false, principal: true }, prueba: true })
    const a = r.asunto(id)!
    expect(r.cliente(a.clienteId)!.nombre).toBe('Ficticio')
    expect(r.plazos(id).map((p) => p.tipo)).toEqual(['comparecencia_3h'])
    expect(r.guardiaActiva()!.asistencias).toBe(1)
  })
  it('acceso denegado, detención y extranjería generan plazos y escritos', async () => {
    const { r } = await nuevo()
    const id = await r.altaRapida({ origen: 'designa', numero: '99', nombre: 'Ficticio', apellidos: 'Dos', cuerpo: 'Policía Nacional', dependencia: '', delito: null, prueba: true })
    const as = r.asistencia(id)!
    await r.tocar('asistencia', { ...as, datos: { ...as.datos, 'der.accesoEstado': 'Denegado', 'detencion.fechaHora': '2026-12-13T08:00:00+01:00' } })
    const a = r.asunto(id)!
    await r.tocar('cliente', { ...r.cliente(a.clienteId)!, nacionalidad: 'Marruecos' })
    await r.recalcular(id)
    expect(r.plazos(id).map((p) => p.tipo).sort()).toEqual(['comparecencia_3h', 'detencion_72h'])
    expect(r.escritos(id).map((e) => e.datosClave.regla).sort()).toEqual(['acceso_denegado', 'nota_extranjeria'])
    // Al corregir el acceso, el escrito pendiente desaparece.
    const as2 = r.asistencia(id)!
    await r.tocar('asistencia', { ...as2, datos: { ...as2.datos, 'der.accesoEstado': 'Facilitado', 'res.tipo': 'Libertad con citación' } })
    await r.recalcular(id)
    expect(r.escritos(id).map((e) => e.datosClave.regla)).toEqual(['nota_extranjeria'])
    expect(r.asunto(id)!.situacion).toBe('libertad')
    expect(r.plazos(id).find((p) => p.tipo === 'detencion_72h')!.estado).toBe('cumplido')
  })
  it('IndexedDB solo guarda datos cifrados y la bitácora registra los campos', async () => {
    const { a, r } = await nuevo()
    await r.altaRapida({ origen: 'designa', numero: '5', nombre: 'Nombreúnicoficticio', apellidos: 'X', cuerpo: '', dependencia: '', delito: null, prueba: true })
    const crudo = await a.bd.registros.toArray()
    for (const reg of crudo) {
      expect(Object.keys(reg).sort()).toEqual(['datos', 'id', 'tipo'])
      expect(new TextDecoder().decode(reg.datos)).not.toContain('Nombreúnicoficticio')
    }
    expect(a.lista('cambio').length).toBeGreaterThan(0)
  })
  it('el paquete valida con el esquema y trae resumen y manifest con hashes', async () => {
    const { r } = await nuevo()
    const id = await r.altaRapida({ origen: 'designa', numero: '77', nombre: 'Ficticio', apellidos: 'Tres', cuerpo: '', dependencia: '', delito: null, prueba: true })
    const zip = await JSZip.loadAsync(await construirZip(r, id))
    const asunto = JSON.parse(await zip.file('asunto.json')!.async('string'))
    expect(PaqueteAsunto.safeParse(asunto).success).toBe(true)
    const man = JSON.parse(await zip.file('manifest.json')!.async('string'))
    expect(man.archivos.map((x: { nombre: string }) => x.nombre)).toContain('resumen.md')
    const md = resumenMarkdown(r, r.asunto(id)!)
    expect(md).toContain('**Estado procesal y plazos**')
    expect(md).not.toMatch(/[“”«»]/)
  })
  it('el bloqueo descarta los datos en memoria y el PIN correcto los recupera', async () => {
    const { a, r } = await nuevo()
    await r.altaRapida({ origen: 'designa', numero: '1', nombre: 'Ficticio', apellidos: 'Cuatro', cuerpo: '', dependencia: '', delito: null, prueba: true })
    a.bloquear()
    expect(a.lista('asunto').length).toBe(0)
    expect(await a.desbloquear('00000000', false)).toBe('pin')
    expect(await a.desbloquear('12345678', false)).toBe('ok')
    expect(a.lista('asunto').length).toBe(1)
  })
})
