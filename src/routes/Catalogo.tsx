import { useMemo, useState } from 'preact/hooks'
import { usePeso } from '../components/Añadir'
import { Buscador, Foto, Pestanas, Vacio } from '../components/comunes'
import { añadir } from '../lib/acciones'
import { buscaCatalogo, catalogo, prod } from '../lib/catalogo'
import { vetado } from '../lib/logica'
import { datos } from '../lib/store'
import { encaja, euros, palabras } from '../lib/texto'
import { ZONAS } from '../lib/tipos'
import { navigate } from '../router'

export function Tarjeta({ id, porque, sal }: { id: string; porque?: string; sal?: string }) {
  const d = datos.value
  const p = prod(id)
  const rev = d.revisados[id]
  const en = d.lista[id] && !d.lista[id].cogido
  return (
    <article class="tarjeta producto">
      <button class="tarjeta-cabeza con-foto" onClick={() => navigate('/producto/' + id)}>
        <Foto id={id} />
        <span>
          <h3>{p?.n || rev?.nombre}</h3>
          <span class="meta">{p ? [p.f, p.k ? `${euros(p.k)}/kg` : euros(p.p)].filter(Boolean).join(' · ') : 'No está ahora en la tienda online'}</span>
        </span>
      </button>
      {porque && <p>{porque}</p>}
      {sal && <span class="chip-sal">Sal: {sal}</span>}
      <div class="botones-fila">
        <button class={'boton' + (en ? ' on' : ' principal')} disabled={!!en} onClick={() => añadir(id)}>
          {en ? 'En la lista ✓' : 'A la lista'}
        </button>
      </div>
    </article>
  )
}

export function Catalogo() {
  const d = datos.value
  const [vista, setVista] = useState<'rec' | 'todo'>('rec')
  const [q, setQ] = useState('')
  const [seccion, setSeccion] = useState<string | null>(null)
  const peso = usePeso()
  const b = palabras(q)

  const recs = Object.entries(d.revisados)
    .filter(([id, r]) => r.recomendado && !vetado(id, d))
    .filter(([, r]) => !b.length || encaja(b, palabras([r.nombre, r.porque, r.categoria, r.sal].join(' '))))
    .sort((a, z) => (a[1].orden ?? 99) - (z[1].orden ?? 99))
  const cats = [...new Set(recs.map(([, r]) => r.categoria))]

  const resultados = useMemo(() => (vista === 'todo' && b.length ? buscaCatalogo(q, peso, 60) : []), [vista, q, peso])
  const deSeccion = useMemo(() => {
    if (vista !== 'todo' || b.length || !seccion) return []
    return [...catalogo.value.values()].filter((p) => p.z === seccion)
  }, [vista, q, seccion, catalogo.value])

  return (
    <div class="pantalla">
      <div class="fijo">
        <Buscador q={q} setQ={setQ} placeholder={vista === 'rec' ? 'pan, sin sal, chocolate…' : 'Buscar en todo el Mercadona…'} />
      </div>
      <Pestanas
        valor={vista}
        cambia={(v) => {
          setVista(v)
          setSeccion(null)
        }}
        opciones={[
          ['rec', 'Recomendados'],
          ['todo', 'Todo el Mercadona'],
        ]}
      />
      {!b.length && Object.keys(d.avisos).length > 0 && (
        <button class="aviso enlace" onClick={() => navigate('/mercadona')}>
          Novedades del Mercadona de cada semana →
        </button>
      )}
      {vista === 'rec' && (
        <>
          <p class="nota-gris">Lo menos malo de cada tipo, comprobado en la etiqueta. Lo que no te gusta no sale.</p>
          {!recs.length && <Vacio>{b.length ? `Nada recomendado con «${q}». Prueba en «Todo el Mercadona».` : 'Aún no hay recomendados.'}</Vacio>}
          {cats.map((c) => (
            <section key={c} class="zona">
              <h2>{c}</h2>
              {recs.filter(([, r]) => r.categoria === c).map(([id, r]) => (
                <Tarjeta key={id} id={id} porque={r.porque} sal={r.sal} />
              ))}
            </section>
          ))}
        </>
      )}
      {vista === 'todo' && (
        <>
          {!catalogo.value.size && <Vacio>El catálogo aún no se ha descargado. Necesita conexión la primera vez.</Vacio>}
          {b.length > 0 && !resultados.length && <Vacio>Nada con «{q}».</Vacio>}
          {b.length > 0 && (
            <ul class="items">
              {resultados.map((id) => (
                <FilaCat key={id} id={id} />
              ))}
            </ul>
          )}
          {!b.length && !seccion && (
            <ul class="secciones">
              {ZONAS.filter((z) => z !== 'Otros').map((z) => (
                <li key={z}>
                  <button onClick={() => setSeccion(z)}>{z}</button>
                </li>
              ))}
            </ul>
          )}
          {!b.length && seccion && (
            <>
              <button class="volver" onClick={() => setSeccion(null)}>
                ← Secciones
              </button>
              <h2 class="titulo-grande">{seccion}</h2>
              {[...new Set(deSeccion.map((p) => p.s))].map((s) => (
                <section key={s} class="zona">
                  <h2>{s}</h2>
                  <ul class="items">
                    {deSeccion.filter((p) => p.s === s).map((p) => (
                      <FilaCat key={p.i} id={'m' + p.i} />
                    ))}
                  </ul>
                </section>
              ))}
            </>
          )}
        </>
      )}
    </div>
  )
}

function FilaCat({ id }: { id: string }) {
  const d = datos.value
  const p = prod(id)
  const en = d.lista[id] && !d.lista[id].cogido
  return (
    <li class="item con-foto">
      <button class="item-texto fila-foto" onClick={() => navigate('/producto/' + id)}>
        <Foto id={id} tam={200} clase="foto-mini" />
        <span>
          <span class="item-nombre">{p?.n}</span>
          <span class="item-nota">
            {[p?.f, p?.k ? `${euros(p.k)}/kg` : euros(p?.p)].filter(Boolean).join(' · ')}
            {p?.nuevo ? ' · novedad' : ''}
            {vetado(id, d) ? ' · no te gusta' : ''}
          </span>
        </span>
      </button>
      <button class={'mas' + (en ? ' on' : '')} aria-label={en ? 'Ya en la lista' : 'Añadir a la lista'} onClick={() => añadir(id)}>
        {en ? '✓' : '＋'}
      </button>
    </li>
  )
}
