import type { Col, Colecciones, Ingrediente, ItemDespensa, ItemLista } from './tipos'

/** Lo mínimo que hace falta saber de un producto (del catálogo o escrito a mano). */
export interface Info { nombre: string; zona: string; larga: boolean }
export type InfoFn = (id: string) => Info
export type Cambio = { col: Col; id: string; data: unknown | null }

/** Por debajo de esto, lo que queda de un envase cuenta como acabado. */
export const RESTO_MINIMO = 0.25

export function vetado(id: string, d: Colecciones): boolean {
  return d.gustos[id]?.valor === -1
}

export function tengo(id: string, d: Colecciones, minimo = 0): boolean {
  const x = d.despensa[id]
  if (!x || x.estado !== 'tengo') return false
  return x.unidades == null || x.unidades >= Math.min(minimo, RESTO_MINIMO) - 1e-9
}

export type EstadoIng = 'vetado' | 'tengo' | 'quizas' | 'falta'

/** Estado de un ingrediente frente a la despensa. Lo de despensa larga sin datos
 *  queda en «quizás» (probablemente lo tienes; si no, «No tengo»). */
export function estadoIngrediente(ing: Ingrediente, d: Colecciones, info: InfoFn): EstadoIng {
  if (vetado(ing.id, d)) return 'vetado'
  const x = d.despensa[ing.id]
  const larga = ing.cantidad === 0 || info(ing.id).larga || !!x?.larga
  if (x?.estado === 'agotado') return 'falta'
  if (tengo(ing.id, d, ing.cantidad)) return 'tengo'
  if (larga && !x) return 'quizas'
  return 'falta'
}

export function disponibilidad(ings: Ingrediente[], d: Colecciones, info: InfoFn) {
  const estados = ings.map((i) => ({ ing: i, estado: estadoIngrediente(i, d, info) }))
  return {
    estados,
    faltan: estados.filter((e) => e.estado === 'falta').map((e) => e.ing),
    vetados: estados.filter((e) => e.estado === 'vetado').map((e) => e.ing),
  }
}

export function nuevoItem(id: string, info: InfoFn, origen: ItemLista['origen'], ahora: number, extra: Partial<ItemLista> = {}): ItemLista {
  const i = info(id)
  return { nombre: i.nombre, zona: i.zona, cantidad: 1, cogido: false, origen, creado: ahora, ...extra }
}

/** Añade a la lista; si ya está (sin coger), no lo repite. */
export function añadeALista(id: string, d: Colecciones, info: InfoFn, origen: ItemLista['origen'], ahora: number): { cambios: Cambio[]; yaEstaba: boolean } {
  const ya = d.lista[id]
  if (ya && !ya.cogido) return { cambios: [], yaEstaba: true }
  return { cambios: [{ col: 'lista', id, data: nuevoItem(id, info, origen, ahora) }], yaEstaba: false }
}

export interface ResumenAñadir {
  añadidos: string[]
  yaEnLista: string[]
  enCasa: string[] // lo tienes según la despensa: no se añade (botón «Añadir igual»)
  preguntar: string[] // de despensa larga sin datos: «¿te queda?»
  vetados: string[]
}

/**
 * Añadir una o varias cenas a la lista sin repetir nada:
 * - lo que ya está en la lista no se repite: se anota «para N cenas»;
 * - lo de despensa larga (curry, aceite…) no se añade: si no se sabe si queda, se pregunta;
 * - lo que la despensa dice que tienes, tampoco (se puede añadir igual);
 * - lo vetado nunca.
 */
export function planAñadir(recetaIds: string[], d: Colecciones, info: InfoFn, ahora: number): { cambios: Cambio[]; resumen: ResumenAñadir } {
  const r: ResumenAñadir = { añadidos: [], yaEnLista: [], enCasa: [], preguntar: [], vetados: [] }
  const lista: Record<string, ItemLista> = { ...d.lista }
  const tocados = new Set<string>()
  const necesario = new Map<string, number>()
  for (const rid of recetaIds) {
    const rec = d.recetas[rid]
    if (!rec) continue
    for (const ing of rec.ingredientes) necesario.set(ing.id, (necesario.get(ing.id) || 0) + ing.cantidad)
  }
  for (const rid of recetaIds) {
    const rec = d.recetas[rid]
    if (!rec) continue
    for (const ing of rec.ingredientes) {
      const id = ing.id
      if (vetado(id, d)) { if (!r.vetados.includes(id)) r.vetados.push(id); continue }
      const it = lista[id]
      if (it && !it.cogido) {
        const cenas = it.cenas || []
        if (!cenas.includes(rid)) {
          lista[id] = { ...it, cenas: [...cenas, rid] }
          tocados.add(id)
        }
        if (!r.añadidos.includes(id) && !r.yaEnLista.includes(id)) r.yaEnLista.push(id)
        continue
      }
      const x = d.despensa[id]
      const larga = ing.cantidad === 0 || info(id).larga || !!x?.larga
      if (larga) {
        if (x?.estado === 'tengo') continue
        if (!x) { if (!r.preguntar.includes(id)) r.preguntar.push(id); continue }
      } else if (x?.estado === 'tengo' && (x.unidades == null || x.unidades + 1e-9 >= (necesario.get(id) || 0))) {
        if (!r.enCasa.includes(id)) r.enCasa.push(id)
        continue
      }
      lista[id] = nuevoItem(id, info, 'receta', ahora, { cenas: [rid] })
      tocados.add(id)
      r.añadidos.push(id)
    }
  }
  return { cambios: [...tocados].map((id) => ({ col: 'lista' as Col, id, data: lista[id] })), resumen: r }
}

/**
 * «La he hecho»: descuenta de la despensa lo que gasta la receta. Lo que se acaba
 * (queda menos de un cuarto de envase) pasa a agotado y se añade solo a la lista,
 * salvo que esté vetado o ya esté en la lista. Lo de despensa larga no se descuenta.
 */
export function consumir(recetaId: string, d: Colecciones, info: InfoFn, ahora: number, idHecha: string): { cambios: Cambio[]; añadidos: string[]; acabados: string[] } {
  const rec = d.recetas[recetaId]
  const cambios: Cambio[] = [{ col: 'hechas', id: idHecha, data: { receta: recetaId, fecha: ahora } }]
  const añadidos: string[] = []
  const acabados: string[] = []
  if (!rec) return { cambios, añadidos, acabados }
  for (const ing of rec.ingredientes) {
    const x = d.despensa[ing.id]
    const larga = ing.cantidad === 0 || info(ing.id).larga || !!x?.larga
    if (larga) continue
    const antes = x?.estado === 'tengo' ? (x.unidades ?? 1) : 0
    const queda = Math.round((antes - ing.cantidad) * 100) / 100
    const i = info(ing.id)
    if (queda < RESTO_MINIMO) {
      cambios.push({ col: 'despensa', id: ing.id, data: { nombre: x?.nombre || i.nombre, zona: x?.zona || i.zona, estado: 'agotado', unidades: 0, fecha: ahora } satisfies ItemDespensa })
      acabados.push(ing.id)
      const it = d.lista[ing.id]
      if (!vetado(ing.id, d) && !(it && !it.cogido)) {
        cambios.push({ col: 'lista', id: ing.id, data: nuevoItem(ing.id, info, 'auto', ahora) })
        añadidos.push(ing.id)
      }
    } else {
      cambios.push({ col: 'despensa', id: ing.id, data: { ...(x as ItemDespensa), unidades: queda, fecha: ahora } })
    }
  }
  return { cambios, añadidos, acabados }
}

/** «No tengo» / «Se ha acabado»: agotado en la despensa y a la lista (si no está vetado). */
export function seAcabo(id: string, d: Colecciones, info: InfoFn, ahora: number): { cambios: Cambio[]; añadido: boolean } {
  const i = info(id)
  const x = d.despensa[id]
  const cambios: Cambio[] = [{ col: 'despensa', id, data: { nombre: x?.nombre || i.nombre, zona: x?.zona || i.zona, estado: 'agotado', unidades: 0, larga: x?.larga ?? i.larga, fecha: ahora } satisfies ItemDespensa }]
  const it = d.lista[id]
  let añadido = false
  if (!vetado(id, d) && !(it && !it.cogido)) {
    cambios.push({ col: 'lista', id, data: nuevoItem(id, info, 'despensa', ahora) })
    añadido = true
  }
  return { cambios, añadido }
}

/** «Lo tengo»: a la despensa (sin cantidad conocida). */
export function loTengo(id: string, d: Colecciones, info: InfoFn, ahora: number): Cambio[] {
  const i = info(id)
  const x = d.despensa[id]
  return [{ col: 'despensa', id, data: { nombre: x?.nombre || i.nombre, zona: x?.zona || i.zona, estado: 'tengo', unidades: x?.estado === 'tengo' ? x.unidades : null, larga: x?.larga ?? i.larga, fecha: ahora } satisfies ItemDespensa }]
}

/** «Terminar compra»: lo cogido pasa a la despensa y sale de la lista. Queda marcado
 *  como pendiente del ticket para que, al llegar el ticket, no se cuente dos veces. */
export function terminarCompra(d: Colecciones, info: InfoFn, ahora: number): Cambio[] {
  const cambios: Cambio[] = []
  for (const [id, it] of Object.entries(d.lista)) {
    if (!it.cogido) continue
    const x = d.despensa[id]
    const antes = x?.estado === 'tengo' ? (x.unidades ?? 0) : 0
    cambios.push({ col: 'despensa', id, data: { nombre: it.nombre, zona: it.zona, estado: 'tengo', unidades: antes + (it.cantidad || 1), larga: x?.larga ?? info(id).larga, fecha: ahora, pendienteTicket: ahora } satisfies ItemDespensa })
    cambios.push({ col: 'lista', id, data: null })
  }
  return cambios
}

/** Qué productos has comprado (tickets y dudas resueltas): veces y última fecha. */
export function compradosMap(d: Colecciones): Map<string, { veces: number; ultima: string }> {
  const m = new Map<string, { veces: number; ultima: string }>()
  const suma = (id: string, fecha: string) => {
    const a = m.get(id)
    if (!a) m.set(id, { veces: 1, ultima: fecha })
    else m.set(id, { veces: a.veces + 1, ultima: fecha > a.ultima ? fecha : a.ultima })
  }
  for (const c of Object.values(d.compras)) for (const l of c.lineas) if (l.id) suma(l.id, c.fecha)
  for (const du of Object.values(d.dudas)) {
    const e = d.emparejados[du.emparejado]
    const c = d.compras[du.compra]
    if (e && e.id.startsWith('m') && c) suma(e.id, c.fecha)
  }
  return m
}

const DIA = 86400_000

/** «Te suele tocar»: productos comprados 3 veces o más cuyo intervalo habitual ya se ha cumplido. */
export function costumbre(d: Colecciones, hoy: number): { id: string; cada: number; hace: number }[] {
  const fechas = new Map<string, Set<string>>()
  const pon = (id: string, f: string) => fechas.set(id, (fechas.get(id) || new Set()).add(f))
  for (const c of Object.values(d.compras)) for (const l of c.lineas) if (l.id) pon(l.id, c.fecha)
  for (const du of Object.values(d.dudas)) {
    const e = d.emparejados[du.emparejado]
    const c = d.compras[du.compra]
    if (e?.id.startsWith('m') && c) pon(e.id, c.fecha)
  }
  const res: { id: string; cada: number; hace: number }[] = []
  for (const [id, set] of fechas) {
    if (set.size < 3 || vetado(id, d)) continue
    const f = [...set].sort().map((s) => Date.parse(s))
    const intervalos = f.slice(1).map((x, i) => (x - f[i]) / DIA).sort((a, b) => a - b)
    const cada = Math.round(intervalos[Math.floor(intervalos.length / 2)])
    const hace = Math.floor((hoy - f[f.length - 1]) / DIA)
    if (cada < 1 || hace < cada) continue
    const it = d.lista[id]
    if (it && !it.cogido) continue
    const x = d.despensa[id]
    if (x?.estado === 'tengo' && hoy - x.fecha < cada * DIA) continue
    res.push({ id, cada, hace })
  }
  return res.sort((a, b) => b.hace / b.cada - a.hace / a.cada).slice(0, 6)
}

/** Recetas que no se proponen: 👎, «no la repetiría» o con un ingrediente vetado. */
export function recetaOculta(rid: string, d: Colecciones): string | null {
  const v = d.valoraciones[rid]
  if (v?.noRepetir) return 'No la repetirías'
  if (v?.valor === -1) return 'No te gustó'
  const rec = d.recetas[rid]
  const vet = rec?.ingredientes.find((i) => vetado(i.id, d))
  if (vet) return `Lleva ${vet.nombre}, que no te gusta`
  return null
}

export function vecesHecha(rid: string, d: Colecciones): { veces: number; ultima: number | null } {
  let veces = 0
  let ultima: number | null = null
  for (const h of Object.values(d.hechas)) {
    if (h.receta !== rid) continue
    veces++
    if (ultima == null || h.fecha > ultima) ultima = h.fecha
  }
  return { veces, ultima }
}

// ---------- gasto (de los tickets) ----------
export interface LineaGasto { id: string | null; nombre: string; zona: string; importe: number; fecha: string; compra: string; tienda: string }

/** Todas las líneas de los tickets con su producto (si se sabe) y su zona. Las dudas
 *  ya resueltas en la app cuentan con el producto elegido; las «no apuntar», fuera. */
export function lineasGasto(d: Colecciones, info: InfoFn): LineaGasto[] {
  const res: LineaGasto[] = []
  for (const [cid, c] of Object.entries(d.compras)) {
    for (const l of c.lineas) {
      let id = l.id || null
      if (!id) {
        const du = Object.values(d.dudas).find((x) => x.compra === cid && x.ticket === l.nombre)
        const e = du && d.emparejados[du.emparejado]
        if (e?.id === 'ignorar') continue
        // producto suelto (no está en la tienda online): nombre y zona propios
        if (e?.id.startsWith('t-')) {
          res.push({ id: null, nombre: e.nombre || l.nombre, zona: e.zona || 'Otros', importe: l.importe, fecha: c.fecha, compra: cid, tienda: c.tienda || 'Mercadona' })
          continue
        }
        if (e?.id) id = e.id
      }
      res.push({ id, nombre: id ? info(id).nombre : l.producto || l.nombre, zona: id ? info(id).zona : l.zona || 'Sin identificar', importe: l.importe, fecha: c.fecha, compra: cid, tienda: c.tienda || 'Mercadona' })
    }
  }
  return res
}

/** Lunes de la semana de una fecha AAAA-MM-DD. */
export function lunes(fecha: string): string {
  const t = new Date(fecha + 'T12:00:00Z')
  const dia = (t.getUTCDay() + 6) % 7
  t.setUTCDate(t.getUTCDate() - dia)
  return t.toISOString().slice(0, 10)
}

export function clavePeriodo(fecha: string, tipo: 'mes' | 'semana'): string {
  return tipo === 'mes' ? fecha.slice(0, 7) : lunes(fecha)
}

const redondea = (n: number) => Math.round(n * 100) / 100

export function gastoPorPeriodo(d: Colecciones, tipo: 'mes' | 'semana'): { clave: string; total: number; compras: number }[] {
  const m = new Map<string, { total: number; compras: number }>()
  for (const c of Object.values(d.compras)) {
    const k = clavePeriodo(c.fecha, tipo)
    const a = m.get(k) || { total: 0, compras: 0 }
    m.set(k, { total: a.total + c.total, compras: a.compras + 1 })
  }
  return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([clave, v]) => ({ clave, total: redondea(v.total), compras: v.compras }))
}

export function agrupa(lineas: LineaGasto[], por: (l: LineaGasto) => string): { clave: string; total: number; veces: number }[] {
  const m = new Map<string, { total: number; veces: number }>()
  for (const l of lineas) {
    const k = por(l)
    const a = m.get(k) || { total: 0, veces: 0 }
    m.set(k, { total: a.total + l.importe, veces: a.veces + 1 })
  }
  return [...m.entries()].map(([clave, v]) => ({ clave, total: redondea(v.total), veces: v.veces })).sort((a, b) => b.total - a.total)
}

/** Lo último que pagaste por un producto (precio por unidad o por kilo). */
export function ultimoPrecio(id: string, d: Colecciones): { precio: number; porKg: boolean; fecha: string } | null {
  let mejor: { precio: number; porKg: boolean; fecha: string } | null = null
  for (const c of Object.values(d.compras)) {
    for (const l of c.lineas) {
      if (l.id !== id) continue
      if (mejor && mejor.fecha >= c.fecha) continue
      mejor = l.kg ? { precio: redondea(l.importe / l.kg), porKg: true, fecha: c.fecha } : { precio: redondea(l.importe / (l.cantidad || 1)), porKg: false, fecha: c.fecha }
    }
  }
  return mejor
}
