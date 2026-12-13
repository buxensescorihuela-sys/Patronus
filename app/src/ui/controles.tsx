// Controles táctiles: casillas antes que teclado.
import { useMemo, useState, type ReactNode } from 'react'
import type { Tri } from '../model/schema'
import { isoLocal } from '../logica/tiempos'

export function Chips(p: { opciones: string[]; valor: unknown; multiple?: boolean; etiquetas?: Record<string, string>; onCambio: (v: unknown) => void }) {
  const sel = p.multiple ? ((p.valor as string[]) ?? []) : [p.valor]
  return (
    <div className="chips" role="group">
      {p.opciones.map((o) => {
        const on = sel.includes(o)
        return (
          <button key={o} type="button" className="chip" aria-pressed={on}
            onClick={() => {
              if (p.multiple) p.onCambio(on ? sel.filter((x) => x !== o) : [...sel, o])
              else p.onCambio(on ? '' : o)
            }}>
            {p.etiquetas?.[o] ?? o}
          </button>
        )
      })}
    </div>
  )
}

export function Seg(p: { opciones: string[]; valor: unknown; etiquetas?: Record<string, string>; onCambio: (v: string) => void; tri?: boolean }) {
  return (
    <div className={'seg' + (p.tri ? ' tri' : '')} role="group">
      {p.opciones.map((o) => (
        <button key={o} type="button" data-v={o} aria-pressed={p.valor === o} onClick={() => p.onCambio(p.valor === o ? '' : o)}>
          {p.etiquetas?.[o] ?? o}
        </button>
      ))}
    </div>
  )
}

export const TriEstado = (p: { valor: Tri | null | undefined | ''; onCambio: (v: Tri | null) => void }) => (
  <Seg tri opciones={['si', 'no', 'nc']} etiquetas={{ si: 'Sí', no: 'No', nc: 'No consta' }} valor={p.valor} onCambio={(v) => p.onCambio((v || null) as Tri | null)} />
)
export const SiNo = (p: { valor: unknown; onCambio: (v: string) => void }) => (
  <Seg opciones={['si', 'no']} etiquetas={{ si: 'Sí', no: 'No' }} valor={p.valor} onCambio={p.onCambio} />
)

/** Fecha y hora con botón "Ahora". Guarda ISO con desfase local. */
export function FechaHora(p: { valor: unknown; onCambio: (v: string) => void; soloFecha?: boolean }) {
  const v = typeof p.valor === 'string' ? p.valor : ''
  const local = p.soloFecha ? v.slice(0, 10) : v ? isoLocal(new Date(v)).slice(0, 16) : ''
  return (
    <div className="fechahora">
      <input className="entrada" type={p.soloFecha ? 'date' : 'datetime-local'} value={local}
        onChange={(e) => p.onCambio(e.target.value ? (p.soloFecha ? e.target.value : isoLocal(new Date(e.target.value))) : '')} />
      {!p.soloFecha && <button type="button" className="boton" onClick={() => p.onCambio(isoLocal())}>Ahora</button>}
    </div>
  )
}

export function Contador(p: { valor: unknown; onCambio: (v: number | '') => void; paso?: number; unidad?: string }) {
  const n = typeof p.valor === 'number' ? p.valor : ''
  const paso = p.paso ?? 1
  return (
    <div className="contador">
      <button type="button" aria-label="Menos" onClick={() => p.onCambio(Math.max(0, (Number(n) || 0) - paso))}>−</button>
      <input className="entrada" inputMode="decimal" value={n} onChange={(e) => p.onCambio(e.target.value === '' ? '' : Number(e.target.value.replace(',', '.')) || 0)} />
      <button type="button" aria-label="Más" onClick={() => p.onCambio((Number(n) || 0) + paso)}>+</button>
      {p.unidad && <span className="pequeno">{p.unidad}</span>}
    </div>
  )
}

export function Interruptor(p: { etiqueta: ReactNode; valor: boolean; onCambio: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={p.valor} className="interruptor" onClick={() => p.onCambio(!p.valor)}
      style={{ border: 0, background: 'transparent', width: '100%', textAlign: 'left' }}>
      <span>{p.etiqueta}</span><span className="pista" />
    </button>
  )
}

export function TextoLargo(p: { valor: unknown; onCambio: (v: string) => void; frases?: string[] }) {
  const v = typeof p.valor === 'string' ? p.valor : ''
  return (
    <div className="pila" style={{ gap: 8 }}>
      {p.frases && (
        <div className="chips">
          {p.frases.map((f) => (
            <button key={f} type="button" className="chip" onClick={() => p.onCambio((v ? v.trimEnd() + ' ' : '') + f)}>{f.replace(/: $/, '…')}</button>
          ))}
        </div>
      )}
      <textarea className="entrada" value={v} onChange={(e) => p.onCambio(e.target.value)} placeholder="Escribe o usa el micrófono del teclado" />
    </div>
  )
}

export interface OpcionCatalogo { id: string; nombre: string; detalle?: string; grupo?: string }

/** Hoja inferior a pantalla completa con buscador; los más usados, arriba. */
export function HojaCatalogo(p: {
  titulo: string; opciones: OpcionCatalogo[]; seleccion: string[]; multiple?: boolean; usos?: Record<string, number>
  onElegir: (o: OpcionCatalogo) => void; onCerrar: () => void; permitirOtro?: boolean
}) {
  const [q, setQ] = useState('')
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const lista = useMemo(() => {
    const n = norm(q)
    const f = p.opciones.filter((o) => !n || norm(o.nombre + ' ' + (o.detalle ?? '')).includes(n))
    const usos = p.usos ?? {}
    const top = q ? [] : f.filter((o) => (usos[o.id] ?? 0) > 0).sort((a, b) => (usos[b.id] ?? 0) - (usos[a.id] ?? 0)).slice(0, 6)
    return { top, f }
  }, [q, p.opciones, p.usos])
  const op = (o: OpcionCatalogo, k: string) => (
    <button key={k} type="button" className="op" aria-pressed={p.seleccion.includes(o.id)} onClick={() => p.onElegir(o)}>
      {o.nombre}{o.detalle && <span className="pequeno"> · {o.detalle}</span>}
    </button>
  )
  let grupoPrevio = ''
  return (
    <div className="hoja-fondo" onClick={p.onCerrar}>
      <div className="hoja" role="dialog" aria-label={p.titulo} onClick={(e) => e.stopPropagation()}>
        <div className="cab">
          <input className="entrada" autoFocus placeholder={`Buscar: ${p.titulo.toLowerCase()}`} value={q} onChange={(e) => setQ(e.target.value)} />
          <button type="button" className="boton" onClick={p.onCerrar}>{p.multiple ? 'Listo' : 'Cerrar'}</button>
        </div>
        <div className="lista">
          {lista.top.length > 0 && <div className="grupo">Más usados</div>}
          {lista.top.map((o) => op(o, 't' + o.id))}
          {lista.f.map((o) => {
            const cab = o.grupo && o.grupo !== grupoPrevio ? <div className="grupo" key={'g' + o.grupo}>{o.grupo}</div> : null
            grupoPrevio = o.grupo ?? grupoPrevio
            return [cab, op(o, o.id)]
          })}
          {p.permitirOtro && q.trim() && (
            <button type="button" className="op" onClick={() => p.onElegir({ id: 'otro:' + q.trim(), nombre: q.trim() })}>
              Otro: "{q.trim()}" (se añade al catálogo)
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export function Campo(p: { etiqueta: string; falta?: boolean; ayuda?: string; children: ReactNode }) {
  return (
    <div className={'campo' + (p.falta ? ' falta' : '')}>
      <span className="etiqueta">{p.etiqueta}</span>
      {p.children}
      {p.ayuda && <span className="pequeno">{p.ayuda}</span>}
    </div>
  )
}
