import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App'

// Actualizaciones: nunca recarga sola; muestra un aviso y espera a que el usuario acepte.
let actualizarSW: ((recargar?: boolean) => Promise<void>) | null = null
const oyentes = new Set<() => void>()
let hayVersion = false
if ('serviceWorker' in navigator) {
  actualizarSW = registerSW({ onNeedRefresh() { hayVersion = true; oyentes.forEach((f) => f()) } })
}

function Raiz() {
  const [v, setV] = useState(hayVersion)
  useEffect(() => { const f = () => setV(true); oyentes.add(f); return () => { oyentes.delete(f) } }, [])
  return <App hayVersion={v} actualizar={() => actualizarSW?.(true)} />
}

createRoot(document.getElementById('root')!).render(<StrictMode><Raiz /></StrictMode>)
