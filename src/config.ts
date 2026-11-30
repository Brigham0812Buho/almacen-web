/**
 * Configuración leída de las variables de entorno de Vite (`.env`, `.env.local`).
 * Ver `.env.example`.
 */
const num = (value: string | undefined, fallback: number): number => {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

export const config = {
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
