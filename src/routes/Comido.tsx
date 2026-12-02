import { useState } from 'preact/hooks'
import { aplica } from '../lib/acciones'
import { datos } from '../lib/store'
import { dictar } from '../lib/voz'

/** «Cuéntame qué comes»: por encima, cuando te acuerdes. No es un diario: lo repaso yo
 *  cada cierto tiempo, con las cenas hechas y los tickets, y te propongo cambios. */
export function Comido() {
  const d = datos.value
  const [texto, setTexto] = useState('')
  const [oyendo, setOyendo] = useState(false)
  const notas = Object.entries(d.comido).sort((a, b) => b[1].fecha - a[1].fecha)

  const guarda = () => {
    const t = texto.trim()
    if (!t) return
    const id = 'c' + Date.now().toString(36)
    aplica([{ col: 'comido', id, data: { texto: t, fecha: Date.now() } }], 'Apuntado. Ya lo miraré')
    setTexto('')
  }
  const voz = () => {
    if (dictar((t) => setTexto((x) => (x ? x.trimEnd() + ' ' : '') + t), () => setOyendo(false))) setOyendo(true)
  }

  return (
    <div class="pantalla">
      <button class="volver" onClick={() => history.back()}>
        ← Volver
      </button>
      <h2 class="titulo-grande">Cuéntame qué comes</h2>
      <p class="nota-gris">Por encima y cuando te acuerdes: desayunos, comidas, cafés, lo que picas… No hace falta apuntarlo todo ni todos los días. Cada cierto tiempo lo miro junto con las recetas que haces y los tickets y te digo qué mejorar.</p>
      <div class="caja comido">
        <textarea
          rows={4}
          value={texto}
          placeholder="Esta semana he desayunado café con tostadas, a mediodía menú del bar…"
          onInput={(e) => setTexto((e.target as HTMLTextAreaElement).value)}
        />
        <div class="botones-fila">
          <button class={'boton' + (oyendo ? ' on' : '')} onClick={voz} aria-label="Dictar">
            {oyendo ? 'Te escucho…' : '🎤 Dictar'}
          </button>
          <button class="boton principal" disabled={!texto.trim()} onClick={guarda}>
            Guardar
          </button>
        </div>
      </div>
      {notas.length > 0 && (
        <section>
          <h3>Lo que me has contado</h3>
          <ul class="items">
            {notas.map(([id, n]) => (
              <li key={id} class="item">
                <span class="item-texto estatico">
                  <span class="item-nota">{new Date(n.fecha).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                  <span>{n.texto}</span>
                </span>
                <button class="quitar" aria-label="Borrar" onClick={() => aplica([{ col: 'comido', id, data: null }], 'Borrado')}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
