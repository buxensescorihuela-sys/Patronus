// Ficha de arraigo del cliente (instantáneas fechadas), riesgos, alternativas,
// mensaje de encargo al familiar y argumentario para la comparecencia.
import { useState } from 'react'
import { useApp, apuntarDeshacer, pausarBloqueo } from '../ctx'
import type { Cliente, InstantaneaArraigo, FactorArraigo } from '../model/schema'
import { FACTORES, RIESGOS, ALTERNATIVAS, semaforo, nuevaInstantanea, mensajeEncargo, argumentario, documentosPendientes } from '../logica/arraigo'
import { Chips, TriEstado, Contador, Interruptor, Campo, Seg } from '../ui/controles'
import { nombreCliente } from '../logica/exportar'

const NOMBRE_ORIGEN = { comisaria: 'comisaría', juzgado: 'juzgado', revision: 'revisión' }

export function Arraigo(p: { asuntoId: string }) {
  const { repo } = useApp()
  const asunto = repo.asunto(p.asuntoId)!
  const cliente = repo.cliente(asunto.clienteId)!
  const [vista, setVista] = useState<'ficha' | 'encargo' | 'argumentario'>('ficha')
  const inst = cliente.arraigo.at(-1)

  const guardarInst = async (i: InstantaneaArraigo) => {
    const c = repo.cliente(asunto.clienteId)!
    apuntarDeshacer('cliente', c)
    const lista = c.arraigo.length ? [...c.arraigo.slice(0, -1), i] : [i]
    await repo.tocar('cliente', { ...c, arraigo: lista } as Cliente)
  }
  const nueva = async (origen: InstantaneaArraigo['origen']) => {
    const c = repo.cliente(asunto.clienteId)!
    apuntarDeshacer('cliente', c)
    await repo.tocar('cliente', { ...c, arraigo: [...c.arraigo, nuevaInstantanea(origen, c.arraigo.at(-1))] })
    await repo.evento(asunto.id, 'arraigo', `Nueva instantánea de arraigo (${NOMBRE_ORIGEN[origen]}).`)
  }

  if (!inst) {
    return (
      <div className="pila">
        <p>La ficha de arraigo reúne los factores que el juez valora para el riesgo de fuga (art. 503.1.3.º a LECrim) y el documento que acredita cada uno.</p>
        <button className="boton primario ancho" onClick={() => nueva('comisaria')}>Empezar la ficha de arraigo</button>
      </div>
    )
  }

  const setFactor = (id: string, cambio: Partial<FactorArraigo>) => {
    const f: FactorArraigo = inst.factores[id] ?? { estado: null, valores: {}, documentado: false }
    guardarInst({ ...inst, factores: { ...inst.factores, [id]: { ...f, ...cambio } } })
  }

  return (
    <div className="pila">
      <div className="fila">
        <span className="pequeno" style={{ flex: 1 }}>Instantánea de {NOMBRE_ORIGEN[inst.origen]}, {new Date(inst.fecha).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })} · {cliente.arraigo.length} en total</span>
        <button className="boton" onClick={() => nueva('revision')}>Actualizar arraigo</button>
      </div>
      <Seg opciones={['ficha', 'encargo', 'argumentario']} etiquetas={{ ficha: 'Ficha', encargo: 'Encargo a la familia', argumentario: 'Argumentario' }} valor={vista} onCambio={(v) => v && setVista(v as typeof vista)} />

      {vista === 'ficha' && (
        <>
          {FACTORES.map((def) => {
            const f = inst.factores[def.id]
            const col = semaforo(f)
            return (
              <div key={def.id} className="factor">
                <div className="cab"><span className={`semaforo ${col}`} aria-label={col} />{def.nombre}</div>
                <TriEstado valor={f?.estado ?? null} onCambio={(v) => setFactor(def.id, { estado: v })} />
                {f?.estado === 'si' && (
                  <>
                    {def.campos.map((c) => {
                      const v = f.valores[c.id]
                      const set = (x: unknown) => setFactor(def.id, { valores: { ...f.valores, [c.id]: x } })
                      return (
                        <Campo key={c.id} etiqueta={c.etiqueta}>
                          {c.tipo === 'chips' && <Chips opciones={c.opciones!} valor={v} onCambio={set} />}
                          {c.tipo === 'multi' && <Chips multiple opciones={c.opciones!} valor={v} onCambio={set} />}
                          {c.tipo === 'numero' && <Contador valor={v} unidad={c.unidad} paso={c.unidad === '€' ? 100 : 1} onCambio={set} />}
                          {c.tipo === 'texto' && <input className="entrada" value={(v as string) ?? ''} onChange={(e) => set(e.target.value)} />}
                        </Campo>
                      )
                    })}
                    <Interruptor etiqueta={<span>Documentado <span className="pequeno">({def.documento})</span></span>} valor={f.documentado} onCambio={(v) => setFactor(def.id, { documentado: v })} />
                    {!f.documentado && (
                      <Campo etiqueta="Quién puede traerlo">
                        <Chips opciones={['Pareja', 'Madre', 'Padre', 'Hermano/a', 'Hijo/a', 'Empleador', 'Entidad', 'El propio cliente']} valor={f.quienTrae} onCambio={(v) => setFactor(def.id, { quienTrae: v as string })} />
                        <input className="entrada" type="tel" inputMode="tel" placeholder="Teléfono de quien lo trae" value={f.telefonoQuien ?? ''} onChange={(e) => setFactor(def.id, { telefonoQuien: e.target.value })} />
                      </Campo>
                    )}
                  </>
                )}
              </div>
            )
          })}

          <h3>Riesgos</h3>
          <p className="pequeno">Se marcan aparte: no se mezclan con el arraigo.</p>
          {RIESGOS.map((r) => (
            <div key={r.id} className="factor">
              <div className="cab">{r.nombre}</div>
              {r.tipo === 'tri'
                ? <TriEstado valor={inst.riesgos[r.id] as any} onCambio={(v) => guardarInst({ ...inst, riesgos: { ...inst.riesgos, [r.id]: v } })} />
                : <Contador valor={inst.riesgos[r.id]} onCambio={(v) => guardarInst({ ...inst, riesgos: { ...inst.riesgos, [r.id]: v } })} />}
              {r.nota && <span className="pequeno">{r.nota}</span>}
            </div>
          ))}

          <h3>Medidas alternativas viables</h3>
          <Chips multiple opciones={ALTERNATIVAS} valor={inst.alternativas} onCambio={(v) => guardarInst({ ...inst, alternativas: v as string[] })} />
          <Campo etiqueta="Notas">
            <textarea className="entrada" value={inst.notas} onChange={(e) => guardarInst({ ...inst, notas: e.target.value })} />
          </Campo>
        </>
      )}

      {vista === 'encargo' && <Encargo inst={inst} cliente={cliente} />}
      {vista === 'argumentario' && <Argumentario inst={inst} />}
    </div>
  )
}

function Encargo(p: { inst: InstantaneaArraigo; cliente: Cliente }) {
  const { repo } = useApp()
  const [idioma, setIdioma] = useState<'es' | 'ca'>('es')
  const [lugar, setLugar] = useState('Ciutat de la Justícia')
  const [cuando, setCuando] = useState('')
  const [hecho, setHecho] = useState('')
  const pend = documentosPendientes(p.inst)
  const texto = mensajeEncargo(p.inst, { abogado: repo.ajustes().abogado.nombre, cliente: nombreCliente(p.cliente), lugar, cuando, idioma })
  const familiar = p.cliente.contactos.find((c) => c.autorizaContacto === 'si')
  return (
    <div className="pila">
      {!pend.length && <div className="aviso">No hay documentos pendientes: marca en la ficha los factores afirmados que falta acreditar.</div>}
      <Seg opciones={['es', 'ca']} etiquetas={{ es: 'Castellano', ca: 'Català' }} valor={idioma} onCambio={(v) => v && setIdioma(v as 'es' | 'ca')} />
      <Campo etiqueta="Lugar"><input className="entrada" value={lugar} onChange={(e) => setLugar(e.target.value)} /></Campo>
      <Campo etiqueta="Cuándo (juzgado y hora)"><input className="entrada" value={cuando} onChange={(e) => setCuando(e.target.value)} placeholder="p. ej. hoy a las 10:00, juzgado de guardia" /></Campo>
      <pre className="aviso" style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>{texto}</pre>
      {familiar && <span className="pequeno">Familiar autorizado: {familiar.nombre} ({familiar.parentesco}) {familiar.telefono}</span>}
      <div className="fila">
        <button className="boton primario" onClick={async () => {
          // Solo se comparte si el usuario lo envía desde el menú del sistema.
          pausarBloqueo()
          try {
            if (navigator.share) { await navigator.share({ text: texto }); setHecho('Abierto el menú de compartir.') }
            else { await navigator.clipboard.writeText(texto); setHecho('Copiado al portapapeles.') }
          } catch { setHecho('No se ha compartido.') }
        }}>Compartir…</button>
        <button className="boton" onClick={async () => { try { await navigator.clipboard.writeText(texto); setHecho('Copiado.') } catch { setHecho('No se ha podido copiar.') } }}>Copiar</button>
      </div>
      {hecho && <span className="pequeno">{hecho}</span>}
    </div>
  )
}

function Argumentario(p: { inst: InstantaneaArraigo }) {
  const a = argumentario(p.inst)
  return (
    <div className="argumentario">
      <h3>A favor de la libertad</h3>
      {a.favor.length ? <ul>{a.favor.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="pequeno">Sin factores marcados.</p>}
      <h3>Medidas alternativas que se pueden ofrecer</h3>
      {a.alternativas.length ? <ul>{a.alternativas.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="pequeno">Ninguna marcada.</p>}
      <h3>Riesgos que alegará la acusación</h3>
      {a.riesgos.length ? <ul>{a.riesgos.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="pequeno">Ninguno marcado.</p>}
      <p className="pequeno">Esquema de apoyo para la comparecencia, no un escrito.</p>
    </div>
  )
}
