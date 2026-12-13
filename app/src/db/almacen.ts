// Almacén cifrado sobre IndexedDB (Dexie).
// En IndexedDB solo hay: metadatos no personales (clave envuelta, id del
// dispositivo, contador de intentos) y registros cifrados {id, tipo, datos}.
// Todo lo demás vive descifrado solo en memoria mientras la app está desbloqueada.
import Dexie, { type Table } from 'dexie'
import {
  type ClaveEnvuelta,
  cifrarJSON,
  cifrarBytes,
  crearClaveMaestra,
  descifrarJSON,
  descifrarBytes,
  desenvolver,
  cambiarPin,
} from '../crypto/cripto'

export type Tipo = 'ajustes' | 'guardia' | 'cliente' | 'asunto' | 'asistencia' | 'plazo' | 'escrito' | 'evento' | 'cambio' | 'catalogo' | 'documento' | 'exportacion'

interface RegistroCifrado { id: string; tipo: Tipo; datos: Uint8Array }
interface ArchivoCifrado { id: string; datos: Uint8Array }
interface Meta { k: string; v: unknown }

class BD extends Dexie {
  meta!: Table<Meta, string>
  registros!: Table<RegistroCifrado, string>
  archivos!: Table<ArchivoCifrado, string>
  constructor(nombre = 'patronus') {
    super(nombre)
    // Versión 1 del esquema. Cada cambio futuro añade .version(n).upgrade(...) con su test.
    this.version(1).stores({ meta: 'k', registros: 'id, tipo', archivos: 'id' })
  }
}

export interface Intentos { fallos: number; bloqueadoHasta: number }

export class Almacen {
  bd: BD
  private clave: CryptoKey | null = null
  private cache = new Map<string, { tipo: Tipo; obj: any }>()
  private oyentes = new Set<() => void>()
  version = 0

  constructor(nombre?: string) {
    this.bd = new BD(nombre)
  }

  // ---------- Estado ----------
  get desbloqueado() { return this.clave !== null }
  async configurado() { return !!(await this.bd.meta.get('clave')) }
  async deviceId(): Promise<string> {
    const m = await this.bd.meta.get('deviceId')
    if (m) return m.v as string
    const id = crypto.randomUUID()
    await this.bd.meta.put({ k: 'deviceId', v: id })
    return id
  }
  async intentos(): Promise<Intentos> {
    return ((await this.bd.meta.get('intentos'))?.v as Intentos) ?? { fallos: 0, bloqueadoHasta: 0 }
  }

  /** Preferencia legible estando bloqueada (no es un dato personal). */
  async borrarTras10(): Promise<boolean> { return ((await this.bd.meta.get('borrar10'))?.v as boolean) ?? false }
  async fijarBorrarTras10(v: boolean) { await this.bd.meta.put({ k: 'borrar10', v }) }

  suscribir(f: () => void) { this.oyentes.add(f); return () => { this.oyentes.delete(f) } }
  private avisar() { this.version++; this.oyentes.forEach((f) => f()) }

  // ---------- Configuración y desbloqueo ----------
  async configurar(pin: string, iteraciones?: number) {
    const { maestra, envuelta } = await crearClaveMaestra(pin, iteraciones)
    await this.bd.meta.put({ k: 'clave', v: envuelta })
    this.clave = maestra
    this.cache.clear()
    this.avisar()
  }

  /** Devuelve 'ok', 'pin' (incorrecto), 'espera' (bloqueo temporal) o 'borrado'. */
  async desbloquear(pin: string, borrarTras10: boolean): Promise<'ok' | 'pin' | 'espera' | 'borrado'> {
    const int = await this.intentos()
    if (Date.now() < int.bloqueadoHasta) return 'espera'
    const env = (await this.bd.meta.get('clave'))?.v as ClaveEnvuelta
    try {
      this.clave = await desenvolver(env, pin)
    } catch {
      const fallos = int.fallos + 1
      if (borrarTras10 && fallos >= 10) { await this.borrarTodo(); return 'borrado' }
      // Espera creciente: a partir del 3.er fallo, 2^(n-3) × 15 s, con tope de 1 hora.
      const espera = fallos >= 3 ? Math.min(3600_000, 15_000 * 2 ** (fallos - 3)) : 0
      await this.bd.meta.put({ k: 'intentos', v: { fallos, bloqueadoHasta: Date.now() + espera } })
      return 'pin'
    }
    await this.bd.meta.put({ k: 'intentos', v: { fallos: 0, bloqueadoHasta: 0 } })
    await this.cargar()
    return 'ok'
  }

  async cambiarPin(actual: string, nuevo: string) {
    const env = (await this.bd.meta.get('clave'))?.v as ClaveEnvuelta
    await this.bd.meta.put({ k: 'clave', v: await cambiarPin(env, actual, nuevo) })
  }

  bloquear() {
    this.clave = null
    this.cache.clear()
    this.avisar()
  }

  async borrarTodo() {
    this.bloquear()
    await this.bd.delete()
    this.bd = new BD(this.bd.name)
    await this.bd.open()
  }

  private async cargar() {
    this.cache.clear()
    const todos = await this.bd.registros.toArray()
    for (const r of todos) {
      this.cache.set(r.id, { tipo: r.tipo, obj: await descifrarJSON(this.clave!, r.datos) })
    }
    this.avisar()
  }

  private exigir() {
    if (!this.clave) throw new Error('La app está bloqueada')
    return this.clave
  }

  // ---------- Registros ----------
  lista<T>(tipo: Tipo): T[] {
    const out: T[] = []
    for (const v of this.cache.values()) if (v.tipo === tipo) out.push(v.obj as T)
    return out
  }
  obtener<T>(id: string): T | undefined { return this.cache.get(id)?.obj as T | undefined }

  /** Guarda (cifrado) y registra en la bitácora los campos que cambian. */
  async guardar<T extends { id: string }>(tipo: Tipo, obj: T, bitacora = true) {
    const clave = this.exigir()
    const antes = this.cache.get(obj.id)?.obj
    this.cache.set(obj.id, { tipo, obj })
    this.avisar()
    await this.bd.registros.put({ id: obj.id, tipo, datos: await cifrarJSON(clave, obj) })
    if (bitacora && tipo !== 'cambio') {
      const campos = camposCambiados(antes, obj)
      if (campos.length) {
        const c = { id: crypto.randomUUID(), fecha: new Date().toISOString(), entidad: tipo, entidadId: obj.id, campo: campos.join(', ') }
        this.cache.set(c.id, { tipo: 'cambio', obj: c })
        await this.bd.registros.put({ id: c.id, tipo: 'cambio', datos: await cifrarJSON(clave, c) })
      }
    }
  }

  async borrar(id: string) {
    this.cache.delete(id)
    this.avisar()
    await this.bd.registros.delete(id)
    await this.bd.archivos.delete(id)
  }

  // ---------- Archivos (fotos, PDF) ----------
  async guardarArchivo(id: string, datos: Uint8Array) {
    await this.bd.archivos.put({ id, datos: await cifrarBytes(this.exigir(), datos) })
  }
  async leerArchivo(id: string): Promise<Uint8Array | null> {
    const a = await this.bd.archivos.get(id)
    return a ? descifrarBytes(this.exigir(), a.datos) : null
  }
}

/** Lista de rutas (a.b.c) que difieren entre dos objetos. */
export function camposCambiados(a: any, b: any, pre = ''): string[] {
  if (a === undefined) return [pre || '(alta)']
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) || Array.isArray(b)) {
    return JSON.stringify(a) === JSON.stringify(b) ? [] : [pre || '(valor)']
  }
  const out: string[] = []
  const claves = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const k of claves) {
    if (k === 'updatedAt') continue
    out.push(...camposCambiados(a[k] ?? null, b[k] ?? null, pre ? `${pre}.${k}` : k).filter(Boolean))
  }
  return out
}
