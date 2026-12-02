import type { Col, Colecciones, Ingrediente, ItemDespensa, ItemLista } from './tipos'

/** Lo mínimo que hace falta saber de un producto (del catálogo o escrito a mano). */
export interface Info {
  nombre: string
  zona: string
  larga: boolean
  u?: number // unidades que trae cada envase (6 latas), si son más de una
  un?: string // cómo se llaman esas unidades («latas»)
}
export type InfoFn = (id: string) => Info
export type Cambio = { col: Col; id: string; data: unknown | null }

/** Lo mínimo que tiene que quedar de un envase para dar una receta por posible. */
export const RESTO_MINIMO = 0.25
/** Por debajo de esto (en envases) ya no queda nada. */
const NADA = 0.01

/** Cuántas unidades sueltas avisan de que queda poco: un tercio del envase (6 latas → 2,
 *  3 o 4 → 1), o lo que haya puesto el usuario en la ficha. */
export function avisoUnidades(id: string, d: Colecciones, info: InfoFn): number | null {
  const propio = d.ajustes.avisos?.porId?.[id]
  if (propio != null) return propio
  const u = info(id).u
  return u && u >= 2 ? Math.max(1, Math.round(u / 3)) : null
}

/** Umbral en envases: con esto o menos, queda poco y toca comprar. */
export function umbral(id: string, d: Colecciones, info: InfoFn): number {
  const u = info(id).u
  const a = avisoUnidades(id, d, info)
  if (a != null) return a / (u && u >= 2 ? u : 1)
  return 1 / 3
}

export function quedaPoco(id: string, unidades: number | null | undefined, d: Colecciones, info: InfoFn): boolean {
  return unidades != null && unidades > NADA && unidades <= umbral(id, d, info) + 1e-6
}

/** «quedan 2 latas», «queda 1 lata»; si no se sabe cuántas trae el envase, null. */
export function textoQuedan(id: string, unidades: number | null | undefined, info: InfoFn): string | null {
  const { u, un } = info(id)
  if (unidades == null || !u || u < 2) return null
  const n = Math.round(unidades * u)
  if (n <= 0) return null
  return `${n === 1 ? 'queda' : 'quedan'} ${n} ${nombreUnidad(un || 'ud.', n)}`
}

const SINGULAR: Record<string, string> = { botellines: 'botellín', 'ud.': 'ud.', uds: 'ud.' }
export function nombreUnidad(un: string, n: number): string {
  if (n !== 1) return un
  if (SINGULAR[un]) return SINGULAR[un]
  return un.split(' ').map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)).join(' ')
}

/** Lo que se gasta de una vez con «−1»: una unidad suelta (una lata) o un envase entero. */
export function unaUnidad(id: string, info: InfoFn): number {
  const u = info(id).u
  return u && u >= 2 ? 1 / u : 1
}

/** Resta lo gastado; si se acaba, a agotado y a la lista; si cruza el aviso, a la lista
 *  con «te quedan 2 latas». */
export function gasta(id: string, cuanto: number, d: Colecciones, info: InfoFn, ahora: number, origen: ItemLista['origen'] = 'auto'): { cambios: Cambio[]; añadido: boolean; acabado: boolean } {
  const x = d.despensa[id]
  const i = info(id)
  const antes = x?.estado === 'tengo' ? (x.unidades ?? 1) : 0
  const queda = Math.max(0, Math.round((antes - cuanto) * 1000) / 1000)
  const it = d.lista[id]
  const libre = !vetado(id, d) && !(it && !it.cogido)
  const cambios: Cambio[] = []
  if (queda <= NADA) {
    cambios.push({ col: 'despensa', id, data: { nombre: x?.nombre || i.nombre, zona: x?.zona || i.zona, estado: 'agotado', unidades: 0, larga: x?.larga ?? i.larga, fecha: ahora } satisfies ItemDespensa })
    if (libre) cambios.push({ col: 'lista', id, data: nuevoItem(id, info, origen, ahora) })
    return { cambios, añadido: libre, acabado: true }
  }
  cambios.push({ col: 'despensa', id, data: { ...(x as ItemDespensa), nombre: x?.nombre || i.nombre, zona: x?.zona || i.zona, estado: 'tengo', unidades: queda, fecha: ahora } })
  const cruza = libre && quedaPoco(id, queda, d, info) && !quedaPoco(id, antes, d, info)
  if (cruza) cambios.push({ col: 'lista', id, data: nuevoItem(id, info, origen, ahora, { nota: 'te ' + (textoQuedan(id, queda, info) || 'queda poco') }) })
  return { cambios, añadido: cruza, acabado: false }
}

/** «Queda poco»: a la lista ya, sin tocar lo que hay. */
export function marcaQuedaPoco(id: string, d: Colecciones, info: InfoFn, ahora: number): { cambios: Cambio[]; añadido: boolean } {
  const x = d.despensa[id]
  const r = añadeALista(id, d, info, 'despensa', ahora)
  if (!r.yaEstaba) {
    const t = x?.estado === 'tengo' ? textoQuedan(id, x.unidades, info) : null
    ;(r.cambios[0].data as ItemLista).nota = 'te ' + (t || 'queda poco')
  }
  return { cambios: r.cambios, añadido: !r.yaEstaba }
}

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
 * «La he hecho»: descuenta de la despensa lo que gasta la receta. Lo que se acaba pasa
 * a agotado y lo que baja de un tercio (6 latas → quedan 2) se añade solo a la lista,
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
    const r = gasta(ing.id, ing.cantidad, d, info, ahora)
    cambios.push(...r.cambios)
    if (r.acabado) acabados.push(ing.id)
    if (r.añadido) añadidos.push(ing.id)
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

export interface Toca {
  id: string
  por: 'acabado' | 'poco' | 'ritmo'
  texto: string
  dias?: number // ritmo: lo que te dura un envase
}

/** Compras de cada producto: fecha → envases (de los tickets y de las dudas resueltas). */
export function comprasPorProducto(d: Colecciones): Map<string, Map<string, number>> {
  const m = new Map<string, Map<string, number>>()
  const pon = (id: string, f: string, q: number) => {
    const x = m.get(id) || new Map<string, number>()
    x.set(f, (x.get(f) || 0) + (q > 0 ? q : 1))
    m.set(id, x)
  }
  for (const c of Object.values(d.compras)) for (const l of c.lineas) if (l.id) pon(l.id, c.fecha, l.cantidad)
  for (const du of Object.values(d.dudas)) {
    const e = d.emparejados[du.emparejado]
    const c = d.compras[du.compra]
    if (e?.id.startsWith('m') && c) pon(e.id, c.fecha, du.cantidad)
  }
  return m
}

/** Días que te dura un envase, aprendido de los tickets (mediana entre compras, dividida
 *  por lo que compraste). Con dos compras ya da una idea; con más, afina. */
export function ritmo(fechas: Map<string, number>): { dias: number; ultima: number; cuanto: number } | null {
  const f = [...fechas.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, q]) => ({ t: Date.parse(k), q }))
  if (f.length < 2) return null
  const xs = f.slice(1).map((x, i) => (x.t - f[i].t) / DIA / f[i].q).sort((a, b) => a - b)
  const dias = xs[Math.floor(xs.length / 2)]
  if (!(dias >= 1)) return null
  const u = f[f.length - 1]
  return { dias, ultima: u.t, cuanto: u.q }
}

/**
 * «Creo que ya toca»: lo que conviene comprar y no está en la lista, para que lo revise el
 * usuario. Sale de la despensa (se acabó, queda poco) y del ritmo al que gasta cada cosa.
 * Lo que aparta con «Ahora no» no vuelve a salir hasta la fecha guardada en ajustes.aplazados.
 */
export function creoQueToca(d: Colecciones, info: InfoFn, hoy: number): Toca[] {
  const aplazado = d.ajustes.aplazados?.porId || {}
  const fuera = (id: string) => vetado(id, d) || (d.lista[id] && !d.lista[id].cogido) || (aplazado[id] || 0) > hoy
  const res: (Toca & { peso: number })[] = []
  const vistos = new Set<string>()
  for (const [id, x] of Object.entries(d.despensa)) {
    if (fuera(id)) continue
    if (x.estado === 'agotado' && hoy - x.fecha < 60 * DIA) {
      res.push({ id, por: 'acabado', texto: `Se acabó el ${new Date(x.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`, peso: 0 })
      vistos.add(id)
    } else if (x.estado === 'tengo' && quedaPoco(id, x.unidades, d, info)) {
      res.push({ id, por: 'poco', texto: 'Te ' + (textoQuedan(id, x.unidades, info) || 'queda poco'), peso: 1 })
      vistos.add(id)
    }
  }
  for (const [id, fechas] of comprasPorProducto(d)) {
    if (vistos.has(id) || fuera(id) || d.despensa[id]?.estado === 'agotado') continue
    const r = ritmo(fechas)
    if (!r) continue
    const x = d.despensa[id]
    // lo que queda: lo de la despensa si es de después de la última compra (la ha tocado
    // un ticket, una cena o el −1), y si no, lo que compró; menos lo gastado desde entonces
    const desde = x?.estado === 'tengo' && x.unidades != null && x.fecha >= r.ultima ? x : null
    const queda = desde ? desde.unidades! - (hoy - desde.fecha) / DIA / r.dias : r.cuanto - (hoy - r.ultima) / DIA / r.dias
    if (queda > umbral(id, d, info) + 1e-6) continue
    const { u, un } = info(id)
    const dura = Math.max(1, Math.round(r.dias))
    const que = u && u >= 2 ? `${u} ${un || 'ud.'} te duran` : 'Un envase te dura'
    res.push({ id, por: 'ritmo', texto: `${que} unos ${dura} días; calculo que te queda poco`, dias: r.dias, peso: 2 + queda })
  }
  return res.sort((a, b) => a.peso - b.peso).slice(0, 10).map(({ peso: _, ...t }) => t)
}

/** Hasta cuándo no se vuelve a proponer algo apartado con «Ahora no». */
export function aplazarHasta(t: Toca, hoy: number): number {
  const dias = t.por === 'ritmo' && t.dias ? Math.max(3, Math.round(t.dias / 3)) : 7
  return hoy + dias * DIA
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
