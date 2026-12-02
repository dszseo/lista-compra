import { useEffect, useState } from 'preact/hooks'
import { cargaCatalogo } from '../lib/catalogo'
import { api, guardaConfig, sincroniza, urlValida, type Config as C } from '../lib/store'
import { navigate } from '../router'

function decodifica(t: string): C | null {
  try {
    const b = t.replace(/-/g, '+').replace(/_/g, '/')
    const j = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b + '='.repeat((4 - (b.length % 4)) % 4)), (c) => c.charCodeAt(0))))
    return typeof j.url === 'string' && typeof j.clave === 'string' && urlValida(j.url) ? { url: j.url, clave: j.clave } : null
  } catch {
    return null
  }
}

async function prueba(c: C): Promise<string | null> {
  try {
    const r = await api('/sync?desde=999999999', {}, c)
    if (r.status === 401) return 'El servidor no acepta esa clave.'
    if (!r.ok) return `El servidor ha contestado ${r.status}.`
    return null
  } catch {
    return 'No se llega al servidor. ¿Hay conexión?'
  }
}

async function instala(c: C): Promise<string | null> {
  const err = await prueba(c)
  if (err) return err
  guardaConfig(c)
  await sincroniza()
  void cargaCatalogo()
  return null
}

/** #/config/<datos>: el enlace de configuración. El fragmento (#…) no sale del móvil. */
export function Config({ datos }: { datos: string }) {
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const c = decodifica(datos)
    if (!c) return setError('El enlace de configuración no es válido.')
    void instala(c).then((e) => {
      if (e) setError(e)
      else navigate('/', true)
    })
  }, [datos])
  return <div class="pantalla bienvenida">{error ? <p class="aviso">{error}</p> : <p>Configurando…</p>}</div>
}

/** Sin configurar: no se enseña nada de la app. */
export function Bienvenida() {
  const [texto, setTexto] = useState('')
  const [error, setError] = useState<string | null>(null)
  return (
    <div class="pantalla bienvenida">
      <h1>Lista compra</h1>
      <p>Para empezar, abre en este móvil el enlace de configuración, o pégalo aquí.</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          const m = texto.match(/#\/config\/([A-Za-z0-9_-]+)/)
          const c = m ? decodifica(m[1]) : null
          if (!c) return setError('Eso no parece un enlace de configuración.')
          setError(await instala(c))
        }}
      >
        <input type="text" autocomplete="off" aria-label="Enlace de configuración" placeholder="Pega el enlace aquí" value={texto} onInput={(e) => setTexto((e.target as HTMLInputElement).value)} />
        <button class="boton principal" type="submit">
          Configurar
        </button>
      </form>
      {error && <p class="aviso">{error}</p>}
    </div>
  )
}
