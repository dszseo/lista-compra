import { useMemo, useRef, useState } from 'preact/hooks'
import { buscaCatalogo, prod } from '../lib/catalogo'
import { añadir, añadirTexto, añadirVarios, nombre } from '../lib/acciones'
import { compradosMap, vetado } from '../lib/logica'
import { datos } from '../lib/store'
import { divideLista, palabras, slug } from '../lib/texto'
import { toast } from '../lib/toast'

type Rec = { new (): SpeechRecognitionLike }
interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
}
const Reconocimiento: Rec | undefined = (globalThis as unknown as { SpeechRecognition?: Rec; webkitSpeechRecognition?: Rec }).SpeechRecognition
  || (globalThis as unknown as { webkitSpeechRecognition?: Rec }).webkitSpeechRecognition

/** Prioridad al sugerir: lo que ya compras, lo de siempre, lo revisado. */
export function usePeso() {
  const d = datos.value
  return useMemo(() => {
    const comprados = compradosMap(d)
    return (id: string) => {
      if (vetado(id, d)) return -5
      return (comprados.get(id)?.veces || 0) * 2 + (d.habituales[id] ? 3 : 0) + (d.gustos[id]?.valor === 1 ? 3 : 0) + (d.revisados[id] ? 1 : 0) + (d.despensa[id] ? 1 : 0)
    }
  }, [d.compras, d.habituales, d.gustos, d.revisados, d.despensa, d.dudas, d.emparejados])
}

/** El mejor producto para un texto dictado: si encaja bien con algo del catálogo, ese;
 *  si no, se apunta tal cual. */
function mejor(texto: string, peso: (id: string) => number): string | null {
  const r = buscaCatalogo(texto, peso, 1)
  if (!r.length) return null
  const p = prod(r[0])
  const b = palabras(texto)
  const w = palabras(p?.n || '')
  return b.every((x) => w.some((y) => y.startsWith(x))) && peso(r[0]) >= 0 ? r[0] : null
}

/**
 * Casilla de añadir: escribe y a la segunda letra sugiere (primero lo que ya compras).
 * Intro añade la primera sugerencia. «Tal cual» apunta el texto si no está en el catálogo.
 * También sirve de buscador: `onQ` recibe lo escrito para filtrar la lista.
 */
export function Añadir({ onQ, alAñadir, placeholder = 'Añadir: leche, huevos…', inicial = '', sinTal = false }: { onQ?: (q: string) => void; alAñadir?: (id: string, texto?: string) => void; placeholder?: string; inicial?: string; sinTal?: boolean }) {
  const [q, setQ] = useState(inicial)
  const [escuchando, setEscuchando] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const peso = usePeso()
  const d = datos.value
  const sugerencias = useMemo(() => (q.trim().length >= 2 ? buscaCatalogo(q, peso, 7) : []), [q, peso])

  const cambia = (v: string) => {
    setQ(v)
    onQ?.(v)
  }
  const hecho = (id: string) => {
    if (alAñadir) alAñadir(id)
    else añadir(id)
    cambia('')
    input.current?.focus()
  }
  const tal = () => {
    const t = q.trim()
    if (!t) return
    if (alAñadir) alAñadir(añadirTextoId(t), t)
    else añadirTexto(t)
    cambia('')
    input.current?.focus()
  }

  const voz = () => {
    if (!Reconocimiento) return toast('Este navegador no deja dictar. Usa el micrófono del teclado.')
    const r = new Reconocimiento()
    r.lang = 'es-ES'
    r.interimResults = false
    r.maxAlternatives = 1
    r.onresult = (e) => {
      const dicho = e.results[0][0].transcript
      const trozos = divideLista(dicho)
      const ids: string[] = []
      const sueltos: string[] = []
      for (const t of trozos) {
        const id = mejor(t, peso)
        if (id) ids.push(id)
        else sueltos.push(t)
      }
      if (alAñadir) {
        ids.forEach((id) => alAñadir(id))
        sueltos.forEach((t) => alAñadir(añadirTextoId(t), t))
        return
      }
      if (ids.length) añadirVarios(ids, 'voz')
      sueltos.forEach((t) => añadirTexto(t))
      if (!ids.length && !sueltos.length) toast('No he entendido nada. Prueba otra vez.')
    }
    r.onerror = (e) => toast(e.error === 'not-allowed' ? 'Sin permiso para el micrófono.' : 'No se ha podido dictar.')
    r.onend = () => setEscuchando(false)
    setEscuchando(true)
    r.start()
  }

  return (
    <div class="anadir">
      <form
        class="anadir-fila"
        onSubmit={(e) => {
          e.preventDefault()
          if (sugerencias[0]) hecho(sugerencias[0])
          else if (!sinTal) tal()
        }}
      >
        <input
          ref={input}
          type="search"
          enterKeyHint="done"
          autocomplete="off"
          aria-label="Añadir o buscar un producto"
          placeholder={placeholder}
          value={q}
          onInput={(e) => cambia((e.target as HTMLInputElement).value)}
        />
        <button type="button" class={'icono' + (escuchando ? ' activo' : '')} aria-label="Dictar productos" onClick={voz}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
        </button>
      </form>
      {q.trim().length >= 2 && (
        <ul class="sugerencias" role="listbox">
          {sugerencias.map((id, n) => {
            const p = prod(id)
            const enLista = d.lista[id] && !d.lista[id].cogido
            return (
              <li key={id}>
                <button type="button" class={n === 0 ? 'primera' : ''} onClick={() => hecho(id)}>
                  <span class="sug-nombre">{p?.n || nombre(id)}</span>
                  <span class="sug-extra">
                    {vetado(id, d) ? 'no te gusta · ' : ''}
                    {enLista ? 'ya en la lista' : p?.f}
                  </span>
                </button>
              </li>
            )
          })}
          {!sinTal && (
            <li>
              <button type="button" class={'tal' + (sugerencias.length ? '' : ' primera')} onClick={tal}>
                ＋ «{q.trim()}» tal cual
              </button>
            </li>
          )}
          {sinTal && !sugerencias.length && <li class="nota-gris">No encuentro nada con «{q.trim()}». Prueba con otra palabra.</li>}
        </ul>
      )}
    </div>
  )
}

/** Id para un texto suelto (sin tocar la lista): lo usan los modos que no añaden a la lista. */
export function añadirTextoId(t: string): string {
  return 't-' + slug(t)
}
