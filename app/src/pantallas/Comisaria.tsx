// Fase 1 — Asistencia en comisaría: bloques A–L generados desde la especificación.
import { useState } from 'react'
import { useApp, apuntarDeshacer, opcionesCatalogo, contarUso, anadirDependencia, DELITOS } from '../ctx'
import { BLOQUES, type Bloque, type Campo as DefCampo } from '../fase1/espec'
import type { Asunto, Cliente, DelitoAsunto } from '../model/schema'
import { Chips, Seg, TriEstado, SiNo, FechaHora, Contador, Interruptor, TextoLargo, HojaCatalogo, Campo } from '../ui/controles'
import { contador3h, contador72h, esMenor, edad } from '../logica/tiempos'
import { useAhora } from './Inicio'

const vacio = (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0)

/** Lee y escribe valores por id de campo, en el cliente o en la asistencia. */
export function useValores(asuntoId: string) {
  const { repo } = useApp()
  const asunto = repo.asunto(asuntoId)!
  const cliente = repo.cliente(asunto.clienteId)!
  const asist = repo.asistencia(asuntoId)!

  const leer = (id: string): unknown => {
    if (id === 'cliente.telefono') return cliente.telefonos[0] ?? ''
    if (id.startsWith('cliente.')) return id.split('.').slice(1).reduce((o: any, k) => o?.[k], cliente)
    return asist?.datos[id]
  }
  const escribir = async (id: string, v: unknown) => {
    // Siempre sobre la versión más reciente (no la del último render).
    const cliente = repo.cliente(asunto.clienteId)!
    const asist = repo.asistencia(asuntoId)!
    if (id.startsWith('cliente.')) {
      apuntarDeshacer('cliente', cliente)
      const c: any = JSON.parse(JSON.stringify(cliente))
      if (id === 'cliente.telefono') c.telefonos = [String(v), ...c.telefonos.slice(1)].filter(Boolean)
      else {
        const ruta = id.split('.').slice(1)
        let o = c
        for (const k of ruta.slice(0, -1)) o = o[k] ??= {}
        o[ruta.at(-1)!] = v
      }
      await repo.tocar('cliente', c as Cliente)
    } else {
      apuntarDeshacer('asistencia', asist)
      await repo.tocar('asistencia', { ...asist, datos: { ...asist.datos, [id]: v } })
    }
    await repo.recalcular(asuntoId)
  }
  return { asunto, cliente, asist, leer, escribir }
}

function Control(p: { c: DefCampo; leer: (id: string) => unknown; escribir: (id: string, v: unknown) => void; onCatalogo: (c: DefCampo) => void }) {
  const { c, leer, escribir } = p
  const v = leer(c.id)
  const set = (x: unknown) => escribir(c.id, x)
  switch (c.tipo) {
    case 'tri': return <TriEstado valor={v as any} onCambio={set} />
    case 'sino': return <SiNo valor={v} onCambio={set} />
    case 'seg': return c.opciones!.length <= 4 ? <Seg opciones={c.opciones!} etiquetas={c.etiquetas} valor={v} onCambio={set} /> : <Chips opciones={c.opciones!} etiquetas={c.etiquetas} valor={v} onCambio={set} />
    case 'chips': return <Chips opciones={c.opciones!} etiquetas={c.etiquetas} valor={v} onCambio={set} />
    case 'multi': return <Chips multiple opciones={c.opciones!} valor={v} onCambio={set} />
    case 'fechahora': return <FechaHora valor={v} onCambio={set} />
    case 'fecha': return <FechaHora soloFecha valor={v} onCambio={set} />
    case 'texto': return <input className="entrada" value={(v as string) ?? ''} onChange={(e) => set(e.target.value)} />
    case 'tel': return <input className="entrada" type="tel" inputMode="tel" value={(v as string) ?? ''} onChange={(e) => set(e.target.value)} />
    case 'textoLargo': return <TextoLargo valor={v} frases={c.frases} onCambio={set} />
    case 'numero': return <Contador valor={v} unidad={c.unidad} paso={c.unidad === '€' ? 10 : 1} onCambio={set} />
    case 'interruptor': return null
    case 'catalogo': return (
      <button type="button" className="boton ancho" onClick={() => p.onCatalogo(c)}>
        {vacio(v) ? 'Elegir' : Array.isArray(v) ? v.join(', ') : String(v)}
      </button>
    )
    default: return null
  }
}

export function camposPendientes(b: Bloque, leer: (id: string) => unknown) {
  return b.campos.filter((c) => c.critico && (!c.si || c.si(leer)) && vacio(leer(c.id))).length
}

export function Comisaria(p: { asuntoId: string }) {
  const { repo, almacen, ir } = useApp()
  const { asunto, cliente, leer, escribir } = useValores(p.asuntoId)
  const ahora = useAhora(15_000)
  const [hoja, setHoja] = useState<DefCampo | null>(null)
  const [hojaDelito, setHojaDelito] = useState(false)
  const [abierto, setAbierto] = useState<string>(() => BLOQUES.find((b) => camposPendientes(b, leer) > 0)?.id ?? 'aviso')
  const [verSalud, setVerSalud] = useState(false)
  const [alertaMenor, setAlertaMenor] = useState(false)

  const c3 = contador3h(leer('aviso.fechaHora') as string, leer('aviso.llegada') as string, ahora)
  const c72 = asunto.situacion === 'detenido' ? contador72h(leer('detencion.fechaHora') as string, ahora) : null
  const totalPend = BLOQUES.reduce((n, b) => n + camposPendientes(b, leer), 0)
  const totalCrit = BLOQUES.reduce((n, b) => n + b.campos.filter((c) => c.critico && (!c.si || c.si(leer))).length, 0)
  const extranjero = !!cliente.nacionalidad && cliente.nacionalidad !== 'España'

  const escribirC = async (id: string, v: unknown) => {
    await escribir(id, v)
    if (id === 'cliente.fechaNacimiento' && esMenor(v as string)) {
      setAlertaMenor(true)
      await repo.tocar('asunto', { ...repo.asunto(asunto.id)!, tipoAsunto: 'menores' })
      await repo.evento(asunto.id, 'menor', `Fecha de nacimiento ${v}: menor de edad (${edad(v as string)} años). Asunto pasado a Menores.`)
    } else if (id === 'cliente.fechaNacimiento' && !esMenor(v as string)) {
      const a = repo.asunto(asunto.id)!
      if (a.tipoAsunto === 'menores' && leer('res.tipo') !== 'Puesta a disposición de Fiscalía de Menores') {
        await repo.tocar('asunto', { ...a, tipoAsunto: leer('delitos.vsm') ? 'vsm' : 'adultos' })
        await repo.evento(asunto.id, 'menor', `Fecha de nacimiento corregida (${v}): mayor de edad. Asunto devuelto a ${leer('delitos.vsm') ? 'violencia sobre la mujer' : 'adultos'}.`)
      }
    }
  }

  const delitos = asunto.delitos
  const guardarDelitos = async (d: DelitoAsunto[]) => {
    apuntarDeshacer('asunto', asunto)
    if (d.length && !d.some((x) => x.principal)) d = d.map((x, i) => ({ ...x, principal: i === 0 }))
    await repo.tocar('asunto', { ...repo.asunto(asunto.id)!, delitos: d } as Asunto)
  }
  const camposDelito = new Set(delitos.flatMap((d) => DELITOS.find((x) => x.id === d.codigo)?.campos ?? []))

  return (
    <div className="pila">
      {c3 && <div className={`contador-grande ${c3.nivel}`}><span>Llegada del abogado (3 h, art. 520.5)</span><b>{c3.texto}</b></div>}
      {c72 && <div className={`contador-grande ${c72.nivel}`}><span>Detención (72 h, art. 520.1)</span><b>{c72.texto}</b></div>}
      <div className="pequeno">{totalPend ? <span className="critico">{totalPend} de {totalCrit} campos críticos pendientes</span> : 'Campos críticos completos'}</div>

      {BLOQUES.map((b) => {
        if (b.id === 'extranjeria' && !extranjero) return null
        const pend = camposPendientes(b, leer)
        const res = b.especial === 'delitos' ? delitos.map((d) => d.nombre + (d.principal ? ' (principal)' : '')).join(', ') : b.resumen(leer)
        return (
          <details key={b.id} className="bloque" open={abierto === b.id} onToggle={(e) => { if ((e.target as HTMLDetailsElement).open) setAbierto(b.id) }}>
            <summary>
              <span className="letra">{b.letra}</span>
              <span style={{ display: 'grid', flex: 1 }}><span className="titulo">{b.titulo}</span>{res && <span className="resumen">{res}</span>}</span>
              {pend > 0 && <span className="insignia">{pend}</span>}
            </summary>
            {abierto === b.id && (
              <div className="cuerpo">
                {b.sensible && !verSalud ? (
                  <button className="boton ancho" onClick={() => setVerSalud(true)}>Mostrar datos de salud (sensibles)</button>
                ) : b.especial === 'arraigo' ? (
                  <>
                    <p className="pequeno">El arraigo pertenece al cliente y se reutiliza en la comparecencia de medidas cautelares.</p>
                    <button className="boton primario ancho" onClick={() => ir(`#asunto/${asunto.id}/arraigo`)}>Abrir ficha de arraigo</button>
                  </>
                ) : (
                  <>
                    {b.especial === 'delitos' && (
                      <>
                        {delitos.map((d, i) => (
                          <div key={d.codigo + i} className="factor">
                            <div className="cab"><span style={{ flex: 1 }}>{d.nombre} <span className="pequeno">art. {d.articulo}{d.leve ? ' · leve' : ''}</span></span></div>
                            <div className="fila">
                              <button className="chip" aria-pressed={d.principal} onClick={() => guardarDelitos(delitos.map((x, j) => ({ ...x, principal: i === j })))}>Principal</button>
                              <button className="chip" onClick={() => guardarDelitos(delitos.filter((_, j) => j !== i))}>Quitar</button>
                            </div>
                            {DELITOS.find((x) => x.id === d.codigo)?.aviso && <span className="pequeno">{DELITOS.find((x) => x.id === d.codigo)!.aviso}</span>}
                          </div>
                        ))}
                        <button className="boton ancho" onClick={() => setHojaDelito(true)}>Añadir delito</button>
                      </>
                    )}
                    {b.especial === 'identificacion' && (
                      <div className="aviso pequeno">La lectura automática del documento (zona MRZ) llega con el escáner, en la Entrega 3. De momento, teclea el número.</div>
                    )}
                    {b.campos.map((c) => {
                      if (c.si && !c.si(leer)) return null
                      if (b.id === 'delitos' && ['delitos.cuantia', 'delitos.sustancia', 'delitos.cantidad', 'delitos.alcoholemia', 'delitos.arma'].includes(c.id)) {
                        const clave = c.id === 'delitos.cantidad' ? 'sustancia' : c.id.split('.')[1]
                        if (!camposDelito.has(clave)) return null
                      }
                      if (c.tipo === 'aviso') return <div key={c.id} className="aviso ambar">{c.etiqueta}</div>
                      if (c.tipo === 'interruptor') return <Interruptor key={c.id} etiqueta={c.etiqueta} valor={leer(c.id) === true} onCambio={(v) => escribirC(c.id, v)} />
                      return (
                        <Campo key={c.id} etiqueta={c.etiqueta} falta={c.critico && vacio(leer(c.id))} ayuda={c.ayuda}>
                          <Control c={c} leer={leer} escribir={escribirC} onCatalogo={setHoja} />
                        </Campo>
                      )
                    })}
                    {b.especial === 'identificacion' && <Contactos cliente={cliente} />}
                    {b.especial === 'identificacion' && cliente.fechaNacimiento && <span className="pequeno">Edad: {edad(cliente.fechaNacimiento)} años</span>}
                  </>
                )}
              </div>
            )}
          </details>
        )
      })}

      {hoja && (
        <HojaCatalogo titulo={hoja.etiqueta} multiple={hoja.multiple} permitirOtro
          opciones={opcionesCatalogo(almacen, hoja.catalogo!, leer('aviso.cuerpo') as string)}
          seleccion={hoja.multiple ? ((leer(hoja.id) as string[]) ?? []) : [leer(hoja.id) as string]}
          onCerrar={() => setHoja(null)}
          onElegir={async (o) => {
            const nuevo = o.id.startsWith('otro:')
            if (hoja.catalogo === 'dependencias' && nuevo) await anadirDependencia(almacen, leer('aviso.cuerpo') as string, o.nombre)
            await contarUso(almacen, (hoja.catalogo === 'dependencias' ? 'dep:' : '') + o.id, nuevo && hoja.catalogo !== 'dependencias' ? { lista: hoja.catalogo!, op: { id: o.nombre, nombre: o.nombre } } : undefined)
            if (hoja.multiple) {
              const act = ((leer(hoja.id) as string[]) ?? [])
              await escribirC(hoja.id, act.includes(o.nombre) ? act.filter((x) => x !== o.nombre) : [...act, o.nombre])
            } else {
              await escribirC(hoja.id, o.nombre)
              if (hoja.id === 'aviso.cuerpo') await escribirC('aviso.dependencia', '')
              setHoja(null)
            }
          }} />
      )}
      {hojaDelito && (
        <HojaCatalogo titulo="Delito" opciones={opcionesCatalogo(almacen, 'delitos')} seleccion={delitos.map((d) => d.codigo)} permitirOtro onCerrar={() => setHojaDelito(false)}
          onElegir={async (o) => {
            const cat = DELITOS.find((d) => d.id === o.id)
            const nuevo: DelitoAsunto = cat
              ? { codigo: cat.id, nombre: cat.nombre, articulo: cat.articulo, leve: cat.leve, principal: delitos.length === 0 }
              : { codigo: o.id, nombre: o.nombre, articulo: '', leve: false, principal: delitos.length === 0 }
            if (!cat && o.id.startsWith('otro:')) await contarUso(almacen, o.id, { lista: 'delitos', op: { id: o.id, nombre: o.nombre } })
            else await contarUso(almacen, o.id)
            await guardarDelitos([...delitos, nuevo])
            setHojaDelito(false)
          }} />
      )}
      {alertaMenor && (
        <div className="alerta-total" role="alertdialog">
          <h2>MENOR DE EDAD</h2>
          <p>Según la fecha de nacimiento tiene {edad(cliente.fechaNacimiento)} años.</p>
          <p>Queda a disposición de la Sección de Menores de la Fiscalía y debe avisarse a quien ejerza la patria potestad (art. 520.4 LECrim).</p>
          <p>El asunto pasa a tipo Menores.</p>
          <button className="boton" onClick={() => setAlertaMenor(false)}>Entendido</button>
        </div>
      )}
    </div>
  )
}

const PARENTESCOS = ['Pareja', 'Madre', 'Padre', 'Hermano/a', 'Hijo/a', 'Tío/a', 'Primo/a', 'Amistad', 'Otro']

function Contactos(p: { cliente: Cliente }) {
  const { repo } = useApp()
  const c = p.cliente
  const set = async (contactos: Cliente['contactos']) => { apuntarDeshacer('cliente', c); await repo.tocar('cliente', { ...c, contactos }) }
  return (
    <div className="pila">
      <b>Contacto de familiares</b>
      {c.contactos.map((k, i) => (
        <div key={i} className="factor">
          <input className="entrada" placeholder="Nombre" value={k.nombre} onChange={(e) => set(c.contactos.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)))} />
          <Chips opciones={PARENTESCOS} valor={k.parentesco} onCambio={(v) => set(c.contactos.map((x, j) => (j === i ? { ...x, parentesco: v as string } : x)))} />
          <input className="entrada" type="tel" inputMode="tel" placeholder="Teléfono" value={k.telefono} onChange={(e) => set(c.contactos.map((x, j) => (j === i ? { ...x, telefono: e.target.value } : x)))} />
          <Campo etiqueta="Autoriza a llamarle"><TriEstado valor={k.autorizaContacto} onCambio={(v) => set(c.contactos.map((x, j) => (j === i ? { ...x, autorizaContacto: v ?? 'nc' } : x)))} /></Campo>
          <button className="boton peligro" onClick={() => set(c.contactos.filter((_, j) => j !== i))}>Quitar contacto</button>
        </div>
      ))}
      <button className="boton ancho" onClick={() => set([...c.contactos, { nombre: '', parentesco: '', telefono: '', autorizaContacto: 'nc' }])}>Añadir familiar</button>
    </div>
  )
}
