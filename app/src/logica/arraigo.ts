// Ficha de arraigo: factores del art. 503.1.3.º a) LECrim para valorar el riesgo
// de fuga, el documento que acredita cada uno y quién puede traerlo.
import type { FactorArraigo, InstantaneaArraigo, Tri } from '../model/schema'

export interface CampoFactor {
  id: string
  etiqueta: string
  tipo: 'multi' | 'chips' | 'numero' | 'texto' | 'tri'
  opciones?: string[]
  unidad?: string
}
export interface DefFactor {
  id: string
  nombre: string
  campos: CampoFactor[]
  documento: string // qué lo acredita
  quien: string // quién puede traerlo (sugerencia)
}

export const FACTORES: DefFactor[] = [
  { id: 'domicilio', nombre: 'Domicilio', documento: 'Contrato de alquiler o escritura, recibos', quien: 'Familiar',
    campos: [
      { id: 'tipo', etiqueta: 'Tipo', tipo: 'chips', opciones: ['Propiedad', 'Alquiler', 'Habitación alquilada', 'Cedido por familia', 'Centro de acogida', 'Ocupado', 'Sin domicilio'] },
      { id: 'anos', etiqueta: 'Años en él', tipo: 'numero', unidad: 'años' },
    ] },
  { id: 'padron', nombre: 'Empadronamiento', documento: 'Volante o certificado de empadronamiento', quien: 'Familiar o el propio cliente',
    campos: [{ id: 'desde', etiqueta: 'Empadronado desde (año)', tipo: 'numero' }] },
  { id: 'tiempoEspana', nombre: 'Tiempo en España', documento: 'Padrón histórico, tarjeta, pasaporte con sellos', quien: 'Familiar',
    campos: [{ id: 'anos', etiqueta: 'Años en España', tipo: 'numero', unidad: 'años' }] },
  { id: 'familia', nombre: 'Familia en España', documento: 'Libro de familia, certificados de nacimiento, certificado de escolarización', quien: 'Pareja o familiar',
    campos: [{ id: 'miembros', etiqueta: 'Miembros', tipo: 'multi', opciones: ['Pareja', 'Hijos menores', 'Hijos escolarizados', 'Hijos a su cargo', 'Padres', 'Otros dependientes'] }] },
  { id: 'trabajo', nombre: 'Trabajo', documento: 'Contrato, nóminas, vida laboral, carta del empleador', quien: 'Familiar o empleador',
    campos: [{ id: 'tipo', etiqueta: 'Situación', tipo: 'chips', opciones: ['Indefinido', 'Temporal', 'Autónomo', 'Oferta de trabajo', 'Sin contrato', 'Desempleado', 'Prestación'] }] },
  { id: 'ingresos', nombre: 'Ingresos', documento: 'Nóminas, extractos, resolución de prestación', quien: 'Familiar',
    campos: [
      { id: 'tramo', etiqueta: 'Ingresos mensuales', tipo: 'chips', opciones: ['Sin ingresos', 'Menos de 600 €', '600–1.200 €', '1.200–2.000 €', 'Más de 2.000 €'] },
      { id: 'fianza', etiqueta: 'Fianza que podría pagar', tipo: 'numero', unidad: '€' },
    ] },
  { id: 'situacionAdmin', nombre: 'Situación administrativa', documento: 'Tarjeta o resguardo de solicitud', quien: 'Familiar',
    campos: [{ id: 'situacion', etiqueta: 'Situación', tipo: 'chips', opciones: ['Español', 'UE', 'Residencia temporal', 'Larga duración', 'Tarjeta de familiar UE', 'Solicitud en trámite', 'Arraigo en trámite', 'Protección internacional', 'Estancia', 'Irregular'] }] },
  { id: 'vinculos', nombre: 'Vínculos sociales', documento: 'Matrícula, certificados de la entidad', quien: 'Entidad o familiar',
    campos: [{ id: 'tipos', etiqueta: 'Vínculos', tipo: 'multi', opciones: ['Estudios', 'Voluntariado', 'Asociación', 'Comunidad religiosa'] }] },
  { id: 'tratamiento', nombre: 'Tratamiento', documento: 'Informe del centro, cita, carta de admisión', quien: 'Familiar o centro',
    campos: [{ id: 'tipos', etiqueta: 'Tratamiento', tipo: 'multi', opciones: ['Adicciones en curso', 'Salud mental en curso', 'Plaza disponible en un centro'] }, { id: 'centro', etiqueta: 'Centro', tipo: 'texto' }] },
  { id: 'domicilioAlternativo', nombre: 'Domicilio alternativo', documento: 'Escrito de acogida firmado y DNI de quien acoge', quien: 'Esa persona',
    campos: [{ id: 'nombre', etiqueta: 'Quién le acoge', tipo: 'texto' }, { id: 'parentesco', etiqueta: 'Parentesco', tipo: 'chips', opciones: ['Pareja', 'Madre', 'Padre', 'Hermano/a', 'Hijo/a', 'Tío/a', 'Primo/a', 'Amistad', 'Otro'] }, { id: 'direccion', etiqueta: 'Dirección', tipo: 'texto' }] },
]

export interface DefRiesgo { id: string; nombre: string; tipo: 'tri' | 'numero'; nota?: string }
export const RIESGOS: DefRiesgo[] = [
  { id: 'requisitorias2a', nombre: 'Requisitorias en los dos últimos años', tipo: 'numero', nota: 'Con dos o más procede la prisión por riesgo de fuga aunque la pena sea menor (art. 503.1.3.º a).' },
  { id: 'antecedentesDolosos', nombre: 'Antecedentes no cancelados por delito doloso', tipo: 'tri', nota: 'Permiten la prisión con penas inferiores a dos años (art. 503.1.1.º).' },
  { id: 'incomparecencias', nombre: 'Incomparecencias previas', tipo: 'tri' },
  { id: 'causasPendientes', nombre: 'Causas pendientes', tipo: 'tri' },
  { id: 'quebrantamientos', nombre: 'Quebrantamientos', tipo: 'tri' },
  { id: 'vinculosFuera', nombre: 'Vínculos y viajes fuera de España', tipo: 'tri' },
  { id: 'pasaporte', nombre: 'Pasaporte en vigor', tipo: 'tri' },
  { id: 'victima1732', nombre: 'Víctima del art. 173.2 CP', tipo: 'tri', nota: 'La prisión para protegerla no exige el límite de pena (art. 503.1.3.º c).' },
  { id: 'accesoPruebas', nombre: 'Acceso a fuentes de prueba o testigos', tipo: 'tri', nota: 'Art. 503.1.3.º b).' },
  { id: 'reiteracion', nombre: 'Riesgo de reiteración delictiva', tipo: 'tri', nota: 'Art. 503.2.' },
]

export const ALTERNATIVAS = [
  'Comparecencias periódicas',
  'Retirada de pasaporte',
  'Prohibición de salir del territorio',
  'Domicilio fijo comunicado',
  'Alejamiento y prohibición de comunicación',
  'Fianza asumible',
  'Tratamiento',
]

export type Color = 'verde' | 'ambar' | 'rojo' | 'gris'

/** Verde: acreditado con documento. Ámbar: declarado sin documento. Rojo: inexistente. Gris: no consta. */
export function semaforo(f: FactorArraigo | undefined): Color {
  if (!f || f.estado === null || f.estado === 'nc') return 'gris'
  if (f.estado === 'no') return 'rojo'
  return f.documentado ? 'verde' : 'ambar'
}

export function nuevaInstantanea(origen: InstantaneaArraigo['origen'], base?: InstantaneaArraigo): InstantaneaArraigo {
  const copia = base ? (JSON.parse(JSON.stringify(base)) as InstantaneaArraigo) : null
  return {
    id: crypto.randomUUID(),
    fecha: new Date().toISOString(),
    origen,
    factores: copia?.factores ?? {},
    riesgos: copia?.riesgos ?? {},
    alternativas: copia?.alternativas ?? [],
    notas: copia?.notas ?? '',
  }
}

const valorTexto = (def: DefFactor, f: FactorArraigo): string =>
  def.campos
    .map((c) => {
      const v = f.valores[c.id]
      if (v == null || v === '' || (Array.isArray(v) && !v.length)) return ''
      const t = Array.isArray(v) ? v.join(', ') : String(v)
      return c.unidad ? `${t} ${c.unidad}` : t
    })
    .filter(Boolean)
    .join(', ')

/** Documentos que faltan: factores afirmados o sin constar que no están documentados. */
export function documentosPendientes(inst: InstantaneaArraigo) {
  return FACTORES.filter((d) => {
    const f = inst.factores[d.id]
    return f && (f.estado === 'si') && !f.documentado
  })
}

export interface DatosEncargo {
  abogado: string
  cliente: string
  lugar: string
  cuando: string
  idioma: 'es' | 'ca'
}

/** Mensaje para el familiar con los documentos que debe llevar. Comillas rectas. */
export function mensajeEncargo(inst: InstantaneaArraigo, d: DatosEncargo): string {
  const docs = documentosPendientes(inst)
  const lista = docs.map((x) => `- ${x.documento}`).join('\n')
  if (d.idioma === 'ca') {
    return [
      `Bon dia. Sóc ${d.abogado}, advocat de ${d.cliente}.`,
      `Per a la compareixença davant del jutjat necessito que porteu aquests documents (originals o còpia):`,
      lista || '- (cap document pendent)',
      `Lloc: ${d.lugar || 'Ciutat de la Justícia'}.`,
      d.cuando ? `Quan: ${d.cuando}.` : '',
      `Gràcies.`,
    ].filter(Boolean).join('\n')
  }
  return [
    `Buenos días. Soy ${d.abogado}, abogado de ${d.cliente}.`,
    `Para la comparecencia ante el juzgado necesito que traigan estos documentos (originales o copia):`,
    lista || '- (ningún documento pendiente)',
    `Lugar: ${d.lugar || 'Ciutat de la Justícia'}.`,
    d.cuando ? `Cuándo: ${d.cuando}.` : '',
    `Gracias.`,
  ].filter(Boolean).join('\n')
}

/** Tarjeta de lectura rápida para la comparecencia: frases cortas, no un escrito. */
export function argumentario(inst: InstantaneaArraigo): { favor: string[]; riesgos: string[]; alternativas: string[] } {
  const favor: string[] = []
  for (const def of FACTORES) {
    const f = inst.factores[def.id]
    const c = semaforo(f)
    if (c === 'verde' || c === 'ambar') {
      const det = valorTexto(def, f!)
      favor.push(`${def.nombre}${det ? ': ' + det : ''}${c === 'verde' ? ' (acreditado)' : ' (declarado, sin documento)'}`)
    }
  }
  const riesgos: string[] = []
  for (const r of RIESGOS) {
    const v = inst.riesgos[r.id]
    if (r.tipo === 'numero' ? Number(v) > 0 : v === 'si') riesgos.push(r.tipo === 'numero' ? `${r.nombre}: ${v}` : r.nombre)
  }
  const sinRiesgo = RIESGOS.filter((r) => (r.tipo === 'tri' && inst.riesgos[r.id] === 'no') || (r.tipo === 'numero' && inst.riesgos[r.id] === 0)).map((r) => `Sin ${r.nombre.toLowerCase()}`)
  return { favor: [...favor, ...sinRiesgo], riesgos, alternativas: inst.alternativas }
}

export const estadoTri = (t: Tri | null | undefined) => (t === 'si' ? 'Sí' : t === 'no' ? 'No' : t === 'nc' ? 'No consta' : '')
