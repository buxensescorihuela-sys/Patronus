// Operaciones de dominio sobre el almacén cifrado.
import type { Almacen } from '../db/almacen'
import {
  SCHEMA_VERSION, type Ajustes, type Asunto, type AsistenciaPolicial, type Cliente, type DelitoAsunto,
  type EscritoSugerido, type Evento, type Guardia, type Plazo,
} from '../model/schema'
import { contador3h, contador72h, hoyLocal, isoLocal, H } from './tiempos'

export const AJUSTES_ID = '00000000-0000-4000-8000-000000000001'

export function ajustesPorDefecto(): Ajustes {
  return {
    // Sin datos personales en el código (el repositorio puede ser público): se rellenan en Ajustes.
    abogado: { nombre: '', colegio: 'ICAB', numColegiado: '', turnos: ['Penal general'], partidoHabitual: 'Barcelona' },
    bloqueoMinutos: 5,
    borrarTras10Fallos: false,
    clavePublicaDespacho: null,
    huellaClavePublica: null,
    tamanoLetra: 1,
    conservacionDias: 90,
    ultimoRecibo: null,
  }
}

export class Repo {
  a: Almacen
  deviceId: string
  constructor(a: Almacen, deviceId: string) { this.a = a; this.deviceId = deviceId }

  base() {
    const t = isoLocal()
    return { id: crypto.randomUUID(), createdAt: t, updatedAt: t, schemaVersion: SCHEMA_VERSION, deviceId: this.deviceId }
  }

  ajustes(): Ajustes {
    return (this.a.obtener<Ajustes & { id: string }>(AJUSTES_ID) as Ajustes | undefined) ?? ajustesPorDefecto()
  }
  async guardarAjustes(aj: Ajustes) {
    await this.a.guardar('ajustes', { ...aj, id: AJUSTES_ID })
  }

  async tocar<T extends { id: string; updatedAt: string }>(tipo: Parameters<Almacen['guardar']>[0], obj: T) {
    await this.a.guardar(tipo, { ...obj, updatedAt: isoLocal() })
  }

  // ---------- Guardia ----------
  guardiaActiva(): Guardia | undefined {
    return this.a.lista<Guardia>('guardia').find((g) => g.activa)
  }
  async iniciarGuardia(tipo: Guardia['tipo'] = 'detenidos') {
    const g: Guardia = { ...this.base(), fecha: hoyLocal(), tipo, asuntos: [], asistencias: 0, desplazamientos: 0, activa: true }
    await this.a.guardar('guardia', g)
    return g
  }
  async terminarGuardia() {
    const g = this.guardiaActiva()
    if (g) await this.tocar('guardia', { ...g, activa: false })
  }

  // ---------- Alta rápida ----------
  async altaRapida(p: {
    origen: Asunto['origen']; numero: string; nombre: string; apellidos: string
    cuerpo: string; dependencia: string; delito: DelitoAsunto | null; prueba: boolean
  }): Promise<string> {
    const cliente: Cliente = {
      ...this.base(), nombre: p.nombre.trim(), apellidos: p.apellidos.trim(), alias: '', sexo: '', fechaNacimiento: '', nacionalidad: '',
      lugarNacimiento: '', tipoDocumento: '', numDocumento: '', identidadDudosa: false, idiomas: [], interprete: null, sabeLeerEscribir: null,
      telefonos: [], correo: '', domicilio: '', contactos: [], extranjeria: {}, salud: {}, arraigo: [], informadoProteccionDatos: false,
    }
    const g = this.guardiaActiva()
    const ahora = isoLocal()
    const asunto: Asunto = {
      ...this.base(), clienteId: cliente.id, prueba: p.prueba, origen: p.origen,
      numDesigna: p.origen === 'telefonema' ? '' : p.numero, numTelefonema: p.origen === 'telefonema' ? p.numero : '',
      fechaAviso: ahora, rol: 'investigado', delitos: p.delito ? [{ ...p.delito, principal: true }] : [], intervinientes: [], procedimientos: [],
      situacion: 'detenido', fase: 'comisaria', tipoAsunto: 'adultos', estado: 'activo', motivoCierre: '', guardiaId: g?.id ?? null,
      crm: { clienteId: '', expedienteId: '', carpeta: '' }, ultimaExportacion: null, ultimoReciboConfirmado: null,
    }
    const asist: AsistenciaPolicial = {
      ...this.base(), asuntoId: asunto.id,
      datos: {
        'aviso.tipo': p.origen === 'telefonema' ? 'Telefonema de guardia' : 'Designa', 'aviso.numero': p.numero,
        'aviso.fechaHora': ahora, 'aviso.cuerpo': p.cuerpo, 'aviso.dependencia': p.dependencia,
      },
    }
    await this.a.guardar('cliente', cliente)
    await this.a.guardar('asunto', asunto)
    await this.a.guardar('asistencia', asist)
    if (g) await this.tocar('guardia', { ...g, asuntos: [...g.asuntos, asunto.id], asistencias: g.asistencias + 1 })
    await this.evento(asunto.id, 'alta', `Alta del asunto: ${p.origen === 'telefonema' ? 'telefonema' : 'designa'} ${p.numero}, ${p.nombre} ${p.apellidos}, ${p.dependencia || p.cuerpo}${p.delito ? ', ' + p.delito.nombre : ''}.`)
    await this.recalcular(asunto.id)
    return asunto.id
  }

  // ---------- Consultas ----------
  asuntos() { return this.a.lista<Asunto>('asunto') }
  asunto(id: string) { return this.a.obtener<Asunto>(id) }
  cliente(id: string) { return this.a.obtener<Cliente>(id) }
  asistencias(asuntoId: string) { return this.a.lista<AsistenciaPolicial>('asistencia').filter((x) => x.asuntoId === asuntoId) }
  asistencia(asuntoId: string) { return this.asistencias(asuntoId)[0] }
  plazos(asuntoId: string) { return this.a.lista<Plazo>('plazo').filter((x) => x.asuntoId === asuntoId) }
  escritos(asuntoId: string) { return this.a.lista<EscritoSugerido>('escrito').filter((x) => x.asuntoId === asuntoId) }
  eventos(asuntoId: string) { return this.a.lista<Evento>('evento').filter((x) => x.asuntoId === asuntoId).sort((x, y) => x.fecha.localeCompare(y.fecha)) }

  async evento(asuntoId: string, tipo: string, texto: string) {
    const e: Evento = { ...this.base(), asuntoId, fecha: isoLocal(), tipo, texto }
    await this.a.guardar('evento', e, false)
  }

  /** Urgencia para ordenar la lista de inicio (menor = más urgente). */
  urgencia(a: Asunto, ahora = Date.now()): number {
    const as = this.asistencia(a.id)
    if (a.estado !== 'activo') return 9e15
    let u = 8e15
    if (a.situacion === 'detenido' && as) {
      const c72 = contador72h(as.datos['detencion.fechaHora'] as string, ahora)
      if (c72) u = Math.min(u, c72.vence - ahora)
      const c3 = contador3h(as.datos['aviso.fechaHora'] as string, as.datos['aviso.llegada'] as string, ahora)
      if (c3 && !as.datos['aviso.llegada']) u = Math.min(u, c3.vence - ahora)
    }
    for (const p of this.plazos(a.id)) if (p.estado === 'pendiente') u = Math.min(u, Date.parse(p.vence) - ahora + 24 * H)
    return u
  }

  // ---------- Reglas automáticas ----------
  /** Crea o actualiza plazos, escritos sugeridos y eventos derivados de la Fase 1. */
  async recalcular(asuntoId: string) {
    const asunto = this.asunto(asuntoId)
    const as = this.asistencia(asuntoId)
    if (!asunto || !as) return
    const d = as.datos

    await this.plazoAuto(asuntoId, 'comparecencia_3h', 'Llegada del abogado al centro de detención (3 horas)', d['aviso.fechaHora'] as string, 3, 'art. 520.5 LECrim',
      d['aviso.llegada'] ? 'cumplido' : undefined)
    const terminada = ['Libertad con citación', 'Libertad sin cargos', 'Pase a disposición judicial', 'Citación para juicio rápido', 'Puesta a disposición de Fiscalía de Menores'].includes(d['res.tipo'] as string)
    await this.plazoAuto(asuntoId, 'detencion_72h', 'Detención máxima (72 horas)', d['detencion.fechaHora'] as string, 72, 'art. 520.1 LECrim', terminada ? 'cumplido' : undefined)

    const acceso = d['der.accesoEstado']
    await this.escritoAuto(asuntoId, 'acceso_denegado', acceso === 'Denegado' || acceso === 'Parcial',
      'Habeas corpus o protesta y petición de nulidad', `Acceso ${String(acceso).toLowerCase()} a los elementos esenciales del atestado (art. 520.2.d LECrim).`, 'Redacción con citas verificadas (skill de citas)')
    await this.escritoAuto(asuntoId, 'habeas_corpus', d['detencion.ilegal'] === true,
      'Habeas corpus', `Detención posiblemente ilegal: ${((d['detencion.ilegalMotivos'] as string[]) ?? []).join(', ') || 'motivos por concretar'}.`, 'Redacción con citas verificadas (skill de citas)')
    const cli = this.cliente(asunto.clienteId)
    const extranjero = !!cli?.nacionalidad && cli.nacionalidad !== 'España'
    await this.escritoAuto(asuntoId, 'nota_extranjeria', extranjero,
      'Nota de impacto en extranjería', `Cliente de nacionalidad ${cli?.nacionalidad}: revisar el impacto penal en su situación de extranjería.`, 'Skill de extranjería')

    // Situación personal según el resultado.
    const res = d['res.tipo'] as string | undefined
    const sit: Asunto['situacion'] | null = res === 'Libertad con citación' || res === 'Libertad sin cargos' ? 'libertad' : null
    const fase: Asunto['fase'] | null = res === 'Pase a disposición judicial' || res === 'Citación para juicio rápido' ? 'juzgado' : null
    const tipoAsunto: Asunto['tipoAsunto'] = res === 'Puesta a disposición de Fiscalía de Menores' ? 'menores' : d['delitos.vsm'] ? 'vsm' : asunto.tipoAsunto === 'menores' ? 'menores' : 'adultos'
    const nuevo = { ...asunto, situacion: sit ?? asunto.situacion, fase: fase ?? asunto.fase, tipoAsunto }
    if (JSON.stringify(nuevo) !== JSON.stringify(asunto)) await this.tocar('asunto', nuevo)
  }

  private async plazoAuto(asuntoId: string, tipo: string, descripcion: string, desde: string | undefined, horas: number, base: string, forzarEstado?: Plazo['estado']) {
    const existente = this.plazos(asuntoId).find((p) => p.tipo === tipo)
    if (!desde) { if (existente) await this.a.borrar(existente.id); return }
    const vence = isoLocal(new Date(Date.parse(desde) + horas * H))
    const estado: Plazo['estado'] = forzarEstado ?? (Date.parse(vence) < Date.now() ? 'vencido' : 'pendiente')
    const p: Plazo = existente
      ? { ...existente, desde, vence: existente.manual ? existente.vence : vence, estado }
      : { ...this.base(), asuntoId, tipo, descripcion, desde, vence, regimen: 'horas_naturales', base, provisional: true, manual: false, estado }
    if (!existente || JSON.stringify(existente) !== JSON.stringify(p)) await this.tocar('plazo', p)
  }

  private async escritoAuto(asuntoId: string, clave: string, activo: boolean, tipo: string, motivo: string, plantilla: string) {
    const existente = this.escritos(asuntoId).find((e) => e.datosClave['regla'] === clave)
    if (!activo) {
      if (existente && existente.estado === 'pendiente') await this.a.borrar(existente.id)
      return
    }
    if (existente) {
      if (existente.motivo !== motivo) await this.tocar('escrito', { ...existente, motivo })
      return
    }
    const e: EscritoSugerido = { ...this.base(), asuntoId, tipo, motivo, plantilla, plazoId: null, datosClave: { regla: clave }, estado: 'pendiente' }
    await this.a.guardar('escrito', e)
    await this.evento(asuntoId, 'escrito_sugerido', `Escrito sugerido: ${tipo}. ${motivo}`)
  }
}
