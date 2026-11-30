import Dexie, { type EntityTable } from 'dexie'
import type { Almacen, Categoria, ProductoCatalogo } from '../api/types'

export type CatalogName = 'almacenes' | 'categorias' | 'productos'
export const CATALOG_NAMES: CatalogName[] = ['almacenes', 'categorias', 'productos']

export interface CatalogRows {
  almacenes: Almacen
  categorias: Categoria
  productos: ProductoCatalogo
}

/** Cuándo se descargó cada catálogo. Sin fila = hay que pedirlo al servidor. */
export interface CatalogMeta {
  name: CatalogName
  updatedAt: number
  count: number
}

export type CatalogDb = Dexie & {
  almacenes: EntityTable<Almacen, 'id'>
  categorias: EntityTable<Categoria, 'id'>
  productos: EntityTable<ProductoCatalogo, 'id'>
  meta: EntityTable<CatalogMeta, 'name'>
}

export function createCatalogDb(name = 'almacen-web'): CatalogDb {
  const db = new Dexie(name) as CatalogDb
  db.version(1).stores({
    almacenes: 'id, codigo',
    categorias: 'id, nombre',
    productos: 'id, codigo, categoria_id',
    meta: 'name',
  })
  return db
}
