/**
 * Caché de catálogos (almacenes, categorías y productos) en IndexedDB.
 *
 * - `get` devuelve lo guardado si no venció el TTL; si venció, no existe o se
 *   pide `force`, lo descarga y reemplaza la tabla completa.
 * - Si el servidor no responde (red o 5xx) y hay una copia guardada (aunque
 *   vencida), la devuelve marcada como `stale` para que la app siga funcionando.
 * - Peticiones simultáneas del mismo catálogo comparten una sola descarga.
 * - Si IndexedDB no está disponible, cae a pedir siempre al servidor.
 *
 * El stock y los movimientos NO pasan por aquí: siempre se piden en vivo.
 */
import type { CatalogDb, CatalogMeta, CatalogName, CatalogRows } from './db'
import { CATALOG_NAMES } from './db'

export interface CatalogResult<T> {
  data: T[]
  /** true si salió de IndexedDB sin consultar al servidor. */
  fromCache: boolean
  /** true si el servidor falló y se devolvió una copia vencida. */
  stale: boolean
  updatedAt: number
}

export interface CatalogCacheOptions {
  /** TTL en milisegundos; función para leer el valor vigente en cada consulta. */
  ttlMs: () => number
  now?: () => number
}

export class CatalogCache {
  private readonly db: CatalogDb
  private readonly ttlMs: () => number
  private readonly now: () => number
  private readonly inflight = new Map<CatalogName, Promise<CatalogResult<unknown>>>()

  constructor(db: CatalogDb, options: CatalogCacheOptions) {
    this.db = db
    this.ttlMs = options.ttlMs
    this.now = options.now ?? Date.now
  }

  async get<K extends CatalogName>(
    name: K,
    fetcher: () => Promise<CatalogRows[K][]>,
    options: { force?: boolean } = {},
  ): Promise<CatalogResult<CatalogRows[K]>> {
    if (!options.force) {
      const cached = await this.readFresh(name)
      if (cached) return cached
    }
    const pending = this.inflight.get(name)
    if (pending) return pending as Promise<CatalogResult<CatalogRows[K]>>

    const promise = this.download(name, fetcher).finally(() => this.inflight.delete(name))
    this.inflight.set(name, promise as Promise<CatalogResult<unknown>>)
    return promise
  }

  /** Marca el catálogo como vencido: la próxima lectura irá al servidor. */
  async invalidate(name: CatalogName): Promise<void> {
    await this.safe(() => this.db.meta.delete(name), undefined)
  }

  async invalidateAll(): Promise<void> {
    await this.safe(() => this.db.meta.clear(), undefined)
  }

  /** Borra todo lo guardado (al cerrar sesión). */
  async clear(): Promise<void> {
    await this.safe(
      () => this.db.transaction('rw', [this.db.almacenes, this.db.categorias, this.db.productos, this.db.meta], () =>
        Promise.all([this.db.almacenes.clear(), this.db.categorias.clear(), this.db.productos.clear(), this.db.meta.clear()]),
      ),
      undefined,
    )
  }

  /** Estado de cada catálogo, para mostrarlo en la interfaz. */
  async info(): Promise<Array<{ name: CatalogName; meta: CatalogMeta | null; expiresAt: number | null }>> {
    const metas = await this.safe(() => this.db.meta.toArray(), [] as CatalogMeta[])
    const ttl = this.ttlMs()
    return CATALOG_NAMES.map((name) => {
      const meta = metas.find((m) => m.name === name) ?? null
      return { name, meta, expiresAt: meta ? meta.updatedAt + ttl : null }
    })
  }

  private async readFresh<K extends CatalogName>(name: K): Promise<CatalogResult<CatalogRows[K]> | null> {
    return this.safe(async () => {
      const meta = await this.db.meta.get(name)
      if (!meta || this.now() - meta.updatedAt >= this.ttlMs()) return null
      const data = (await this.table(name).toArray()) as CatalogRows[K][]
      return { data, fromCache: true, stale: false, updatedAt: meta.updatedAt }
    }, null)
  }

  private async download<K extends CatalogName>(
    name: K,
    fetcher: () => Promise<CatalogRows[K][]>,
  ): Promise<CatalogResult<CatalogRows[K]>> {
    let data: CatalogRows[K][]
    try {
      data = await fetcher()
    } catch (error) {
      // 4xx (sesión vencida, sin permiso…) no se tapa con datos viejos.
      const status = (error as { status?: number }).status ?? 0
      if (status >= 400 && status < 500) throw error
      const fallback = await this.safe(async () => {
        const meta = await this.db.meta.get(name)
        const rows = (await this.table(name).toArray()) as CatalogRows[K][]
        return meta && rows.length ? { data: rows, fromCache: true, stale: true, updatedAt: meta.updatedAt } : null
      }, null)
      if (fallback) return fallback
      throw error
    }
    const updatedAt = this.now()
    await this.safe(
      () => this.db.transaction('rw', [this.table(name), this.db.meta], async () => {
        await this.table(name).clear()
        await (this.table(name) as unknown as { bulkPut(rows: unknown[]): Promise<unknown> }).bulkPut(data)
        await this.db.meta.put({ name, updatedAt, count: data.length })
      }),
      undefined,
    )
    return { data, fromCache: false, stale: false, updatedAt }
  }

  private table(name: CatalogName) {
    return this.db.table(name)
  }

  /** IndexedDB puede fallar (modo privado, cuota): nunca rompe la app. */
  private async safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await fn()
    } catch (error) {
      console.warn('[catalogCache] IndexedDB no disponible:', error)
      return fallback
    }
  }
}
