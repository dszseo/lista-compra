import { signal } from '@preact/signals'
import { api, bd, config } from './store'
import { encaja, palabras } from './texto'
import type { ProdCat } from './tipos'

/**
 * Catálogo entero del Mercadona (índice ligero que sirve el servidor). Se guarda en el
 * móvil y se renueva como mucho cada 12 horas (si no ha cambiado, el servidor contesta
 * 304 y no se descarga nada).
 */

export const catalogo = signal<Map<string, ProdCat>>(new Map())
export const fechaCatalogo = signal<string | null>(null)
let palabrasPorId = new Map<string, string[]>()

function instala(productos: ProdCat[], fecha: string | null) {
  const m = new Map<string, ProdCat>()
  const pal = new Map<string, string[]>()
  for (const p of productos) {
    m.set(p.i, p)
    pal.set(p.i, palabras(p.n))
  }
  palabrasPorId = pal
  catalogo.value = m
  fechaCatalogo.value = fecha
}

export async function cargaCatalogo(): Promise<void> {
  const guardado = (await bd.meta.get('catalogo'))?.v as { etag: string; fecha: string; productos: ProdCat[]; visto: number } | undefined
  if (guardado) instala(guardado.productos, guardado.fecha)
  if (!config.value) return
  if (guardado && Date.now() - guardado.visto < 12 * 3600_000) return
  try {
    const r = await api('/catalogo', { headers: guardado?.etag ? { 'If-None-Match': guardado.etag } : {} })
    if (r.status === 304 && guardado) {
      await bd.meta.put({ k: 'catalogo', v: { ...guardado, visto: Date.now() } })
      return
    }
    if (!r.ok) return
    const j = (await r.json()) as { fecha: string; productos: ProdCat[] }
    instala(j.productos, j.fecha)
    await bd.meta.put({ k: 'catalogo', v: { etag: r.headers.get('ETag') || '', fecha: j.fecha, productos: j.productos, visto: Date.now() } })
  } catch {
    /* sin conexión: se queda el guardado */
  }
}

export function prod(id: string): ProdCat | undefined {
  return id.startsWith('m') ? catalogo.value.get(id.slice(1)) : undefined
}

export function foto(p: ProdCat | undefined, tam = 300): string | null {
  return p?.img ? `https://prod-mercadona.imgix.net/images/${p.img}?fit=crop&h=${tam}&w=${tam}` : null
}

export function enlaceMercadona(id: string): string | null {
  const p = prod(id)
  if (!p) return null
  return `https://tienda.mercadona.es/product/${p.i}/${p.g || ''}`
}

/** Buscador de la tienda del Mercadona con un texto (para lo que no está vinculado a un producto). */
export function buscarEnMercadona(texto: string): string {
  return `https://tienda.mercadona.es/search-results?query=${encodeURIComponent(texto.trim())}`
}

/**
 * Busca en el catálogo. `peso` da prioridad (lo que ya compra, lo revisado…).
 * Devuelve ids con «m» delante.
 */
export function buscaCatalogo(q: string, peso: (id: string) => number = () => 0, max = 8, filtro?: (p: ProdCat) => boolean): string[] {
  const b = palabras(q)
  if (!b.length) return []
  const res: { id: string; s: number }[] = []
  for (const [i, p] of catalogo.value) {
    if (filtro && !filtro(p)) continue
    const w = palabrasPorId.get(i)!
    if (!encaja(b, w)) continue
    let s = peso('m' + i) * 10
    if (w[0]?.startsWith(b[0])) s += 3
    if (b.every((x) => w.includes(x))) s += 2
    s -= w.length * 0.15 // los nombres cortos suelen ser lo genérico («Leche semidesnatada»)
    res.push({ id: 'm' + i, s })
  }
  return res.sort((a, z) => z.s - a.s).slice(0, max).map((r) => r.id)
}
