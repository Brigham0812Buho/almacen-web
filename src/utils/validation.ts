/**
 * Validaciones de formulario con las mismas reglas que app/schemas.py del
 * backend, para avisar antes de enviar. El backend sigue siendo la autoridad.
 */
export type Errors<T> = Partial<Record<keyof T, string>>

export const hasErrors = <T,>(errors: Errors<T>) => Object.values(errors).some(Boolean)

export function required(value: string, max?: number): string | undefined {
  if (!value.trim()) return 'Obligatorio'
  if (max && value.trim().length > max) return `Máximo ${max} caracteres`
  return undefined
}

export function maxLen(value: string, max: number): string | undefined {
  return value.trim().length > max ? `Máximo ${max} caracteres` : undefined
}

export function pattern(value: string, re: RegExp, message: string): string | undefined {
  return value.trim() && !re.test(value.trim()) ? message : undefined
}

/** Número con límites y decimales. Vacío = error si `required`. */
export function number(
  value: string,
  opts: { required?: boolean; min?: number; max?: number; gt?: number; integer?: boolean; decimals?: number } = {},
): string | undefined {
  const v = value.trim()
  if (!v) return opts.required ? 'Obligatorio' : undefined
  const n = Number(v)
  if (!Number.isFinite(n)) return 'Debe ser un número'
  if (opts.integer && !Number.isInteger(n)) return 'Debe ser un número entero'
  if (opts.decimals !== undefined) {
    const dec = v.split('.')[1]
    if (dec && dec.length > opts.decimals) return `Máximo ${opts.decimals} decimales`
  }
  if (opts.gt !== undefined && n <= opts.gt) return `Debe ser mayor que ${opts.gt}`
  if (opts.min !== undefined && n < opts.min) return `Debe ser mayor o igual a ${opts.min}`
  if (opts.max !== undefined && n > opts.max) return `Debe ser menor o igual a ${opts.max}`
  return undefined
}

export const toNumberOrNull = (value: string) => (value.trim() === '' ? null : Number(value))
export const toTextOrNull = (value: string) => (value.trim() === '' ? null : value.trim())
