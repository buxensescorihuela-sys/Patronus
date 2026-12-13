// Ficha del asunto: cabecera fija y pestañas.
import { useState } from 'react'
import { useApp, apuntarDeshacer, pausarBloqueo } from '../ctx'
import type { Asunto as TAsunto, Plazo } from '../model/schema'
import { Comisaria } from './Comisaria'
import { Arraigo } from './Arraigo'
import { SITUACION, useAhora } from './Inicio'
import { Chips, Campo, Seg } from '../ui/controles'
import { exportarAsunto, confirmarRecibo, nombreCliente, type ResultadoExportacion, type Exportacion } from '../logica/exportar'
import { formatoRestante } from '../logica/tiempos'

const PESTANAS = [
  ['resumen', 'Resumen'], ['comisaria', 'Comisaría'], ['arraigo', 'Arraigo'], ['plazos', 'Plazos'], ['exportar', 'Exportar'],
] as const

export function Asunto(p: { id: string; pestana: string }) {
  const { repo, ir } = useApp()
  const a = repo.asunto(p.id)
  if (!a) return <div className="contenido">Asunto no encontrado.</div>
  const c = repo.cliente(a.clienteId)
  const principal = a.delitos.find((d) => d.principal) ?? a.delitos[0]
  return (
    <>
      <div className="fijo-asunto">
      <div className={`cabecera-asunto ${a.situacion}`}>
        <span className="n">{nombreCliente(c) || 'Sin nombre'} {a.prueba && <span className="etiqueta-prueba">PRUEBA</span>}</span>
        <span className="pequeno" style={{ color: '#fff' }}>{a.origen === 'telefonema' ? `Telefonema ${a.numTelefonema}` : `Designa ${a.numDesigna}`} · {principal?.nombre ?? 'delito sin concretar'} · {SITUACION[a.situacion]}</span>
      </div>
      <div className="pestanas" role="tablist">
        {PESTANAS.map(([id, t]) => (
          <button key={id} role="tab" aria-selected={p.pestana === id} onClick={() => ir(`#asunto/${a.id}/${id}`)}>{t}</button>
        ))}
      </div>
      </div>
      <div className="contenido">
        {p.pestana === 'resumen' && <Resumen a={a} />}
        {p.pestana === 'comisaria' && <Comisaria asuntoId={a.id} />}
        {p.pestana === 'arraigo' && <Arraigo asuntoId={a.id} />}
        {p.pestana === 'plazos' && <Plazos asuntoId={a.id} />}
        {p.pestana === 'exportar' && <Exportar asuntoId={a.id} />}
      </div>
    </>
  )
}

const ROLES: Record<TAsunto['rol'], string> = { investigado: 'Investigado o detenido', victima: 'Víctima', perjudicado: 'Perjudicado', acusacion: 'Acusación particular', doble: 'Doble condición' }

function Resumen(p: { a: TAsunto }) {
  const { repo, ir } = useApp()
  const a = p.a
  const cambiar = async (x: Partial<TAsunto>) => { apuntarDeshacer('asunto', a); await repo.tocar('asunto', { ...a, ...x }) }
  const escritos = repo.escritos(a.id)
  const eventos = repo.eventos(a.id)
  return (
    <div className="pila">
      <Campo etiqueta="Rol del cliente"><Chips opciones={Object.keys(ROLES)} etiquetas={ROLES} valor={a.rol} onCambio={(v) => v && cambiar({ rol: v as TAsunto['rol'] })} /></Campo>
      <Campo etiqueta="Situación personal"><Chips opciones={Object.keys(SITUACION)} etiquetas={SITUACION} valor={a.situacion} onCambio={(v) => v && cambiar({ situacion: v as TAsunto['situacion'] })} /></Campo>
      <Campo etiqueta="Tipo de asunto"><Seg opciones={['adultos', 'vsm', 'menores']} etiquetas={{ adultos: 'Adultos', vsm: 'Violencia s/ mujer', menores: 'Menores' }} valor={a.tipoAsunto} onCambio={(v) => v && cambiar({ tipoAsunto: v as TAsunto['tipoAsunto'] })} /></Campo>
      <Campo etiqueta="Número de designa"><input className="entrada" inputMode="numeric" value={a.numDesigna} onChange={(e) => cambiar({ numDesigna: e.target.value })} /></Campo>

      <h3>Escritos sugeridos</h3>
      {escritos.length === 0 && <p className="pequeno">Ninguno. Los propone la app según lo que registres; los redacta Claude con tus plantillas.</p>}
      {escritos.map((e) => (
        <div key={e.id} className="factor">
          <div className="cab">{e.tipo}</div>
          <span className="pequeno">{e.motivo}</span>
          <span className="pequeno">Plantilla o skill: {e.plantilla}</span>
          <Seg opciones={['pendiente', 'encargado', 'presentado', 'descartado']} etiquetas={{ pendiente: 'Pendiente', encargado: 'Encargado', presentado: 'Presentado', descartado: 'Descartado' }} valor={e.estado}
            onCambio={(v) => v && repo.tocar('escrito', { ...e, estado: v as typeof e.estado })} />
        </div>
      ))}

      <h3>Bitácora</h3>
      <ol className="pequeno" style={{ paddingLeft: 18, margin: 0 }}>
        {eventos.map((e) => <li key={e.id}>{new Date(e.fecha).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })} — {e.texto}</li>)}
      </ol>

      <h3>Cerrar el asunto</h3>
      {a.estado === 'activo'
        ? <Chips opciones={['Sentencia firme y ejecución terminada', 'Archivo firme', 'Renuncia', 'Venia a letrado particular', 'Insostenibilidad', 'Inhibición a otro partido', 'Libertad sin cargos']} valor=""
            onCambio={async (v) => { if (v) { await cambiar({ estado: 'cerrado', motivoCierre: v as string }); await repo.evento(a.id, 'cierre', `Asunto cerrado: ${v}.`); ir('#inicio') } }} />
        : <><p>Cerrado: {a.motivoCierre}</p><button className="boton" onClick={() => cambiar({ estado: 'activo', motivoCierre: '' })}>Reabrir</button></>}
    </div>
  )
}

function Plazos(p: { asuntoId: string }) {
  const { repo } = useApp()
  const ahora = useAhora(30_000)
  const lista = repo.plazos(p.asuntoId).sort((x, y) => x.vence.localeCompare(y.vence))
  const marcar = (pl: Plazo, estado: Plazo['estado']) => repo.tocar('plazo', { ...pl, estado })
  return (
    <div className="pila">
      <div className="aviso pequeno">Plazos provisionales: el cómputo definitivo lo verifica Claude con Nearius al importar el paquete. Los avisos con la app cerrada y la exportación al calendario llegan en la Entrega 2.</div>
      {lista.length === 0 && <p className="pequeno">Sin plazos. Se crean al registrar el aviso y la hora de la detención.</p>}
      {lista.map((pl) => (
        <div key={pl.id} className="factor">
          <div className="cab">{pl.descripcion} <span className="etiqueta-prueba" style={{ marginLeft: 'auto' }}>Provisional</span></div>
          <span>Vence: <b>{new Date(pl.vence).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })}</b>{pl.estado === 'pendiente' && <> · {formatoRestante(Date.parse(pl.vence) - ahora)}</>}</span>
          <span className="pequeno">{pl.base} · {pl.regimen === 'horas_naturales' ? 'tiempo natural' : 'días hábiles'}</span>
          <Seg opciones={['pendiente', 'cumplido', 'vencido']} etiquetas={{ pendiente: 'Pendiente', cumplido: 'Cumplido', vencido: 'Vencido' }} valor={pl.estado} onCambio={(v) => v && marcar(pl, v as Plazo['estado'])} />
        </div>
      ))}
    </div>
  )
}

function Exportar(p: { asuntoId: string }) {
  const { repo, ir } = useApp()
  const a = repo.asunto(p.asuntoId)!
  const [res, setRes] = useState<ResultadoExportacion | null>(null)
  const [msg, setMsg] = useState('')
  const [codigo, setCodigo] = useState('')
  const aj = repo.ajustes()
  const exportaciones = repo.a.lista<Exportacion>('exportacion').filter((e) => e.asuntoId === a.id).sort((x, y) => y.fecha.localeCompare(x.fecha))

  if (!aj.clavePublicaDespacho) {
    return (
      <div className="pila">
        <div className="aviso rojo">Falta la clave pública del despacho. Sin ella no se puede cifrar el paquete.</div>
        <button className="boton primario ancho" onClick={() => ir('#ajustes')}>Ir a Ajustes</button>
      </div>
    )
  }
  const compartir = async () => {
    if (!res) return
    pausarBloqueo()
    const archivo = new File([res.texto], res.nombreArchivo, { type: 'text/plain' })
    try {
      if (navigator.canShare?.({ files: [archivo] })) {
        await navigator.share({ files: [archivo], title: res.nombreArchivo })
        setMsg('Abierto el menú de compartir. Envíalo a tu Gmail o a la carpeta de Drive.')
      } else descargar()
    } catch { setMsg('No se ha compartido.') }
  }
  const descargar = () => {
    if (!res) return
    pausarBloqueo()
    const url = URL.createObjectURL(new Blob([res.texto], { type: 'text/plain' }))
    const l = document.createElement('a')
    l.href = url; l.download = res.nombreArchivo; l.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
    setMsg('Descargado en la carpeta de descargas.')
  }
  return (
    <div className="pila">
      <p>El paquete va cifrado con la clave pública del despacho (huella <b>{aj.huellaClavePublica}</b>). Solo el micro PC puede abrirlo.</p>
      {a.prueba && <div className="aviso ambar">Asunto de PRUEBA: el importador lo tratará como tal.</div>}
      <button className="boton primario ancho" onClick={async () => { setMsg(''); try { setRes(await exportarAsunto(repo, a.id)) } catch (e) { setMsg(String((e as Error).message)) } }}>Generar paquete cifrado</button>
      {res && (
        <div className="factor">
          <div className="cab">{res.nombreArchivo}</div>
          <span className="pequeno">Recibo que debe devolver el micro PC: <b>{res.recibo}</b></span>
          <div className="fila">
            <button className="boton primario" onClick={compartir}>Compartir (Gmail, Drive…)</button>
            <button className="boton" onClick={descargar}>Descargar</button>
          </div>
        </div>
      )}
      {msg && <span className="pequeno">{msg}</span>}

      <h3>Confirmar la importación</h3>
      <div className="fila">
        <input className="entrada" style={{ flex: 1 }} placeholder="Código de recibo (8 caracteres)" value={codigo} onChange={(e) => setCodigo(e.target.value)} autoCapitalize="characters" />
        <button className="boton" onClick={async () => { const e = await confirmarRecibo(repo, codigo); setMsg(e ? `Importación confirmada (${e.nombreArchivo}).` : 'Ese código no corresponde a ningún paquete.'); setCodigo('') }}>Confirmar</button>
      </div>
      {exportaciones.map((e) => <span key={e.id} className="pequeno">{new Date(e.fecha).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })} · {e.recibo} · {e.confirmado ? 'importado' : 'sin confirmar'}</span>)}
    </div>
  )
}
