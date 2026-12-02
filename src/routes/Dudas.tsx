import { useState } from 'preact/hooks'
import { usePeso } from '../components/Añadir'
import { Vacio } from '../components/comunes'
import { dudasPendientes, resuelveDuda } from '../lib/acciones'
import { buscaCatalogo, prod } from '../lib/catalogo'
import { datos } from '../lib/store'
import { euros } from '../lib/texto'

function Buscar({ dudaId }: { dudaId: string }) {
  const [q, setQ] = useState('')
  const peso = usePeso()
  const r = q.trim().length >= 2 ? buscaCatalogo(q, peso, 6) : []
  return (
    <div class="buscar-otro">
      <input type="search" placeholder="Buscar otro producto…" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
      {r.map((id) => (
        <button key={id} class="opcion" onClick={() => resuelveDuda(dudaId, id)}>
          {prod(id)?.n} <span class="nota-gris">{euros(prod(id)?.p)}</span>
        </button>
      ))}
    </div>
  )
}

export function Dudas() {
  const d = datos.value
  const ids = dudasPendientes()
  const [buscando, setBuscando] = useState<string | null>(null)
  return (
    <div class="pantalla">
      <button class="volver" onClick={() => history.back()}>
        ← Volver
      </button>
      <h2 class="titulo-grande">¿Qué es esto del ticket?</h2>
      <p class="nota-gris">El ticket abrevia los nombres. Elige cuál es; lo aprendo y la próxima vez lo reconozco solo.</p>
      {!ids.length && <Vacio>No queda ninguna duda. 👌</Vacio>}
      {ids.map((k) => {
        const du = d.dudas[k]
        const unidad = du.kg ? `${du.kg.toLocaleString('es-ES')} kg` : `${du.cantidad} × ${euros(du.importe / du.cantidad)}`
        return (
          <article key={k} class="tarjeta">
            <h3>«{du.ticket}»</h3>
            <p class="meta">
              {unidad} · {euros(du.importe)} · ticket del {d.compras[du.compra]?.fecha.split('-').reverse().join('/')}
            </p>
            {du.candidatos.map((c) => (
              <button key={c.id} class="opcion" onClick={() => resuelveDuda(k, c.id)}>
                {c.nombre} <span class="nota-gris">{euros(c.precio)}</span>
              </button>
            ))}
            <div class="botones-fila">
              <button class="boton suave" onClick={() => setBuscando(buscando === k ? null : k)}>
                Es otro
              </button>
              <button class="boton suave" onClick={() => resuelveDuda(k, 'ignorar')}>
                No apuntarlo
              </button>
            </div>
            {buscando === k && <Buscar dudaId={k} />}
          </article>
        )
      })}
    </div>
  )
}
