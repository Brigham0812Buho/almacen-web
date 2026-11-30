import { createContext, useContext, useEffect, useState } from 'react'
import { catalogFetchers } from '.'
import type { CatalogCache } from './catalogCache'
import type { CatalogName, CatalogRows } from './db'

export interface CatalogContextValue {
  cache: CatalogCache
  /** Se incrementa al invalidar un catálogo: los hooks vuelven a leerlo. */
  versions: Record<CatalogName, number>
  invalidate: (...names: CatalogName[]) => Promise<void>
  refreshAll: () => Promise<void>
}

export const CatalogContext = createContext<CatalogContextValue | null>(null)

export function useCatalogs(): CatalogContextValue {
  const ctx = useContext(CatalogContext)
  if (!ctx) throw new Error('useCatalogs requiere <CatalogProvider>')
  return ctx
}

export interface CatalogState<T> {
  data: T[]
  loading: boolean
  error: unknown
  stale: boolean
  fromCache: boolean
  updatedAt: number | null
}

/** Lee un catálogo desde IndexedDB (o del servidor si venció). */
export function useCatalog<K extends CatalogName>(name: K): CatalogState<CatalogRows[K]> {
  const { cache, versions } = useCatalogs()
  const version = versions[name]
  const [state, setState] = useState<CatalogState<CatalogRows[K]> & { key: string }>({
    data: [], loading: true, error: null, stale: false, fromCache: false, updatedAt: null, key: '',
  })
  const key = `${name}:${version}`

  useEffect(() => {
    let alive = true
    cache.get(name, catalogFetchers[name]).then(
      (r) => alive && setState({ data: r.data, loading: false, error: null, stale: r.stale, fromCache: r.fromCache, updatedAt: r.updatedAt, key }),
      (error) => alive && setState((s) => ({ ...s, loading: false, error, key })),
    )
    return () => {
      alive = false
    }
  }, [cache, name, key])

  return { ...state, loading: state.loading || state.key !== key }
}
