import { useMemo, useState } from 'preact/hooks'
import { Buscador, Foto, Pestanas, Vacio, fechaCorta } from '../components/comunes'
import { añadir, nombre } from '../lib/acciones'
import { catalogo, prod } from '../lib/catalogo'
import { compradosMap, vetado } from '../lib/logica'
import { datos } from '../lib/store'
import { encaja, palabras } from '../lib/texto'
import { navigate } from '../router'

type Vista = 'gustan' | 'no' | 'probados' | 'probar'

/** Secciones de comida (las novedades de droguería no se proponen). */
const NO_COMIDA = new Set(['Limpieza y hogar', 'Cuidado del cabello', 'Cuidado facial y corporal', 'Maquillaje', 'Fitoterapia y parafarmacia', 'Mascotas', 'Bebé', 'Bodega'])

export function Mis() {
  const d = datos.value
  const [vista, setVista] = useState<Vista>('gustan')
  const [q, setQ] = useState('')
  const b = palabras(q)
  const comprados = useMemo(() => compradosMap(d), [d.compras, d.dudas, d.emparejados])

  const filas: { id: string; nota: string }[] = useMemo(() => {
    if (vista === 'gustan' || vista === 'no') {
      const v = vista === 'gustan' ? 1 : -1
      return Object.entries(d.gustos)
        .filter(([, g]) => g.valor === v)
        .sort((a, z) => z[1].fecha - a[1].fecha)
        .map(([id, g]) => ({ id, nota: [g.motivo, `desde el ${fechaCorta(g.fecha)}`].filter(Boolean).join(' · ') }))
    }
    if (vista === 'probados')
      return [...comprados.entries()]
        .sort((a, z) => z[1].veces - a[1].veces)
        .map(([id, c]) => ({ id, nota: `${c.veces} ${c.veces === 1 ? 'vez' : 'veces'} · última ${fechaCorta(c.ultima)}${d.gustos[id] ? (d.gustos[id].valor === 1 ? ' · 👍' : ' · 👎') : ''}` }))
    // por probar: recomendados que no has comprado y novedades de comida
    const rec = Object.entries(d.revisados)
      .filter(([id, r]) => r.recomendado && !comprados.has(id) && !d.gustos[id])
      .map(([id, r]) => ({ id, nota: `Recomendado · ${r.categoria}` }))
    const nuevos = [...catalogo.value.values()]
      .filter((p) => p.nuevo && !NO_COMIDA.has(p.z) && !comprados.has('m' + p.i) && !d.gustos['m' + p.i] && !d.revisados['m' + p.i])
      .map((p) => ({ id: 'm' + p.i, nota: `Novedad · ${p.s}` }))
    return [...rec, ...nuevos]
  }, [vista, d.gustos, d.revisados, comprados, catalogo.value])

  const visibles = b.length ? filas.filter((f) => encaja(b, palabras(nombre(f.id) + ' ' + f.nota))) : filas
  const vacio: Record<Vista, string> = {
    gustan: 'Aún nada. Pulsa 👍 en la ficha de un producto que te guste.',
    no: 'Nada vetado. Pulsa 👎 en la ficha de lo que no quieras volver a ver.',
    probados: 'Aquí sale lo que compras, según los tickets que me reenvías.',
    probar: 'No hay nada nuevo que proponerte ahora.',
  }

  return (
    <div class="pantalla">
      <div class="fijo">
        <Buscador q={q} setQ={setQ} placeholder="Buscar en mis productos…" />
      </div>
      <Pestanas
        valor={vista}
        cambia={setVista}
        opciones={[
          ['gustan', 'Me gustan'],
          ['no', 'No me gustan'],
          ['probados', 'Probados'],
          ['probar', 'Por probar'],
        ]}
      />
      {!visibles.length && <Vacio>{b.length ? `Nada con «${q}».` : vacio[vista]}</Vacio>}
      <ul class="items">
        {visibles.map(({ id, nota }) => {
          const en = d.lista[id] && !d.lista[id].cogido
          return (
            <li key={id} class="item con-foto">
              <button class="item-texto fila-foto" onClick={() => navigate('/producto/' + encodeURIComponent(id))}>
                <Foto id={id} tam={200} clase="foto-mini" />
                <span>
                  <span class="item-nombre">{prod(id)?.n || nombre(id)}</span>
                  <span class="item-nota">{nota}</span>
                </span>
              </button>
              {!vetado(id, d) && (
                <button class={'mas' + (en ? ' on' : '')} aria-label={en ? 'Ya en la lista' : 'Añadir a la lista'} onClick={() => añadir(id)}>
                  {en ? '✓' : '＋'}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
