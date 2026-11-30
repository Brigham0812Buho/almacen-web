const money = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' })
const integer = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 0 })
const dateTime = new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short' })

export const fmtMoney = (n: number | null | undefined) => (n == null ? '—' : money.format(n))
export const fmtInt = (n: number | null | undefined) => (n == null ? '—' : integer.format(n))

/** El backend devuelve fechas UTC sin zona ("2026-11-30T21:31:10"): se leen como UTC. */
export function parseUtc(value: string): Date {
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value}Z`)
}

export const fmtDateTime = (value: string | null | undefined) => (value ? dateTime.format(parseUtc(value)) : '—')

type ChipColor = 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning'

export const TIPOS_MOVIMIENTO: Record<string, { label: string; color: ChipColor }> = {
  ENTRADA: { label: 'Entrada', color: 'success' },
  SALIDA: { label: 'Salida', color: 'error' },
  AJUSTE: { label: 'Ajuste', color: 'warning' },
  TRANSFERENCIA_SALIDA: { label: 'Transf. salida', color: 'secondary' },
  TRANSFERENCIA_ENTRADA: { label: 'Transf. entrada', color: 'info' },
  VENTA: { label: 'Venta', color: 'primary' },
  ANULACION_VENTA: { label: 'Anulación venta', color: 'default' },
}

export const tipoMovimiento = (tipo: string) => TIPOS_MOVIMIENTO[tipo] ?? { label: tipo, color: 'default' as ChipColor }

/** Minúsculas y sin tildes, para buscar. */
export const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
