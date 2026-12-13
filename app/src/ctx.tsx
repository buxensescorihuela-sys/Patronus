// Contexto de la app: repositorio, catálogos, deshacer.
import { createContext, useContext, useSyncExternalStore } from 'react'
import type { Almacen, Tipo } from './db/almacen'
import type { Repo } from './logica/repo'
import delitos from './catalogos/delitos.json'
import cuerpos from './catalogos/cuerpos.json'
import nacionalidades from './catalogos/nacionalidades.json'
import idiomas from './catalogos/idiomas.json'
import type { OpcionCatalogo } from './ui/controles'

export interface Ctx { repo: Repo; almacen: Almacen; ir: (ruta: string) => void }
export const AppCtx = createContext<Ctx>(null as unknown as Ctx)

export function useApp() {
  const c = useContext(AppCtx)
  useSyncExternalStore((f) => c.almacen.suscribir(f), () => c.almacen.version)
  return c
}

// ---------- Deshacer (por pantalla) ----------
type Paso = { tipo: Tipo; previo: { id: string } }
let pila: Paso[] = []
const oyentesPila = new Set<() => void>()
export const deshacerDisponible = () => pila.length > 0
export function vaciarDeshacer() { pila = []; oyentesPila.forEach((f) => f()) }
let ultimo = { id: '', t: 0 }
export function apuntarDeshacer(tipo: Tipo, previo: { id: string } | undefined) {
  if (!previo) return
  // Agrupa las pulsaciones seguidas sobre el mismo registro en un solo paso.
  const ahora = Date.now()
  const agrupa = ultimo.id === previo.id && ahora - ultimo.t < 1500
  ultimo = { id: previo.id, t: ahora }
  if (agrupa) return
  pila.push({ tipo, previo: JSON.parse(JSON.stringify(previo)) })
  if (pila.length > 100) pila.shift()
  oyentesPila.forEach((f) => f())
}
export async function deshacer(almacen: Almacen) {
  const p = pila.pop()
  oyentesPila.forEach((f) => f())
  if (p) await almacen.guardar(p.tipo, p.previo)
}
export function usePilaDeshacer() {
  return useSyncExternalStore((f) => { oyentesPila.add(f); return () => { oyentesPila.delete(f) } }, () => pila.length)
}

// ---------- Catálogos ----------
export const USOS_ID = '00000000-0000-4000-8000-0000000000c1'
export interface RegCatalogo { id: string; usos: Record<string, number>; extra: Record<string, OpcionCatalogo[]>; dependencias: Record<string, string[]> }

export function regCatalogo(a: Almacen): RegCatalogo {
  return a.obtener<RegCatalogo>(USOS_ID) ?? { id: USOS_ID, usos: {}, extra: {}, dependencias: {} }
}
export async function contarUso(a: Almacen, clave: string, nuevo?: { lista: string; op: OpcionCatalogo }) {
  const r = regCatalogo(a)
  const usos = { ...r.usos, [clave]: (r.usos[clave] ?? 0) + 1 }
  const extra = { ...r.extra }
  if (nuevo && !(extra[nuevo.lista] ?? []).some((x) => x.id === nuevo.op.id)) extra[nuevo.lista] = [...(extra[nuevo.lista] ?? []), nuevo.op]
  await a.guardar('catalogo', { ...r, usos, extra }, false)
}
export async function anadirDependencia(a: Almacen, cuerpo: string, dep: string) {
  const r = regCatalogo(a)
  const lista = r.dependencias[cuerpo] ?? []
  if (!lista.includes(dep)) await a.guardar('catalogo', { ...r, dependencias: { ...r.dependencias, [cuerpo]: [...lista, dep] } }, false)
}

export interface DelitoCat { id: string; nombre: string; articulo: string; leve: boolean; grupo: string; campos?: string[]; aviso?: string }
export const DELITOS = delitos as DelitoCat[]

export function opcionesCatalogo(a: Almacen, cual: string, cuerpo?: string): OpcionCatalogo[] {
  const r = regCatalogo(a)
  const extra = r.extra[cual] ?? []
  switch (cual) {
    case 'nacionalidades': return [...nacionalidades.map((n) => ({ id: n.nombre, nombre: n.nombre, detalle: n.id })), ...extra]
    case 'idiomas': return [...idiomas.map((n) => ({ id: n.nombre, nombre: n.nombre })), ...extra]
    case 'cuerpos': return [...cuerpos.map((c) => ({ id: c.nombre, nombre: c.nombre })), ...extra]
    case 'dependencias': {
      const base = cuerpos.find((c) => c.nombre === cuerpo)?.dependencias ?? []
      const propias = r.dependencias[cuerpo ?? ''] ?? []
      return [...base, ...propias].map((d) => ({ id: d, nombre: d }))
    }
    case 'delitos': return [...DELITOS.map((d) => ({ id: d.id, nombre: d.nombre, detalle: `art. ${d.articulo} CP${d.leve ? ' · leve' : ''}`, grupo: d.grupo })), ...extra.map((e) => ({ ...e, grupo: 'Añadidos' }))]
    default: return extra
  }
}

// ---------- Pausa del bloqueo al compartir o elegir archivos ----------
// El menú de compartir pasa la app a segundo plano: sin esta pausa se bloquearía a mitad.
let pausaHasta = 0
export const pausarBloqueo = (ms = 90_000) => { pausaHasta = Date.now() + ms }
export const bloqueoPausado = () => Date.now() < pausaHasta
