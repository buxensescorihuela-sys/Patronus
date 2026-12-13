// Ajustes: abogado, seguridad, clave pública del despacho, almacenamiento.
import { useEffect, useState } from 'react'
import { useApp, pausarBloqueo } from '../ctx'
import { Campo, Chips, Contador, Interruptor } from '../ui/controles'
import { huellaClave, importarClavePublica, limpiarClave } from '../crypto/cripto'
import { PIN_MINIMO, instalada } from './Acceso'
import { VERSION_APP } from '../logica/exportar'

export function Ajustes() {
  const { repo, almacen } = useApp()
  const aj = repo.ajustes()
  const set = (x: Partial<typeof aj>) => repo.guardarAjustes({ ...aj, ...x })
  const [clave, setClave] = useState('')
  const [msgClave, setMsgClave] = useState('')
  const [persist, setPersist] = useState<string>('…')
  const [uso, setUso] = useState('')
  const [pinA, setPinA] = useState('')
  const [pinN, setPinN] = useState('')
  const [msgPin, setMsgPin] = useState('')
  const [borrar, setBorrar] = useState('')

  useEffect(() => {
    (async () => {
      const p = await navigator.storage?.persisted?.()
      setPersist(p ? 'concedido' : 'no concedido')
      const e = await navigator.storage?.estimate?.()
      if (e?.usage != null) setUso(`${(e.usage / 1048576).toFixed(1)} MB usados de ${((e.quota ?? 0) / 1048576).toFixed(0)} MB disponibles`)
    })()
  }, [])

  const leerArchivo = async (f: File | undefined) => { if (f) setClave(await f.text()) }

  return (
    <div className="contenido pila">
      <h2>Ajustes</h2>

      <h3>Abogado</h3>
      <Campo etiqueta="Nombre"><input className="entrada" value={aj.abogado.nombre} onChange={(e) => set({ abogado: { ...aj.abogado, nombre: e.target.value } })} /></Campo>
      <Campo etiqueta="Colegio y número"><div className="fila">
        <input className="entrada" style={{ flex: 1 }} value={aj.abogado.colegio} onChange={(e) => set({ abogado: { ...aj.abogado, colegio: e.target.value } })} />
        <input className="entrada" style={{ flex: 1 }} inputMode="numeric" value={aj.abogado.numColegiado} onChange={(e) => set({ abogado: { ...aj.abogado, numColegiado: e.target.value } })} />
      </div></Campo>
      <Campo etiqueta="Turnos de alta"><Chips multiple opciones={['Penal general', 'Violencia sobre la mujer', 'Menores', 'Penitenciario', 'Extranjería']} valor={aj.abogado.turnos} onCambio={(v) => set({ abogado: { ...aj.abogado, turnos: v as string[] } })} /></Campo>
      <Campo etiqueta="Partido judicial habitual"><input className="entrada" value={aj.abogado.partidoHabitual} onChange={(e) => set({ abogado: { ...aj.abogado, partidoHabitual: e.target.value } })} /></Campo>

      <h3>Clave pública del despacho</h3>
      {aj.clavePublicaDespacho
        ? <div className="aviso">Instalada. Huella: <b>{aj.huellaClavePublica}</b>. Compárala con la que muestra el micro PC.</div>
        : <div className="aviso rojo">Sin clave no se puede exportar. Genérala en el micro PC con <code>patronus_importar.py --generar-claves</code> y pega aquí el texto o abre el archivo <code>patronus_publica.txt</code>.</div>}
      <textarea className="entrada" placeholder="Pega aquí la clave pública" value={clave} onChange={(e) => setClave(e.target.value)} />
      <div className="fila">
        <label className="boton" onClick={() => pausarBloqueo()}>Abrir archivo<input type="file" accept=".txt,.pem,text/plain" hidden onChange={(e) => leerArchivo(e.target.files?.[0])} /></label>
        <button className="boton primario" disabled={!clave.trim()} onClick={async () => {
          try {
            await importarClavePublica(clave)
            const h = await huellaClave(clave)
            await set({ clavePublicaDespacho: limpiarClave(clave), huellaClavePublica: h })
            setMsgClave(`Clave instalada. Huella ${h}: comprueba que coincide con la del micro PC.`); setClave('')
          } catch { setMsgClave('Ese texto no es una clave pública P-256 válida.') }
        }}>Instalar clave</button>
      </div>
      <span className="pequeno">La lectura por código QR llega con la cámara, en la Entrega 3.</span>
      {msgClave && <span className="pequeno">{msgClave}</span>}

      <h3>Seguridad</h3>
      <Campo etiqueta="Bloqueo automático sin uso"><Contador valor={aj.bloqueoMinutos} unidad="min" onCambio={(v) => set({ bloqueoMinutos: Math.min(60, Math.max(1, Number(v) || 5)) })} /></Campo>
      <span className="pequeno">También se bloquea al pasar la app a segundo plano.</span>
      <Interruptor etiqueta="Borrar todos los datos tras 10 PIN fallidos" valor={aj.borrarTras10Fallos} onCambio={async (v) => { await almacen.fijarBorrarTras10(v); await set({ borrarTras10Fallos: v }) }} />
      <Campo etiqueta="Cambiar PIN">
        <input className="entrada" type="password" inputMode="numeric" placeholder="PIN actual" value={pinA} onChange={(e) => setPinA(e.target.value.replace(/\D/g, ''))} />
        <input className="entrada" type="password" inputMode="numeric" placeholder={`PIN nuevo (${PIN_MINIMO}+ dígitos)`} value={pinN} onChange={(e) => setPinN(e.target.value.replace(/\D/g, ''))} />
        <button className="boton" disabled={pinN.length < PIN_MINIMO || !pinA} onClick={async () => {
          try { await almacen.cambiarPin(pinA, pinN); setMsgPin('PIN cambiado.') } catch { setMsgPin('El PIN actual no es correcto.') }
          setPinA(''); setPinN('')
        }}>Cambiar PIN</button>
        {msgPin && <span className="pequeno">{msgPin}</span>}
      </Campo>

      <h3>Pantalla</h3>
      <Campo etiqueta="Tamaño de letra"><Chips opciones={['0.9', '1', '1.15', '1.3']} etiquetas={{ '0.9': 'Pequeña', '1': 'Normal', '1.15': 'Grande', '1.3': 'Muy grande' }} valor={String(aj.tamanoLetra)} onCambio={(v) => v && set({ tamanoLetra: Number(v) })} /></Campo>

      <h3>Almacenamiento</h3>
      <span>Almacenamiento persistente: <b>{persist}</b>{!instalada() && ' · la app no está instalada'}</span>
      {uso && <span className="pequeno">{uso}</span>}
      {persist !== 'concedido' && <div className="aviso ambar">Sin almacenamiento persistente el navegador podría borrar los datos si le falta espacio. Instala la app y exporta al terminar cada guardia.</div>}

      <h3>Zona peligrosa</h3>
      <Campo etiqueta='Para borrar todo, escribe "BORRAR"'>
        <input className="entrada" value={borrar} onChange={(e) => setBorrar(e.target.value)} />
        <button className="boton peligro" disabled={borrar !== 'BORRAR'} onClick={async () => { await almacen.borrarTodo(); location.reload() }}>Borrar todos los datos del dispositivo</button>
      </Campo>
      <span className="pequeno">PATRONUS {VERSION_APP} · Entrega 1</span>
    </div>
  )
}
