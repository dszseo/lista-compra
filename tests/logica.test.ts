import { describe, expect, it } from 'vitest'
import * as L from '../src/lib/logica'
import { COLECCIONES, type Colecciones } from '../src/lib/tipos'

const vacio = (): Colecciones => Object.fromEntries(COLECCIONES.map((c) => [c, {}])) as unknown as Colecciones
const LARGA = new Set(['m-curry', 'm-aceite'])
const info: L.InfoFn = (id) => ({ nombre: id.replace('m-', ''), zona: 'Otros', larga: LARGA.has(id) })
const ahora = 1_800_000_000_000
const infoU: L.InfoFn = (id) => (id === 'm-atun' ? { nombre: 'atún', zona: 'Otros', larga: false, u: 6, un: 'latas' } : info(id))

function base(): Colecciones {
  const d = vacio()
  d.recetas = {
    arroz: { titulo: 'Arroz con curry', tipo: 'micro', ingredientes: [
      { id: 'm-arroz', nombre: 'arroz', cantidad: 0.25 },
      { id: 'm-curry', nombre: 'curry', cantidad: 0 },
      { id: 'm-caballa', nombre: 'caballa', cantidad: 1 },
    ] },
    garbanzos: { titulo: 'Arroz con garbanzos', tipo: 'micro', ingredientes: [
      { id: 'm-arroz', nombre: 'arroz', cantidad: 0.25 },
      { id: 'm-garbanzos', nombre: 'garbanzos', cantidad: 0.5 },
    ] },
  }
  return d
}

describe('añadir cenas a la lista', () => {
  it('no repite lo que ya está y anota para cuántas cenas', () => {
    const d = base()
    const { cambios, resumen } = L.planAñadir(['arroz', 'garbanzos'], d, info, ahora)
    const arroz = cambios.find((c) => c.id === 'm-arroz')!.data as { cenas: string[] }
    expect(cambios.filter((c) => c.id === 'm-arroz')).toHaveLength(1)
    expect(arroz.cenas).toEqual(['arroz', 'garbanzos'])
    expect(resumen.añadidos.sort()).toEqual(['m-arroz', 'm-caballa', 'm-garbanzos'])
  })

  it('si ya estaba en la lista no lo vuelve a añadir', () => {
    const d = base()
    d.lista['m-caballa'] = { nombre: 'caballa', zona: 'Otros', cantidad: 1, cogido: false, creado: 1 }
    const { resumen } = L.planAñadir(['arroz'], d, info, ahora)
    expect(resumen.yaEnLista).toEqual(['m-caballa'])
    expect(resumen.añadidos).not.toContain('m-caballa')
  })

  it('el curry (dura meses) no se añade: se pregunta si no se sabe, y se calla si lo tienes', () => {
    const d = base()
    expect(L.planAñadir(['arroz'], d, info, ahora).resumen.preguntar).toEqual(['m-curry'])
    d.despensa['m-curry'] = { nombre: 'curry', zona: 'Otros', estado: 'tengo', unidades: null, fecha: 1 }
    const r = L.planAñadir(['arroz'], d, info, ahora).resumen
    expect(r.preguntar).toEqual([])
    expect(r.añadidos).not.toContain('m-curry')
  })

  it('el curry agotado sí se añade', () => {
    const d = base()
    d.despensa['m-curry'] = { nombre: 'curry', zona: 'Otros', estado: 'agotado', unidades: 0, fecha: 1 }
    expect(L.planAñadir(['arroz'], d, info, ahora).resumen.añadidos).toContain('m-curry')
  })

  it('lo que la despensa dice que tienes no se añade; si para dos cenas no llega, sí', () => {
    const d = base()
    d.despensa['m-garbanzos'] = { nombre: 'garbanzos', zona: 'Otros', estado: 'tengo', unidades: 0.5, fecha: 1 }
    expect(L.planAñadir(['garbanzos'], d, info, ahora).resumen.enCasa).toEqual(['m-garbanzos'])
    d.despensa['m-arroz'] = { nombre: 'arroz', zona: 'Otros', estado: 'tengo', unidades: 0.25, fecha: 1 }
    expect(L.planAñadir(['arroz', 'garbanzos'], d, info, ahora).resumen.añadidos).toContain('m-arroz')
  })

  it('lo vetado nunca entra', () => {
    const d = base()
    d.gustos['m-caballa'] = { valor: -1, nombre: 'caballa', fecha: 1 }
    const { cambios, resumen } = L.planAñadir(['arroz'], d, info, ahora)
    expect(resumen.vetados).toEqual(['m-caballa'])
    expect(cambios.some((c) => c.id === 'm-caballa')).toBe(false)
    expect(L.recetaOculta('arroz', d)).toContain('no te gusta')
  })
})

describe('«La he hecho»', () => {
  it('descuenta y, lo que se acaba, va solo a la lista; el curry no se toca', () => {
    const d = base()
    d.despensa['m-arroz'] = { nombre: 'arroz', zona: 'Otros', estado: 'tengo', unidades: 1, fecha: 1 }
    d.despensa['m-caballa'] = { nombre: 'caballa', zona: 'Otros', estado: 'tengo', unidades: 1, fecha: 1 }
    d.despensa['m-curry'] = { nombre: 'curry', zona: 'Otros', estado: 'tengo', unidades: null, fecha: 1 }
    const r = L.consumir('arroz', d, info, ahora, 'h1')
    const arroz = r.cambios.find((c) => c.col === 'despensa' && c.id === 'm-arroz')!.data as { unidades: number; estado: string }
    expect(arroz).toMatchObject({ estado: 'tengo', unidades: 0.75 })
    expect(r.acabados).toEqual(['m-caballa'])
    expect(r.añadidos).toEqual(['m-caballa'])
    expect(r.cambios.some((c) => c.id === 'm-curry')).toBe(false)
    expect(r.cambios[0]).toMatchObject({ col: 'hechas', id: 'h1' })
  })

  it('si quedan dos latas, no se añade a la lista', () => {
    const d = base()
    d.despensa['m-caballa'] = { nombre: 'caballa', zona: 'Otros', estado: 'tengo', unidades: 3, fecha: 1 }
    const r = L.consumir('arroz', d, info, ahora, 'h1')
    expect(r.añadidos).not.toContain('m-caballa')
  })

  it('lo vetado que se acaba no se repone', () => {
    const d = base()
    d.gustos['m-caballa'] = { valor: -1, nombre: 'caballa', fecha: 1 }
    expect(L.consumir('arroz', d, info, ahora, 'h1').añadidos).not.toContain('m-caballa')
  })
})

describe('avisar antes de que se acabe', () => {
  it('6 latas: a la lista cuando quedan 2, no antes; y no se marca agotado mientras quede una', () => {
    const d = vacio()
    d.despensa['m-atun'] = { nombre: 'atún', zona: 'Otros', estado: 'tengo', unidades: 1, fecha: 1 }
    const aplica = (c: L.Cambio[]) => { for (const x of c) (d[x.col] as Record<string, unknown>)[x.id] = x.data }
    const una = L.unaUnidad('m-atun', infoU)
    for (let i = 0; i < 3; i++) aplica(L.gasta('m-atun', una, d, infoU, ahora).cambios)
    expect(d.lista['m-atun']).toBeUndefined() // quedan 3
    const r = L.gasta('m-atun', una, d, infoU, ahora)
    aplica(r.cambios)
    expect(r.añadido).toBe(true)
    expect(d.lista['m-atun'].nota).toBe('te quedan 2 latas')
    aplica(L.gasta('m-atun', una, d, infoU, ahora).cambios)
    expect(d.despensa['m-atun'].estado).toBe('tengo') // queda 1
    const fin = L.gasta('m-atun', una, d, infoU, ahora)
    expect(fin.acabado).toBe(true)
  })

  it('se puede pedir más margen en la ficha', () => {
    const d = vacio()
    d.ajustes.avisos = { porId: { 'm-atun': 3 } }
    expect(L.quedaPoco('m-atun', 3 / 6, d, infoU)).toBe(true)
    expect(L.quedaPoco('m-atun', 4 / 6, d, infoU)).toBe(false)
  })
})

describe('con lo que tengo', () => {
  it('«No tengo» lo agota, lo añade y la receta deja de estar lista', () => {
    const d = base()
    for (const id of ['m-arroz', 'm-caballa']) d.despensa[id] = { nombre: id, zona: 'Otros', estado: 'tengo', unidades: 1, fecha: 1 }
    expect(L.disponibilidad(d.recetas.arroz.ingredientes, d, info).faltan).toEqual([]) // curry «quizás»
    const { cambios, añadido } = L.seAcabo('m-caballa', d, info, ahora)
    expect(añadido).toBe(true)
    for (const c of cambios) (d[c.col] as Record<string, unknown>)[c.id] = c.data
    expect(L.disponibilidad(d.recetas.arroz.ingredientes, d, info).faltan.map((i) => i.id)).toEqual(['m-caballa'])
    expect(d.lista['m-caballa']).toBeTruthy()
  })
})

describe('terminar compra y costumbre', () => {
  it('lo cogido pasa a la despensa marcado como pendiente del ticket', () => {
    const d = base()
    d.lista['m-arroz'] = { nombre: 'arroz', zona: 'Otros', cantidad: 2, cogido: true, creado: 1 }
    d.lista['m-pan'] = { nombre: 'pan', zona: 'Otros', cantidad: 1, cogido: false, creado: 1 }
    const c = L.terminarCompra(d, info, ahora)
    expect(c).toContainEqual({ col: 'lista', id: 'm-arroz', data: null })
    expect(c.find((x) => x.col === 'despensa')!.data).toMatchObject({ unidades: 2, pendienteTicket: ahora })
    expect(c.some((x) => x.id === 'm-pan')).toBe(false)
  })

  it('aprende cada cuánto gastas algo y lo propone cuando calcula que queda poco', () => {
    const d = base()
    d.compras = {
      a: { fecha: '2026-11-01', total: 1, lineas: [{ id: 'm-leche', nombre: 'LECHE', cantidad: 1, importe: 1 }] },
      b: { fecha: '2026-11-08', total: 1, lineas: [{ id: 'm-leche', nombre: 'LECHE', cantidad: 2, importe: 2 }] },
      c: { fecha: '2026-11-22', total: 1, lineas: [{ id: 'm-leche', nombre: 'LECHE', cantidad: 1, importe: 1 }] },
    }
    // un envase dura 7 días; compró 1 el 22: con un tercio por avisar, toca hacia el 27
    expect(L.creoQueToca(d, info, Date.parse('2026-11-25'))).toEqual([])
    const t = L.creoQueToca(d, info, Date.parse('2026-11-28'))
    expect(t[0]).toMatchObject({ id: 'm-leche', por: 'ritmo' })
    // «Aún tengo» lo aparta unos días
    d.ajustes.aplazados = { porId: { 'm-leche': L.aplazarHasta(t[0], Date.parse('2026-11-28')) } }
    expect(L.creoQueToca(d, info, Date.parse('2026-11-29'))).toEqual([])
    expect(L.creoQueToca(d, info, Date.parse('2026-12-02')).length).toBe(1)
  })

  it('lo que se acabó o queda poco y no está en la lista sale para revisar', () => {
    const d = base()
    d.despensa['m-atun'] = { nombre: 'atún', zona: 'Otros', estado: 'tengo', unidades: 2 / 6, fecha: ahora }
    d.despensa['m-pan'] = { nombre: 'pan', zona: 'Otros', estado: 'agotado', unidades: 0, fecha: ahora }
    const t = L.creoQueToca(d, infoU, ahora + 1000)
    expect(t.map((x) => x.id)).toEqual(['m-pan', 'm-atun'])
    expect(t[1].texto).toBe('Te quedan 2 latas')
  })
})

describe('gasto', () => {
  it('suma por mes y semana, y por zona con las dudas resueltas', () => {
    const d = vacio()
    d.compras = {
      'a': { fecha: '2026-12-02', total: 10, lineas: [{ id: 'm-leche', nombre: 'LECHE', cantidad: 2, importe: 4 }, { nombre: 'COLA', cantidad: 1, importe: 6 }] },
      'b': { fecha: '2026-11-28', total: 5, lineas: [{ id: 'm-leche', nombre: 'LECHE', cantidad: 1, importe: 5 }] },
    }
    d.dudas = { x: { compra: 'a', ticket: 'COLA', cantidad: 1, importe: 6, candidatos: [], emparejado: 'cola' } }
    d.emparejados = { cola: { ticket: 'COLA', id: 'm-cola' } }
    const zinfo: L.InfoFn = (id) => ({ nombre: id, zona: id === 'm-cola' ? 'Bebidas' : 'Leche', larga: false })
    expect(L.gastoPorPeriodo(d, 'mes')).toEqual([{ clave: '2026-12', total: 10, compras: 1 }, { clave: '2026-11', total: 5, compras: 1 }])
    expect(L.gastoPorPeriodo(d, 'semana').map((x) => x.clave)).toEqual(['2026-11-30', '2026-11-23'])
    expect(L.agrupa(L.lineasGasto(d, zinfo), (l) => l.zona)).toEqual([{ clave: 'Leche', total: 9, veces: 2 }, { clave: 'Bebidas', total: 6, veces: 1 }])
    expect(L.ultimoPrecio('m-leche', d)).toEqual({ precio: 2, porKg: false, fecha: '2026-12-02' })
  })
})
