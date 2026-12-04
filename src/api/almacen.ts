/** Endpoints de almacen-api usados por el frontend. */
import { config } from '../config'
import { sessionStore } from '../auth/session'
import { createHttpClient, type ApiError } from './http'
import type {
  AjusteIn, Almacen, AlmacenIn, AlmacenUpdate, Categoria, ConteoIn, EntradaIn, Movimiento, Producto,
  ProductoIn, ProductoUpdate, Resumen, SalidaIn, TokenOut, TransferenciaIn, Usuario, Valorizado,
} from './types'

type UnauthorizedListener = (error: ApiError) => void
const listeners = new Set<UnauthorizedListener>()

/** La app se suscribe para volver al login cuando el backend responde 401. */
export function onUnauthorized(listener: UnauthorizedListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** En modo mock el "servidor" es src/mock (se carga solo si hace falta). */
let mockFetch: Promise<typeof fetch> | null = null
const fetchImpl: typeof fetch | undefined = config.apiMode === 'mock'
  ? async (...args) => {
      mockFetch ??= import('../mock/mockServer').then((m) => m.createMockFetch({ persist: true, latencyMs: 200 }))
      return (await mockFetch)(...args)
    }
  : undefined

export const http = createHttpClient({
  baseUrl: config.apiMode === 'mock' ? 'http://mock.local' : config.apiUrl,
  fetchImpl,
  getToken: sessionStore.token,
  onUnauthorized: (error) => listeners.forEach((l) => l(error)),
})

export const api = {
  login: (usuario: string, password: string) =>
    http.request<TokenOut>('/auth/login', { method: 'POST', body: { usuario, password }, skipAuth: true }),
  me: () => http.get<Usuario>('/auth/me'),

  almacenes: () => http.get<Almacen[]>('/almacenes'),
  crearAlmacen: (data: AlmacenIn) => http.post<Almacen>('/almacenes', data),
  actualizarAlmacen: (id: number, data: AlmacenUpdate) => http.patch<Almacen>(`/almacenes/${id}`, data),

  categorias: () => http.get<Categoria[]>('/categorias'),
  crearCategoria: (nombre: string) => http.post<Categoria>('/categorias', { nombre }),

  productos: (q?: { q?: string; categoria_id?: number; solo_activos?: boolean }) =>
    http.get<Producto[]>('/productos', q),
  producto: (id: number) => http.get<Producto>(`/productos/${id}`),
  crearProducto: (data: ProductoIn) => http.post<Producto>('/productos', data),
  actualizarProducto: (id: number, data: ProductoUpdate) => http.patch<Producto>(`/productos/${id}`, data),
  subirImagen: (id: number, archivo: File) =>
    http.request<Producto>(`/productos/${id}/imagen`, { method: 'POST', body: archivo }),
  bajoMinimo: () => http.get<Producto[]>('/productos/bajo-minimo'),
  kardex: (productoId: number, almacenId?: number) =>
    http.get<Movimiento[]>(`/productos/${productoId}/kardex`, { almacen_id: almacenId }),

  movimientos: (q?: { tipo?: string; almacen_id?: number; referencia?: string; limite?: number }) =>
    http.get<Movimiento[]>('/movimientos', q),
  entrada: (data: EntradaIn) => http.post<Movimiento>('/movimientos/entradas', data),
  salida: (data: SalidaIn) => http.post<Movimiento>('/movimientos/salidas', data),
  ajuste: (data: AjusteIn) => http.post<Movimiento>('/movimientos/ajustes', data),
  conteo: (data: ConteoIn) => http.post<Movimiento | null>('/movimientos/conteos', data),
  transferencia: (data: TransferenciaIn) => http.post<Movimiento[]>('/movimientos/transferencias', data),

  resumen: () => http.get<Resumen>('/reportes/resumen'),
  valorizado: () => http.get<Valorizado>('/reportes/valorizado'),
}
