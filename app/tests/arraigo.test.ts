import { describe, it, expect } from 'vitest'
import { semaforo, nuevaInstantanea, documentosPendientes, mensajeEncargo, argumentario } from '../src/logica/arraigo'

describe('ficha de arraigo', () => {
  it('semáforo: verde, ámbar, rojo y gris', () => {
    expect(semaforo({ estado: 'si', valores: {}, documentado: true })).toBe('verde')
    expect(semaforo({ estado: 'si', valores: {}, documentado: false })).toBe('ambar')
    expect(semaforo({ estado: 'no', valores: {}, documentado: false })).toBe('rojo')
    expect(semaforo({ estado: 'nc', valores: {}, documentado: false })).toBe('gris')
    expect(semaforo(undefined)).toBe('gris')
  })
  it('las instantáneas copian la anterior sin compartir referencias', () => {
    const a = nuevaInstantanea('comisaria')
    a.factores.domicilio = { estado: 'si', valores: { tipo: 'Alquiler', anos: 5 }, documentado: false }
    const b = nuevaInstantanea('juzgado', a)
    b.factores.domicilio.documentado = true
    expect(a.factores.domicilio.documentado).toBe(false)
    expect(b.id).not.toBe(a.id)
  })
  it('encargo y argumentario', () => {
    const i = nuevaInstantanea('comisaria')
    i.factores.domicilio = { estado: 'si', valores: { tipo: 'Alquiler', anos: 5 }, documentado: false }
    i.factores.trabajo = { estado: 'si', valores: { tipo: 'Indefinido' }, documentado: true }
    i.factores.familia = { estado: 'no', valores: {}, documentado: false }
    i.riesgos.antecedentesDolosos = 'no'
    i.riesgos.requisitorias2a = 2
    i.alternativas = ['Comparecencias periódicas']
    expect(documentosPendientes(i).map((d) => d.id)).toEqual(['domicilio'])
    const m = mensajeEncargo(i, { abogado: 'Abogado Ficticio', cliente: 'Cliente Ficticio', lugar: 'Ciutat de la Justícia', cuando: 'hoy a las 10:00', idioma: 'es' })
    expect(m).toContain('Contrato de alquiler')
    expect(m).not.toMatch(/[“”«»]/)
    expect(mensajeEncargo(i, { abogado: 'A', cliente: 'C', lugar: '', cuando: '', idioma: 'ca' })).toContain('Bon dia')
    const a = argumentario(i)
    expect(a.favor.join('|')).toContain('Domicilio: Alquiler, 5 años (declarado, sin documento)')
    expect(a.favor.join('|')).toContain('Trabajo: Indefinido (acreditado)')
    expect(a.favor.join('|')).toContain('Sin antecedentes no cancelados')
    expect(a.riesgos).toEqual(['Requisitorias en los dos últimos años: 2'])
  })
})
