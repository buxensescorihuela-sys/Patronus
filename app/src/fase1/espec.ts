// Especificación declarativa de la Fase 1 (asistencia en comisaría), bloques A–L.
// Cada campo tiene un id estable: es la clave con la que viaja en asunto.json.
// Prefijos: "cliente." escribe en la ficha del cliente; "asunto." en el asunto;
// el resto, en AsistenciaPolicial.datos.
// Artículos citados: LECrim vigente (BOE).

export type TipoCampo =
  | 'tri' // Sí / No / No consta
  | 'sino' // Sí / No
  | 'seg' // una opción, control segmentado (≤ 6)
  | 'chips' // una opción en chips
  | 'multi' // varias opciones en chips
  | 'fechahora' // con botón "Ahora"
  | 'fecha'
  | 'texto'
  | 'textoLargo' // con dictado del teclado y frases preparadas
  | 'tel'
  | 'numero' // contador +/-
  | 'catalogo' // hoja inferior con buscador
  | 'interruptor'
  | 'aviso' // solo muestra un texto

export interface Campo {
  id: string
  etiqueta: string
  tipo: TipoCampo
  opciones?: string[]
  catalogo?: 'nacionalidades' | 'idiomas' | 'cuerpos' | 'dependencias'
  multiple?: boolean
  frases?: string[]
  critico?: boolean
  si?: (v: (id: string) => unknown) => boolean
  ayuda?: string
  unidad?: string
  etiquetas?: Record<string, string>
}

export interface Bloque {
  id: string
  letra: string
  titulo: string
  sensible?: boolean
  especial?: 'delitos' | 'arraigo' | 'identificacion'
  campos: Campo[]
  resumen: (v: (id: string) => unknown) => string
}

const FRASES_DECLARACION = [
  'Niega los hechos.',
  'Reconoce los hechos.',
  'Se acoge a su derecho a no declarar.',
  'Manifiesta que solo declarará ante el juez.',
  'Manifiesta que no recuerda lo sucedido.',
  'Presenta una versión exculpatoria: ',
]
const txt = (x: unknown) => (x == null || x === '' ? '' : Array.isArray(x) ? x.join(', ') : String(x))
const hora = (x: unknown) => (typeof x === 'string' && x ? new Date(x).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const unir = (...p: string[]) => p.filter(Boolean).join(' · ')

export const BLOQUES: Bloque[] = [
  {
    id: 'aviso', letra: 'A', titulo: 'Aviso y dependencia',
    campos: [
      { id: 'aviso.tipo', etiqueta: 'Tipo', tipo: 'seg', opciones: ['Telefonema de guardia', 'Designa'], critico: true },
      { id: 'aviso.numero', etiqueta: 'Número', tipo: 'texto', critico: true },
      { id: 'aviso.fechaHora', etiqueta: 'Aviso recibido', tipo: 'fechahora', critico: true, ayuda: 'Desde aquí corren las 3 horas para comparecer (art. 520.5 LECrim).' },
      { id: 'aviso.llegada', etiqueta: 'Llegada a la dependencia', tipo: 'fechahora' },
      { id: 'aviso.quien', etiqueta: 'Quién avisa', tipo: 'chips', opciones: ['Centralita del ICAB', 'Comisaría', 'Juzgado'] },
      { id: 'aviso.cuerpo', etiqueta: 'Cuerpo policial', tipo: 'catalogo', catalogo: 'cuerpos', critico: true },
      { id: 'aviso.dependencia', etiqueta: 'Dependencia', tipo: 'catalogo', catalogo: 'dependencias', critico: true },
      { id: 'aviso.atestado', etiqueta: 'N.º de atestado', tipo: 'texto' },
      { id: 'aviso.tip', etiqueta: 'TIP del instructor', tipo: 'texto' },
      { id: 'aviso.fin', etiqueta: 'Fin de la asistencia', tipo: 'fechahora' },
      { id: 'aviso.desplazamiento', etiqueta: 'Desplazamiento propio', tipo: 'sino' },
    ],
    resumen: (v) => unir(txt(v('aviso.tipo')), txt(v('aviso.numero')), txt(v('aviso.dependencia')), hora(v('aviso.fechaHora'))),
  },
  {
    id: 'identificacion', letra: 'B', titulo: 'Identificación y contacto', especial: 'identificacion',
    campos: [
      { id: 'cliente.tipoDocumento', etiqueta: 'Documento', tipo: 'chips', opciones: ['dni', 'nie', 'tie', 'pasaporte', 'otro', 'indocumentado'], etiquetas: { dni: 'DNI', nie: 'NIE', tie: 'TIE', pasaporte: 'Pasaporte', otro: 'Otro', indocumentado: 'Indocumentado' } },
      { id: 'cliente.numDocumento', etiqueta: 'N.º de documento', tipo: 'texto', si: (v) => v('cliente.tipoDocumento') !== 'indocumentado' },
      { id: 'cliente.identidadDudosa', etiqueta: 'Identidad dudosa', tipo: 'interruptor' },
      { id: 'cliente.nombre', etiqueta: 'Nombre', tipo: 'texto', critico: true },
      { id: 'cliente.apellidos', etiqueta: 'Apellidos', tipo: 'texto', critico: true },
      { id: 'cliente.alias', etiqueta: 'Alias', tipo: 'texto' },
      { id: 'cliente.sexo', etiqueta: 'Sexo', tipo: 'seg', opciones: ['h', 'm', 'x'], etiquetas: { h: 'Hombre', m: 'Mujer', x: 'Otro' } },
      { id: 'cliente.fechaNacimiento', etiqueta: 'Fecha de nacimiento', tipo: 'fecha', critico: true },
      { id: 'cliente.nacionalidad', etiqueta: 'Nacionalidad', tipo: 'catalogo', catalogo: 'nacionalidades', critico: true },
      { id: 'cliente.lugarNacimiento', etiqueta: 'Lugar de nacimiento', tipo: 'texto' },
      { id: 'cliente.telefono', etiqueta: 'Teléfono', tipo: 'tel' },
      { id: 'cliente.domicilio', etiqueta: 'Domicilio', tipo: 'texto' },
      { id: 'cliente.idiomas', etiqueta: 'Idiomas', tipo: 'catalogo', catalogo: 'idiomas', multiple: true },
      { id: 'cliente.interprete', etiqueta: 'Intérprete', tipo: 'tri' },
      { id: 'asist.interpreteModo', etiqueta: 'Intérprete', tipo: 'seg', opciones: ['Presencial', 'Telefónico'], si: (v) => v('cliente.interprete') === 'si' },
      { id: 'cliente.sabeLeerEscribir', etiqueta: 'Sabe leer y escribir', tipo: 'tri' },
    ],
    resumen: (v) => unir(txt(v('cliente.nombre')) + ' ' + txt(v('cliente.apellidos')), txt(v('cliente.numDocumento')), txt(v('cliente.nacionalidad'))),
  },
  {
    id: 'detencion', letra: 'C', titulo: 'Detención',
    campos: [
      { id: 'detencion.fechaHora', etiqueta: 'Fecha y hora de la detención', tipo: 'fechahora', critico: true, ayuda: '72 horas como máximo hasta la libertad o la puesta a disposición judicial (art. 520.1 LECrim).' },
      { id: 'detencion.lugar', etiqueta: 'Lugar', tipo: 'texto' },
      { id: 'detencion.motivo', etiqueta: 'Motivo', tipo: 'chips', opciones: ['Flagrancia', 'Denuncia previa', 'Requisitoria u orden de busca', 'Orden europea de detención', 'Otra'] },
      { id: 'detencion.ilegal', etiqueta: 'Detención posiblemente ilegal', tipo: 'interruptor' },
      { id: 'detencion.ilegalMotivos', etiqueta: 'Motivos', tipo: 'multi', opciones: ['Sin indicios de delito', 'Plazo excedido', 'Sin información de derechos', 'Sin acceso al atestado', 'Trato indebido', 'Otro'], si: (v) => v('detencion.ilegal') === true },
    ],
    resumen: (v) => unir(hora(v('detencion.fechaHora')), txt(v('detencion.motivo')), v('detencion.ilegal') ? 'posible detención ilegal' : ''),
  },
  {
    id: 'delitos', letra: 'D', titulo: 'Delitos', especial: 'delitos',
    campos: [
      { id: 'delitos.vsm', etiqueta: 'Violencia sobre la mujer', tipo: 'interruptor' },
      { id: 'delitos.domestica', etiqueta: 'Violencia doméstica', tipo: 'interruptor' },
      { id: 'delitos.menorVictima', etiqueta: 'Menor víctima', tipo: 'interruptor' },
      { id: 'delitos.flagrante', etiqueta: 'Flagrante', tipo: 'interruptor' },
      { id: 'delitos.coautores', etiqueta: 'Coautores', tipo: 'interruptor' },
      { id: 'delitos.cuantia', etiqueta: 'Cuantía de lo sustraído o defraudado', tipo: 'numero', unidad: '€' },
      { id: 'delitos.sustancia', etiqueta: 'Sustancia', tipo: 'multi', opciones: ['Cocaína', 'Hachís', 'Marihuana', 'Heroína', 'MDMA', 'Speed', 'Otra'] },
      { id: 'delitos.cantidad', etiqueta: 'Cantidad (g)', tipo: 'numero', unidad: 'g' },
      { id: 'delitos.alcoholemia', etiqueta: 'Tasa de alcoholemia (mg/l aire)', tipo: 'texto' },
      { id: 'delitos.arma', etiqueta: 'Arma o instrumento', tipo: 'chips', opciones: ['Ninguna', 'Arma blanca', 'Arma de fuego', 'Objeto contundente', 'Otro'] },
    ],
    resumen: () => '',
  },
  {
    id: 'derechos', letra: 'E', titulo: 'Derechos del art. 520.2',
    campos: [
      { id: 'der.informacionEscrita', etiqueta: 'Información por escrito y en lengua que comprenda', tipo: 'tri' },
      { id: 'der.silencio', etiqueta: 'Guardar silencio', tipo: 'tri' },
      { id: 'der.noAutoinculparse', etiqueta: 'No declarar contra sí mismo', tipo: 'tri' },
      { id: 'der.abogado', etiqueta: 'Designar abogado', tipo: 'tri' },
      { id: 'der.accesoElementos', etiqueta: 'Acceso a los elementos esenciales (letra d)', tipo: 'tri' },
      { id: 'der.accesoEstado', etiqueta: 'Acceso a los elementos esenciales', tipo: 'seg', opciones: ['Solicitado', 'Facilitado', 'Denegado', 'Parcial'], ayuda: '"Denegado" o "Parcial" crean una incidencia y un escrito sugerido.' },
      { id: 'der.avisoFamiliar', etiqueta: 'Aviso a un familiar', tipo: 'tri' },
      { id: 'der.llamada', etiqueta: 'Llamada a un tercero', tipo: 'tri' },
      { id: 'der.consular', etiqueta: 'Comunicación consular', tipo: 'tri', si: (v) => !!v('cliente.nacionalidad') && v('cliente.nacionalidad') !== 'España' },
      { id: 'der.interprete', etiqueta: 'Intérprete gratuito', tipo: 'tri' },
      { id: 'der.forense', etiqueta: 'Reconocimiento por el médico forense', tipo: 'tri' },
      { id: 'der.justiciaGratuita', etiqueta: 'Asistencia jurídica gratuita', tipo: 'tri' },
      { id: 'der.entrevistaReservada', etiqueta: 'Entrevista reservada previa (art. 520.6.d)', tipo: 'sino', critico: true },
      { id: 'der.entrevistaMinutos', etiqueta: 'Duración de la entrevista', tipo: 'numero', unidad: 'min', si: (v) => v('der.entrevistaReservada') === 'si' },
      { id: 'der.renunciaTrafico', etiqueta: 'Renuncia a la asistencia letrada (delitos contra la seguridad del tráfico, art. 520.8)', tipo: 'interruptor' },
    ],
    resumen: (v) => unir(v('der.accesoEstado') ? 'Acceso: ' + txt(v('der.accesoEstado')) : '', v('der.entrevistaReservada') ? 'Entrevista: ' + txt(v('der.entrevistaReservada')) : ''),
  },
  {
    id: 'diligencias', letra: 'F', titulo: 'Diligencias policiales',
    campos: [
      { id: 'dil.rueda', etiqueta: 'Reconocimiento en rueda', tipo: 'seg', opciones: ['No', 'Sí', 'Sí, con letrado'] },
      { id: 'dil.reconstruccion', etiqueta: 'Reconstrucción de hechos', tipo: 'seg', opciones: ['No', 'Sí', 'Sí, con letrado'] },
      { id: 'dil.adn', etiqueta: 'Muestra de ADN por frotis bucal', tipo: 'seg', opciones: ['No', 'Consiente', 'Se opone'], ayuda: 'Si se opone, puede imponerla el juez (art. 520.6.c).' },
      { id: 'dil.alcoholemia', etiqueta: 'Alcoholemia', tipo: 'seg', opciones: ['No', 'Sí', 'Sí, con letrado'] },
      { id: 'dil.drogas', etiqueta: 'Test de drogas', tipo: 'seg', opciones: ['No', 'Sí', 'Sí, con letrado'] },
      { id: 'dil.registro', etiqueta: 'Entrada y registro', tipo: 'seg', opciones: ['No', 'Sí', 'Sí, con letrado'] },
      { id: 'dil.resena', etiqueta: 'Reseña', tipo: 'sino' },
      { id: 'dil.cacheo', etiqueta: 'Cacheo', tipo: 'sino' },
    ],
    resumen: (v) => ['dil.rueda', 'dil.reconstruccion', 'dil.adn', 'dil.registro'].filter((k) => v(k) && v(k) !== 'No').length + ' diligencias marcadas',
  },
  {
    id: 'declaracion', letra: 'G', titulo: 'Declaración policial',
    campos: [
      { id: 'decl.modo', etiqueta: 'Declaración', tipo: 'chips', opciones: ['Declara', 'No declara', 'Solo ante el juez', 'Solo a preguntas de su letrado', 'Declara parcialmente'], critico: true },
      { id: 'decl.motivoNo', etiqueta: 'Motivo', tipo: 'multi', opciones: ['Estrategia', 'Sin acceso al atestado', 'Versión por preparar', 'Estado del detenido'], si: (v) => ['No declara', 'Solo ante el juez'].includes(v('decl.modo') as string) },
      { id: 'decl.resumen', etiqueta: 'Resumen de la declaración', tipo: 'textoLargo', frases: FRASES_DECLARACION, si: (v) => ['Declara', 'Solo a preguntas de su letrado', 'Declara parcialmente'].includes(v('decl.modo') as string) },
      { id: 'decl.puntos', etiqueta: 'Puntos clave', tipo: 'multi', opciones: ['Reconoce', 'Niega', 'Versión exculpatoria', 'Legítima defensa', 'Consumo', 'Desconocimiento', 'Implica a terceros'], si: (v) => ['Declara', 'Solo a preguntas de su letrado', 'Declara parcialmente'].includes(v('decl.modo') as string) },
      { id: 'decl.minutos', etiqueta: 'Duración', tipo: 'numero', unidad: 'min', si: (v) => ['Declara', 'Solo a preguntas de su letrado', 'Declara parcialmente'].includes(v('decl.modo') as string) },
      { id: 'decl.incidencias', etiqueta: 'Incidencias', tipo: 'multi', opciones: ['Presiones', 'Preguntas capciosas', 'Intérprete deficiente', 'Acta incompleta'] },
      { id: 'decl.constaActa', etiqueta: 'Hecho constar en el acta', tipo: 'sino', si: (v) => Array.isArray(v('decl.incidencias')) && (v('decl.incidencias') as unknown[]).length > 0 },
    ],
    resumen: (v) => unir(txt(v('decl.modo')), txt(v('decl.puntos'))),
  },
  {
    id: 'salud', letra: 'H', titulo: 'Situación médica', sensible: true,
    campos: [
      { id: 'cliente.salud.estado', etiqueta: 'Estado general', tipo: 'multi', opciones: ['Sin incidencias', 'Lesiones', 'Enfermedad crónica', 'Medicación necesaria', 'Consumo o adicción', 'Salud mental', 'Discapacidad', 'Embarazo'] },
      { id: 'cliente.salud.sustancias', etiqueta: 'Sustancias', tipo: 'multi', opciones: ['Alcohol', 'Cocaína', 'Cannabis', 'Heroína', 'Benzodiacepinas', 'Otras'], si: (v) => ((v('cliente.salud.estado') as string[]) ?? []).includes('Consumo o adicción') },
      { id: 'cliente.salud.lesiones', etiqueta: 'Lesiones (zona y descripción)', tipo: 'textoLargo', si: (v) => ((v('cliente.salud.estado') as string[]) ?? []).includes('Lesiones'), ayuda: 'La silueta táctil y las fotos llegan con el escáner (Entrega 3).' },
      { id: 'asist.atencionMedica', etiqueta: 'Atención médica recibida', tipo: 'texto' },
      { id: 'asist.solicitaForense', etiqueta: 'Solicitar reconocimiento forense (art. 520.6.a)', tipo: 'interruptor' },
      { id: 'cliente.salud.tratamiento', etiqueta: 'Tratamiento en curso y centro', tipo: 'texto', ayuda: 'Dato de arraigo y posible atenuante: pasa a la ficha de arraigo.' },
    ],
    resumen: (v) => txt(v('cliente.salud.estado')) ? 'Datos registrados (ocultos)' : '',
  },
  {
    id: 'antecedentes', letra: 'I', titulo: 'Antecedentes y situación procesal declarada',
    campos: [
      { id: 'ant.antecedentes', etiqueta: 'Antecedentes penales', tipo: 'seg', opciones: ['Sí', 'No', 'No sabe'] },
      { id: 'ant.causasPendientes', etiqueta: 'Causas pendientes', tipo: 'tri' },
      { id: 'ant.suspension', etiqueta: 'Suspensión de condena vigente', tipo: 'tri' },
      { id: 'ant.requisitorias', etiqueta: 'Requisitorias', tipo: 'tri' },
      { id: 'ant.alejamiento', etiqueta: 'Orden de alejamiento vigente', tipo: 'tri' },
    ],
    resumen: (v) => unir(v('ant.antecedentes') ? 'Antecedentes: ' + txt(v('ant.antecedentes')) : ''),
  },
  {
    id: 'arraigo', letra: 'J', titulo: 'Arraigo', especial: 'arraigo', campos: [],
    resumen: () => '',
  },
  {
    id: 'extranjeria', letra: 'K', titulo: 'Extranjería',
    campos: [
      { id: 'cliente.extranjeria.situacion', etiqueta: 'Situación administrativa', tipo: 'chips', opciones: ['UE', 'Residencia temporal', 'Larga duración', 'Tarjeta de familiar UE', 'Solicitud en trámite', 'Arraigo en trámite', 'Protección internacional solicitada', 'Protección internacional concedida', 'Estancia', 'Irregular'] },
      { id: 'cliente.extranjeria.caducidad', etiqueta: 'Caducidad de la tarjeta', tipo: 'fecha' },
      { id: 'cliente.extranjeria.expulsion', etiqueta: 'Expediente de expulsión abierto', tipo: 'tri' },
      { id: 'cliente.extranjeria.cie', etiqueta: 'Internamiento previo en CIE', tipo: 'tri' },
      { id: 'asist.avisoConsular', etiqueta: 'Aviso consular', tipo: 'seg', opciones: ['Solicitado', 'Hecho', 'Rechazado por el cliente'] },
      { id: 'asist.alertaExtranjeria', etiqueta: 'Revisar el impacto penal en su situación de extranjería. En el paquete se activa la skill de extranjería de Claude.', tipo: 'aviso' },
    ],
    resumen: (v) => txt(v('cliente.extranjeria.situacion')),
  },
  {
    id: 'resultado', letra: 'L', titulo: 'Resultado de la asistencia',
    campos: [
      { id: 'res.tipo', etiqueta: 'Resultado', tipo: 'chips', opciones: ['Libertad con citación', 'Libertad sin cargos', 'Pase a disposición judicial', 'Citación para juicio rápido', 'Puesta a disposición de Fiscalía de Menores', 'Traslado a otra dependencia'], critico: true },
      { id: 'res.organo', etiqueta: 'Órgano', tipo: 'texto', si: (v) => ['Libertad con citación', 'Citación para juicio rápido', 'Pase a disposición judicial'].includes(v('res.tipo') as string) },
      { id: 'res.fechaHora', etiqueta: 'Fecha y hora', tipo: 'fechahora', si: (v) => ['Libertad con citación', 'Citación para juicio rápido', 'Pase a disposición judicial'].includes(v('res.tipo') as string) },
      { id: 'res.valoracion', etiqueta: 'Valoración rápida', tipo: 'multi', opciones: ['Versión sólida', 'Prueba débil', 'Prueba fuerte', 'Posible conformidad', 'Riesgo de prisión'] },
      { id: 'res.notaClaude', etiqueta: 'Nota para Claude', tipo: 'textoLargo' },
    ],
    resumen: (v) => unir(txt(v('res.tipo')), hora(v('res.fechaHora'))),
  },
]

export const CAMPOS = BLOQUES.flatMap((b) => b.campos.map((c) => ({ ...c, bloque: b.id })))
