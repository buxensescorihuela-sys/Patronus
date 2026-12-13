// Contadores de la asistencia en comisaría (tiempo natural) y edad.
// - Comparecencia del abogado: 3 horas desde el encargo (art. 520.5 LECrim).
// - Detención: 72 horas como máximo (art. 520.1 LECrim); avisos a las 48 h y 66 h.

export const H = 3600_000

export type Nivel = 'ok' | 'aviso' | 'urgente' | 'vencido'

export interface Contador {
  inicio: number
  vence: number
  restanteMs: number
  nivel: Nivel
  texto: string
}

export function formatoRestante(ms: number): string {
  const neg = ms < 0
  const t = Math.abs(ms)
  const h = Math.floor(t / H)
  const m = Math.floor((t % H) / 60_000)
  const s = `${h} h ${String(m).padStart(2, '0')} min`
  return neg ? `vencido hace ${s}` : `quedan ${s}`
}

export function contador3h(avisoISO: string | undefined | null, llegadaISO?: string | null, ahora = Date.now()): Contador | null {
  if (!avisoISO) return null
  const inicio = Date.parse(avisoISO)
  const vence = inicio + 3 * H
  // Si ya ha llegado, el contador se congela en la llegada.
  const ref = llegadaISO ? Date.parse(llegadaISO) : ahora
  const restanteMs = vence - ref
  let nivel: Nivel = 'ok'
  if (restanteMs <= 0) nivel = 'vencido'
  else if (restanteMs <= 30 * 60_000) nivel = 'urgente'
  else if (restanteMs <= H) nivel = 'aviso'
  const texto = llegadaISO ? (restanteMs >= 0 ? 'Llegada en plazo' : 'Llegada fuera de plazo') : formatoRestante(restanteMs)
  return { inicio, vence, restanteMs, nivel: llegadaISO && restanteMs >= 0 ? 'ok' : nivel, texto }
}

export function contador72h(detencionISO: string | undefined | null, ahora = Date.now()): Contador | null {
  if (!detencionISO) return null
  const inicio = Date.parse(detencionISO)
  const vence = inicio + 72 * H
  const restanteMs = vence - ahora
  const transcurrido = ahora - inicio
  let nivel: Nivel = 'ok'
  if (restanteMs <= 0) nivel = 'vencido'
  else if (transcurrido >= 66 * H) nivel = 'urgente'
  else if (transcurrido >= 48 * H) nivel = 'aviso'
  return { inicio, vence, restanteMs, nivel, texto: formatoRestante(restanteMs) }
}

/** Edad cumplida en una fecha (por defecto, hoy). Fecha de nacimiento AAAA-MM-DD. */
export function edad(fechaNac: string | undefined | null, hoy = new Date()): number | null {
  if (!fechaNac || !/^\d{4}-\d{2}-\d{2}$/.test(fechaNac)) return null
  const [a, m, d] = fechaNac.split('-').map(Number)
  let e = hoy.getFullYear() - a
  if (hoy.getMonth() + 1 < m || (hoy.getMonth() + 1 === m && hoy.getDate() < d)) e--
  return e
}

export const esMenor = (fechaNac: string | undefined | null, hoy?: Date) => {
  const e = edad(fechaNac, hoy)
  return e !== null && e < 18
}

/** Fecha y hora local en formato ISO con desfase (Europe/Madrid si el dispositivo está en esa zona). */
export function isoLocal(d = new Date()): string {
  const off = -d.getTimezoneOffset()
  const sg = off >= 0 ? '+' : '-'
  const p = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${sg}${p(off / 60)}:${p(off % 60)}`
}

export const hoyLocal = (d = new Date()) => isoLocal(d).slice(0, 10)
