import { api } from '../api/almacen'
import type { ProductoCatalogo } from '../api/types'
import { config, getCatalogTtlMinutes } from '../config'
import { CatalogCache } from './catalogCache'
import { createCatalogDb, type CatalogName, type CatalogRows } from './db'

// Una base IndexedDB por modo: los catálogos del mock no se mezclan con los reales.
export const catalogCache = new CatalogCache(createCatalogDb(config.apiMode === 'mock' ? 'almacen-web-mock' : 'almacen-web'), {
  ttlMs: () => getCatalogTtlMinutes() * 60_000,
})

/** Quita el stock: en IndexedDB solo van los datos maestros del producto. */
export function toCatalogo({ stock_total: _t, stock_por_almacen: _s, ...rest }: {
  stock_total?: number
  stock_por_almacen?: unknown
} & ProductoCatalogo): ProductoCatalogo {
  return rest
}

export const catalogFetchers: { [K in CatalogName]: () => Promise<CatalogRows[K][]> } = {
  almacenes: () => api.almacenes(),
  categorias: () => api.categorias(),
  productos: async () => (await api.productos()).map(toCatalogo),
}
