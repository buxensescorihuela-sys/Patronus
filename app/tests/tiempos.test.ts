import { describe, it, expect } from 'vitest'
import { contador3h, contador72h, edad, esMenor, H } from '../src/logica/tiempos'

const t0 = Date.parse('2026-12-13T10:00:00+01:00')
describe('contador de 3 horas (art. 520.5)', () => {
  it('vence a las 3 horas del aviso', () => {
    const c = contador3h('2026-12-13T10:00:00+01:00', null, t0 + H)!
    expect(c.vence).toBe(t0 + 3 * H)
    expect(c.nivel).toBe('ok')
    expect(contador3h('2026-12-13T10:00:00+01:00', null, t0 + 2.6 * H)!.nivel).toBe('urgente')
    expect(contador3h('2026-12-13T10:00:00+01:00', null, t0 + 3.1 * H)!.nivel).toBe('vencido')
  })
  it('se congela al llegar', () => {
    expect(contador3h('2026-12-13T10:00:00+01:00', '2026-12-13T12:00:00+01:00', t0 + 10 * H)!.texto).toBe('Llegada en plazo')
    expect(contador3h('2026-12-13T10:00:00+01:00', '2026-12-13T13:30:00+01:00')!.texto).toBe('Llegada fuera de plazo')
  })
})
describe('contador de 72 horas (art. 520.1)', () => {
  it('avisa a las 48 y a las 66 horas', () => {
    expect(contador72h('2026-12-13T10:00:00+01:00', t0 + 47 * H)!.nivel).toBe('ok')
    expect(contador72h('2026-12-13T10:00:00+01:00', t0 + 48 * H)!.nivel).toBe('aviso')
    expect(contador72h('2026-12-13T10:00:00+01:00', t0 + 66 * H)!.nivel).toBe('urgente')
    expect(contador72h('2026-12-13T10:00:00+01:00', t0 + 72 * H)!.nivel).toBe('vencido')
  })
})
describe('edad', () => {
  it('detecta al menor', () => {
    const hoy = new Date(2026, 11, 13)
    expect(edad('2008-12-13', hoy)).toBe(18)
    expect(edad('2008-12-14', hoy)).toBe(17)
    expect(esMenor('2008-12-14', hoy)).toBe(true)
    expect(esMenor('', hoy)).toBe(false)
  })
})
