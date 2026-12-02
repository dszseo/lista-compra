import { Vacio } from '../components/comunes'
import { aplica, info } from '../lib/acciones'
import { prod } from '../lib/catalogo'
import { vetado } from '../lib/logica'
import { datos } from '../lib/store'
import type { Cambio } from '../lib/logica'
import type { AvisoSemana } from '../lib/tipos'
import { navigate } from '../router'
import { Tarjeta } from './Catalogo'

/** Semanas de avisos sin ver (para el aviso de la lista). */
export function avisosSinVer(): { semanas: string[]; deLoTuyo: number; novedades: number } {
  const d = datos.value
  const vistos = d.ajustes['avisos-vistos']?.porId || {}
  const semanas = Object.keys(d.avisos).filter((k) => !vistos[k]).sort()
  let deLoTuyo = 0
  let novedades = 0
  for (const k of semanas)
    for (const x of d.avisos[k].items) {
      if (vetado(x.id, d)) continue
      if (x.tipo === 'novedad') novedades++
      else deLoTuyo++
    }
  return { semanas, deLoTuyo, novedades }
}

function marcaVisto(semanas: string[]): Cambio {
  const a = datos.value.ajustes['avisos-vistos'] || {}
  const porId = { ...(a.porId || {}) }
  for (const s of semanas) porId[s] = Date.now()
  return { col: 'ajustes', id: 'avisos-vistos', data: { ...a, porId } }
}

const TITULO: Record<string, string> = { quitado: 'Lo han quitado', vuelto: 'Ha vuelto', cambiado: 'Ha cambiado' }

function Semana({ clave, s }: { clave: string; s: AvisoSemana }) {
  const d = datos.value
  const items = s.items.filter((x) => !vetado(x.id, d))
  const tuyo = items.filter((x) => x.tipo !== 'novedad')
  const nuevas = items.filter((x) => x.tipo === 'novedad' && prod(x.id))
  const fecha = new Date(clave + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })
  return (
    <section class="zona">
      <h2>Semana del {fecha}</h2>
      {tuyo.length > 0 && (
        <ul class="items">
          {tuyo.map((x) => (
            <li key={x.tipo + x.id} class="item con-botones">
              <button class="item-texto" onClick={() => navigate('/producto/' + encodeURIComponent(x.id))}>
                <span class="item-nota">{TITULO[x.tipo]}</span>
                <span class="item-nombre">{x.nombre}</span>
                <span class="item-nota">{x.texto}</span>
              </button>
              {x.alternativas?.length ? (
                <span class="chips">
                  <span class="chips-titulo">En su lugar:</span>
                  {x.alternativas.map((a) => (
                    <button key={a.id} class="chip" onClick={() => navigate('/producto/' + encodeURIComponent(a.id))}>
                      {info(a.id).nombre}
                    </button>
                  ))}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {nuevas.length > 0 && (
        <>
          <p class="nota-gris">
            Novedades de lo que sueles comprar ({nuevas.length}{s.novedadesTotal ? ` de ${s.novedadesTotal} nuevas en toda la tienda` : ''}). Si alguna no te interesa, 👎 en su ficha y no te la vuelvo a enseñar.
          </p>
          <div class="lista-tarjetas">
            {nuevas.map((x) => (
              <Tarjeta key={x.id} id={x.id} porque={x.texto} />
            ))}
          </div>
        </>
      )}
      {!tuyo.length && !nuevas.length && <p class="nota-gris">Nada que te afecte.</p>}
    </section>
  )
}

export function Mercadona() {
  const d = datos.value
  const semanas = Object.keys(d.avisos).sort().reverse()
  const { semanas: sinVer } = avisosSinVer()
  return (
    <div class="pantalla">
      <button class="volver" onClick={() => history.back()}>
        ← Volver
      </button>
      <h2 class="titulo-grande">Novedades del Mercadona</h2>
      <p class="nota-gris">Cada domingo miro la tienda: si quitan o cambian algo de lo tuyo y qué sacan nuevo de lo que sueles comprar. Sin precios.</p>
      {sinVer.length > 0 && (
        <button class="boton principal" onClick={() => aplica([marcaVisto(sinVer)], 'Visto')}>
          Visto
        </button>
      )}
      {!semanas.length && <Vacio>Aún no hay avisos. El primero llega el domingo.</Vacio>}
      {semanas.slice(0, 8).map((k) => (
        <Semana key={k} clave={k} s={d.avisos[k]} />
      ))}
    </div>
  )
}


