import { describe, expect, it } from 'vitest'
import { normalize, parseUtc } from './format'
import { number, pattern, required } from './validation'

describe('validation', () => {
  it('required y largo máximo', () => {
    expect(required('  ')).toBe('Obligatorio')
    expect(required('abc', 2)).toBe('Máximo 2 caracteres')
    expect(required('ab', 2)).toBeUndefined()
  })

  it('number con límites, enteros y decimales', () => {
    expect(number('', { required: true })).toBe('Obligatorio')
    expect(number('')).toBeUndefined()
    expect(number('x')).toBe('Debe ser un número')
    expect(number('1.5', { integer: true })).toBe('Debe ser un número entero')
    expect(number('0', { gt: 0 })).toBe('Debe ser mayor que 0')
    expect(number('-1', { min: 0 })).toBe('Debe ser mayor o igual a 0')
    expect(number('1.234', { decimals: 2 })).toBe('Máximo 2 decimales')
    expect(number('12.5', { min: 0, decimals: 2 })).toBeUndefined()
  })

  it('pattern del código de almacén', () => {
    expect(pattern('TIENDA 1', /^[A-Za-z0-9_-]+$/, 'inválido')).toBe('inválido')
    expect(pattern('TIENDA-1', /^[A-Za-z0-9_-]+$/, 'inválido')).toBeUndefined()
  })
})

describe('format', () => {
  it('lee las fechas sin zona del backend como UTC', () => {
    expect(parseUtc('2026-11-30T21:31:10').toISOString()).toBe('2026-11-30T21:31:10.000Z')
    expect(parseUtc('2026-11-30T21:31:10Z').toISOString()).toBe('2026-11-30T21:31:10.000Z')
    expect(parseUtc('2026-11-30T16:31:10-05:00').toISOString()).toBe('2026-11-30T21:31:10.000Z')
  })

  it('normalize quita tildes para buscar', () => {
    expect(normalize('Almacén Categoría')).toBe('almacen categoria')
  })
})
