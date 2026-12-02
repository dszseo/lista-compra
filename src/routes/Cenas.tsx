import { useState } from 'preact/hooks'
import { Buscador, Vacio, fechaCorta } from '../components/comunes'
import { añadirRecetas, info, laHeHecho, loTengo, seAcabo } from '../lib/acciones'
import { disponibilidad, estadoIngrediente, recetaOculta, vecesHecha, type EstadoIng } from '../lib/logica'
import { datos, escribe } from '../lib/store'
import { encaja, palabras } from '../lib/texto'
import type { Receta } from '../lib/tipos'
import { navigate } from '../router'

type Filtro = 'todas' | 'tengo' | 'comer' | 'cenar' | 'micro' | 'cocina' | 'sal' | 'fav'

const TIPO = { micro: 'Microondas', cocina: 'Cocinando' }
const PARA = { comer: 'para comer', cenar: 'para cenar', 'las dos': 'para comer o cenar' }

function textoReceta(r: Receta) {
  return palabras([r.titulo, r.detalle, ...r.ingredientes.map((i) => i.nombre)].join(' '))
}

const SIMBOLO: Record<EstadoIng, string> = { tengo: '✓', quizas: '?', falta: '✗', vetado: '⊘' }

/** Ingredientes como fichas: tocar una que tienes = «No tengo» (a la lista y fuera de las sugerencias). */
export function Ingredientes({ rec, conBotones }: { rec: Receta; conBotones: boolean }) {
  const d = datos.value
  return (
    <ul class="ings">
      {rec.ingredientes.map((ing) => {
        const e = estadoIngrediente(ing, d, info)
        return (
          <li key={ing.id} class={'ing ' + e}>
            <button class="ing-nombre" onClick={() => navigate('/producto/' + encodeURIComponent(ing.id))}>
              <span class="simbolo" aria-label={e}>
                {SIMBOLO[e]}
              </span>
              {ing.nombre}
              {ing.texto && <span class="ing-texto"> · {ing.texto}</span>}
            </button>
            {conBotones && e === 'quizas' && (
              <span class="pregunta-queda">
                ¿Te queda?
                <button class="mini" onClick={() => loTengo(ing.id)}>
                  Sí
                </button>
                <button class="mini" onClick={() => seAcabo(ing.id, 'No tienes')}>
                  No
                </button>
              </span>
            )}
            {conBotones && e === 'tengo' && (
              <button class="mini" onClick={() => seAcabo(ing.id, 'No tienes')}>
                No tengo
              </button>
            )}
            {conBotones && e === 'falta' && (
              <button class="mini" onClick={() => loTengo(ing.id)}>
                Lo tengo
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function Cenas() {
  const d = datos.value
  const [q, setQ] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [verOcultas, setVerOcultas] = useState(false)
  const b = palabras(q)
  const todas = Object.entries(d.recetas).sort((a, z) => (a[1].orden ?? 99) - (z[1].orden ?? 99))
  const ocultas = todas.filter(([id]) => recetaOculta(id, d))
  let xs = todas.filter(([id]) => !recetaOculta(id, d))
  if (b.length) xs = xs.filter(([, r]) => encaja(b, textoReceta(r)))
  if (filtro === 'comer' || filtro === 'cenar') xs = xs.filter(([, r]) => !r.para || r.para === 'las dos' || r.para === filtro)
  if (filtro === 'micro' || filtro === 'cocina') xs = xs.filter(([, r]) => r.tipo === filtro)
  if (filtro === 'sal') xs = xs.filter(([, r]) => (r.salG ?? 9) <= 1)
  if (filtro === 'fav') xs = xs.filter(([id]) => d.valoraciones[id]?.valor === 1).sort((a, z) => vecesHecha(z[0], d).veces - vecesHecha(a[0], d).veces)
  const conFaltan = xs.map(([id, r]) => ({ id, r, faltan: disponibilidad(r.ingredientes, d, info).faltan }))
  if (filtro === 'tengo') xs = []

  const tarjeta = (id: string, r: Receta, extra?: preact.ComponentChildren) => {
    const v = d.valoraciones[id]
    const { veces } = vecesHecha(id, d)
    return (
      <article key={id} class="tarjeta receta">
        <button class="tarjeta-cabeza" onClick={() => navigate('/receta/' + id)}>
          <h3>{r.titulo}</h3>
          <span class="meta">
            {TIPO[r.tipo]}
            {r.para ? ` · ${PARA[r.para]}` : ''}
            {r.minutos ? ` · ${r.minutos} min` : ''}
            {veces ? ` · hecha ${veces} ${veces === 1 ? 'vez' : 'veces'}` : ''}
            {v?.valor === 1 ? ' · 👍' : ''}
          </span>
        </button>
        {r.sal && <span class="chip-sal">Sal: {r.sal}</span>}
        {extra}
        <div class="botones-fila">
          <button class="boton suave" onClick={() => añadirRecetas([id])}>
            Añadir a la lista
          </button>
          <button class="boton suave" onClick={() => laHeHecho(id)}>
            La he hecho
          </button>
        </div>
      </article>
    )
  }

  return (
    <div class="pantalla">
      <div class="fijo">
        <Buscador q={q} setQ={setQ} placeholder="Buscar receta o ingrediente…" />
      </div>
      <div class="filtros">
        {(
          [
            ['todas', 'Todas'],
            ['tengo', '¿Qué hago con lo que tengo?'],
            ['comer', 'Para comer'],
            ['cenar', 'Para cenar'],
            ['micro', 'Microondas'],
            ['cocina', 'Cocinando'],
            ['sal', 'Menos sal'],
            ['fav', 'Favoritas'],
          ] as [Filtro, string][]
        ).map(([f, t]) => (
          <button key={f} class={'chip' + (filtro === f ? ' on' : '')} aria-pressed={filtro === f} onClick={() => setFiltro(f)}>
            {t}
          </button>
        ))}
        <button class="chip" onClick={() => navigate('/plan')}>
          Plan de la semana
        </button>
      </div>

      {filtro === 'tengo' ? (
        <>
          <p class="nota-gris">Con lo que hay en la despensa. Si algo no lo tienes, pulsa «No tengo» o «No»: va a la lista y quito las recetas que lo llevan.</p>
          {(() => {
            const ya = conFaltan.filter((c) => c.faltan.length === 0)
            // solo si lo demás lo tienes: una cena de un solo producto que te falta no «le falta una cosa», le falta entera
            const una = conFaltan.filter((c) => c.faltan.length === 1 && c.r.ingredientes.length > 1)
            return (
              <>
                <section class="zona">
                  <h2>Puedes hacerla ya</h2>
                  {!ya.length && <Vacio>Con lo que hay en la despensa no sale ninguna. Mira abajo las que salen comprando una sola cosa.</Vacio>}
                  {ya.map(({ id, r }) => tarjeta(id, r, <Ingredientes rec={r} conBotones />))}
                </section>
                {una.length > 0 && (
                  <details class="ocultas">
                    <summary>Comprando una sola cosa ({una.length})</summary>
                    {una.map(({ id, r, faltan }) => tarjeta(id, r, <p class="nota-gris">Te falta: {faltan[0].nombre}</p>))}
                  </details>
                )}
              </>
            )
          })()}
        </>
      ) : (
        <>
          {!xs.length && <Vacio>{b.length ? `Ninguna receta con «${q}».` : 'No hay recetas con ese filtro.'}</Vacio>}
          {[...new Set(xs.map(([, r]) => r.tipo))].map((t) => (
            <section key={t} class="zona">
              <h2>{TIPO[t]}</h2>
              {xs.filter(([, r]) => r.tipo === t).map(([id, r]) => tarjeta(id, r))}
            </section>
          ))}
        </>
      )}

      {ocultas.length > 0 && (
        <details class="ocultas" open={verOcultas} onToggle={(e) => setVerOcultas((e.target as HTMLDetailsElement).open)}>
          <summary>No te las propongo ({ocultas.length})</summary>
          {ocultas.map(([id, r]) => (
            <div key={id} class="fila-oculta">
              <button class="enlace-texto" onClick={() => navigate('/receta/' + id)}>
                {r.titulo}
              </button>
              <span class="nota-gris">{recetaOculta(id, d)}</span>
            </div>
          ))}
        </details>
      )}
    </div>
  )
}

export function Cena({ id }: { id: string }) {
  const d = datos.value
  const r = d.recetas[id]
  if (!r) return <Vacio>Esta receta ya no está.</Vacio>
  const v = d.valoraciones[id]
  const { veces, ultima } = vecesHecha(id, d)
  const oculta = recetaOculta(id, d)
  const pon = (valor: 1 | -1 | null, noRepetir = false) =>
    escribe([{ col: 'valoraciones', id, data: valor == null ? null : { valor, noRepetir, fecha: Date.now() } }])
  return (
    <div class="pantalla">
      <button class="volver" onClick={() => history.back()}>
        ← Volver
      </button>
      <h2 class="titulo-grande">{r.titulo}</h2>
      <p class="meta">
        {TIPO[r.tipo]}
        {r.minutos ? ` · ${r.minutos} min` : ''}
        {r.sal ? ` · sal: ${r.sal}` : ''}
      </p>
      {oculta && <p class="aviso">{oculta}: no te la propongo.</p>}
      {r.detalle && <p>{r.detalle}</p>}
      {r.pasos && (
        <ol class="pasos">
          {r.pasos.map((p, n) => (
            <li key={n}>{p}</li>
          ))}
        </ol>
      )}
      <h3>Ingredientes</h3>
      <p class="nota-gris">✓ lo tienes · ? seguramente (dura meses) · ✗ te falta</p>
      <Ingredientes rec={r} conBotones />
      <div class="botones-fila">
        <button class="boton principal" onClick={() => añadirRecetas([id])}>
          Añadir a la lista
        </button>
        <button class="boton" onClick={() => laHeHecho(id)}>
          La he hecho
        </button>
      </div>
      <p class="meta">{veces ? `La has hecho ${veces} ${veces === 1 ? 'vez' : 'veces'}; la última, el ${fechaCorta(ultima!)}.` : 'Aún no la has hecho.'}</p>
      <h3>¿Te gusta?</h3>
      <div class="botones-fila">
        <button class={'boton' + (v?.valor === 1 ? ' on' : '')} aria-pressed={v?.valor === 1} onClick={() => pon(v?.valor === 1 ? null : 1)}>
          👍 Me gusta
        </button>
        <button class={'boton' + (v?.valor === -1 && !v.noRepetir ? ' on' : '')} aria-pressed={v?.valor === -1 && !v?.noRepetir} onClick={() => pon(v?.valor === -1 && !v.noRepetir ? null : -1)}>
          👎 No me gusta
        </button>
        <button class={'boton' + (v?.noRepetir ? ' on' : '')} aria-pressed={!!v?.noRepetir} onClick={() => pon(v?.noRepetir ? null : -1, true)}>
          No la repetiría
        </button>
      </div>
    </div>
  )
}

export function Plan() {
  const d = datos.value
  const plan = d.plan.semana?.recetas || []
  const recs = Object.entries(d.recetas).filter(([rid]) => !recetaOculta(rid, d) || plan.includes(rid)).sort((a, z) => (a[1].orden ?? 99) - (z[1].orden ?? 99))
  const cambia = (rid: string, si: boolean) => {
    const nuevo = si ? [...plan, rid] : plan.filter((x) => x !== rid)
    escribe([{ col: 'plan', id: 'semana', data: { recetas: nuevo, fecha: Date.now() } }])
  }
  return (
    <div class="pantalla">
      <button class="volver" onClick={() => history.back()}>
        ← Volver
      </button>
      <h2 class="titulo-grande">Plan de la semana</h2>
      <p class="nota-gris">Marca las comidas y cenas de la semana. Con un botón va todo a la lista, sin repetir nada y preguntando lo de la despensa.</p>
      <ul class="items">
        {recs.map(([rid, r]) => (
          <li key={rid} class="item">
            <input type="checkbox" class="casilla" checked={plan.includes(rid)} aria-label={r.titulo} onChange={(e) => cambia(rid, (e.target as HTMLInputElement).checked)} />
            <button class="item-texto" onClick={() => navigate('/receta/' + rid)}>
              <span class="item-nombre">{r.titulo}</span>
              <span class="item-nota">
                {TIPO[r.tipo]}
            {r.para ? ` · ${PARA[r.para]}` : ''}
                {r.sal ? ` · sal ${r.sal}` : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div class="botones-fila">
        <button class="boton principal" disabled={!plan.length} onClick={() => añadirRecetas(plan)}>
          Añadir las {plan.length || ''} recetas a la lista
        </button>
        <button class="boton" disabled={!plan.length} onClick={() => escribe([{ col: 'plan', id: 'semana', data: { recetas: [], fecha: Date.now() } }])}>
          Vaciar el plan
        </button>
      </div>
    </div>
  )
}
