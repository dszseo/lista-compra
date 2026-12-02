import Dexie, { type Table } from 'dexie'
import { signal } from '@preact/signals'
import { COLECCIONES, DEL_USUARIO, type Col, type Colecciones } from './tipos'

/**
 * Datos de la app. Todo se guarda en el móvil (IndexedDB) para que funcione sin
 * cobertura, y se sincroniza con el servidor: lo que cambia aquí va a una cola
 * («outbox») que se envía en cuanto hay conexión; lo que cambia en el servidor
 * (tickets, recetas nuevas) llega con cada sincronización. Si dos cambios chocan,
 * gana el más reciente.
 */

interface FilaDoc { col: Col; id: string; data: unknown; ts: number }
interface FilaCola { n?: number; col: Col; id: string; data: unknown; borrado: boolean; ts: number }
interface FilaMeta { k: string; v: unknown }

class BD extends Dexie {
  docs!: Table<FilaDoc, [Col, string]>
  cola!: Table<FilaCola, number>
  meta!: Table<FilaMeta, string>
  constructor() {
    super('lista-compra')
    this.version(1).stores({ docs: '[col+id], col', cola: '++n, [col+id]', meta: 'k' })
  }
}

export const bd = new BD()

const vacio = (): Colecciones => Object.fromEntries(COLECCIONES.map((c) => [c, {}])) as unknown as Colecciones

export const datos = signal<Colecciones>(vacio())
export const cargado = signal(false)
export const errorCarga = signal<string | null>(null)

// ---------- configuración del servidor (solo en el móvil) ----------
export interface Config { url: string; clave: string }
const CLAVE_CONF = 'lc-config'

export function leeConfig(): Config | null {
  try {
    const c = JSON.parse(localStorage.getItem(CLAVE_CONF) || 'null')
    return c && typeof c.url === 'string' && typeof c.clave === 'string' ? c : null
  } catch {
    return null
  }
}
export const config = signal<Config | null>(leeConfig())

export function guardaConfig(c: Config | null): void {
  if (c) localStorage.setItem(CLAVE_CONF, JSON.stringify(c))
  else localStorage.removeItem(CLAVE_CONF)
  config.value = c
}

/** Valida una dirección de servidor: solo https. */
export function urlValida(u: string): boolean {
  try {
    return new URL(u).protocol === 'https:'
  } catch {
    return false
  }
}

export async function api(ruta: string, init: RequestInit = {}, c = config.value): Promise<Response> {
  if (!c) throw new Error('sin configurar')
  const headers = new Headers(init.headers)
  headers.set('X-Clave', c.clave)
  if (init.body) headers.set('Content-Type', 'application/json')
  return fetch(c.url.replace(/\/+$/, '') + ruta, { ...init, headers, cache: 'no-store', referrerPolicy: 'no-referrer' })
}

// ---------- lectura y escritura locales ----------
export async function carga(): Promise<void> {
  try {
    const filas = await bd.docs.toArray()
    const d = vacio()
    for (const f of filas) (d[f.col] as Record<string, unknown>)[f.id] = f.data
    datos.value = d
  } catch (e) {
    errorCarga.value = e instanceof Error ? e.message : String(e)
  } finally {
    cargado.value = true
  }
}

function aplicaLocal(col: Col, id: string, data: unknown | null): void {
  const actual = datos.value
  const copia = { ...(actual[col] as Record<string, unknown>) }
  if (data == null) delete copia[id]
  else copia[id] = data
  datos.value = { ...actual, [col]: copia }
}

/** Cambia varios documentos de una vez (una sola actualización de pantalla). */
export function escribe(cambios: { col: Col; id: string; data: unknown | null }[]): void {
  const ts = Date.now()
  const nuevo = { ...datos.value }
  for (const ch of cambios) {
    if (!DEL_USUARIO.includes(ch.col)) throw new Error(`No se puede escribir en ${ch.col}`)
    const copia = { ...(nuevo[ch.col] as Record<string, unknown>) }
    if (ch.data == null) delete copia[ch.id]
    else copia[ch.id] = ch.data
    ;(nuevo as Record<string, unknown>)[ch.col] = copia
  }
  datos.value = nuevo
  bd.transaction('rw', bd.docs, bd.cola, async () => {
    for (const ch of cambios) {
      if (ch.data == null) await bd.docs.delete([ch.col, ch.id])
      else await bd.docs.put({ col: ch.col, id: ch.id, data: ch.data, ts })
      await bd.cola.add({ col: ch.col, id: ch.id, data: ch.data, borrado: ch.data == null, ts })
    }
  }).catch((e) => (estadoSync.value = { estado: 'error', texto: 'No se ha podido guardar en el móvil: ' + e }))
  programaSync(800)
}

export const pon = (col: Col, id: string, data: unknown) => escribe([{ col, id, data }])
export const quita = (col: Col, id: string) => escribe([{ col, id, data: null }])

/** Foto de unos documentos para poder deshacer. */
export function foto(refs: [Col, string][]): { col: Col; id: string; data: unknown | null }[] {
  return refs.map(([col, id]) => ({ col, id, data: (datos.value[col] as Record<string, unknown>)[id] ?? null }))
}

// ---------- sincronización ----------
export const estadoSync = signal<{ estado: 'ok' | 'sin-conexion' | 'clave' | 'error' | 'enviando'; texto?: string; fecha?: number }>({ estado: 'ok' })
let temporizador: ReturnType<typeof setTimeout> | undefined
let enCurso: Promise<void> | null = null

export function programaSync(ms = 0): void {
  if (temporizador) clearTimeout(temporizador)
  temporizador = setTimeout(() => void sincroniza(), ms)
}

export function sincroniza(): Promise<void> {
  if (!config.value) return Promise.resolve()
  if (enCurso) return enCurso.then(() => sincroniza())
  enCurso = hazSync().finally(() => (enCurso = null))
  return enCurso
}

async function hazSync(): Promise<void> {
  const desde = ((await bd.meta.get('rev'))?.v as number) || 0
  const cola = await bd.cola.toArray()
  estadoSync.value = { ...estadoSync.value, estado: 'enviando' }
  let r: Response
  try {
    r = await api('/sync', { method: 'POST', body: JSON.stringify({ desde, cambios: cola.map(({ n: _n, ...c }) => c) }) })
  } catch {
    estadoSync.value = { estado: 'sin-conexion', fecha: estadoSync.value.fecha }
    return
  }
  if (r.status === 401) {
    estadoSync.value = { estado: 'clave', texto: 'El servidor no acepta la clave.' }
    return
  }
  if (!r.ok) {
    estadoSync.value = { estado: 'error', texto: `El servidor ha contestado ${r.status}.`, fecha: estadoSync.value.fecha }
    return
  }
  const res = (await r.json()) as { rev: number; docs: { col: Col; id: string; data: unknown; borrado: boolean; ts: number }[] }
  const enviados = cola.map((c) => c.n!).filter((n) => n != null)
  await bd.transaction('rw', bd.docs, bd.cola, bd.meta, async () => {
    await bd.cola.bulkDelete(enviados)
    const pendientes = await bd.cola.toArray() // cambios hechos mientras se enviaba
    for (const d of res.docs) {
      if (!COLECCIONES.includes(d.col)) continue
      if (pendientes.some((p) => p.col === d.col && p.id === d.id && p.ts >= d.ts)) continue
      if (d.borrado) await bd.docs.delete([d.col, d.id])
      else await bd.docs.put({ col: d.col, id: d.id, data: d.data, ts: d.ts })
      aplicaLocal(d.col, d.id, d.borrado ? null : d.data)
    }
    await bd.meta.put({ k: 'rev', v: res.rev })
  })
  estadoSync.value = { estado: 'ok', fecha: Date.now() }
}

/** Arranque: sincroniza al abrir, al volver a la app, al recuperar conexión y cada minuto. */
export function arrancaSync(): void {
  programaSync(0)
  addEventListener('online', () => programaSync(0))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') programaSync(0)
  })
  setInterval(() => {
    if (document.visibilityState === 'visible') programaSync(0)
  }, 60_000)
}

/** Borra todo lo del móvil (al cambiar de servidor). */
export async function borraLocal(): Promise<void> {
  await bd.transaction('rw', bd.docs, bd.cola, bd.meta, async () => {
    await bd.docs.clear()
    await bd.cola.clear()
    await bd.meta.clear()
  })
  datos.value = vacio()
}

export async function pendientesDeEnviar(): Promise<number> {
  return bd.cola.count()
}
