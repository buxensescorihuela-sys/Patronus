import { useEffect, useMemo, useRef, useState } from 'react'
import { Almacen } from './db/almacen'
import { Repo } from './logica/repo'
import { AppCtx, useApp, deshacer, usePilaDeshacer, vaciarDeshacer, bloqueoPausado } from './ctx'
import { Configuracion, Bloqueo } from './pantallas/Acceso'
import { Inicio, AltaRapida } from './pantallas/Inicio'
import { Asunto } from './pantallas/Asunto'
import { Ajustes } from './pantallas/Ajustes'
import { nombreCliente } from './logica/exportar'

type Estado = 'cargando' | 'configurar' | 'bloqueado' | 'abierto'

function useRuta() {
  const [h, setH] = useState(location.hash || '#inicio')
  useEffect(() => {
    const f = () => { setH(location.hash || '#inicio'); window.scrollTo(0, 0) }
    addEventListener('hashchange', f); return () => removeEventListener('hashchange', f)
  }, [])
  return h
}

export default function App(p: { almacen?: Almacen; actualizar?: () => void; hayVersion?: boolean }) {
  const almacen = useMemo(() => p.almacen ?? new Almacen(), [p.almacen])
  const [estado, setEstado] = useState<Estado>('cargando')
  const [repo, setRepo] = useState<Repo | null>(null)
  const [borrar10, setBorrar10] = useState(false)
  const ruta = useRuta()

  useEffect(() => {
    (async () => {
      try { await navigator.storage?.persist?.() } catch { /* sin soporte */ }
      const id = await almacen.deviceId()
      setRepo(new Repo(almacen, id))
      setBorrar10(await almacen.borrarTras10())
      setEstado((await almacen.configurado()) ? 'bloqueado' : 'configurar')
    })()
  }, [almacen])

  // Bloqueo por inactividad y al pasar a segundo plano.
  const ultimo = useRef(Date.now())
  useEffect(() => {
    if (estado !== 'abierto' || !repo) return
    const tocar = () => { ultimo.current = Date.now() }
    const oculto = () => { if (document.visibilityState === 'hidden' && !bloqueoPausado()) { setBorrar10(repo.ajustes().borrarTras10Fallos); almacen.bloquear(); setEstado('bloqueado') } }
    const reloj = setInterval(() => {
      const min = repo.ajustes().bloqueoMinutos
      if (Date.now() - ultimo.current > min * 60_000 && !bloqueoPausado()) { setBorrar10(repo.ajustes().borrarTras10Fallos); almacen.bloquear(); setEstado('bloqueado') }
    }, 10_000)
    addEventListener('pointerdown', tocar); addEventListener('keydown', tocar)
    document.addEventListener('visibilitychange', oculto)
    return () => { clearInterval(reloj); removeEventListener('pointerdown', tocar); removeEventListener('keydown', tocar); document.removeEventListener('visibilitychange', oculto) }
  }, [estado, repo, almacen])

  useEffect(() => {
    const esc = repo && estado === 'abierto' ? repo.ajustes().tamanoLetra : 1
    document.documentElement.style.setProperty('--escala', String(esc))
  })

  if (estado === 'cargando' || !repo) return <div className="contenido">Cargando…</div>
  if (estado === 'configurar') return <Configuracion almacen={almacen} onListo={async () => { await repo.guardarAjustes(repo.ajustes()); setEstado('abierto') }} />
  if (estado === 'bloqueado') return <Bloqueo almacen={almacen} borrarTras10={borrar10} onListo={() => { ultimo.current = Date.now(); setEstado('abierto') }} />

  const ir = (r: string) => { vaciarDeshacer(); location.hash = r }
  return (
    <AppCtx.Provider value={{ repo, almacen, ir }}>
      <Marco ruta={ruta} hayVersion={p.hayVersion} actualizar={p.actualizar} onBloquear={async () => { setBorrar10(await almacen.borrarTras10()); almacen.bloquear(); setEstado('bloqueado') }} />
    </AppCtx.Provider>
  )
}

function Marco(p: { ruta: string; hayVersion?: boolean; actualizar?: () => void; onBloquear: () => void }) {
  const { repo, almacen, ir } = useApp()
  const barra = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = barra.current
    if (!el) return
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--alto-barra', el.offsetHeight + 'px'))
    ro.observe(el); return () => ro.disconnect()
  }, [])
  const pila = usePilaDeshacer()
  const [seg, ...resto] = p.ruta.slice(1).split('/')
  let cuerpo
  if (seg === 'asunto' && resto[0]) cuerpo = <Asunto id={resto[0]} pestana={resto[1] ?? 'resumen'} />
  else if (seg === 'alta') cuerpo = <AltaRapida />
  else if (seg === 'ajustes') cuerpo = <Ajustes />
  else if (seg === 'pendientes') cuerpo = <Pendientes />
  else cuerpo = <Inicio />
  return (
    <div className="app">
      <header className="barra" ref={barra}>
        {seg !== 'inicio' && seg !== '' && <button className="btn-barra" aria-label="Volver" onClick={() => history.length > 1 ? history.back() : ir('#inicio')}>←</button>}
        <h1>PATRONUS</h1>
        <button className="btn-barra" onClick={p.onBloquear} aria-label="Bloquear">Bloquear</button>
      </header>
      {p.hayVersion && <div className="banda fila"><span style={{ flex: 1 }}>Hay una versión nueva.</span><button className="boton" onClick={p.actualizar}>Actualizar ahora</button></div>}
      {cuerpo}
      {(seg === 'inicio' || seg === '') && <button className="fab" onClick={() => ir('#alta')}>+ Alta rápida</button>}
      {pila > 0 && <button className="deshacer" onClick={() => deshacer(almacen)}>↶ Deshacer</button>}
      <nav className="nav-inferior">
        <button aria-current={seg === 'inicio' || seg === '' || seg === 'asunto' ? 'page' : undefined} onClick={() => ir('#inicio')}>Asuntos</button>
        <button aria-current={seg === 'pendientes' ? 'page' : undefined} onClick={() => ir('#pendientes')}>Exportar ({repo.asuntos().filter(pend).length})</button>
        <button aria-current={seg === 'ajustes' ? 'page' : undefined} onClick={() => ir('#ajustes')}>Ajustes</button>
      </nav>
    </div>
  )
}

const pend = (a: { prueba: boolean; ultimaExportacion: string | null; updatedAt: string }) => !a.prueba && (!a.ultimaExportacion || a.updatedAt > a.ultimaExportacion)

function Pendientes() {
  const { repo, ir } = useApp()
  const lista = repo.asuntos().filter(pend)
  return (
    <div className="contenido pila">
      <h2>Pendientes de exportar</h2>
      <p className="pequeno">Exporta al terminar la guardia: el paquete cifrado es la copia de seguridad.</p>
      {lista.length === 0 && <p>Todo exportado.</p>}
      {lista.map((a) => (
        <button key={a.id} className="tarjeta" onClick={() => ir(`#asunto/${a.id}/exportar`)}>
          <span className="nombre">{nombreCliente(repo.cliente(a.clienteId)) || 'Sin nombre'}</span>
          <span className="pequeno">{a.ultimaExportacion ? `Cambios desde ${new Date(a.ultimaExportacion).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}` : 'Nunca exportado'}</span>
        </button>
      ))}
    </div>
  )
}
