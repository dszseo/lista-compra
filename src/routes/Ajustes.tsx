import { useEffect, useState } from 'preact/hooks'
import { Dialogo } from '../components/comunes'
import { fechaCatalogo } from '../lib/catalogo'
import { downloadText, readFileAsText, shareTextFile } from '../lib/download'
import { storageStatus } from '../lib/persist'
import { borraLocal, config, datos, escribe, estadoSync, guardaConfig, pendientesDeEnviar, sincroniza } from '../lib/store'
import { toast } from '../lib/toast'
import { DEL_USUARIO, type Col } from '../lib/tipos'
import { ordenZonas } from './Lista'

function copia(): string {
  const d = datos.value
  const out: Record<string, unknown> = { app: 'lista-compra', version: 1, fecha: new Date().toISOString() }
  for (const c of DEL_USUARIO) out[c] = d[c]
  return JSON.stringify(out, null, 1)
}

export function Ajustes() {
  const s = estadoSync.value
  const [pend, setPend] = useState(0)
  const [alm, setAlm] = useState<string>('')
  const [salir, setSalir] = useState(false)
  useEffect(() => {
    void pendientesDeEnviar().then(setPend)
    void storageStatus().then((x) => setAlm(x.persisted ? 'Guardado en el móvil de forma permanente.' : 'El navegador podría borrar los datos del móvil si se queda sin espacio (en el servidor siguen).'))
  }, [s])
  const zonas = ordenZonas()
  const mueve = (i: number, j: number) => {
    const o = [...zonas]
    ;[o[i], o[j]] = [o[j], o[i]]
    escribe([{ col: 'ajustes', id: 'zonas', data: { orden: o } }])
  }
  const textoEstado = {
    ok: s.fecha ? `Al día (última vez a las ${new Date(s.fecha).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })})` : 'Conectando…',
    enviando: 'Sincronizando…',
    'sin-conexion': 'Sin conexión: los cambios se guardan en el móvil y se envían al volver la cobertura.',
    clave: 'El servidor no acepta la clave. Vuelve a abrir el enlace de configuración.',
    error: s.texto || 'Error al sincronizar.',
  }[s.estado]

  const carga = async (f: File) => {
    try {
      const j = JSON.parse(await readFileAsText(f))
      if (j.app !== 'lista-compra') throw new Error('No es una copia de esta app.')
      const cambios: { col: Col; id: string; data: unknown }[] = []
      for (const c of DEL_USUARIO) for (const [id, v] of Object.entries((j[c] || {}) as Record<string, unknown>)) cambios.push({ col: c, id, data: v })
      escribe(cambios)
      toast(`Copia cargada: ${cambios.length} datos`)
    } catch (e) {
      toast('No se ha podido cargar: ' + (e instanceof Error ? e.message : e))
    }
  }

  return (
    <div class="pantalla">
      <button class="volver" onClick={() => history.back()}>
        ← Volver
      </button>
      <h2 class="titulo-grande">Ajustes</h2>

      <section class="caja">
        <h3>Conexión</h3>
        <p>{textoEstado}</p>
        {pend > 0 && <p class="nota-gris">{pend} cambios esperando a enviarse.</p>}
        {fechaCatalogo.value && <p class="nota-gris">Catálogo del Mercadona del {new Date(fechaCatalogo.value).toLocaleDateString('es-ES')}.</p>}
        <p class="nota-gris">{alm}</p>
        <div class="botones-fila">
          <button class="boton" onClick={() => void sincroniza().then(() => toast('Sincronizado'))}>
            Sincronizar ahora
          </button>
          <button class="boton suave" onClick={() => setSalir(true)}>
            Cambiar de servidor
          </button>
        </div>
      </section>

      <section class="caja">
        <h3>Orden de las zonas</h3>
        <p class="nota-gris">Ponlas en el orden en que recorres tu tienda: la lista sale en ese orden.</p>
        <ol class="zonas-orden">
          {zonas.map((z, i) => (
            <li key={z}>
              <span>{z}</span>
              <button aria-label={`Subir ${z}`} disabled={i === 0} onClick={() => mueve(i, i - 1)}>
                ↑
              </button>
              <button aria-label={`Bajar ${z}`} disabled={i === zonas.length - 1} onClick={() => mueve(i, i + 1)}>
                ↓
              </button>
            </li>
          ))}
        </ol>
      </section>

      <section class="caja">
        <h3>Copia de seguridad</h3>
        <p class="nota-gris">Tus datos ya están en el servidor; esta copia es por si acaso.</p>
        <div class="botones-fila">
          <button class="boton" onClick={() => downloadText(`lista-compra-${new Date().toISOString().slice(0, 10)}.json`, copia(), 'application/json')}>
            Descargar
          </button>
          <button
            class="boton"
            onClick={async () => {
              try {
                const r = await shareTextFile(`lista-compra-${new Date().toISOString().slice(0, 10)}.json`, copia())
                if (r === 'unsupported') toast('Este móvil no deja compartir archivos: usa Descargar.')
              } catch (e) {
                toast('No se ha podido compartir: ' + e)
              }
            }}
          >
            Compartir
          </button>
          <label class="boton suave">
            Cargar copia
            <input type="file" accept=".json,.txt,application/json,text/plain" hidden onChange={(e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void carga(f) }} />
          </label>
        </div>
      </section>

      {salir && (
        <Dialogo titulo="Cambiar de servidor" cerrar={() => setSalir(false)}>
          <p>Se borra del móvil la configuración y la copia local (en el servidor no se toca nada). Para volver, abre otra vez el enlace de configuración.</p>
          <div class="botones">
            <button class="boton" onClick={() => setSalir(false)}>
              Cancelar
            </button>
            <button
              class="boton peligro"
              onClick={async () => {
                await borraLocal()
                guardaConfig(null)
                setSalir(false)
              }}
            >
              Borrar y salir
            </button>
          </div>
        </Dialogo>
      )}
      <p class="nota-gris">Servidor: {config.value ? new URL(config.value.url).host : '—'}</p>
    </div>
  )
}
