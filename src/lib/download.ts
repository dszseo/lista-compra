/** Descarga un texto como archivo. En Android/Chrome dispara el diálogo de guardado. */
export function downloadText(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export const readFileAsText = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error ?? new Error('No se pudo leer el archivo.'))
    r.readAsText(file, 'utf-8')
  })

export type ShareResult = 'shared' | 'cancelled' | 'unsupported'

/**
 * Comparte el archivo por el menú del sistema (Android: Drive, correo…).
 *
 * Chrome para Android no deja compartir archivos .json (solo texto, imágenes, PDF…),
 * así que la copia se comparte como .txt con el mismo contenido; al cargarla, la app
 * acepta los dos. Si el usuario cierra el menú, devuelve 'cancelled'; cualquier otro
 * fallo se lanza para que se vea el motivo.
 */
export async function shareTextFile(filename: string, text: string): Promise<ShareResult> {
  const name = filename.replace(/\.json$/i, '.txt')
  const file = new File([text], name, { type: 'text/plain' })
  if (!navigator.canShare?.({ files: [file] })) return 'unsupported'
  try {
    await navigator.share({ files: [file], title: name })
    return 'shared'
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
    throw err
  }
}
