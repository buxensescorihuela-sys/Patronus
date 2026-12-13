// Configuración inicial (PIN largo) y pantalla de bloqueo.
import { useEffect, useState } from 'react'
import type { Almacen } from '../db/almacen'

export const PIN_MINIMO = 8

function Teclado(p: { valor: string; onCambio: (v: string) => void; onOk: () => void; ok: string; deshabilitado?: boolean }) {
  const t = (k: string) => () => p.onCambio((p.valor + k).slice(0, 20))
  return (
    <>
      <div className="puntos" aria-live="polite" aria-label={`${p.valor.length} dígitos`}>{'•'.repeat(p.valor.length) || ' '}</div>
      <div className="teclado">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => <button key={k} type="button" onClick={t(k)} disabled={p.deshabilitado}>{k}</button>)}
        <button type="button" aria-label="Borrar" onClick={() => p.onCambio(p.valor.slice(0, -1))}>⌫</button>
        <button type="button" onClick={t('0')} disabled={p.deshabilitado}>0</button>
        <button type="button" onClick={p.onOk} disabled={p.deshabilitado || p.valor.length < PIN_MINIMO} aria-label={p.ok}>✓</button>
      </div>
    </>
  )
}

export function Configuracion(p: { almacen: Almacen; onListo: () => void }) {
  const [paso, setPaso] = useState<'aviso' | 'pin' | 'repite' | 'creando'>('aviso')
  const [pin, setPin] = useState('')
  const [rep, setRep] = useState('')
  const [error, setError] = useState('')

  if (paso === 'aviso') {
    return (
      <div className="contenido pila">
        <h1>PATRONUS</h1>
        <p>Fichas de guardia y turno de oficio penal. Todo se guarda cifrado en este dispositivo y funciona sin conexión.</p>
        <div className="aviso rojo pila" style={{ gap: 6 }}>
          <b>Antes de empezar</b>
          <span>Vas a elegir un PIN de {PIN_MINIMO} dígitos o más. Con él se cifra todo.</span>
          <span><b>Si olvidas el PIN, los datos se pierden</b>: nadie puede recuperarlos, tampoco Claude.</span>
          <span>La copia de seguridad real es exportar cada asunto al micro PC. Hazlo al terminar cada guardia.</span>
        </div>
        <button className="boton primario ancho" onClick={() => setPaso('pin')}>Entendido, elegir PIN</button>
      </div>
    )
  }
  if (paso === 'creando') return <div className="contenido pin"><h2>Cifrando…</h2><p className="pequeno">Generando la clave maestra.</p></div>
  const repite = paso === 'repite'
  return (
    <div className="pin">
      <h2>{repite ? 'Repite el PIN' : `Elige un PIN (${PIN_MINIMO}+ dígitos)`}</h2>
      {error && <div className="aviso rojo">{error}</div>}
      <Teclado valor={repite ? rep : pin} onCambio={repite ? setRep : setPin} ok="Aceptar"
        onOk={async () => {
          if (!repite) {
            if (/^(\d)\1+$/.test(pin) || '0123456789012345678'.includes(pin) || '9876543210987654321'.includes(pin)) { setError('Ese PIN es demasiado previsible.'); setPin(''); return }
            setError(''); setPaso('repite'); return
          }
          if (rep !== pin) { setError('No coincide. Vuelve a empezar.'); setPin(''); setRep(''); setPaso('pin'); return }
          setPaso('creando')
          await p.almacen.configurar(pin)
          p.onListo()
        }} />
    </div>
  )
}

export function Bloqueo(p: { almacen: Almacen; borrarTras10: boolean; onListo: () => void }) {
  const [pin, setPin] = useState('')
  const [msg, setMsg] = useState('')
  const [espera, setEspera] = useState(0)
  const [ocupado, setOcupado] = useState(false)
  useEffect(() => {
    const t = setInterval(async () => {
      const i = await p.almacen.intentos()
      setEspera(Math.max(0, Math.ceil((i.bloqueadoHasta - Date.now()) / 1000)))
    }, 1000)
    return () => clearInterval(t)
  }, [p.almacen])
  return (
    <div className="pin">
      <h1>PATRONUS</h1>
      <p className="pequeno">Bloqueada. Introduce el PIN.</p>
      {msg && <div className="aviso rojo">{msg}</div>}
      {espera > 0 && <div className="aviso ambar">Espera {espera} s antes de volver a intentarlo.</div>}
      <Teclado valor={pin} onCambio={setPin} ok="Desbloquear" deshabilitado={espera > 0 || ocupado}
        onOk={async () => {
          setOcupado(true)
          const r = await p.almacen.desbloquear(pin, p.borrarTras10)
          setOcupado(false)
          setPin('')
          if (r === 'ok') p.onListo()
          else if (r === 'espera') setMsg('Demasiados intentos.')
          else if (r === 'borrado') setMsg('Se han borrado los datos tras 10 intentos fallidos.')
          else { const i = await p.almacen.intentos(); setMsg(`PIN incorrecto (${i.fallos} fallos).`) }
        }} />
    </div>
  )
}

/** ¿Está instalada como app? (Android: display-mode standalone; iOS: navigator.standalone) */
export const instalada = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true

export function plataforma(): 'android' | 'ios' | 'otro' {
  const ua = navigator.userAgent
  if (/android/i.test(ua)) return 'android'
  if (/iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document)) return 'ios'
  return 'otro'
}

export function ComoInstalar() {
  const pl = plataforma()
  return (
    <div className="aviso ambar pila" style={{ gap: 6 }}>
      <b>Instálala para usarla con asuntos reales</b>
      {pl === 'android' && <span>En Chrome: menú ⋮ → "Instalar aplicación" (o "Añadir a pantalla de inicio").</span>}
      {pl === 'ios' && <span>En Safari: botón Compartir → "Añadir a pantalla de inicio".</span>}
      {pl === 'otro' && <span>Ábrela en la tablet o el móvil (Chrome en Android, Safari en iPad) e instálala desde el menú del navegador.</span>}
      <span className="pequeno">Sin instalar, el navegador puede borrar los datos: solo se permiten asuntos de prueba.</span>
    </div>
  )
}
