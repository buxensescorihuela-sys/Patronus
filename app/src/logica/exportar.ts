// Paquete de exportación: un ZIP cifrado para el despacho, como texto armado.
import JSZip from 'jszip'
import { cifrarPaquete, codigoRecibo, sha256Hex } from '../crypto/cripto'
import { PaqueteAsunto, SCHEMA_VERSION, type Asunto, type Cliente } from '../model/schema'
import { BLOQUES } from '../fase1/espec'
import { FACTORES, semaforo, documentosPendientes } from './arraigo'
import type { Repo } from './repo'
import { isoLocal } from './tiempos'

export const VERSION_APP = '0.1.0'

const texto = (v: unknown) => (v == null || v === '' ? '' : Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'Sí' : 'No') : String(v))
const fh = (iso?: unknown) => (typeof iso === 'string' && iso ? new Date(iso).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '')
const FASE: Record<string, string> = { comisaria: 'comisaría', juzgado: 'juzgado', cautelares: 'medidas cautelares', procedimiento: 'resto del procedimiento' }
const SIT: Record<string, string> = { detenido: 'detenido', libertad: 'libertad', libertad_medidas: 'libertad con medidas', prision: 'prisión provisional', condena: 'cumpliendo condena' }
const ROL: Record<string, string> = { investigado: 'investigado o detenido', victima: 'víctima', perjudicado: 'perjudicado', acusacion: 'acusación particular', doble: 'doble condición' }

export function nombreCliente(c?: Cliente) { return c ? `${c.nombre} ${c.apellidos}`.trim() : '' }

/** Entrada de bitácora en el formato de expediente.md. */
export function resumenMarkdown(r: Repo, a: Asunto): string {
  const c = r.cliente(a.clienteId)
  const as = r.asistencia(a.id)
  const d = as?.datos ?? {}
  const v = (id: string) => (id.startsWith('cliente.') ? (id.split('.').slice(1).reduce((o: any, k) => o?.[k], c)) : d[id])
  const delitos = a.delitos.map((x) => `${x.nombre} (art. ${x.articulo} CP)${x.principal ? ' [principal]' : ''}`).join('; ')
  const plazos = r.plazos(a.id)
  const escritos = r.escritos(a.id).filter((e) => e.estado === 'pendiente')
  const inst = c?.arraigo.at(-1)
  const lineas: string[] = []
  lineas.push(`## ${isoLocal().slice(0, 10)} — PATRONUS: asistencia en comisaría`)
  lineas.push('')
  lineas.push(`Origen: ${a.origen === 'telefonema' ? 'telefonema de guardia ' + a.numTelefonema : 'designa ' + a.numDesigna}. Cliente: ${nombreCliente(c)}${c?.numDocumento ? ' (' + c.numDocumento + ')' : ''}${c?.nacionalidad ? ', ' + c.nacionalidad : ''}. Rol: ${ROL[a.rol]}.`)
  lineas.push(`Delitos: ${delitos || 'sin concretar'}.`)
  lineas.push('')
  lineas.push('**Estado procesal y plazos**')
  lineas.push('')
  lineas.push(`- Situación personal: ${SIT[a.situacion]}. Fase: ${FASE[a.fase]}.`)
  if (d['aviso.dependencia'] || d['aviso.cuerpo']) lineas.push(`- Dependencia: ${texto(d['aviso.dependencia'])} (${texto(d['aviso.cuerpo'])}); atestado ${texto(d['aviso.atestado']) || 'sin número'}.`)
  if (d['detencion.fechaHora']) lineas.push(`- Detención: ${fh(d['detencion.fechaHora'])}${d['detencion.motivo'] ? ', ' + texto(d['detencion.motivo']) : ''}.`)
  if (d['res.tipo']) lineas.push(`- Resultado: ${texto(d['res.tipo'])}${d['res.organo'] ? ', ' + texto(d['res.organo']) : ''}${d['res.fechaHora'] ? ', ' + fh(d['res.fechaHora']) : ''}.`)
  for (const p of plazos) lineas.push(`- Plazo (provisional): ${p.descripcion}, vence ${fh(p.vence)} [${p.estado}] (${p.base}).`)
  lineas.push('')
  lineas.push('**Asistencia en comisaría**')
  lineas.push('')
  for (const b of BLOQUES) {
    if (b.sensible || b.especial === 'arraigo' || b.especial === 'delitos') continue
    const filas = b.campos.filter((f) => f.tipo !== 'aviso' && !f.id.startsWith('cliente.')).map((f) => [f.etiqueta, texto(f.tipo === 'fechahora' ? fh(v(f.id)) : v(f.id))]).filter(([, x]) => x)
    if (filas.length) lineas.push(`- ${b.letra}. ${b.titulo}: ${filas.map(([k, x]) => `${k}: ${x}`).join('; ')}.`)
  }
  if (c && Object.keys(c.salud).length) lineas.push('- H. Situación médica: hay datos de salud en asunto.json (no se copian a la bitácora).')
  if (inst) {
    lineas.push('')
    lineas.push('**Arraigo**')
    lineas.push('')
    for (const def of FACTORES) {
      const f = inst.factores[def.id]
      if (!f) continue
      lineas.push(`- ${def.nombre}: ${semaforo(f)}${Object.values(f.valores).some((x) => x !== '' && x != null) ? ' (' + Object.values(f.valores).map(texto).filter(Boolean).join(', ') + ')' : ''}.`)
    }
    const pend = documentosPendientes(inst)
    if (pend.length) lineas.push(`- Documentos pendientes: ${pend.map((p) => p.documento).join('; ')}.`)
    if (inst.alternativas.length) lineas.push(`- Medidas alternativas viables: ${inst.alternativas.join(', ')}.`)
  }
  lineas.push('')
  lineas.push('**Decisiones y por qué**')
  lineas.push('')
  lineas.push(d['decl.modo'] ? `- Declaración policial: ${texto(d['decl.modo'])}${d['decl.motivoNo'] ? ' (motivo: ' + texto(d['decl.motivoNo']) + ')' : ''}.` : '- Sin decisiones registradas.')
  if (d['res.valoracion']) lineas.push(`- Valoración rápida: ${texto(d['res.valoracion'])}.`)
  if (d['res.notaClaude']) lineas.push(`- Nota para Claude: ${texto(d['res.notaClaude'])}`)
  lineas.push('')
  lineas.push('**Pendientes**')
  lineas.push('')
  if (!escritos.length && !(inst && documentosPendientes(inst).length)) lineas.push('- Nada pendiente registrado.')
  for (const e of escritos) lineas.push(`- Escrito sugerido: ${e.tipo}. ${e.motivo} Plantilla o skill: ${e.plantilla}.`)
  lineas.push('')
  return lineas.join('\n').replace(/[“”«»]/g, '"')
}

export interface ResultadoExportacion { texto: string; nombreArchivo: string; recibo: string }

export async function construirZip(r: Repo, asuntoId: string): Promise<Uint8Array> {
  const a = r.asunto(asuntoId)!
  const c = r.cliente(a.clienteId)!
  const paquete = PaqueteAsunto.parse({
    schemaVersion: SCHEMA_VERSION,
    asunto: a,
    cliente: c,
    asistencias: r.asistencias(a.id),
    plazos: r.plazos(a.id),
    escritosSugeridos: r.escritos(a.id),
    eventos: r.eventos(a.id),
    abogado: r.ajustes().abogado,
  })
  const archivos: Record<string, Uint8Array> = {}
  const te = new TextEncoder()
  archivos['asunto.json'] = te.encode(JSON.stringify(paquete, null, 1))
  archivos['resumen.md'] = te.encode(resumenMarkdown(r, a))
  archivos['escritos_sugeridos.json'] = te.encode(JSON.stringify(paquete.escritosSugeridos, null, 1))
  archivos['documentos/documentos.json'] = te.encode('[]')
  const lista = []
  for (const [nombre, bytes] of Object.entries(archivos)) lista.push({ nombre, sha256: await sha256Hex(bytes), bytes: bytes.length })
  const manifest = {
    formato: 'patronus-paquete', schemaVersion: SCHEMA_VERSION, versionApp: VERSION_APP, dispositivo: r.deviceId,
    fecha: isoLocal(), asuntoId: a.id, prueba: a.prueba, completo: true, archivos: lista,
  }
  const zip = new JSZip()
  zip.file('manifest.json', JSON.stringify(manifest, null, 1))
  for (const [n, b] of Object.entries(archivos)) zip.file(n, b)
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}

export async function exportarAsunto(r: Repo, asuntoId: string): Promise<ResultadoExportacion> {
  const aj = r.ajustes()
  if (!aj.clavePublicaDespacho) throw new Error('Falta la clave pública del despacho (Ajustes).')
  const a = r.asunto(asuntoId)!
  const zip = await construirZip(r, asuntoId)
  const texto = await cifrarPaquete(aj.clavePublicaDespacho, zip)
  const recibo = await codigoRecibo(texto)
  const ref = (a.numDesigna || a.numTelefonema || a.id.slice(0, 8)).replace(/[^A-Za-z0-9 ._-]/g, '-')
  const nombreArchivo = `PATRONUS ${isoLocal().slice(0, 10)} - ${a.origen === 'telefonema' ? 'telefonema' : 'designa'} ${ref}.vgl.txt`
  await r.tocar('asunto', { ...a, ultimaExportacion: isoLocal() })
  await r.a.guardar('exportacion', { id: crypto.randomUUID(), asuntoId, fecha: isoLocal(), recibo, nombreArchivo, confirmado: false })
  await r.evento(asuntoId, 'exportacion', `Paquete exportado (${nombreArchivo}); recibo esperado ${recibo}.`)
  return { texto, nombreArchivo, recibo }
}

export interface Exportacion { id: string; asuntoId: string; fecha: string; recibo: string; nombreArchivo: string; confirmado: boolean }

/** El usuario introduce el código que devuelve el importador. */
export async function confirmarRecibo(r: Repo, codigo: string): Promise<Exportacion | null> {
  const c = codigo.trim().toUpperCase()
  const e = r.a.lista<Exportacion>('exportacion').find((x) => x.recibo === c)
  if (!e) return null
  await r.a.guardar('exportacion', { ...e, confirmado: true })
  const a = r.asunto(e.asuntoId)
  if (a) await r.tocar('asunto', { ...a, ultimoReciboConfirmado: c })
  await r.evento(e.asuntoId, 'importado', `El micro PC confirma la importación (recibo ${c}).`)
  return e
}
