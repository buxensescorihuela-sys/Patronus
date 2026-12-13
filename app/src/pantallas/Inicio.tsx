// Inicio: guardia del día, asuntos activos por urgencia, buscador. Y el alta rápida.
import { useEffect, useMemo, useState } from 'react'
import { useApp, contarUso, opcionesCatalogo, anadirDependencia, DELITOS } from '../ctx'
import type { Asunto } from '../model/schema'
import { contador3h, contador72h } from '../logica/tiempos'
import { Chips, Seg, Interruptor, HojaCatalogo, Campo } from '../ui/controles'
import { ComoInstalar, instalada } from './Acceso'
import { nombreCliente } from '../logica/exportar'

export function useAhora(ms = 30_000) {
  const [t, setT] = useState(Date.now())
  useEffect(() => { const i = setInterval(() => setT(Date.now()), ms); return () => clearInterval(i) }, [ms])
  return t
}

const COLOR: Record<Asunto['situacion'], string> = { prision: 'rojo', detenido: 'ambar', libertad_medidas: 'ambar', libertad: 'verde', condena: 'rojo' }
const SITUACION: Record<Asunto['situacion'], string> = { prision: 'Prisión', detenido: 'Detenido', libertad_medidas: 'Libertad con medidas', libertad: 'Libertad', condena: 'Cumpliendo condena' }
export { SITUACION }

export function Inicio() {
  const { repo, ir } = useApp()
  const ahora = useAhora()
  const [q, setQ] = useState('')
  const g = repo.guardiaActiva()
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const asuntos = useMemo(() => {
    const n = norm(q)
    return repo.asuntos()
      .filter((a) => a.estado === 'activo')
      .filter((a) => {
        if (!n) return true
        const c = repo.cliente(a.clienteId)
        const hay = [nombreCliente(c), c?.alias, a.numDesigna, a.numTelefonema, ...a.procedimientos.map((p) => p.numero), ...a.delitos.map((d) => d.nombre)].join(' ')
        return norm(hay).includes(n)
      })
      .sort((x, y) => repo.urgencia(x, ahora) - repo.urgencia(y, ahora))
  }, [repo, q, ahora, repo.a.version])
  const pendientesExportar = repo.asuntos().filter((a) => !a.prueba && (!a.ultimaExportacion || a.updatedAt > a.ultimaExportacion)).length

  return (
    <div className="contenido pila">
      {!instalada() && <ComoInstalar />}
      {!repo.ajustes().abogado.nombre && <button className="aviso rojo" style={{ textAlign: 'left' }} onClick={() => ir('#ajustes')}>Completa tu nombre y número de colegiado en Ajustes.</button>}
      <div className="tarjeta" style={{ cursor: 'default' }}>
        <Interruptor etiqueta={<b>{g ? `De guardia · ${new Date(g.fecha).toLocaleDateString('es-ES')}` : 'Estoy de guardia'}</b>} valor={!!g}
          onCambio={(v) => (v ? repo.iniciarGuardia() : repo.terminarGuardia())} />
        {g && <span className="pequeno">{g.asistencias} asistencias en esta guardia</span>}
      </div>
      {pendientesExportar > 0 && (
        <div className="aviso ambar">{pendientesExportar} {pendientesExportar === 1 ? 'asunto tiene' : 'asuntos tienen'} cambios sin exportar al micro PC.</div>
      )}
      <input className="entrada" type="search" placeholder="Buscar: nombre, designa, procedimiento, delito" value={q} onChange={(e) => setQ(e.target.value)} />
      {asuntos.length === 0 && <p className="pequeno">No hay asuntos activos. Pulsa "Alta rápida".</p>}
      {asuntos.map((a) => {
        const c = repo.cliente(a.clienteId)
        const as = repo.asistencia(a.id)
        const c72 = a.situacion === 'detenido' ? contador72h(as?.datos['detencion.fechaHora'] as string, ahora) : null
        const c3 = as && !as.datos['aviso.llegada'] ? contador3h(as.datos['aviso.fechaHora'] as string, null, ahora) : null
        const principal = a.delitos.find((d) => d.principal) ?? a.delitos[0]
        return (
          <button key={a.id} className={`tarjeta ${COLOR[a.situacion]}`} onClick={() => ir(`#asunto/${a.id}/resumen`)}>
            <span className="fila"><span className="nombre">{nombreCliente(c) || 'Sin nombre'}</span>{a.prueba && <span className="etiqueta-prueba">PRUEBA</span>}</span>
            <span className="pequeno">{a.origen === 'telefonema' ? `Telefonema ${a.numTelefonema}` : `Designa ${a.numDesigna}`} · {principal?.nombre ?? 'delito sin concretar'} · {SITUACION[a.situacion]}</span>
            {c3 && <span className={c3.nivel !== 'ok' ? 'critico' : 'pequeno'}>Llegada (3 h): {c3.texto}</span>}
            {c72 && <span className={c72.nivel !== 'ok' ? 'critico' : 'pequeno'}>Detención (72 h): {c72.texto}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** Alta rápida en 30 segundos: número, nombre, dependencia y delito principal. */
export function AltaRapida() {
  const { repo, almacen, ir } = useApp()
  const [origen, setOrigen] = useState<Asunto['origen']>('telefonema')
  const [numero, setNumero] = useState('')
  const [nombre, setNombre] = useState('')
  const [apellidos, setApellidos] = useState('')
  const [cuerpo, setCuerpo] = useState("Mossos d'Esquadra")
  const [dep, setDep] = useState('')
  const [delito, setDelito] = useState<string>('')
  const [hoja, setHoja] = useState<'' | 'cuerpo' | 'dep' | 'delito'>('')
  const [guardando, setGuardando] = useState(false)
  const real = instalada()
  const deps = opcionesCatalogo(almacen, 'dependencias', cuerpo)
  const usos = (repoUsos(almacen))
  const masUsadas = deps.slice().sort((a, b) => (usos['dep:' + b.id] ?? 0) - (usos['dep:' + a.id] ?? 0)).slice(0, 6)
  const delitoSel = DELITOS.find((d) => d.id === delito)
  const listo = numero.trim() && nombre.trim()

  return (
    <div className="contenido pila">
      <h2>Alta rápida</h2>
      {!real && <div className="aviso ambar">La app no está instalada: el asunto se creará como PRUEBA.</div>}
      <Seg opciones={['telefonema', 'designa']} etiquetas={{ telefonema: 'Telefonema', designa: 'Designa' }} valor={origen} onCambio={(v) => v && setOrigen(v as Asunto['origen'])} />
      <Campo etiqueta="Número" falta={!numero.trim()}>
        <input className="entrada" inputMode="numeric" value={numero} onChange={(e) => setNumero(e.target.value)} autoFocus />
      </Campo>
      <Campo etiqueta="Nombre" falta={!nombre.trim()}>
        <input className="entrada" autoCapitalize="words" value={nombre} onChange={(e) => setNombre(e.target.value)} />
      </Campo>
      <Campo etiqueta="Apellidos">
        <input className="entrada" autoCapitalize="words" value={apellidos} onChange={(e) => setApellidos(e.target.value)} />
      </Campo>
      <Campo etiqueta="Cuerpo policial">
        <button type="button" className="boton ancho" onClick={() => setHoja('cuerpo')}>{cuerpo || 'Elegir'}</button>
      </Campo>
      <Campo etiqueta="Dependencia">
        <Chips opciones={masUsadas.map((d) => d.id)} valor={dep} onCambio={(v) => setDep(v as string)} />
        <button type="button" className="boton ancho" onClick={() => setHoja('dep')}>{dep && !masUsadas.some((d) => d.id === dep) ? dep : 'Otra dependencia…'}</button>
      </Campo>
      <Campo etiqueta="Delito principal">
        <button type="button" className="boton ancho" onClick={() => setHoja('delito')}>{delitoSel ? `${delitoSel.nombre} (art. ${delitoSel.articulo})` : 'Elegir delito'}</button>
        {delitoSel?.aviso && <span className="pequeno">{delitoSel.aviso}</span>}
      </Campo>
      <button className="boton primario ancho" disabled={!listo || guardando} onClick={async () => {
        setGuardando(true)
        if (dep) await contarUso(almacen, 'dep:' + dep)
        if (delito) await contarUso(almacen, delito)
        const id = await repo.altaRapida({
          origen, numero: numero.trim(), nombre, apellidos, cuerpo, dependencia: dep,
          delito: delitoSel ? { codigo: delitoSel.id, nombre: delitoSel.nombre, articulo: delitoSel.articulo, leve: delitoSel.leve, principal: true } : null,
          prueba: !real,
        })
        ir(`#asunto/${id}/comisaria`)
      }}>Crear asunto</button>

      {hoja === 'cuerpo' && <HojaCatalogo titulo="Cuerpo policial" opciones={opcionesCatalogo(almacen, 'cuerpos')} seleccion={[cuerpo]} onCerrar={() => setHoja('')}
        onElegir={(o) => { setCuerpo(o.nombre); setDep(''); setHoja('') }} />}
      {hoja === 'dep' && <HojaCatalogo titulo="Dependencia" opciones={deps} seleccion={[dep]} usos={prefijar(usos, 'dep:')} permitirOtro onCerrar={() => setHoja('')}
        onElegir={async (o) => { if (o.id.startsWith('otro:')) await anadirDependencia(almacen, cuerpo, o.nombre); setDep(o.nombre); setHoja('') }} />}
      {hoja === 'delito' && <HojaCatalogo titulo="Delito" opciones={opcionesCatalogo(almacen, 'delitos')} seleccion={[delito]} usos={usos} onCerrar={() => setHoja('')}
        onElegir={(o) => { setDelito(o.id); setHoja('') }} />}
    </div>
  )
}

import { regCatalogo } from '../ctx'
import type { Almacen } from '../db/almacen'
const repoUsos = (a: Almacen) => regCatalogo(a).usos
const prefijar = (u: Record<string, number>, pre: string) => Object.fromEntries(Object.entries(u).filter(([k]) => k.startsWith(pre)).map(([k, v]) => [k.slice(pre.length), v]))
