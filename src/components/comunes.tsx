import type { ComponentChildren } from 'preact'
import { useEffect } from 'preact/hooks'
import { foto, prod } from '../lib/catalogo'

export function Buscador({ q, setQ, placeholder = 'Buscar…' }: { q: string; setQ: (v: string) => void; placeholder?: string }) {
  return (
    <div class="buscador">
      <input type="search" autocomplete="off" aria-label="Buscar" placeholder={placeholder} value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
    </div>
  )
}

export function Dialogo({ titulo, children, cerrar }: { titulo: string; children: ComponentChildren; cerrar: () => void }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && cerrar()
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [cerrar])
  return (
    <div class="fondo" onClick={cerrar}>
      <div class="dialogo" role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
        <h2>{titulo}</h2>
        {children}
      </div>
    </div>
  )
}

export function Foto({ id, tam = 300, clase = 'foto' }: { id: string; tam?: number; clase?: string }) {
  const u = foto(prod(id), tam)
  if (!u) return <span class={clase + ' sin-foto'} aria-hidden="true" />
  return <img class={clase} src={u} alt="" loading="lazy" referrerpolicy="no-referrer" onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')} />
}

export function Pestanas<T extends string>({ valor, opciones, cambia }: { valor: T; opciones: [T, string][]; cambia: (v: T) => void }) {
  return (
    <div class="pestanas" role="tablist">
      {opciones.map(([v, t]) => (
        <button key={v} role="tab" aria-selected={v === valor} class={v === valor ? 'on' : ''} onClick={() => cambia(v)}>
          {t}
        </button>
      ))}
    </div>
  )
}

export function Vacio({ children }: { children: ComponentChildren }) {
  return <p class="vacio">{children}</p>
}

export const fechaCorta = (t: number | string) =>
  new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

/** «2», «¾», «queda poco»… para la despensa. */
export function cuanto(u: number | null | undefined): string {
  if (u == null || u <= 0) return ''
  if (u < 0.3) return 'queda poco'
  const enteras = Math.floor(u + 0.05)
  const resto = u - enteras
  const frac = resto < 0.15 ? '' : resto < 0.4 ? '¼' : resto < 0.65 ? '½' : resto < 0.9 ? '¾' : ''
  const n = resto >= 0.9 ? enteras + 1 : enteras
  return (n ? String(n) : '') + (frac ? (n ? ' y ' : '') + frac : '')
}
