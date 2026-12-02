import { signal } from '@preact/signals'

export interface Toast {
  texto: string
  accion?: { texto: string; fn: () => void }
}

export const toastActual = signal<Toast | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined

/** Aviso abajo. Con «deshacer» dura más, para dar tiempo a pulsarlo. */
export function toast(texto: string, deshacer?: () => void): void {
  toastActual.value = { texto, accion: deshacer ? { texto: 'Deshacer', fn: deshacer } : undefined }
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => (toastActual.value = null), deshacer ? 6000 : 2800)
}

export function cierraToast(): void {
  toastActual.value = null
}
