import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Almacen } from '../api/types'
import { ApiError } from '../api/http'
import { CatalogCache } from './catalogCache'
import { createCatalogDb, type CatalogDb } from './db'

const almacen = (id: number, codigo: string): Almacen => ({ id, codigo, nombre: codigo, direccion: null, activo: true })
const TTL = 60_000

let db: CatalogDb
let now: number
let cache: CatalogCache
let n = 0

beforeEach(() => {
  db = createCatalogDb(`test-${++n}`)
  now = 1_000_000
  cache = new CatalogCache(db, { ttlMs: () => TTL, now: () => now })
})

afterEach(async () => {
  db.close()
  await db.delete()
})

describe('CatalogCache', () => {
  it('la primera lectura va al servidor y guarda en IndexedDB', async () => {
    const fetcher = vi.fn(async () => [almacen(1, 'PRINCIPAL')])
    const r = await cache.get('almacenes', fetcher)
    expect(r).toMatchObject({ fromCache: false, stale: false, updatedAt: now })
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(await db.almacenes.toArray()).toEqual([almacen(1, 'PRINCIPAL')])
    expect(await db.meta.get('almacenes')).toEqual({ name: 'almacenes', updatedAt: now, count: 1 })
  })

  it('dentro del TTL no vuelve a pedirlo', async () => {
    const fetcher = vi.fn(async () => [almacen(1, 'PRINCIPAL')])
    await cache.get('almacenes', fetcher)
    now += TTL - 1
    const r = await cache.get('almacenes', fetcher)
    expect(r.fromCache).toBe(true)
    expect(r.data).toEqual([almacen(1, 'PRINCIPAL')])
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('vencido el TTL lo vuelve a pedir y reemplaza la tabla', async () => {
    await cache.get('almacenes', async () => [almacen(1, 'PRINCIPAL'), almacen(2, 'TIENDA1')])
    now += TTL
    const r = await cache.get('almacenes', async () => [almacen(1, 'PRINCIPAL')])
    expect(r.fromCache).toBe(false)
    expect(await db.almacenes.count()).toBe(1) // el TIENDA1 borrado en el servidor ya no queda
  })

  it('el TTL se lee en cada consulta (configurable en caliente)', async () => {
    let ttl = TTL
    cache = new CatalogCache(db, { ttlMs: () => ttl, now: () => now })
    const fetcher = vi.fn(async () => [almacen(1, 'PRINCIPAL')])
    await cache.get('almacenes', fetcher)
    now += 10_000
    ttl = 5_000
    await cache.get('almacenes', fetcher)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('invalidate obliga a pedirlo de nuevo (tras crear o editar)', async () => {
    const fetcher = vi.fn(async () => [almacen(1, 'PRINCIPAL')])
    await cache.get('almacenes', fetcher)
    await cache.invalidate('almacenes')
    await cache.get('almacenes', fetcher)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('invalidateAll ("Actualizar catálogos") vence todos los catálogos', async () => {
    const fa = vi.fn(async () => [almacen(1, 'PRINCIPAL')])
    const fc = vi.fn(async () => [{ id: 1, nombre: 'General' }])
    await cache.get('almacenes', fa)
    await cache.get('categorias', fc)
    await cache.invalidateAll()
    await cache.get('almacenes', fa)
    await cache.get('categorias', fc)
    expect(fa).toHaveBeenCalledTimes(2)
    expect(fc).toHaveBeenCalledTimes(2)
  })

  it('force ignora el TTL', async () => {
    const fetcher = vi.fn(async () => [almacen(1, 'PRINCIPAL')])
    await cache.get('almacenes', fetcher)
    await cache.get('almacenes', fetcher, { force: true })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('lecturas simultáneas comparten una sola descarga', async () => {
    let resolve!: (v: Almacen[]) => void
    const fetcher = vi.fn(() => new Promise<Almacen[]>((r) => { resolve = r }))
    const a = cache.get('almacenes', fetcher)
    const b = cache.get('almacenes', fetcher)
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalled())
    resolve([almacen(1, 'PRINCIPAL')])
    const [ra, rb] = await Promise.all([a, b])
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(ra.data).toEqual(rb.data)
  })

  it('si el servidor no responde, devuelve la copia vencida marcada como stale', async () => {
    await cache.get('almacenes', async () => [almacen(1, 'PRINCIPAL')])
    now += TTL * 2
    const r = await cache.get('almacenes', async () => {
      throw new ApiError(0, 'NETWORK_ERROR', 'sin red')
    })
    expect(r).toMatchObject({ stale: true, fromCache: true, data: [almacen(1, 'PRINCIPAL')] })
  })

  it('un 401 no se tapa con datos viejos', async () => {
    await cache.get('almacenes', async () => [almacen(1, 'PRINCIPAL')])
    now += TTL * 2
    await expect(cache.get('almacenes', async () => {
      throw new ApiError(401, 'UNAUTHORIZED', 'vencida')
    })).rejects.toMatchObject({ status: 401 })
  })

  it('sin copia guardada propaga el error', async () => {
    await expect(cache.get('almacenes', async () => {
      throw new ApiError(0, 'NETWORK_ERROR', 'sin red')
    })).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
  })

  it('clear borra todo (al cerrar sesión) e info refleja el estado', async () => {
    await cache.get('almacenes', async () => [almacen(1, 'PRINCIPAL')])
    let info = await cache.info()
    expect(info.find((i) => i.name === 'almacenes')).toMatchObject({ meta: { count: 1 }, expiresAt: now + TTL })
    await cache.clear()
    expect(await db.almacenes.count()).toBe(0)
    info = await cache.info()
    expect(info.every((i) => i.meta === null)).toBe(true)
  })
})
