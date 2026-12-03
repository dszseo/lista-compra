import { useMemo, useState } from 'preact/hooks'
import { Añadir } from '../components/Añadir'
import { Dialogo, Vacio } from '../components/comunes'
import { ahoraNo, añadir, añadirVarios, cambiaItem, dudasPendientes, info, nombre, quitarDeLista, terminarCompra } from '../lib/acciones'
import { buscarEnMercadona, enlaceMercadona } from '../lib/catalogo'
import { creoQueToca, vetado, type Toca } from '../lib/logica'
import { datos } from '../lib/store'
import { encaja, palabras } from '../lib/texto'
import { toast } from '../lib/toast'
import { ZONAS, type ItemLista } from '../lib/tipos'
import { navigate } from '../router'
import { avisosSinVer } from './Mercadona'

export function ordenZonas(): string[] {
  const o = datos.value.ajustes.zonas?.orden
  if (!o?.length) return ZONAS
  return [...o, ...ZONAS.filter((z) => !o.includes(z))]
}

function Fila({ id, it, online }: { id: string; it: ItemLista; online: boolean }) {
  const d = datos.value
  const nCenas = it.cenas?.filter((r) => d.recetas[r]).length || 0
  const nota = [it.nota, nCenas > 1 ? `para ${nCenas} recetas` : nCenas === 1 ? `para ${d.recetas[it.cenas!.find((r) => d.recetas[r])!].titulo.toLowerCase()}` : ''].filter(Boolean).join(' · ')
  const url = online ? enlaceMercadona(id) : null
  return (
    <li class={'item' + (it.cogido ? ' cogido' : '')}>
      <input type="checkbox" class="casilla" checked={it.cogido} aria-label={`Cogido: ${it.nombre}`} onChange={(e) => cambiaItem(id, { cogido: (e.target as HTMLInputElement).checked })} />
      <button class="item-texto" onClick={() => navigate('/producto/' + encodeURIComponent(id))}>
        <span class="item-nombre">{it.nombre}</span>
        {nota && <span class="item-nota">{nota}</span>}
      </button>
      {!it.cogido && (
        <span class="cantidad">
          {it.cantidad > 1 && (
            <button aria-label="Una menos" onClick={() => cambiaItem(id, { cantidad: it.cantidad - 1 })}>
              −
            </button>
          )}
          {it.cantidad > 1 && <span class="num">×{it.cantidad}</span>}
          <button aria-label="Una más" onClick={() => cambiaItem(id, { cantidad: (it.cantidad || 1) + 1 })}>
            +
          </button>
        </span>
      )}
      {url && (
        <a class="ir" href={url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${it.nombre} en la tienda online`}>
          Abrir
        </a>
      )}
      {online && !url && !it.cogido && (
        <a class="ir" href={buscarEnMercadona(it.nombre)} target="_blank" rel="noopener noreferrer" aria-label={`Buscar ${it.nombre} en la tienda online`}>
          Buscar
        </a>
      )}
      <button class="quitar" aria-label={`Quitar ${it.nombre}`} onClick={() => quitarDeLista(id)}>
        ✕
      </button>
    </li>
  )
}

/** Lo que la app cree que hay que comprar (despensa y ritmo de gasto): lo revisa el usuario. */
function CreoQueToca({ toca }: { toca: Toca[] }) {
  const [abierto, setAbierto] = useState(true)
  return (
    <section class="caja toca">
      <button class="toca-cabeza" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        <span>
          <b>Creo que ya toca comprar</b> <span class="nota-gris">({toca.length}) · revísalo</span>
        </span>
        <span aria-hidden="true">{abierto ? '▲' : '▼'}</span>
      </button>
      {abierto && (
        <>
          <ul class="items">
            {toca.map((t) => (
              <li key={t.id} class="item">
                <button class="item-texto" onClick={() => navigate('/producto/' + encodeURIComponent(t.id))}>
                  <span class="item-nombre">{nombre(t.id)}</span>
                  <span class="item-nota">{t.texto}</span>
                </button>
                <button class="mini fuerte" onClick={() => añadir(t.id, 'auto')}>
                  Añadir
                </button>
                <button class="mini" onClick={() => ahoraNo(t)}>
                  {t.por === 'ritmo' ? 'Aún tengo' : 'Ahora no'}
                </button>
              </li>
            ))}
          </ul>
          {toca.length > 1 && (
            <button class="boton suave" onClick={() => añadirVarios(toca.map((t) => t.id), 'auto')}>
              Añadir todo
            </button>
          )}
        </>
      )}
    </section>
  )
}

export function Lista() {
  const d = datos.value
  const [q, setQ] = useState('')
  const [online, setOnline] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const items = Object.entries(d.lista)
  const b = palabras(q)
  const visibles = b.length ? items.filter(([, it]) => encaja(b, palabras(it.nombre))) : items
  const pendientes = visibles.filter(([, it]) => !it.cogido)
  const cogidos = visibles.filter(([, it]) => it.cogido)
  const zonas = ordenZonas()
  const porZona = (z: string) => pendientes.filter(([, it]) => (zonas.includes(it.zona) ? it.zona : 'Otros') === z).sort((a, b2) => a[1].nombre.localeCompare(b2[1].nombre, 'es'))
  const habituales = Object.keys(d.habituales).filter((id) => !(d.lista[id] && !d.lista[id].cogido) && !vetado(id, d))
  const toca = useMemo(() => creoQueToca(d, info, Date.now()), [d.compras, d.lista, d.despensa, d.emparejados, d.ajustes, d.gustos])
  const dudas = dudasPendientes()
  const av = avisosSinVer()
  const totalPend = items.filter(([, it]) => !it.cogido).length

  const compartir = async () => {
    const texto = zonas
      .map((z) => {
        const xs = items.filter(([, it]) => !it.cogido && (zonas.includes(it.zona) ? it.zona : 'Otros') === z)
        return xs.length ? `${z}:\n` + xs.map(([, it]) => `- ${it.nombre}${it.cantidad > 1 ? ` ×${it.cantidad}` : ''}`).join('\n') : ''
      })
      .filter(Boolean)
      .join('\n\n')
    if (!texto) return toast('La lista está vacía')
    try {
      if (navigator.share) await navigator.share({ text: 'Lista de la compra\n\n' + texto })
      else {
        await navigator.clipboard.writeText(texto)
        toast('Lista copiada')
      }
    } catch {
      /* cancelado */
    }
  }

  return (
    <div class="pantalla">
      <div class="fijo">
        <Añadir onQ={setQ} />
      </div>

      {dudas.length > 0 && (
        <button class="aviso enlace" onClick={() => navigate('/dudas')}>
          Del último ticket no sé qué son {dudas.length === 1 ? '1 producto' : `${dudas.length} productos`}. Toca para decírmelo →
        </button>
      )}

      {!q && av.semanas.length > 0 && (av.deLoTuyo > 0 || av.novedades > 0) && (
        <button class="aviso enlace" onClick={() => navigate('/mercadona')}>
          Mercadona: {[av.deLoTuyo ? `${av.deLoTuyo} ${av.deLoTuyo === 1 ? 'cambio' : 'cambios'} en lo tuyo` : '', av.novedades ? `${av.novedades} ${av.novedades === 1 ? 'novedad' : 'novedades'} de lo que sueles comprar` : ''].filter(Boolean).join(' · ')} →
        </button>
      )}

      {!q && toca.length > 0 && <CreoQueToca toca={toca} />}

      {!q && habituales.length > 0 && (
        <div class="chips-zona">
          {habituales.length > 0 && (
            <div class="chips">
              <span class="chips-titulo">Lo de siempre</span>
              {habituales.map((id) => (
                <button key={id} class="chip" onClick={() => añadir(id, 'habitual')}>
                  ＋ {nombre(id)}
                </button>
              ))}
              {habituales.length > 1 && (
                <button class="chip fuerte" onClick={() => añadirVarios(habituales, 'habitual')}>
                  Añadir todo
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <div class="barra">
        <span class="cuenta">{totalPend ? `${totalPend} por coger` : 'Nada por coger'}</span>
        <span class="barra-botones">
          <button class={'boton suave' + (online ? ' on' : '')} aria-pressed={online} onClick={() => setOnline(!online)} title="Enseña un enlace a cada producto en la tienda online">
            Compra online
          </button>
          <button class="boton suave" onClick={compartir}>
            Compartir
          </button>
        </span>
      </div>

      {!items.length && <Vacio>La lista está vacía. Escribe arriba lo que necesitas o añade una receta desde «Recetas».</Vacio>}
      {items.length > 0 && !visibles.length && <Vacio>Nada en la lista con «{q}». Toca una sugerencia para añadirlo.</Vacio>}

      {zonas.map((z) => {
        const xs = porZona(z)
        if (!xs.length) return null
        return (
          <section key={z} class="zona">
            <h2>{z}</h2>
            <ul class="items">
              {xs.map(([id, it]) => (
                <Fila key={id} id={id} it={it} online={online} />
              ))}
            </ul>
          </section>
        )
      })}

      {cogidos.length > 0 && (
        <section class="zona carro">
          <h2>En el carro ({cogidos.length})</h2>
          <ul class="items">
            {cogidos.map(([id, it]) => (
              <Fila key={id} id={id} it={it} online={false} />
            ))}
          </ul>
          <button class="boton principal ancho" onClick={() => setConfirmar(true)}>
            Terminar compra
          </button>
        </section>
      )}

      {confirmar && (
        <Dialogo titulo="Terminar la compra" cerrar={() => setConfirmar(false)}>
          <p>
            Lo que está en el carro ({cogidos.length}) pasa a la despensa y sale de la lista. Cuando me reenvíes el ticket, lo confirmo sin contarlo dos veces.
          </p>
          <div class="botones">
            <button class="boton" onClick={() => setConfirmar(false)}>
              Cancelar
            </button>
            <button
              class="boton principal"
              onClick={() => {
                terminarCompra()
                setConfirmar(false)
              }}
            >
              Pasar a la despensa
            </button>
          </div>
        </Dialogo>
      )}
    </div>
  )
}
