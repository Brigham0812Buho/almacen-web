import { describe, expect, it, vi } from 'vitest'
import { ApiError, buildUrl, createHttpClient, errorTitle, toApiError } from './http'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(body === undefined ? '' : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function setup(response: Response | (() => Promise<Response>), token: string | null = 'tok') {
  const fetchImpl = vi.fn(typeof response === 'function' ? response : async () => response)
  const onUnauthorized = vi.fn()
  const client = createHttpClient({ baseUrl: 'http://api.test/', getToken: () => token, onUnauthorized, fetchImpl })
  return { client, fetchImpl, onUnauthorized }
}

describe('buildUrl', () => {
  it('une base y ruta sin barras dobles y omite parámetros vacíos', () => {
    expect(buildUrl('http://x/', '/movimientos', { tipo: 'ENTRADA', almacen_id: undefined, referencia: '', limite: 50 }))
      .toBe('http://x/movimientos?tipo=ENTRADA&limite=50')
    expect(buildUrl('http://x', 'almacenes')).toBe('http://x/almacenes')
  })
})

describe('createHttpClient', () => {
  it('envía el token Bearer y devuelve el JSON', async () => {
    const { client, fetchImpl } = setup(jsonResponse(200, [{ id: 1 }]))
    await expect(client.get('/almacenes')).resolves.toEqual([{ id: 1 }])
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('http://api.test/almacenes')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok')
  })

  it('serializa el cuerpo en POST/PATCH', async () => {
    const { client, fetchImpl } = setup(jsonResponse(201, { id: 9 }))
    await client.post('/categorias', { nombre: 'Bebidas' })
    const init = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1]
    expect(init.method).toBe('POST')
    expect(init.body).toBe('{"nombre":"Bebidas"}')
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json')
  })

  it('acepta un cuerpo "null" (conteo sin ajuste)', async () => {
    const { client } = setup(new Response('null', { status: 200 }))
    await expect(client.post('/movimientos/conteos', {})).resolves.toBeNull()
  })

  it('convierte {"detail":{"code","message"}} en ApiError legible', async () => {
    const { client, onUnauthorized } = setup(
      jsonResponse(409, { detail: { code: 'INSUFFICIENT_STOCK', message: 'Stock insuficiente en PRINCIPAL: hay 2' } }),
    )
    const error = await client.post('/movimientos/salidas', {}).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 409, code: 'INSUFFICIENT_STOCK', message: 'Stock insuficiente en PRINCIPAL: hay 2' })
    expect(errorTitle(error)).toBe('Stock insuficiente')
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it('traduce los errores de validación 422 de FastAPI por campo', async () => {
    const { client } = setup(jsonResponse(422, {
      detail: [
        { loc: ['body', 'cantidad'], msg: 'Input should be greater than 0', type: 'greater_than', ctx: { gt: 0 } },
        { loc: ['body', 'producto_id'], msg: 'Field required', type: 'missing' },
      ],
    }))
    const error = (await client.post('/movimientos/entradas', {}).catch((e: unknown) => e)) as ApiError
    expect(error.code).toBe('VALIDATION_ERROR')
    expect(error.fieldErrors).toEqual([
      { field: 'cantidad', message: 'debe ser mayor que 0' },
      { field: 'producto_id', message: 'es obligatorio' },
    ])
    expect(error.message).toBe('cantidad: debe ser mayor que 0; producto_id: es obligatorio')
  })

  it('ante un 401 avisa a onUnauthorized (para volver al login)', async () => {
    const { client, onUnauthorized } = setup(
      jsonResponse(401, { detail: { code: 'UNAUTHORIZED', message: 'Sesión inválida o vencida; vuelve a iniciar sesión' } }),
    )
    await expect(client.get('/productos')).rejects.toMatchObject({ status: 401, code: 'UNAUTHORIZED' })
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
    expect(onUnauthorized.mock.calls[0][0]).toBeInstanceOf(ApiError)
  })

  it('el login (skipAuth) no manda token ni dispara onUnauthorized', async () => {
    const { client, fetchImpl, onUnauthorized } = setup(
      jsonResponse(401, { detail: { code: 'INVALID_CREDENTIALS', message: 'Usuario o contraseña incorrectos' } }),
    )
    await expect(client.request('/auth/login', { method: 'POST', body: {}, skipAuth: true }))
      .rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
    const init = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1]
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined()
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it('un fallo de red se vuelve NETWORK_ERROR', async () => {
    const { client } = setup(() => Promise.reject(new TypeError('Failed to fetch')))
    await expect(client.get('/ping')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' })
  })

  it('sin token no envía Authorization', async () => {
    const { client, fetchImpl } = setup(jsonResponse(200, {}), null)
    await client.get('/ping')
    const init = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1]
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined()
  })
})

describe('toApiError', () => {
  it('cubre respuestas sin el formato esperado', () => {
    expect(toApiError(500, 'Internal Server Error')).toMatchObject({ code: 'INTERNAL_ERROR', status: 500 })
    expect(toApiError(404, { detail: 'Not Found' })).toMatchObject({ code: 'HTTP_404', message: 'Not Found' })
  })
})
