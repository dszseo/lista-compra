import { render } from 'preact'
import './styles.css'
import { Router } from './router'
import { Shell } from './app'
import { Lista } from './routes/Lista'
import { Cena, Cenas, Plan } from './routes/Cenas'
import { Catalogo } from './routes/Catalogo'
import { Producto } from './routes/Producto'
import { Despensa } from './routes/Despensa'
import { Mis } from './routes/Mis'
import { Dudas } from './routes/Dudas'
import { Ajustes } from './routes/Ajustes'
import { Gasto } from './routes/Gasto'
import { Mercadona } from './routes/Mercadona'
import { Comido } from './routes/Comido'
import { Bienvenida, Config } from './routes/Config'
import { arrancaSync, cargado, carga, config } from './lib/store'
import { cargaCatalogo } from './lib/catalogo'
import { requestPersistentStorage } from './lib/persist'
import { useLocation } from './router'

requestPersistentStorage()
void carga().then(() => {
  void cargaCatalogo()
  arrancaSync()
})

const rutas = [
  { pattern: '/', component: Lista },
  { pattern: '/cenas', component: Cenas },
  { pattern: '/cena/:id', component: Cena },
  { pattern: '/recetas', component: Cenas },
  { pattern: '/receta/:id', component: Cena },
  { pattern: '/plan', component: Plan },
  { pattern: '/catalogo', component: Catalogo },
  { pattern: '/producto/:id', component: Producto },
  { pattern: '/despensa', component: Despensa },
  { pattern: '/mis', component: Mis },
  { pattern: '/dudas', component: Dudas },
  { pattern: '/ajustes', component: Ajustes },
  { pattern: '/gasto', component: Gasto },
  { pattern: '/mercadona', component: Mercadona },
  { pattern: '/comido', component: Comido },
]

function App() {
  const loc = useLocation()
  if (loc.path.startsWith('/config/')) return <Config datos={loc.path.slice('/config/'.length)} />
  if (!cargado.value) return null
  if (!config.value) return <Bienvenida />
  return (
    <Shell>
      <Router routes={rutas} fallback={Lista} />
    </Shell>
  )
}

render(<App />, document.getElementById('app')!)
