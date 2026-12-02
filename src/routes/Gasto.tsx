import { useMemo, useState } from 'preact/hooks'
import { Pestanas, Vacio } from '../components/comunes'
import { info } from '../lib/acciones'
import { agrupa, clavePeriodo, gastoPorPeriodo, lineasGasto } from '../lib/logica'
import { datos } from '../lib/store'
import { euros } from '../lib/texto'
import { navigate } from '../router'

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

function etiqueta(clave: string, tipo: 'mes' | 'semana'): string {
  if (tipo === 'mes') {
    const [a, m] = clave.split('-')
    return `${MESES[+m - 1]} ${a}`
  }
  const [, m, d] = clave.split('-')
  return `semana del ${+d} de ${MESES[+m - 1]}`
}

function Barras({ filas, max, alTocar }: { filas: { clave: string; texto: string; total: number; extra?: string }[]; max: number; alTocar?: (clave: string) => void }) {
  return (
    <ul class="barras">
      {filas.map((f) => (
        <li key={f.clave}>
          <button class="barra-fila" disabled={!alTocar} onClick={() => alTocar?.(f.clave)}>
            <span class="barra-texto">
              <span>{f.texto}</span>
              <b>{euros(f.total)}</b>
            </span>
            <span class="barra-fondo">
              <span class="barra-relleno" style={{ width: `${max ? Math.max(2, (f.total / max) * 100) : 0}%` }} />
            </span>
            {f.extra && <span class="item-nota">{f.extra}</span>}
          </button>
        </li>
      ))}
    </ul>
  )
}

export function Gasto() {
  const d = datos.value
  const [tipo, setTipo] = useState<'mes' | 'semana'>('mes')
  const [elegido, setElegido] = useState<string | null>(null)
  const [verTodo, setVerTodo] = useState(false)
  const periodos = useMemo(() => gastoPorPeriodo(d, tipo), [d.compras, tipo])
  const lineas = useMemo(() => lineasGasto(d, info), [d.compras, d.dudas, d.emparejados])
  const actual = elegido && periodos.some((p) => p.clave === elegido) ? elegido : periodos[0]?.clave
  const delPeriodo = lineas.filter((l) => clavePeriodo(l.fecha, tipo) === actual)
  const zonas = agrupa(delPeriodo, (l) => l.zona)
  const tiendas = agrupa(delPeriodo, (l) => l.tienda)
  const productos = agrupa(delPeriodo, (l) => l.id || 't:' + l.nombre)
  const totalPeriodo = periodos.find((p) => p.clave === actual)
  const tickets = Object.entries(d.compras).filter(([, c]) => clavePeriodo(c.fecha, tipo) === actual).sort((a, b) => b[1].fecha.localeCompare(a[1].fecha))
  const media = periodos.length > 1 ? periodos.slice(1).reduce((s, p) => s + p.total, 0) / (periodos.length - 1) : null

  if (!periodos.length) return <Vacio>Aún no hay tickets. Reenvíame el ticket de cada compra y aquí verás lo que gastas.</Vacio>

  return (
    <div class="pantalla">
      <button class="volver" onClick={() => history.back()}>
        ← Volver
      </button>
      <h2 class="titulo-grande">Lo que gastas</h2>
      <p class="nota-gris">Sale de los tickets que me reenvías: lo que pagaste de verdad.</p>
      <Pestanas
        valor={tipo}
        cambia={(v) => {
          setTipo(v)
          setElegido(null)
        }}
        opciones={[
          ['mes', 'Por mes'],
          ['semana', 'Por semana'],
        ]}
      />
      <Barras
        filas={periodos.slice(0, 12).map((p) => ({ clave: p.clave, texto: etiqueta(p.clave, tipo) + (p.clave === actual ? ' ◀' : ''), total: p.total, extra: `${p.compras} ${p.compras === 1 ? 'compra' : 'compras'}` }))}
        max={Math.max(...periodos.slice(0, 12).map((p) => p.total))}
        alTocar={setElegido}
      />
      {media != null && <p class="nota-gris">De media, {euros(media)} {tipo === 'mes' ? 'al mes' : 'a la semana'} (sin contar el {tipo === 'mes' ? 'mes' : 'semana'} en curso).</p>}

      {totalPeriodo && (
        <section class="caja">
          <h3>
            {etiqueta(actual!, tipo)}: {euros(totalPeriodo.total)}
          </h3>
          {tiendas.length > 1 && (
            <>
              <p class="nota-gris">Por tiendas</p>
              <Barras filas={tiendas.map((z) => ({ clave: z.clave, texto: z.clave, total: z.total }))} max={tiendas[0]?.total || 0} />
            </>
          )}
          <p class="nota-gris">Por zonas de la tienda</p>
          <Barras filas={zonas.map((z) => ({ clave: z.clave, texto: z.clave, total: z.total }))} max={zonas[0]?.total || 0} />
        </section>
      )}

      {productos.length > 0 && (
        <section class="caja">
          <h3>En qué se va más</h3>
          <ul class="items">
            {productos.slice(0, verTodo ? 200 : 10).map((p) => {
              const id = p.clave.startsWith('t:') ? null : p.clave
              return (
                <li key={p.clave} class="item">
                  <button class="item-texto" disabled={!id} onClick={() => id && navigate('/producto/' + encodeURIComponent(id))}>
                    <span class="item-nombre">{id ? info(id).nombre : p.clave.slice(2)}</span>
                    <span class="item-nota">{p.veces > 1 ? `${p.veces} veces` : ''}</span>
                  </button>
                  <b>{euros(p.total)}</b>
                </li>
              )
            })}
          </ul>
          {productos.length > 10 && (
            <button class="boton suave" onClick={() => setVerTodo(!verTodo)}>
              {verTodo ? 'Ver menos' : `Ver los ${productos.length}`}
            </button>
          )}
        </section>
      )}

      {tickets.length > 0 && (
        <section class="caja">
          <h3>Tickets</h3>
          {tickets.map(([cid, c]) => (
            <p key={cid} class="fila-ticket">
              <span>{c.fecha.split('-').reverse().join('/')}</span>
              <span class="nota-gris">{c.tienda || 'Mercadona'} · {c.lineas.length} productos</span>
              <b>{euros(c.total)}</b>
            </p>
          ))}
        </section>
      )}
    </div>
  )
}
