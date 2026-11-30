/**
 * Configuración leída de las variables de entorno de Vite (`.env`, `.env.local`).
 * Ver `.env.example`.
 */
const num = (value: string | undefined, fallback: number): number => {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

export type ApiMode = 'api' | 'mock'

const MODE_KEY = 'almacen-web.apiMode'
const envMode: ApiMode = import.meta.env.VITE_API_MODE === 'mock' ? 'mock' : 'api'

/** Modo elegido en la pantalla de login (guardado) o, si no, el de `.env`. */
function readApiMode(): ApiMode {
  try {
    const saved = localStorage.getItem(MODE_KEY)
    if (saved === 'api' || saved === 'mock') return saved
  } catch {
    // sin almacenamiento: el de .env
  }
  return envMode
}

/** Cambia el modo y recarga la app (otra fuente de datos, otra sesión). */
export function switchApiMode(mode: ApiMode): void {
  try {
    localStorage.setItem(MODE_KEY, mode)
    localStorage.removeItem('almacen-web.session')
  } catch {
    // sin almacenamiento no se puede recordar el modo
  }
  window.location.assign('/login')
}

export const config = {
  /**
   * `api`: llama a almacen-api. `mock`: backend falso en el navegador
   * (src/mock), para probar sin servidor.
   */
  apiMode: readApiMode(),
  /** URL base de almacen-api (sin barra final). */
  apiUrl: (import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8001').replace(/\/+$/, ''),
  /** Vida por defecto de los catálogos guardados en IndexedDB, en minutos. */
  catalogTtlMinutes: num(import.meta.env.VITE_CATALOG_TTL_MINUTES, 10),
}

const TTL_KEY = 'almacen-web.catalogTtlMinutes'

/** TTL vigente: el que el usuario fijó en la app o, si no, el de `.env`. */
export function getCatalogTtlMinutes(): number {
  try {
    return num(localStorage.getItem(TTL_KEY) ?? undefined, config.catalogTtlMinutes)
  } catch {
    return config.catalogTtlMinutes
  }
}

export function setCatalogTtlMinutes(minutes: number): void {
  try {
    localStorage.setItem(TTL_KEY, String(minutes))
  } catch {
    // almacenamiento bloqueado: se queda el valor de .env
  }
}
