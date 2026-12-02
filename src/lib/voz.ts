import { toast } from './toast'

type Rec = new () => {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
}
const G = globalThis as unknown as { SpeechRecognition?: Rec; webkitSpeechRecognition?: Rec }
const Reconocimiento = G.SpeechRecognition || G.webkitSpeechRecognition

/** Dictado en español: devuelve el texto entero al terminar de hablar. */
export function dictar(alTerminar: (texto: string) => void, alAcabar?: () => void): boolean {
  if (!Reconocimiento) {
    toast('Este navegador no deja dictar. Usa el micrófono del teclado.')
    return false
  }
  const r = new Reconocimiento()
  r.lang = 'es-ES'
  r.interimResults = false
  r.continuous = false
  r.onresult = (e) => alTerminar(Array.from(e.results).map((x) => x[0].transcript).join(' '))
  r.onerror = (e) => {
    if (e.error !== 'no-speech' && e.error !== 'aborted') toast('No te he entendido; prueba otra vez')
  }
  r.onend = () => alAcabar?.()
  r.start()
  return true
}
