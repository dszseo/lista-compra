/** Producto del catálogo (índice compacto que sirve el servidor). */
export interface ProdCat {
  i: string // id del Mercadona
  n: string // nombre
  z: string // sección (zona de la tienda)
  s: string // subsección
  p: string | null // precio por unidad
  k: string | null // precio por kilo (granel)
  f: string // formato (envase · tamaño)
  img: string | null // fichero de la foto en imgix
  g: string | null // slug para el enlace
  l: 0 | 1 // dura meses (despensa larga)
  nuevo: 0 | 1
  u?: number // unidades por envase (6 latas), solo si son 2 o más
  un?: string // nombre de esas unidades («latas»)
}

export interface ItemLista {
  nombre: string
  zona: string
  cantidad: number
  cogido: boolean
  nota?: string
  cenas?: string[] // recetas por las que está en la lista
  origen?: 'manual' | 'receta' | 'auto' | 'habitual' | 'voz' | 'despensa'
  creado: number
}

export interface ItemDespensa {
  nombre: string
  zona: string
  estado: 'tengo' | 'agotado'
  unidades: number | null // null = no se sabe cuántas
  larga?: boolean
  fecha: number
  pendienteTicket?: number // marcado «cogido» en la lista, a falta de confirmar con el ticket
}

export interface Gusto {
  valor: 1 | -1
  motivo?: string
  nombre: string
  fecha: number
}

export interface Ingrediente {
  id: string
  nombre: string
  cantidad: number // parte del envase que gasta (0 = de despensa larga, no se descuenta)
  texto?: string
}

export interface Receta {
  titulo: string
  tipo: 'micro' | 'cocina'
  para?: 'comer' | 'cenar' | 'las dos' // comida más completa, cena más ligera
  minutos?: number
  orden?: number
  sal?: string
  salG?: number
  detalle?: string
  pasos?: string[]
  ingredientes: Ingrediente[]
}

export interface Revisado {
  nombre: string
  categoria: string
  orden?: number
  porque?: string
  sal?: string
  nota?: string
  recomendado?: boolean
  alternativa?: string
}

export interface Compra {
  fecha: string
  tienda?: string // Mercadona si no pone nada
  total: number
  lineas: { id?: string; nombre: string; producto?: string; cantidad: number; kg?: number; importe: number; zona?: string }[]
}

export interface Duda {
  compra: string
  ticket: string
  cantidad: number
  importe: number
  kg?: number | null
  candidatos: { id: string; nombre: string; precio: string | null }[]
  emparejado: string
}

export interface Emparejado {
  ticket: string
  id: string // 'm123', 'ignorar' o 't-…' (producto suelto que no está en la tienda online)
  nombre?: string
  zona?: string
}

export interface Valoracion {
  valor: 1 | -1
  noRepetir?: boolean
  fecha: number
}

export interface Hecha {
  receta: string
  fecha: number
}

/** Avisos semanales del Mercadona (los escribe el VPS cada domingo; sin precios). */
export interface AvisoSemana {
  fecha: string
  novedadesTotal?: number
  items: { tipo: 'quitado' | 'vuelto' | 'cambiado' | 'novedad'; id: string; nombre: string; texto: string; alternativas?: { id: string; nombre: string }[] }[]
}

/** «Cuéntame qué comes»: texto libre, cuando se acuerde (lo repaso yo cada cierto tiempo). */
export interface Comido {
  texto: string
  fecha: number
}

export interface Colecciones {
  lista: Record<string, ItemLista>
  despensa: Record<string, ItemDespensa>
  gustos: Record<string, Gusto>
  habituales: Record<string, { nombre: string; zona: string }>
  hechas: Record<string, Hecha>
  valoraciones: Record<string, Valoracion>
  plan: Record<string, { recetas: string[]; fecha: number }>
  ajustes: Record<string, { orden?: string[]; porId?: Record<string, number> }> // zonas · avisos (unidades) · aplazados (hasta cuándo)
  emparejados: Record<string, Emparejado>
  comido: Record<string, Comido>
  avisos: Record<string, AvisoSemana>
  recetas: Record<string, Receta>
  revisados: Record<string, Revisado>
  compras: Record<string, Compra>
  dudas: Record<string, Duda>
}

export type Col = keyof Colecciones

export const COLECCIONES: Col[] = [
  'lista', 'despensa', 'gustos', 'habituales', 'hechas', 'valoraciones', 'plan', 'ajustes', 'emparejados', 'comido',
  'recetas', 'revisados', 'compras', 'dudas', 'avisos',
]

/** Las que escribe el móvil (las demás las escribe el servidor). */
export const DEL_USUARIO: Col[] = ['lista', 'despensa', 'gustos', 'habituales', 'hechas', 'valoraciones', 'plan', 'ajustes', 'emparejados', 'comido']

/** Orden por defecto de las zonas (como se recorre una tienda); se cambia en Ajustes. */
export const ZONAS = [
  'Fruta y verdura', 'Panadería y pastelería', 'Carne', 'Marisco y pescado', 'Charcutería y quesos',
  'Huevos, leche y mantequilla', 'Postres y yogures', 'Pizzas y platos preparados', 'Congelados',
  'Conservas, caldos y cremas', 'Arroz, legumbres y pasta', 'Aceite, especias y salsas', 'Cereales y galletas',
  'Cacao, café e infusiones', 'Azúcar, caramelos y chocolate', 'Aperitivos', 'Zumos', 'Agua y refrescos',
  'Bodega', 'Bebé', 'Mascotas', 'Limpieza y hogar', 'Cuidado del cabello', 'Cuidado facial y corporal',
  'Maquillaje', 'Fitoterapia y parafarmacia', 'Otros',
]
