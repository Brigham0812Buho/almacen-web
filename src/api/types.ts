/** Tipos del contrato de almacen-api (app/schemas.py). */

export type Rol = 'ADMIN' | 'VENDEDOR' | 'INTEGRACION' | string

export interface Usuario {
  id: number
  usuario: string
  nombre: string
  rol: Rol
  /** almacen.productos:editar… (sin ellos, se deducen del rol: ver auth/permisos.ts) */
  permisos?: string[]
}

export interface TokenOut {
  access_token: string
  token_type: string
  expira_en: number
  usuario: Usuario
}

export interface Almacen {
  id: number
  codigo: string
  nombre: string
  direccion: string | null
  activo: boolean
}

export interface AlmacenIn {
  codigo: string
  nombre: string
  direccion?: string | null
}

export interface AlmacenUpdate {
  nombre?: string
  direccion?: string | null
  activo?: boolean
}

export interface Categoria {
  id: number
  nombre: string
}

export interface StockAlmacen {
  almacen_id: number
  almacen_codigo: string
  cantidad: number
}

export interface Producto {
  imagen_url?: string | null
  id: number
  codigo: string
  sku: string
  nombre: string
  categoria_id: number | null
  unidad: string
  precio_venta: number
  costo_promedio: number
  gravado_igv: boolean
  igv_rate: number | null
  isc_rate: number
  icbper_unit: number
  stock_minimo: number
  activo: boolean
  stock_total: number
  stock_por_almacen: StockAlmacen[]
}

/** Datos maestros del producto, sin stock: lo que se guarda en IndexedDB. */
export type ProductoCatalogo = Omit<Producto, 'stock_total' | 'stock_por_almacen'>

export interface ProductoIn {
  imagen_url?: string | null
  codigo: string
  sku?: string | null
  nombre: string
  categoria_id?: number | null
  unidad: string
  precio_venta: number
  gravado_igv: boolean
  igv_rate?: number | null
  isc_rate: number
  icbper_unit: number
  stock_minimo: number
}

export type ProductoUpdate = Partial<Omit<ProductoIn, 'codigo' | 'sku'>> & { activo?: boolean }

export type TipoMovimiento =
  | 'ENTRADA'
  | 'SALIDA'
  | 'AJUSTE'
  | 'TRANSFERENCIA_SALIDA'
  | 'TRANSFERENCIA_ENTRADA'
  | 'VENTA'
  | 'ANULACION_VENTA'

export interface Movimiento {
  id: number
  producto_id: number
  almacen_id: number
  tipo: TipoMovimiento | string
  cantidad: number
  costo_unitario: number | null
  saldo: number
  referencia: string | null
  motivo: string | null
  usuario: string | null
  /** Fecha UTC sin zona (naive) tal como la devuelve el backend. */
  creado_en: string
}

export interface EntradaIn {
  producto_id: number
  almacen_id: number
  cantidad: number
  costo_unitario?: number | null
  referencia?: string | null
  motivo?: string | null
}

export interface SalidaIn {
  producto_id: number
  almacen_id: number
  cantidad: number
  referencia?: string | null
  motivo?: string | null
}

export interface AjusteIn {
  producto_id: number
  almacen_id: number
  delta: number
  motivo: string
}

export interface ConteoIn {
  producto_id: number
  almacen_id: number
  cantidad_contada: number
  motivo?: string | null
}

export interface TransferenciaIn {
  producto_id: number
  origen_id: number
  destino_id: number
  cantidad: number
  motivo?: string | null
}

export interface ValorizadoItem {
  producto_id: number
  codigo: string
  nombre: string
  stock: number
  costo_promedio: number
  valor: number
}

export interface Valorizado {
  items: ValorizadoItem[]
  total: number
}

export interface Resumen {
  productos: number
  almacenes: number
  unidades_en_stock: number
  bajo_minimo: number
  valor_inventario: number
}
