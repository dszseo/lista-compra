import { signal } from '@preact/signals'
import { prod } from './catalogo'
import * as L from './logica'
import { datos, escribe, foto } from './store'
import { slug } from './texto'
import { toast } from './toast'
import type { Col, ItemLista } from './tipos'

/** Nombre, zona y si dura meses, para cualquier id (catálogo, despensa o lista). */
export function info(id: string): L.Info {
  const p = prod(id)
  const d = datos.value
  if (p) return { nombre: p.n, zona: p.z, larga: !!p.l, u: p.u, un: p.un }
  const x = d.lista[id] || d.despensa[id] || d.habituales[id]
  if (x) return { nombre: x.nombre, zona: x.zona, larga: !!(x as { larga?: boolean }).larga }
  const rev = d.revisados[id]
  for (const r of Object.values(d.recetas)) {
    const ing = r.ingredientes.find((i) => i.id === id)
    if (ing) return { nombre: rev?.nombre || ing.nombre, zona: 'Otros', larga: ing.cantidad === 0 }
  }
  return { nombre: rev?.nombre || id.replace(/^t-/, '').replace(/-/g, ' '), zona: 'Otros', larga: false }
}

export const nombre = (id: string) => info(id).nombre

/** Aplica cambios y deja deshacerlos desde el aviso. */
export function aplica(cambios: L.Cambio[], aviso?: string): void {
  if (!cambios.length) {
    if (aviso) toast(aviso)
    return
  }
  const antes = foto(cambios.map((c) => [c.col, c.id] as [Col, string]))
  escribe(cambios)
  if (aviso) toast(aviso, () => escribe(antes))
}

const lista = (ids: string[]) => ids.map(nombre).join(', ')

export function añadir(id: string, origen: ItemLista['origen'] = 'manual'): void {
  const { cambios, yaEstaba } = L.añadeALista(id, datos.value, info, origen, Date.now())
  if (yaEstaba) toast(`${nombre(id)} ya está en la lista`)
  else aplica(cambios, `Añadido: ${nombre(id)}`)
}

/** Producto escrito a mano (no está en el catálogo). */
export function añadirTexto(texto: string, zona = 'Otros'): string {
  const t = texto.trim().replace(/\s+/g, ' ')
  const id = 't-' + slug(t)
  const d = datos.value
  if (d.lista[id] && !d.lista[id].cogido) {
    toast(`${t} ya está en la lista`)
    return id
  }
  const item: ItemLista = { nombre: t.charAt(0).toUpperCase() + t.slice(1), zona, cantidad: 1, cogido: false, origen: 'manual', creado: Date.now() }
  aplica([{ col: 'lista', id, data: item }], `Añadido: ${item.nombre}`)
  return id
}

export function añadirVarios(ids: string[], origen: ItemLista['origen']): void {
  const d = datos.value
  const cambios: L.Cambio[] = []
  const nuevos: string[] = []
  for (const id of ids) {
    if (d.lista[id] && !d.lista[id].cogido) continue
    cambios.push({ col: 'lista', id, data: L.nuevoItem(id, info, origen, Date.now()) })
    nuevos.push(id)
  }
  aplica(cambios, nuevos.length ? `Añadido: ${lista(nuevos)}` : 'Ya estaba todo en la lista')
}

export function cambiaItem(id: string, campos: Partial<ItemLista>): void {
  const it = datos.value.lista[id]
  if (it) escribe([{ col: 'lista', id, data: { ...it, ...campos } }])
}

/**
 * Vincula un producto escrito a mano (t-…) con el suyo del catálogo (m…): pasa su sitio en la
 * lista, la despensa y «lo de siempre» al producto del Mercadona, que ya trae su enlace.
 */
export function vincular(desde: string, hacia: string): void {
  if (desde === hacia || !hacia.startsWith('m')) return
  const d = datos.value
  const i = info(hacia)
  const cambios: L.Cambio[] = []
  const it = d.lista[desde]
  if (it) {
    const ya = d.lista[hacia]
    const cantidad = ya && !ya.cogido ? ya.cantidad + it.cantidad : it.cantidad
    cambios.push({ col: 'lista', id: hacia, data: { ...it, ...(ya && !ya.cogido ? ya : {}), nombre: i.nombre, zona: i.zona, cantidad } })
    cambios.push({ col: 'lista', id: desde, data: null })
  }
  const de = d.despensa[desde]
  if (de && !d.despensa[hacia]) cambios.push({ col: 'despensa', id: hacia, data: { ...de, nombre: i.nombre, zona: i.zona, larga: i.larga } })
  if (de) cambios.push({ col: 'despensa', id: desde, data: null })
  if (d.habituales[desde]) {
    cambios.push({ col: 'habituales', id: hacia, data: { nombre: i.nombre, zona: i.zona } })
    cambios.push({ col: 'habituales', id: desde, data: null })
  }
  aplica(cambios, `Vinculado: ${i.nombre}`)
}

export function quitarDeLista(id: string): void {
  aplica([{ col: 'lista', id, data: null }], `Quitado: ${nombre(id)}`)
}

export function terminarCompra(): void {
  const c = L.terminarCompra(datos.value, info, Date.now())
  const n = c.filter((x) => x.col === 'lista').length
  aplica(c, `${n} producto${n === 1 ? '' : 's'} a la despensa`)
}

export function seAcabo(id: string, como = 'Se ha acabado'): void {
  const { cambios, añadido } = L.seAcabo(id, datos.value, info, Date.now())
  aplica(cambios, `${como}: ${nombre(id)}${añadido ? '. Añadido a la lista' : ''}`)
}

/** «−1»: he gastado una (una lata, o el envase si no se sabe cuántas trae). */
export function gastaUna(id: string): void {
  const { cambios, añadido, acabado } = L.gasta(id, L.unaUnidad(id, info), datos.value, info, Date.now(), 'despensa')
  const x = cambios[0].data as { unidades: number }
  const queda = acabado ? 'se acabó' : L.textoQuedan(id, x.unidades, info) || ''
  aplica(cambios, `${nombre(id)}: ${queda || 'una menos'}${añadido ? '. Añadido a la lista' : ''}`)
}

export function quedaPoco(id: string): void {
  const { cambios, añadido } = L.marcaQuedaPoco(id, datos.value, info, Date.now())
  if (!añadido) toast(`${nombre(id)} ya está en la lista`)
  else aplica(cambios, `A la lista: ${nombre(id)}`)
}

/** Guarda un valor por producto en un documento de ajustes («avisos», «aplazados»). */
function ajustePorId(doc: string, id: string, valor: number | null): L.Cambio {
  const a = datos.value.ajustes[doc] || {}
  const porId = { ...(a.porId || {}) }
  if (valor == null) delete porId[id]
  else porId[id] = valor
  // lo aplazado que ya pasó no hace falta guardarlo
  if (doc === 'aplazados') for (const [k, v] of Object.entries(porId)) if (v < Date.now()) delete porId[k]
  return { col: 'ajustes', id: doc, data: { ...a, porId } }
}

export function cambiaAviso(id: string, unidades: number | null): void {
  escribe([ajustePorId('avisos', id, unidades)])
}

export function ahoraNo(t: L.Toca): void {
  aplica([ajustePorId('aplazados', t.id, L.aplazarHasta(t, Date.now()))], `Vale, ${nombre(t.id)} más adelante`)
}

export function loTengo(id: string): void {
  aplica(L.loTengo(id, datos.value, info, Date.now()), `En casa: ${nombre(id)}`)
}

export function quitarDespensa(id: string): void {
  aplica([{ col: 'despensa', id, data: null }], `Quitado de la despensa: ${nombre(id)}`)
}

export function gusto(id: string, valor: 1 | -1 | null, motivo?: string): void {
  const d = datos.value
  if (valor == null) return aplica([{ col: 'gustos', id, data: null }], `Quitado de tus gustos: ${nombre(id)}`)
  const cambios: L.Cambio[] = [{ col: 'gustos', id, data: { valor, motivo, nombre: nombre(id), fecha: Date.now() } }]
  // lo que no gusta sale también de la lista y de lo de siempre
  if (valor === -1) {
    if (d.lista[id]) cambios.push({ col: 'lista', id, data: null })
    if (d.habituales[id]) cambios.push({ col: 'habituales', id, data: null })
  }
  aplica(cambios, valor === 1 ? `Te gusta: ${nombre(id)}` : `No te gusta: ${nombre(id)}. Ya no te lo propondré`)
}

export function habitual(id: string, si: boolean): void {
  const i = info(id)
  aplica([{ col: 'habituales', id, data: si ? { nombre: i.nombre, zona: i.zona } : null }], si ? `Lo de siempre: ${i.nombre}` : `Ya no es de siempre: ${i.nombre}`)
}

// ---------- cenas ----------
/** Resultado de añadir cenas (lo enseña un diálogo con «¿te queda?» y «añadir igual»). */
export const resumenAñadir = signal<L.ResumenAñadir | null>(null)

export function añadirRecetas(ids: string[]): void {
  const { cambios, resumen } = L.planAñadir(ids, datos.value, info, Date.now())
  if (cambios.length) aplica(cambios)
  resumenAñadir.value = resumen
}

/** Al marcar «La he hecho»: la primera vez se pide la valoración. */
export const pideValoracion = signal<string | null>(null)

export function laHeHecho(rid: string): void {
  const d = datos.value
  const idHecha = 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  const { cambios, añadidos } = L.consumir(rid, d, info, Date.now(), idHecha)
  const texto = añadidos.length ? `Descontado de la despensa. A la lista: ${lista(añadidos)}` : 'Descontado de la despensa'
  aplica(cambios, texto)
  if (!d.valoraciones[rid]) pideValoracion.value = rid
}

export function valora(rid: string, valor: 1 | -1, noRepetir = false): void {
  escribe([{ col: 'valoraciones', id: rid, data: { valor, noRepetir, fecha: Date.now() } }])
}

export function quitaValoracion(rid: string): void {
  escribe([{ col: 'valoraciones', id: rid, data: null }])
}

// ---------- dudas del ticket ----------
export function resuelveDuda(dudaId: string, eleccion: string): void {
  const d = datos.value
  const du = d.dudas[dudaId]
  if (!du) return
  const cambios: L.Cambio[] = [{ col: 'emparejados', id: du.emparejado, data: { ticket: du.ticket, id: eleccion, nombre: eleccion === 'ignorar' ? 'No apuntar' : nombre(eleccion) } }]
  if (eleccion !== 'ignorar') {
    const x = d.despensa[eleccion]
    const antes = x?.estado === 'tengo' ? (x.unidades ?? 0) : 0
    const i = info(eleccion)
    cambios.push({ col: 'despensa', id: eleccion, data: { nombre: i.nombre, zona: i.zona, estado: 'tengo', unidades: antes + (du.cantidad || 1), larga: i.larga, fecha: Date.now() } })
  }
  aplica(cambios, eleccion === 'ignorar' ? `«${du.ticket}» no se apunta` : `«${du.ticket}» es ${nombre(eleccion)}`)
}

export function dudasPendientes(): string[] {
  const d = datos.value
  return Object.keys(d.dudas).filter((k) => !d.emparejados[d.dudas[k].emparejado])
}
