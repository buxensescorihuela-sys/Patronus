# Campos de la Fase 1 (asistencia en comisaría)

Generado desde `app/src/fase1/espec.ts`. Prefijo `cliente.`: ficha del cliente; resto: `AsistenciaPolicial.datos`.

## A. Aviso y dependencia

- `aviso.tipo` · Tipo · seg · "Telefonema de guardia", "Designa" · **crítico**
- `aviso.numero` · Número · texto · **crítico**
- `aviso.fechaHora` · Aviso recibido · fechahora · **crítico**
- `aviso.llegada` · Llegada a la dependencia · fechahora
- `aviso.quien` · Quién avisa · chips · "Centralita del ICAB", "Comisaría", "Juzgado"
- `aviso.cuerpo` · Cuerpo policial · catalogo · **crítico**
- `aviso.dependencia` · Dependencia · catalogo · **crítico**
- `aviso.atestado` · N.º de atestado · texto
- `aviso.tip` · TIP del instructor · texto
- `aviso.fin` · Fin de la asistencia · fechahora
- `aviso.desplazamiento` · Desplazamiento propio · sino

## B. Identificación y contacto

- `cliente.tipoDocumento` · Documento · chips · "dni", "nie", "tie", "pasaporte", "otro", "indocumentado"
- `cliente.numDocumento` · N.º de documento · texto
- `cliente.identidadDudosa` · Identidad dudosa · interruptor
- `cliente.nombre` · Nombre · texto · **crítico**
- `cliente.apellidos` · Apellidos · texto · **crítico**
- `cliente.alias` · Alias · texto
- `cliente.sexo` · Sexo · seg · "h", "m", "x"
- `cliente.fechaNacimiento` · Fecha de nacimiento · fecha · **crítico**
- `cliente.nacionalidad` · Nacionalidad · catalogo · **crítico**
- `cliente.lugarNacimiento` · Lugar de nacimiento · texto
- `cliente.telefono` · Teléfono · tel
- `cliente.domicilio` · Domicilio · texto
- `cliente.idiomas` · Idiomas · catalogo
- `cliente.interprete` · Intérprete · tri
- `asist.interpreteModo` · Intérprete · seg · "Presencial", "Telefónico"
- `cliente.sabeLeerEscribir` · Sabe leer y escribir · tri

## C. Detención

- `detencion.fechaHora` · Fecha y hora de la detención · fechahora · **crítico**
- `detencion.lugar` · Lugar · texto
- `detencion.motivo` · Motivo · chips · "Flagrancia", "Denuncia previa", "Requisitoria u orden de busca", "Orden europea de detención", "Otra"
- `detencion.ilegal` · Detención posiblemente ilegal · interruptor
- `detencion.ilegalMotivos` · Motivos · multi · "Sin indicios de delito", "Plazo excedido", "Sin información de derechos", "Sin acceso al atestado", "Trato indebido", "Otro"

## D. Delitos

- `asunto.delitos[]`: delitos del catálogo, uno marcado como principal.
- `delitos.vsm` · Violencia sobre la mujer · interruptor
- `delitos.domestica` · Violencia doméstica · interruptor
- `delitos.menorVictima` · Menor víctima · interruptor
- `delitos.flagrante` · Flagrante · interruptor
- `delitos.coautores` · Coautores · interruptor
- `delitos.cuantia` · Cuantía de lo sustraído o defraudado · numero
- `delitos.sustancia` · Sustancia · multi · "Cocaína", "Hachís", "Marihuana", "Heroína", "MDMA", "Speed", "Otra"
- `delitos.cantidad` · Cantidad (g) · numero
- `delitos.alcoholemia` · Tasa de alcoholemia (mg/l aire) · texto
- `delitos.arma` · Arma o instrumento · chips · "Ninguna", "Arma blanca", "Arma de fuego", "Objeto contundente", "Otro"

## E. Derechos del art. 520.2

- `der.informacionEscrita` · Información por escrito y en lengua que comprenda · tri
- `der.silencio` · Guardar silencio · tri
- `der.noAutoinculparse` · No declarar contra sí mismo · tri
- `der.abogado` · Designar abogado · tri
- `der.accesoElementos` · Acceso a los elementos esenciales (letra d) · tri
- `der.accesoEstado` · Acceso a los elementos esenciales · seg · "Solicitado", "Facilitado", "Denegado", "Parcial"
- `der.avisoFamiliar` · Aviso a un familiar · tri
- `der.llamada` · Llamada a un tercero · tri
- `der.consular` · Comunicación consular · tri
- `der.interprete` · Intérprete gratuito · tri
- `der.forense` · Reconocimiento por el médico forense · tri
- `der.justiciaGratuita` · Asistencia jurídica gratuita · tri
- `der.entrevistaReservada` · Entrevista reservada previa (art. 520.6.d) · sino · **crítico**
- `der.entrevistaMinutos` · Duración de la entrevista · numero
- `der.renunciaTrafico` · Renuncia a la asistencia letrada (delitos contra la seguridad del tráfico, art. 520.8) · interruptor

## F. Diligencias policiales

- `dil.rueda` · Reconocimiento en rueda · seg · "No", "Sí", "Sí, con letrado"
- `dil.reconstruccion` · Reconstrucción de hechos · seg · "No", "Sí", "Sí, con letrado"
- `dil.adn` · Muestra de ADN por frotis bucal · seg · "No", "Consiente", "Se opone"
- `dil.alcoholemia` · Alcoholemia · seg · "No", "Sí", "Sí, con letrado"
- `dil.drogas` · Test de drogas · seg · "No", "Sí", "Sí, con letrado"
- `dil.registro` · Entrada y registro · seg · "No", "Sí", "Sí, con letrado"
- `dil.resena` · Reseña · sino
- `dil.cacheo` · Cacheo · sino

## G. Declaración policial

- `decl.modo` · Declaración · chips · "Declara", "No declara", "Solo ante el juez", "Solo a preguntas de su letrado", "Declara parcialmente" · **crítico**
- `decl.motivoNo` · Motivo · multi · "Estrategia", "Sin acceso al atestado", "Versión por preparar", "Estado del detenido"
- `decl.resumen` · Resumen de la declaración · textoLargo
- `decl.puntos` · Puntos clave · multi · "Reconoce", "Niega", "Versión exculpatoria", "Legítima defensa", "Consumo", "Desconocimiento", "Implica a terceros"
- `decl.minutos` · Duración · numero
- `decl.incidencias` · Incidencias · multi · "Presiones", "Preguntas capciosas", "Intérprete deficiente", "Acta incompleta"
- `decl.constaActa` · Hecho constar en el acta · sino

## H. Situación médica (sensible)

- `cliente.salud.estado` · Estado general · multi · "Sin incidencias", "Lesiones", "Enfermedad crónica", "Medicación necesaria", "Consumo o adicción", "Salud mental", "Discapacidad", "Embarazo"
- `cliente.salud.sustancias` · Sustancias · multi · "Alcohol", "Cocaína", "Cannabis", "Heroína", "Benzodiacepinas", "Otras"
- `cliente.salud.lesiones` · Lesiones (zona y descripción) · textoLargo
- `asist.atencionMedica` · Atención médica recibida · texto
- `asist.solicitaForense` · Solicitar reconocimiento forense (art. 520.6.a) · interruptor
- `cliente.salud.tratamiento` · Tratamiento en curso y centro · texto

## I. Antecedentes y situación procesal declarada

- `ant.antecedentes` · Antecedentes penales · seg · "Sí", "No", "No sabe"
- `ant.causasPendientes` · Causas pendientes · tri
- `ant.suspension` · Suspensión de condena vigente · tri
- `ant.requisitorias` · Requisitorias · tri
- `ant.alejamiento` · Orden de alejamiento vigente · tri

## J. Arraigo

- `cliente.arraigo[]`: instantáneas de arraigo (ver esquema).

## K. Extranjería

- `cliente.extranjeria.situacion` · Situación administrativa · chips · "UE", "Residencia temporal", "Larga duración", "Tarjeta de familiar UE", "Solicitud en trámite", "Arraigo en trámite", "Protección internacional solicitada", "Protección internacional concedida", "Estancia", "Irregular"
- `cliente.extranjeria.caducidad` · Caducidad de la tarjeta · fecha
- `cliente.extranjeria.expulsion` · Expediente de expulsión abierto · tri
- `cliente.extranjeria.cie` · Internamiento previo en CIE · tri
- `asist.avisoConsular` · Aviso consular · seg · "Solicitado", "Hecho", "Rechazado por el cliente"
- `asist.alertaExtranjeria` · Revisar el impacto penal en su situación de extranjería. En el paquete se activa la skill de extranjería de Claude. · aviso

## L. Resultado de la asistencia

- `res.tipo` · Resultado · chips · "Libertad con citación", "Libertad sin cargos", "Pase a disposición judicial", "Citación para juicio rápido", "Puesta a disposición de Fiscalía de Menores", "Traslado a otra dependencia" · **crítico**
- `res.organo` · Órgano · texto
- `res.fechaHora` · Fecha y hora · fechahora
- `res.valoracion` · Valoración rápida · multi · "Versión sólida", "Prueba débil", "Prueba fuerte", "Posible conformidad", "Riesgo de prisión"
- `res.notaClaude` · Nota para Claude · textoLargo
