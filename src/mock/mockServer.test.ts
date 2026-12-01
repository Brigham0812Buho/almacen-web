import { beforeEach, describe, expect, it } from 'vitest'
import { ApiError, createHttpClient, type HttpClient } from '../api/http'
import type { Movimiento, Producto, Resumen, TokenOut, Valorizado } from '../api/types'
import { createMockFetch } from './mockServer'

let token: string | null
let mock: ReturnType<typeof createMockFetch>
let client: HttpClient

async function login(usuario = 'admin', password = 'admin123') {
  const out = await client.request<TokenOut>('/auth/login', { method: 'POST', body: { usuario, password }, skipAuth: true })
  token = out.access_token
  return out
}

const fail = (p: Promise<unknown>) => p.then(() => { throw new Error('debía fallar') }, (e: unknown) => e as ApiError)

beforeEach(() => {
  token = null
  mock = createMockFetch()
  client = createHttpClient({ baseUrl: 'http://mock.local', getToken: () => token, fetchImpl: mock })
})

describe('mock de almacen-api', () => {
  it('login: credenciales correctas devuelven token y usuario; incorrectas, INVALID_CREDENTIALS', async () => {
    const out = await login()
    expect(out.usuario).toMatchObject({ usuario: 'admin', rol: 'ADMIN' })
    expect(out.usuario.permisos).toContain('almacen.sincronizacion:ejecutar')
    expect(out.expira_en).toBeGreaterThan(0)
    token = null
    const e = await fail(login('admin', 'mala'))
    expect(e).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' })
  })

  it('sin token o con token vencido responde 401 UNAUTHORIZED', async () => {
    expect(await fail(client.get('/almacenes'))).toMatchObject({ status: 401, code: 'UNAUTHORIZED' })
    token = 'mock.1.1000'
    expect(await fail(client.get('/almacenes'))).toMatchObject({ status: 401 })
  })

  it('VENDEDOR consulta pero no escribe (403 FORBIDDEN)', async () => {
    const out = await login('vendedor', 'vendedor123')
    expect(out.usuario.permisos).toContain('almacen.kardex:ver')
    expect(out.usuario.permisos).not.toContain('almacen.movimientos:registrar')
    expect((await client.get<unknown[]>('/almacenes')).length).toBe(3)
    expect(await fail(client.post('/categorias', { nombre: 'Nueva' }))).toMatchObject({ status: 403, code: 'FORBIDDEN' })
  })

  it('la semilla trae datos coherentes para el dashboard', async () => {
    await login()
    const resumen = await client.get<Resumen>('/reportes/resumen')
    const valorizado = await client.get<Valorizado>('/reportes/valorizado')
    const bajo = await client.get<Producto[]>('/productos/bajo-minimo')
    expect(resumen).toMatchObject({ productos: 15, almacenes: 3, bajo_minimo: 3 })
    expect(resumen.valor_inventario).toBe(valorizado.total)
    expect(bajo.map((p) => p.codigo).sort()).toEqual(['BEB-004', 'LIM-001', 'SNK-001'])
    expect((await client.get<Movimiento[]>('/movimientos', { limite: 1000 })).length).toBeGreaterThan(100)
  })

  it('salida mayor al stock: 409 INSUFFICIENT_STOCK con el mensaje del backend', async () => {
    await login()
    const p = await client.get<Producto>('/productos/5')
    const enPrincipal = p.stock_por_almacen.find((s) => s.almacen_id === 1)!.cantidad
    const e = await fail(client.post('/movimientos/salidas', { producto_id: 5, almacen_id: 1, cantidad: enPrincipal + 1 }))
    expect(e).toMatchObject({ status: 409, code: 'INSUFFICIENT_STOCK' })
    expect(e.message).toBe(`Stock insuficiente de ABA-001 en PRINCIPAL: hay ${enPrincipal}, se piden ${enPrincipal + 1}`)
  })

  it('entrada con costo recalcula el costo promedio ponderado y el saldo', async () => {
    await login()
    const nuevo = await client.post<Producto>('/productos', { codigo: 'tst-1', nombre: 'Prueba', precio_venta: 10 })
    expect(nuevo).toMatchObject({ codigo: 'TST-1', sku: 'TST-1', stock_total: 0, costo_promedio: 0 })
    await client.post('/movimientos/entradas', { producto_id: nuevo.id, almacen_id: 1, cantidad: 10, costo_unitario: 2 })
    const mov = await client.post<Movimiento>('/movimientos/entradas', { producto_id: nuevo.id, almacen_id: 1, cantidad: 10, costo_unitario: 4 })
    expect(mov).toMatchObject({ tipo: 'ENTRADA', cantidad: 10, saldo: 20 })
    expect((await client.get<Producto>(`/productos/${nuevo.id}`)).costo_promedio).toBe(3)
  })

  it('transferencia mueve stock entre almacenes y devuelve los dos movimientos', async () => {
    await login()
    const antes = await client.get<Producto>('/productos/1')
    const movs = await client.post<Movimiento[]>('/movimientos/transferencias', { producto_id: 1, origen_id: 1, destino_id: 2, cantidad: 5 })
    expect(movs.map((m) => m.tipo)).toEqual(['TRANSFERENCIA_SALIDA', 'TRANSFERENCIA_ENTRADA'])
    expect(movs[0].referencia).toBe(`TRF-PRINCIPAL-TIENDA-CENTRO-${movs[0].id}`)
    const despues = await client.get<Producto>('/productos/1')
    expect(despues.stock_total).toBe(antes.stock_total)
    const en = (p: Producto, a: number) => p.stock_por_almacen.find((s) => s.almacen_id === a)!.cantidad
    expect(en(despues, 1)).toBe(en(antes, 1) - 5)
    expect(en(despues, 2)).toBe(en(antes, 2) + 5)
    expect(await fail(client.post('/movimientos/transferencias', { producto_id: 1, origen_id: 1, destino_id: 1, cantidad: 1 })))
      .toMatchObject({ status: 400, code: 'INVALID_DATA' })
  })

  it('conteo que coincide devuelve null; si no, un AJUSTE al valor contado', async () => {
    await login()
    const p = await client.get<Producto>('/productos/2')
    const actual = p.stock_por_almacen.find((s) => s.almacen_id === 1)!.cantidad
    expect(await client.post('/movimientos/conteos', { producto_id: 2, almacen_id: 1, cantidad_contada: actual })).toBeNull()
    const mov = await client.post<Movimiento>('/movimientos/conteos', { producto_id: 2, almacen_id: 1, cantidad_contada: actual - 3 })
    expect(mov).toMatchObject({ tipo: 'AJUSTE', cantidad: -3, saldo: actual - 3, motivo: 'INVENTARIO FISICO' })
  })

  it('valida los cuerpos como FastAPI (422 por campo) y detecta duplicados', async () => {
    await login()
    const e = await fail(client.post('/movimientos/entradas', { producto_id: 1, cantidad: 0 }))
    expect(e.code).toBe('VALIDATION_ERROR')
    expect(e.fieldErrors).toEqual([
      { field: 'almacen_id', message: 'es obligatorio' },
      { field: 'cantidad', message: 'debe ser mayor que 0' },
    ])
    expect(await fail(client.post('/almacenes', { codigo: 'principal', nombre: 'Otro' }))).toMatchObject({ status: 409, code: 'DUPLICATE' })
    expect(await fail(client.get('/productos/999'))).toMatchObject({ status: 404, code: 'NOT_FOUND' })
  })

  it('un almacén inactivo no acepta movimientos (409 INACTIVE)', async () => {
    await login()
    await client.patch('/almacenes/3', { activo: false })
    expect(await fail(client.post('/movimientos/entradas', { producto_id: 1, almacen_id: 3, cantidad: 1 })))
      .toMatchObject({ status: 409, code: 'INACTIVE' })
  })

  it('kárdex del producto, del más reciente al más antiguo', async () => {
    await login()
    const k = await client.get<Movimiento[]>('/productos/5/kardex')
    expect(k.length).toBeGreaterThan(0)
    expect(k.every((m) => m.producto_id === 5)).toBe(true)
    expect(k.map((m) => m.id)).toEqual([...k.map((m) => m.id)].sort((a, b) => b - a))
  })
})
