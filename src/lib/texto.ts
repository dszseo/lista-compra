/** Quita tildes y pasa a minúsculas para comparar. */
export function norm(t: string): string {
  return (t || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

export function palabras(t: string): string[] {
  return norm(t)
    .split(/[^a-z0-9ñ%]+/)
    .filter(Boolean)
}

/** ¿Encaja la búsqueda con el texto? Cada palabra buscada debe ser el principio de
 *  alguna palabra del texto (o estar dentro si tiene 4 letras o más). */
export function encaja(busqueda: string[], texto: string[]): boolean {
  return busqueda.every((b) => texto.some((w) => w.startsWith(b) || (b.length >= 4 && w.includes(b))))
}

export function slug(t: string): string {
  return norm(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'x'
}

/** Divide un dictado o texto pegado en productos: «leche, huevos y tomate». */
export function divideLista(t: string): string[] {
  return t
    .split(/,|;|\.|\n| y | e | más /i)
    .map((s) => s.trim())
    .filter((s) => s.length > 1)
}

export function euros(n: number | string | null | undefined): string {
  const v = typeof n === 'string' ? parseFloat(n) : n
  if (v == null || isNaN(v)) return ''
  return v.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'
}

/** Texto plano a partir del HTML que trae la API (ingredientes, alérgenos). */
export function textoPlano(html: string | null | undefined): string {
  if (!html) return ''
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim()
}
