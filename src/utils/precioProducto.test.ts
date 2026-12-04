import { describe, expect, it } from 'vitest'
import { aCentimos, desglosarPrecio, desdeCentimos, precioDesdeTotal } from './precioProducto'

describe('precio unitario de Almacén', () => {
  it('normaliza el importe al céntimo sin errores de coma flotante', () => {
    expect(aCentimos('1,005')).toBe(101)
    expect(aCentimos('10.999')).toBe(1100)
    expect(desdeCentimos(101)).toBe('1.01')
    expect(aCentimos('1e3')).toBeNull()
  })

  it('obtiene la base y los impuestos desde el total a cobrar', () => {
    expect(precioDesdeTotal(11800, { igv: 1800, isc: 0, icbper: 0 }))
      .toMatchObject({ base: 10000, igv: 1800, total: 11800 })
    expect(precioDesdeTotal(11550, { igv: 1000, isc: 500, icbper: 50 }))
      .toEqual({ base: 10000, igv: 1000, isc: 500, icbper: 50, total: 11550 })
  })

  it('redondea cada impuesto y devuelve el total posible más cercano', () => {
    const tasas = { igv: 1800, isc: 0, icbper: 0 }
    expect(desglosarPrecio(25, tasas)).toMatchObject({ igv: 5, total: 30 })
    expect(precioDesdeTotal(3, tasas)).toMatchObject({ base: 2, total: 2 })
    expect(precioDesdeTotal(1225, { igv: 0, isc: 0, icbper: 0 })).toMatchObject({ base: 1225, total: 1225 })
  })
})
