import { useEffect, useState } from 'preact/hooks'
import { Añadir } from '../components/Añadir'
import { Vacio, cuanto } from '../components/comunes'
import { añadir, cambiaAviso, cambiaItem, gastaUna, gusto, habitual, info, loTengo, quedaPoco, quitarDeLista, quitarDespensa, seAcabo, vincular } from '../lib/acciones'
import { buscarEnMercadona, enlaceMercadona, foto, prod } from '../lib/catalogo'
import { avisoUnidades, comprasPorProducto, compradosMap, nombreUnidad, ritmo, textoQuedan, ultimoPrecio } from '../lib/logica'
import { api, bd, config, datos } from '../lib/store'
import { euros, textoPlano } from '../lib/texto'
import { ZONAS } from '../lib/tipos'
import { navigate } from '../router'

interface Detalle {
  detalle: {
    photos?: { regular: string; perspective: number }[]
    nutrition_information?: { ingredients?: string; allergens?: string }
    details?: { storage_instructions?: string; usage_instructions?: string; origin?: string }
    price_instructions?: { total_units?: number | null }
  } | null
  off: { sal?: number | null; nutriscore?: string | null; nova?: number | null } | null
}

/** Detalle del producto: del servidor (si hay conexión) y guardado para verlo sin cobertura. */
function useDetalle(pid: string | null) {
  const [det, setDet] = useState<Detalle | null>(null)
  useEffect(() => {
    if (!pid) return
    let vivo = true
    void (async () => {
      const g = (await bd.meta.get('ficha:' + pid))?.v as Detalle | undefined
      if (g && vivo) setDet(g)
      if (!config.value) return
      try {
        const r = await api('/producto/' + pid)
        if (!r.ok) return
        const j = (await r.json()) as Detalle
        if (vivo) setDet(j)
        if (j.detalle) await bd.meta.put({ k: 'ficha:' + pid, v: j })
      } catch {
        /* sin conexión */
      }
    })()
    return () => {
      vivo = false
    }
  }, [pid])
  return det
}

/** «Avísame cuando queden: N»: a la lista cuando quedan tantas (por defecto, un tercio). */
function Aviso({ id, u, un }: { id: string; u: number; un: string }) {
  const d = datos.value
  const n = avisoUnidades(id, d, info) ?? 1
  const propio = d.ajustes.avisos?.porId?.[id] != null
  return (
    <p class="meta aviso-uds">
      <span>
        Viene{u === 1 ? '' : 'n'} {u} {un}. Avísame cuando {n === 1 ? 'quede' : 'queden'}{' '}
      </span>
      <span class="cantidad">
        <button aria-label="Una menos" disabled={n <= 1} onClick={() => cambiaAviso(id, n - 1)}>
          −
        </button>
        <span class="num">{n}</span>
        <button aria-label="Una más" disabled={n >= u - 1} onClick={() => cambiaAviso(id, n + 1)}>
          +
        </button>
      </span>
      <span> {nombreUnidad(un, n)}</span>
      {propio && (
        <button class="enlace-texto" onClick={() => cambiaAviso(id, null)}>
          (lo normal)
        </button>
      )}
    </p>
  )
}

const MOTIVOS = ['Sabor', 'Textura', 'Precio', 'Se pone malo pronto', 'Demasiada sal', 'Otro']

export function Producto({ id }: { id: string }) {
  const d = datos.value
  const p = prod(id)
  const det = useDetalle(p ? p.i : null)
  const [motivo, setMotivo] = useState(false)
  const i = info(id)
  const rev = d.revisados[id]
  const enLista = d.lista[id]
  const desp = d.despensa[id]
  const g = d.gustos[id]
  const comprado = compradosMap(d).get(id)
  const pagado = ultimoPrecio(id, d)
  const url = enlaceMercadona(id)
  // solo fotos del servidor de imágenes del Mercadona (nada de enlaces raros si los datos vinieran mal)
  const fotos = (det?.detalle?.photos || []).map((f) => f.regular).filter((u) => typeof u === 'string' && u.startsWith('https://prod-mercadona.imgix.net/'))
  const principal = fotos[0] || foto(p, 600)
  const ingredientes = textoPlano(det?.detalle?.nutrition_information?.ingredients)
  const alergenos = textoPlano(det?.detalle?.nutrition_information?.allergens)
  const enRecetas = Object.entries(d.recetas).filter(([, r]) => r.ingredientes.some((x) => x.id === id))
  const alt = rev?.alternativa
  const r = comprasPorProducto(d).get(id)
  const rit = r ? ritmo(r) : null
  const dura = rit ? Math.max(1, Math.round(rit.dias)) : null

  return (
    <div class="pantalla ficha">
      <button class="volver" onClick={() => history.back()}>
        ← Volver
      </button>
      {principal && <img class="foto-grande" src={principal} alt="" referrerpolicy="no-referrer" />}
      {fotos.length > 1 && (
        <div class="fotos">
          {fotos.slice(1).map((f) => (
            <a key={f} href={f.replace(/h=600&w=600/, 'h=1600&w=1600')} target="_blank" rel="noopener noreferrer">
              <img src={f.replace(/h=600&w=600/, 'h=300&w=300')} alt="Otra foto del envase" loading="lazy" referrerpolicy="no-referrer" />
            </a>
          ))}
        </div>
      )}
      <h2 class="titulo-grande">{i.nombre}</h2>
      {p ? (
        <p class="meta">
          {[p.f, p.k ? `${euros(p.k)}/kg` : euros(p.p), p.s].filter(Boolean).join(' · ')}
          {p.nuevo ? ' · novedad' : ''}
        </p>
      ) : id.startsWith('m') ? (
        <p class="aviso">Este producto no aparece ahora en la tienda online (puede que lo hayan quitado o que esté agotado).</p>
      ) : (
        <label class="campo">
          Zona de la tienda
          <select
            value={enLista?.zona || desp?.zona || 'Otros'}
            onChange={(e) => {
              const z = (e.target as HTMLSelectElement).value
              if (enLista) cambiaItem(id, { zona: z })
            }}
          >
            {ZONAS.map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
        </label>
      )}

      {(rev?.porque || rev?.sal || rev?.nota) && (
        <div class="caja">
          {rev.sal && <span class="chip-sal">Sal: {rev.sal}</span>}
          {rev.porque && <p>{rev.porque}</p>}
          {rev.nota && <p class="nota-gris">{rev.nota}</p>}
        </div>
      )}
      {det?.off && (det.off.sal != null || det.off.nutriscore) && (
        <p class="meta">
          {det.off.sal != null ? `Sal: ${det.off.sal.toLocaleString('es-ES')} g por 100 g` : ''}
          {det.off.nutriscore ? ` · Nutri-Score ${det.off.nutriscore.toUpperCase()}` : ''}
          {det.off.nova ? ` · procesado: NOVA ${det.off.nova}` : ''}
        </p>
      )}
      {alt && d.gustos[alt]?.valor !== -1 && (
        <button class="aviso enlace" onClick={() => navigate('/producto/' + alt)}>
          Más sano: {info(alt).nombre} →
        </button>
      )}

      <div class="botones-fila">
        {enLista && !enLista.cogido ? (
          <button class="boton on" onClick={() => quitarDeLista(id)}>
            En la lista ✓ (quitar)
          </button>
        ) : (
          <button class="boton principal" onClick={() => añadir(id)}>
            Añadir a la lista
          </button>
        )}
        {url && (
          <a class="boton" href={url} target="_blank" rel="noopener noreferrer">
            Ver en el Mercadona
          </a>
        )}
        {!url && !id.startsWith('m') && (
          <a class="boton" href={buscarEnMercadona(i.nombre)} target="_blank" rel="noopener noreferrer">
            Buscar en el Mercadona
          </a>
        )}
      </div>

      {!id.startsWith('m') && (enLista || desp || d.habituales[id]) && (
        <div class="caja">
          <p>
            <b>¿Cuál es del Mercadona?</b> Elígelo y queda vinculado: tendrá su enlace a la tienda para la compra online.
          </p>
          <Añadir
            inicial={i.nombre}
            sinTal
            placeholder="Busca el producto…"
            alAñadir={(mid) => {
              if (!mid.startsWith('m')) return
              vincular(id, mid)
              navigate('/producto/' + encodeURIComponent(mid), true)
            }}
          />
        </div>
      )}

      <h3>En casa</h3>
      <div class="botones-fila">
        {desp?.estado === 'tengo' ? (
          <>
            <span class="estado">Lo tienes{textoQuedan(id, desp.unidades, info) ? ` (${textoQuedan(id, desp.unidades, info)})` : cuanto(desp.unidades) ? ` (${cuanto(desp.unidades)})` : ''}</span>
            {desp.unidades != null && (
              <button class="boton" onClick={() => gastaUna(id)}>
                −1
              </button>
            )}
            {!(enLista && !enLista.cogido) && (
              <button class="boton" onClick={() => quedaPoco(id)}>
                Queda poco
              </button>
            )}
            <button class="boton" onClick={() => seAcabo(id)}>
              Se ha acabado
            </button>
          </>
        ) : (
          <>
            <span class="estado">{desp ? 'Se acabó' : 'No está en la despensa'}</span>
            <button class="boton" onClick={() => loTengo(id)}>
              Lo tengo
            </button>
          </>
        )}
        {desp && (
          <button class="boton suave" onClick={() => quitarDespensa(id)}>
            Quitar de la despensa
          </button>
        )}
      </div>
      {i.u && i.u >= 2 && !i.larga && <Aviso id={id} u={i.u} un={i.un || 'ud.'} />}
      {dura && <p class="meta">Por tus tickets, un envase te dura unos {dura} días.</p>}
      {i.larga && <p class="nota-gris">Dura meses: las recetas no lo descuentan y, si no sé si te queda, te pregunto.</p>}

      <h3>¿Te gusta?</h3>
      <div class="botones-fila">
        <button class={'boton' + (g?.valor === 1 ? ' on' : '')} aria-pressed={g?.valor === 1} onClick={() => gusto(id, g?.valor === 1 ? null : 1)}>
          👍 Me gusta
        </button>
        <button class={'boton' + (g?.valor === -1 ? ' on' : '')} aria-pressed={g?.valor === -1} onClick={() => (g?.valor === -1 ? gusto(id, null) : setMotivo(true))}>
          👎 No me gusta
        </button>
        <button class={'boton' + (d.habituales[id] ? ' on' : '')} aria-pressed={!!d.habituales[id]} onClick={() => habitual(id, !d.habituales[id])}>
          ⭐ Lo de siempre
        </button>
      </div>
      {g?.valor === -1 && <p class="nota-gris">No te lo propongo{g.motivo ? ` (${g.motivo.toLowerCase()})` : ''}. Vuelve a pulsar 👎 para quitar el veto.</p>}
      {motivo && (
        <div class="caja">
          <p>¿Por qué no te gusta? (si quieres; me ayuda a no proponerte otros parecidos)</p>
          <div class="chips">
            {MOTIVOS.map((m) => (
              <button
                key={m}
                class="chip"
                onClick={() => {
                  gusto(id, -1, m)
                  setMotivo(false)
                }}
              >
                {m}
              </button>
            ))}
            <button
              class="chip fuerte"
              onClick={() => {
                gusto(id, -1)
                setMotivo(false)
              }}
            >
              Sin motivo
            </button>
          </div>
        </div>
      )}

      {pagado && <p class="meta">La última vez lo pagaste a {euros(pagado.precio)}{pagado.porKg ? '/kg' : ''} ({pagado.fecha.split('-').reverse().join('/')}).</p>}
      {comprado && <p class="meta">Comprado {comprado.veces} {comprado.veces === 1 ? 'vez' : 'veces'}; la última, el {new Date(comprado.ultima).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}.</p>}
      {enRecetas.length > 0 && (
        <>
          <h3>Sale en</h3>
          <ul class="enlaces">
            {enRecetas.map(([rid, r]) => (
              <li key={rid}>
                <button class="enlace-texto" onClick={() => navigate('/receta/' + rid)}>
                  {r.titulo}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {ingredientes && (
        <>
          <h3>Ingredientes</h3>
          <p class="texto-pequeno">{ingredientes}</p>
        </>
      )}
      {alergenos && (
        <>
          <h3>Alérgenos</h3>
          <p class="texto-pequeno">{alergenos}</p>
        </>
      )}
      {p && !det?.detalle && config.value && <p class="nota-gris">Los ingredientes y el resto de fotos aún no están bajados para este producto.</p>}
      {!p && !id.startsWith('m') && !enLista && !desp && <Vacio>Producto escrito a mano.</Vacio>}
    </div>
  )
}
