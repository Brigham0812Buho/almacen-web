/**
 * Cliente HTTP mínimo sobre fetch para almacen-api.
 *
 * - Agrega `Authorization: Bearer <token>`.
 * - Convierte los errores del backend en `ApiError` con un mensaje legible:
 *   `{"detail": {"code", "message"}}` (errores de dominio) y
 *   `{"detail": [{loc, msg, type}]}` (validación 422 de FastAPI).
 * - Ante un 401 llama a `onUnauthorized` (la app vuelve al login), salvo en
 *   las peticiones marcadas con `skipAuth` (el propio login).
 */

export type QueryValue = string | number | boolean | null | undefined

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  query?: Record<string, QueryValue>
  /** No envía el token ni dispara `onUnauthorized` (login). */
  skipAuth?: boolean
  signal?: AbortSignal
}

export interface HttpClientOptions {
  baseUrl: string
  getToken?: () => string | null
  onUnauthorized?: (error: ApiError) => void
  fetchImpl?: typeof fetch
}

export interface FieldError {
  field: string
  message: string
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fieldErrors: FieldError[]

  constructor(status: number, code: string, message: string, fieldErrors: FieldError[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

/** Título corto en español para cada código de error del backend. */
export const ERROR_TITLES: Record<string, string> = {
  NOT_FOUND: 'No encontrado',
  DUPLICATE: 'Registro duplicado',
  INSUFFICIENT_STOCK: 'Stock insuficiente',
  INACTIVE: 'Registro inactivo',
  CONSTRAINT_VIOLATION: 'Restricción de datos',
  INVALID_DATA: 'Datos inválidos',
  VALIDATION_ERROR: 'Revisa los datos del formulario',
  UNAUTHORIZED: 'Sesión no válida',
  INVALID_CREDENTIALS: 'Credenciales incorrectas',
  FORBIDDEN: 'Sin permiso',
  NETWORK_ERROR: 'Sin conexión con el servidor',
  INTERNAL_ERROR: 'Error del servidor',
}

export function errorTitle(error: unknown): string {
  if (error instanceof ApiError) return ERROR_TITLES[error.code] ?? `Error ${error.status || ''}`.trim()
  return 'Error inesperado'
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

const PYDANTIC_MESSAGES: Record<string, (ctx: Record<string, unknown>) => string> = {
  missing: () => 'es obligatorio',
  greater_than: (c) => `debe ser mayor que ${c.gt}`,
  greater_than_equal: (c) => `debe ser mayor o igual a ${c.ge}`,
  less_than_equal: (c) => `debe ser menor o igual a ${c.le}`,
  string_too_short: (c) => `debe tener al menos ${c.min_length} caracteres`,
  string_too_long: (c) => `debe tener como máximo ${c.max_length} caracteres`,
  string_pattern_mismatch: () => 'tiene caracteres no permitidos',
  int_parsing: () => 'debe ser un número entero',
  decimal_parsing: () => 'debe ser un número',
  decimal_max_places: (c) => `admite como máximo ${c.decimal_places} decimales`,
}

interface PydanticItem {
  loc?: (string | number)[]
  msg?: string
  type?: string
  ctx?: Record<string, unknown>
}

function parseValidation(items: PydanticItem[]): FieldError[] {
  return items.map((item) => {
    const loc = (item.loc ?? []).filter((p) => p !== 'body' && p !== 'query' && p !== 'path')
    const field = loc.join('.') || 'solicitud'
    const translate = item.type ? PYDANTIC_MESSAGES[item.type] : undefined
    const message = translate ? translate(item.ctx ?? {}) : (item.msg ?? 'valor inválido')
    return { field, message }
  })
}

/** Construye un ApiError a partir de la respuesta (cuerpo ya leído). */
export function toApiError(status: number, body: unknown): ApiError {
  const detail = (body as { detail?: unknown } | null)?.detail
  if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
    const d = detail as { code?: unknown; message?: unknown }
    const code = typeof d.code === 'string' ? d.code : `HTTP_${status}`
    const message = typeof d.message === 'string' ? d.message : `Error ${status}`
    return new ApiError(status, code, message)
  }
  if (Array.isArray(detail)) {
    const fields = parseValidation(detail as PydanticItem[])
    const message = fields.map((f) => `${f.field}: ${f.message}`).join('; ')
    return new ApiError(status, 'VALIDATION_ERROR', message || 'Datos inválidos', fields)
  }
  if (typeof detail === 'string') return new ApiError(status, `HTTP_${status}`, detail)
  return new ApiError(status, status >= 500 ? 'INTERNAL_ERROR' : `HTTP_${status}`, `Error ${status} del servidor`)
}

export function buildUrl(baseUrl: string, path: string, query?: Record<string, QueryValue>): string {
  const url = `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`
  if (!query) return url
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue
    params.append(key, String(value))
  }
  const qs = params.toString()
  return qs ? `${url}?${qs}` : url
}

export interface HttpClient {
  request<T>(path: string, options?: RequestOptions): Promise<T>
  get<T>(path: string, query?: Record<string, QueryValue>): Promise<T>
  post<T>(path: string, body?: unknown): Promise<T>
  patch<T>(path: string, body?: unknown): Promise<T>
}

export function createHttpClient(options: HttpClientOptions): HttpClient {
  const doFetch = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args))

  async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' }
    const archivo = opts.body instanceof Blob ? opts.body : undefined
    if (opts.body !== undefined) headers['Content-Type'] = archivo ? 'application/octet-stream' : 'application/json'
    const token = opts.skipAuth ? null : options.getToken?.()
    if (token) headers.Authorization = `Bearer ${token}`

    let response: Response
    try {
      response = await doFetch(buildUrl(options.baseUrl, path, opts.query), {
        method: opts.method ?? 'GET',
        headers,
        body: archivo ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
        signal: opts.signal,
      })
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') throw cause
      throw new ApiError(0, 'NETWORK_ERROR', `Sin respuesta válida de ${options.baseUrl}: el servidor no está levantado, no permite este origen (CORS) o falló antes de responder (revisa su log).`)
    }

    const text = await response.text()
    let body: unknown = null
    if (text) {
      try {
        body = JSON.parse(text)
      } catch {
        body = text
      }
    }

    if (!response.ok) {
      const error = toApiError(response.status, body)
      if (response.status === 401 && !opts.skipAuth) options.onUnauthorized?.(error)
      throw error
    }
    return body as T
  }

  return {
    request,
    get: (path, query) => request(path, { query }),
    post: (path, body) => request(path, { method: 'POST', body }),
    patch: (path, body) => request(path, { method: 'PATCH', body }),
  }
}
