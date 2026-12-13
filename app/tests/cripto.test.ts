import { describe, it, expect } from 'vitest'
import { PBKDF2_ITERACIONES, crearClaveMaestra, desenvolver, cifrarJSON, descifrarJSON, cifrarPaquete, deB64, aB64, huellaClave, codigoRecibo, CABECERA_PAQUETE } from '../src/crypto/cripto'

const subtle = crypto.subtle

/** Descifrado de referencia (lo mismo que hará el importador Python). */
export async function abrirPaquete(texto: string, privada: CryptoKey): Promise<Uint8Array> {
  const b64 = texto.split('\n').filter((l) => l && !l.startsWith('-----')).join('')
  const j = JSON.parse(new TextDecoder().decode(deB64(b64)))
  const epk = await subtle.importKey('raw', deB64(j.epk) as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const bits = await subtle.deriveBits({ name: 'ECDH', public: epk }, privada, 256)
  const hk = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey'])
  const aes = await subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: deB64(j.sal) as BufferSource, info: new TextEncoder().encode('PATRONUS paquete v1') }, hk, { name: 'AES-GCM', length: 256 }, false, ['decrypt'])
  return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: deB64(j.iv) as BufferSource }, aes, deB64(j.ct) as BufferSource))
}

describe('cifrado en reposo', () => {
  it('usa 600.000 iteraciones como mínimo', () => { expect(PBKDF2_ITERACIONES).toBeGreaterThanOrEqual(600_000) })
  it('cifra y descifra; el PIN incorrecto falla', async () => {
    const { maestra, envuelta } = await crearClaveMaestra('12345678', 1000)
    const ct = await cifrarJSON(maestra, { nombre: 'Ficticio Pérez' })
    expect(new TextDecoder().decode(ct)).not.toContain('Ficticio')
    expect(await descifrarJSON(maestra, ct)).toEqual({ nombre: 'Ficticio Pérez' })
    const otra = await desenvolver(envuelta, '12345678')
    expect(await descifrarJSON(otra, ct)).toEqual({ nombre: 'Ficticio Pérez' })
    await expect(desenvolver(envuelta, '87654321')).rejects.toThrow()
  })
  it('la clave de uso no es exportable', async () => {
    const { maestra } = await crearClaveMaestra('12345678', 1000)
    expect(maestra.extractable).toBe(false)
  })
})

describe('paquete cifrado', () => {
  it('solo lo abre la clave privada del despacho', async () => {
    const par = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
    const spki = aB64(new Uint8Array(await subtle.exportKey('spki', par.publicKey)))
    const datos = new TextEncoder().encode('contenido del zip ficticio')
    const texto = await cifrarPaquete(spki, datos)
    expect(texto.startsWith(CABECERA_PAQUETE)).toBe(true)
    expect(await abrirPaquete(texto, par.privateKey)).toEqual(datos)
    const otro = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
    await expect(abrirPaquete(texto, otro.privateKey)).rejects.toThrow()
    expect(await huellaClave(spki)).toMatch(/^[0-9A-F]{4}( [0-9A-F]{4}){3}$/)
    expect(await codigoRecibo(texto)).toMatch(/^[0-9A-F]{8}$/)
  })
})
