import type { ComponentChildren } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { registerSW } from 'virtual:pwa-register'
import { Dialogo } from './components/comunes'
import { añadirVarios, loTengo, nombre, pideValoracion, resumenAñadir, valora } from './lib/acciones'
import { datos, errorCarga, estadoSync } from './lib/store'
import { cierraToast, toastActual } from './lib/toast'
import { useLocation } from './router'

const TABS = [
  { path: '/', label: 'Lista', icon: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01' },
  { path: '/recetas', label: 'Recetas', icon: 'M4 13h16a8 8 0 0 1-16 0zM12 9V5M8 9V7M16 9V7' },
  { path: '/catalogo', label: 'Catálogo', icon: 'M4 5h7v7H4zM13 5h7v7h-7zM4 14h7v6H4zM13 14h7v6h-7z' },
  { path: '/despensa', label: 'Despensa', icon: 'M5 4h14v16H5zM5 10h14M5 15h14M10 7h4' },
  { path: '/mis', label: 'Mis productos', icon: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z' },
]
const TITULOS: Record<string, string> = { '/': 'Lista', '/cenas': 'Recetas', '/recetas': 'Recetas', '/receta': 'Receta', '/cena': 'Receta', '/catalogo': 'Catálogo', '/despensa': 'Despensa', '/mis': 'Mis productos', '/plan': 'Plan', '/ajustes': 'Ajustes', '/dudas': 'Ticket', '/gasto': 'Gasto', '/mercadona': 'Mercadona', '/comido': 'Qué comes' }

function useActualizar() {
  const [hay, setHay] = useState(false)
  const [fn, setFn] = useState<(() => Promise<void>) | null>(null)
  useEffect(() => {
    const f = registerSW({ onNeedRefresh: () => setHay(true) })
    setFn(() => f)
  }, [])
  return { hay, aplica: () => fn?.() }
}

/** Resultado de «Añadir a la lista» desde una cena o el plan. */
function DialogoAñadir() {
  const r = resumenAñadir.value
  const [hechos, setHechos] = useState<Record<string, string>>({})
  useEffect(() => setHechos({}), [r])
  if (!r) return null
  const cerrar = () => (resumenAñadir.value = null)
  const nada = !r.añadidos.length && !r.yaEnLista.length && !r.enCasa.length && !r.preguntar.length && !r.vetados.length
  const lista = (ids: string[]) => ids.map(nombre).join(', ')
  return (
    <Dialogo titulo={r.añadidos.length ? 'Añadido a la lista' : 'No hace falta comprar nada'} cerrar={cerrar}>
      {nada && <p>No hacía falta nada.</p>}
      {r.añadidos.length > 0 && <p><b>Añadido:</b> {lista(r.añadidos)}.</p>}
      {r.yaEnLista.length > 0 && <p><b>Ya estaba en la lista:</b> {lista(r.yaEnLista)}.</p>}
      {r.vetados.length > 0 && <p class="nota-gris">No añado {lista(r.vetados)} porque no te gusta.</p>}
      {r.preguntar.length > 0 && (
        <div class="caja">
          <p><b>Dura meses. ¿Te queda?</b></p>
          {r.preguntar.map((id) => (
            <div key={id} class="fila-pregunta">
              <span>{nombre(id)}</span>
              {hechos[id] ? (
                <span class="nota-gris">{hechos[id]}</span>
              ) : (
                <>
                  <button class="mini" onClick={() => { loTengo(id); setHechos({ ...hechos, [id]: 'lo tienes' }) }}>Lo tengo</button>
                  <button class="mini" onClick={() => { añadirVarios([id], 'receta'); setHechos({ ...hechos, [id]: 'añadido' }) }}>Añadir</button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      {r.enCasa.length > 0 && (
        <div class="caja">
          <p><b>Según la despensa ya lo tienes:</b></p>
          {r.enCasa.map((id) => (
            <div key={id} class="fila-pregunta">
              <span>{nombre(id)}</span>
              {hechos[id] ? <span class="nota-gris">{hechos[id]}</span> : <button class="mini" onClick={() => { añadirVarios([id], 'receta'); setHechos({ ...hechos, [id]: 'añadido' }) }}>Añadir igual</button>}
            </div>
          ))}
        </div>
      )}
      <div class="botones">
        <button class="boton principal" onClick={cerrar}>Vale</button>
      </div>
    </Dialogo>
  )
}

/** La primera vez que se hace una cena: ¿te ha gustado? (solo esa vez) */
function DialogoValorar() {
  const rid = pideValoracion.value
  if (!rid) return null
  const r = datos.value.recetas[rid]
  const cerrar = () => (pideValoracion.value = null)
  const elige = (v: 1 | -1, no = false) => {
    valora(rid, v, no)
    cerrar()
  }
  return (
    <Dialogo titulo="¿Qué tal estaba?" cerrar={cerrar}>
      <p>{r?.titulo}. Solo te lo pregunto esta vez; luego lo puedes cambiar en la receta.</p>
      <div class="botones columna">
        <button class="boton" onClick={() => elige(1)}>👍 Me ha gustado</button>
        <button class="boton" onClick={() => elige(-1)}>👎 No me ha gustado</button>
        <button class="boton" onClick={() => elige(-1, true)}>No la repetiría</button>
        <button class="boton suave" onClick={cerrar}>Ahora no</button>
      </div>
    </Dialogo>
  )
}

export function Shell({ children }: { children: ComponentChildren }) {
  const loc = useLocation()
  const { hay, aplica } = useActualizar()
  const t = toastActual.value
  const s = estadoSync.value
  const raiz = '/' + (loc.path.split('/')[1] || '')
  return (
    <div class="app">
      <header class="cabecera">
        <h1>{TITULOS[raiz] ?? 'Lista compra'}</h1>
        {s.estado === 'sin-conexion' && <span class="sin-red" title="Los cambios se guardan y se envían al volver la cobertura">sin conexión</span>}
        {s.estado === 'clave' && <span class="sin-red">clave no válida</span>}
        <button class="icono" aria-label="Cuéntame qué comes" onClick={() => loc.route('/comido')}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2 1-3 4-3 8h3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
        <button class="icono euro" aria-label="Lo que gastas" onClick={() => loc.route('/gasto')}>
          €
        </button>
        <button class="icono" aria-label="Ajustes" onClick={() => loc.route('/ajustes')}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12h2M3 12h2M12 3v2M12 19v2M17 7l1.4-1.4M5.6 18.4 7 17M17 17l1.4 1.4M5.6 5.6 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
        </button>
      </header>
      {errorCarga.value && <p class="aviso">No se han podido leer los datos del móvil: {errorCarga.value}</p>}
      {hay && (
        <button class="aviso enlace" onClick={() => aplica()}>
          Hay una versión nueva de la app. Toca para actualizar.
        </button>
      )}
      <main class="contenido">{children}</main>
      {t && (
        <div class="toast" role="status">
          <span>{t.texto}</span>
          {t.accion && (
            <button
              onClick={() => {
                t.accion!.fn()
                cierraToast()
              }}
            >
              {t.accion.texto}
            </button>
          )}
        </div>
      )}
      <nav class="pestanas-abajo">
        {TABS.map((tab) => {
          const on = raiz === tab.path || (tab.path === '/recetas' && ['/cenas', '/receta', '/cena', '/plan'].includes(raiz))
          return (
            <button key={tab.path} class={on ? 'on' : ''} aria-current={on ? 'page' : undefined} onClick={() => loc.route(tab.path, true)}>
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <path d={tab.icon} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              {tab.label}
            </button>
          )
        })}
      </nav>
      <DialogoAñadir />
      <DialogoValorar />
    </div>
  )
}

