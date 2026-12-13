// Cifrado en reposo y cifrado de paquetes, solo con WebCrypto.
// - Datos locales: AES-GCM 256 con una clave maestra aleatoria.
// - La clave maestra se guarda envuelta con una clave derivada del PIN
//   (PBKDF2-SHA-256, 600.000 iteraciones como mínimo, sal aleatoria).
// - Paquetes: cifrado híbrido ECDH P-256 efímero + HKDF-SHA-256 + AES-256-GCM
//   con la clave pública del despacho. Solo el micro PC puede abrirlos.

export const PBKDF2_ITERACIONES = 600_000
const te = new TextEncoder()
const td = new TextDecoder()
const subtle = () => globalThis.crypto.subtle

export const aleatorio = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n))

export function aB64(b: Uint8Array): string {
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}
export function deB64(s: string): Uint8Array {
  const bin = atob(s.replace(/\s+/g, ''))
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}
const buf = (u: Uint8Array) => u as unknown as BufferSource

// ---------- Clave maestra y PIN ----------

export interface ClaveEnvuelta {
  sal: string // base64
  iteraciones: number
  iv: string // base64
  envuelta: string // base64: clave maestra cifrada con la clave del PIN
}

async function claveDePin(pin: string, sal: Uint8Array, iteraciones: number): Promise<CryptoKey> {
  const base = await subtle().importKey('raw', buf(te.encode(pin)), 'PBKDF2', false, ['deriveKey'])
  return subtle().deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: buf(sal), iterations: iteraciones },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey'],
  )
}

/** Crea la clave maestra y la devuelve junto a su versión envuelta con el PIN. */
export async function crearClaveMaestra(pin: string, iteraciones = PBKDF2_ITERACIONES) {
  const maestra = await subtle().generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
  const envuelta = await envolver(maestra, pin, iteraciones)
  // Copia no exportable para el uso diario.
  const uso = await desenvolver(envuelta, pin)
  return { maestra: uso, envuelta }
}

async function envolver(maestra: CryptoKey, pin: string, iteraciones: number): Promise<ClaveEnvuelta> {
  const sal = aleatorio(16)
  const iv = aleatorio(12)
  const kek = await claveDePin(pin, sal, iteraciones)
  const w = new Uint8Array(await subtle().wrapKey('raw', maestra, kek, { name: 'AES-GCM', iv: buf(iv) }))
  return { sal: aB64(sal), iteraciones, iv: aB64(iv), envuelta: aB64(w) }
}

/** Desenvuelve la clave maestra. Lanza error si el PIN no es correcto. */
export async function desenvolver(e: ClaveEnvuelta, pin: string, extraible = false): Promise<CryptoKey> {
  const kek = await claveDePin(pin, deB64(e.sal), e.iteraciones)
  return subtle().unwrapKey(
    'raw',
    buf(deB64(e.envuelta)),
    kek,
    { name: 'AES-GCM', iv: buf(deB64(e.iv)) },
    { name: 'AES-GCM', length: 256 },
    extraible,
    ['encrypt', 'decrypt'],
  )
}

/** Cambia el PIN sin tocar los datos: solo se vuelve a envolver la clave maestra. */
export async function cambiarPin(e: ClaveEnvuelta, pinActual: string, pinNuevo: string) {
  const maestra = await desenvolver(e, pinActual, true)
  return envolver(maestra, pinNuevo, Math.max(e.iteraciones, PBKDF2_ITERACIONES))
}

// ---------- Cifrado de registros ----------

/** Cifra bytes: devuelve iv (12) + texto cifrado con etiqueta GCM. */
export async function cifrarBytes(clave: CryptoKey, datos: Uint8Array): Promise<Uint8Array> {
  const iv = aleatorio(12)
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: buf(iv) }, clave, buf(datos)))
  const out = new Uint8Array(12 + ct.length)
  out.set(iv, 0)
  out.set(ct, 12)
  return out
}

export async function descifrarBytes(clave: CryptoKey, datos: Uint8Array): Promise<Uint8Array> {
  const iv = datos.subarray(0, 12)
  const ct = datos.subarray(12)
  return new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: buf(iv) }, clave, buf(ct)))
}

export const cifrarJSON = (clave: CryptoKey, obj: unknown) => cifrarBytes(clave, te.encode(JSON.stringify(obj)))
export const descifrarJSON = async <T>(clave: CryptoKey, datos: Uint8Array): Promise<T> =>
  JSON.parse(td.decode(await descifrarBytes(clave, datos))) as T

export async function sha256Hex(datos: Uint8Array | string): Promise<string> {
  const b = typeof datos === 'string' ? te.encode(datos) : datos
  const h = new Uint8Array(await subtle().digest('SHA-256', buf(b)))
  return Array.from(h, (x) => x.toString(16).padStart(2, '0')).join('')
}

// ---------- Paquetes para el micro PC ----------

export const CABECERA_PAQUETE = '-----PATRONUS PAQUETE v1-----'
export const PIE_PAQUETE = '-----FIN PATRONUS PAQUETE-----'
const INFO_HKDF = te.encode('PATRONUS paquete v1')

/** Importa la clave pública del despacho (SPKI en base64, P-256). */
export async function importarClavePublica(spkiB64: string): Promise<CryptoKey> {
  const k = await subtle().importKey('spki', buf(deB64(limpiarClave(spkiB64))), { name: 'ECDH', namedCurve: 'P-256' }, true, [])
  return k
}

/** Acepta el texto PEM o el base64 pelado. */
export function limpiarClave(texto: string): string {
  return texto
    .replace(/-----BEGIN PUBLIC KEY-----/g, '')
    .replace(/-----END PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '')
}

/** Huella legible de la clave pública: SHA-256 del SPKI, 16 primeros caracteres en grupos de 4. */
export async function huellaClave(spkiB64: string): Promise<string> {
  const h = await sha256Hex(deB64(limpiarClave(spkiB64)))
  return h.slice(0, 16).toUpperCase().match(/.{4}/g)!.join(' ')
}

/** Cifra un ZIP para el despacho y lo devuelve como texto armado (compartible como .txt). */
export async function cifrarPaquete(spkiB64: string, zip: Uint8Array): Promise<string> {
  const pub = await importarClavePublica(spkiB64)
  const eph = await subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const secreto = await subtle().deriveBits({ name: 'ECDH', public: pub }, eph.privateKey, 256)
  const hk = await subtle().importKey('raw', secreto, 'HKDF', false, ['deriveKey'])
  const sal = aleatorio(32)
  const aes = await subtle().deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: buf(sal), info: buf(INFO_HKDF) },
    hk,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  )
  const iv = aleatorio(12)
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: buf(iv) }, aes, buf(zip)))
  const epk = new Uint8Array(await subtle().exportKey('raw', eph.publicKey))
  const cuerpo = JSON.stringify({ v: 1, alg: 'ECDH-P256+HKDF-SHA256+A256GCM', epk: aB64(epk), sal: aB64(sal), iv: aB64(iv), ct: aB64(ct) })
  const b64 = aB64(te.encode(cuerpo)).match(/.{1,76}/g)!.join('\n')
  return `${CABECERA_PAQUETE}\n${b64}\n${PIE_PAQUETE}\n`
}

/** Código de recibo: 8 primeros caracteres del SHA-256 del texto del paquete. */
export const codigoRecibo = async (paquete: string) => (await sha256Hex(paquete)).slice(0, 8).toUpperCase()
