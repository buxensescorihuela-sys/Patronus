// Modelo de datos de PATRONUS (Entrega 1).
// Fuente única: estos esquemas Zod generan los tipos TypeScript y el JSON Schema
// que valida el importador del micro PC (docs/esquema/asunto.schema.json).
import { z } from 'zod'

export const SCHEMA_VERSION = 1

const iso = z.string() // ISO 8601 con zona (Europe/Madrid)
const uuid = z.string().uuid()

export const Base = z.object({
  id: uuid,
  createdAt: iso,
  updatedAt: iso,
  schemaVersion: z.number().int(),
  deviceId: z.string(),
})

/** Sí / No / No consta: "no consta" no es "no". */
export const Tri = z.enum(['si', 'no', 'nc'])
export type Tri = z.infer<typeof Tri>

export const Abogado = z.object({
  nombre: z.string(),
  colegio: z.string(),
  numColegiado: z.string(),
  turnos: z.array(z.string()),
  partidoHabitual: z.string(),
})
export type Abogado = z.infer<typeof Abogado>

export const Ajustes = z.object({
  abogado: Abogado,
  bloqueoMinutos: z.number().int().min(1).max(60),
  borrarTras10Fallos: z.boolean(),
  clavePublicaDespacho: z.string().nullable(), // SPKI en base64
  huellaClavePublica: z.string().nullable(),
  tamanoLetra: z.number().min(0.85).max(1.5),
  conservacionDias: z.number().int(),
  ultimoRecibo: z.string().nullable(),
})
export type Ajustes = z.infer<typeof Ajustes>

export const Guardia = Base.extend({
  fecha: z.string(), // AAAA-MM-DD
  tipo: z.enum(['detenidos', 'juzgado_guardia', 'vsm', 'menores']),
  asuntos: z.array(uuid),
  asistencias: z.number().int(),
  desplazamientos: z.number().int(),
  activa: z.boolean(),
})
export type Guardia = z.infer<typeof Guardia>

export const Contacto = z.object({
  nombre: z.string(),
  parentesco: z.string(),
  telefono: z.string(),
  autorizaContacto: Tri,
})

/** Un factor de arraigo: estado, valores de sus casillas y si está documentado. */
export const FactorArraigo = z.object({
  estado: Tri.nullable(),
  valores: z.record(z.string(), z.unknown()),
  documentado: z.boolean(),
  aportadoEnVista: z.boolean().optional(),
  quienTrae: z.string().optional(),
  telefonoQuien: z.string().optional(),
})
export type FactorArraigo = z.infer<typeof FactorArraigo>

export const InstantaneaArraigo = z.object({
  id: uuid,
  fecha: iso,
  origen: z.enum(['comisaria', 'juzgado', 'revision']),
  factores: z.record(z.string(), FactorArraigo),
  riesgos: z.record(z.string(), z.unknown()),
  alternativas: z.array(z.string()),
  notas: z.string(),
})
export type InstantaneaArraigo = z.infer<typeof InstantaneaArraigo>

export const Cliente = Base.extend({
  nombre: z.string(),
  apellidos: z.string(),
  alias: z.string(),
  sexo: z.enum(['h', 'm', 'x', '']),
  fechaNacimiento: z.string(), // AAAA-MM-DD o ''
  nacionalidad: z.string(),
  lugarNacimiento: z.string(),
  tipoDocumento: z.enum(['dni', 'nie', 'tie', 'pasaporte', 'otro', 'indocumentado', '']),
  numDocumento: z.string(),
  identidadDudosa: z.boolean(),
  idiomas: z.array(z.string()),
  interprete: Tri.nullable(),
  sabeLeerEscribir: Tri.nullable(),
  telefonos: z.array(z.string()),
  correo: z.string(),
  domicilio: z.string(),
  contactos: z.array(Contacto),
  extranjeria: z.record(z.string(), z.unknown()),
  salud: z.record(z.string(), z.unknown()), // sensible: oculto por defecto en pantalla
  arraigo: z.array(InstantaneaArraigo),
  informadoProteccionDatos: z.boolean(),
})
export type Cliente = z.infer<typeof Cliente>

export const DelitoAsunto = z.object({
  codigo: z.string(), // id del catálogo u "otro:..."
  nombre: z.string(),
  articulo: z.string(),
  leve: z.boolean(),
  principal: z.boolean(),
})
export type DelitoAsunto = z.infer<typeof DelitoAsunto>

export const Procedimiento = z.object({
  organo: z.string(),
  tipo: z.string(),
  numero: z.string(), // "1066/2026-B"
})

export const Asunto = Base.extend({
  clienteId: uuid,
  prueba: z.boolean(), // creado con la app sin instalar: solo datos de prueba
  origen: z.enum(['telefonema', 'designa', 'designa_derivada']),
  numDesigna: z.string(),
  numTelefonema: z.string(),
  fechaAviso: iso,
  rol: z.enum(['investigado', 'victima', 'perjudicado', 'acusacion', 'doble']),
  delitos: z.array(DelitoAsunto),
  intervinientes: z.array(z.object({ nombre: z.string(), relacion: z.string() })),
  procedimientos: z.array(Procedimiento),
  situacion: z.enum(['detenido', 'libertad', 'libertad_medidas', 'prision', 'condena']),
  fase: z.enum(['comisaria', 'juzgado', 'cautelares', 'procedimiento']),
  tipoAsunto: z.enum(['adultos', 'menores', 'vsm']),
  estado: z.enum(['activo', 'cerrado']),
  motivoCierre: z.string(),
  guardiaId: uuid.nullable(),
  crm: z.object({ clienteId: z.string(), expedienteId: z.string(), carpeta: z.string() }),
  ultimaExportacion: iso.nullable(),
  ultimoReciboConfirmado: z.string().nullable(),
})
export type Asunto = z.infer<typeof Asunto>

/** Fase 1: los bloques A–L guardan sus campos por id (ver docs/campos-fase1.md). */
export const AsistenciaPolicial = Base.extend({
  asuntoId: uuid,
  datos: z.record(z.string(), z.unknown()),
})
export type AsistenciaPolicial = z.infer<typeof AsistenciaPolicial>

export const Plazo = Base.extend({
  asuntoId: uuid,
  tipo: z.string(),
  descripcion: z.string(),
  desde: iso,
  vence: iso,
  regimen: z.enum(['horas_naturales', 'dias_habiles', 'dias_naturales']),
  base: z.string(), // precepto
  provisional: z.boolean(),
  manual: z.boolean(),
  estado: z.enum(['pendiente', 'cumplido', 'vencido']),
})
export type Plazo = z.infer<typeof Plazo>

export const EscritoSugerido = Base.extend({
  asuntoId: uuid,
  tipo: z.string(),
  motivo: z.string(),
  plantilla: z.string(),
  plazoId: uuid.nullable(),
  datosClave: z.record(z.string(), z.unknown()),
  estado: z.enum(['pendiente', 'encargado', 'presentado', 'descartado']),
})
export type EscritoSugerido = z.infer<typeof EscritoSugerido>

export const Evento = Base.extend({
  asuntoId: uuid,
  fecha: iso,
  tipo: z.string(),
  texto: z.string(),
})
export type Evento = z.infer<typeof Evento>

/** Registro de bitácora interna: cada cambio, con fecha, entidad y campo. */
export const Cambio = z.object({
  fecha: iso,
  entidad: z.string(),
  entidadId: z.string(),
  campo: z.string(),
})

/** Lo que viaja en asunto.json dentro del paquete exportado. */
export const PaqueteAsunto = z.object({
  schemaVersion: z.number(),
  asunto: Asunto,
  cliente: Cliente,
  asistencias: z.array(AsistenciaPolicial),
  plazos: z.array(Plazo),
  escritosSugeridos: z.array(EscritoSugerido),
  eventos: z.array(Evento),
  abogado: Abogado,
})
export type PaqueteAsunto = z.infer<typeof PaqueteAsunto>
