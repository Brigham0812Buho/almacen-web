import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { catalogCache } from '.'
import type { CatalogName } from './db'
import { CatalogContext, type CatalogContextValue } from './catalogContext'

const INITIAL: Record<CatalogName, number> = { almacenes: 0, categorias: 0, productos: 0 }

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [versions, setVersions] = useState(INITIAL)

  const invalidate = useCallback(async (...names: CatalogName[]) => {
    await Promise.all(names.map((n) => catalogCache.invalidate(n)))
    setVersions((v) => {
      const next = { ...v }
      for (const n of names) next[n] += 1
      return next
    })
  }, [])

  const refreshAll = useCallback(async () => {
    await catalogCache.invalidateAll()
    setVersions((v) => ({ almacenes: v.almacenes + 1, categorias: v.categorias + 1, productos: v.productos + 1 }))
  }, [])

  const value = useMemo<CatalogContextValue>(
    () => ({ cache: catalogCache, versions, invalidate, refreshAll }),
    [versions, invalidate, refreshAll],
  )
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>
}
