import { describe, expect, it } from 'vitest'
import { PERMISOS_ADMIN, PERMISOS_VENDEDOR, permisosDe } from './permisos'

const jwt = (payload: object) => `h.${btoa(JSON.stringify(payload)).replace(/=+$/, '')}.firma`

describe('permisosDe', () => {
  it('sin permisos ni token del gateway, los deduce del rol', () => {
    expect(permisosDe({ rol: 'ADMIN' })).toEqual(PERMISOS_ADMIN)
    expect(permisosDe({ rol: 'VENDEDOR' }, 'mock.2.999')).toEqual(PERMISOS_VENDEDOR)
    expect(permisosDe({ rol: 'OTRO' })).toEqual([])
    expect(permisosDe(null)).toEqual([])
  })
  it('almacén sale de almacen-api; compras, del rol si el token no trae perms', () => {
    const p = permisosDe({ rol: 'VENDEDOR', permisos: ['almacen.productos:ver'] })
    expect(p).toContain('almacen.productos:ver')
    expect(p).not.toContain('almacen.kardex:ver')
    expect(p).toContain('compras.ordenes:crear')
    expect(p).not.toContain('compras.ordenes:aprobar')
  })
  it('el token del gateway manda en compras', () => {
    const p = permisosDe({ rol: 'ADMIN', permisos: ['almacen.kardex:ver'] }, jwt({ perms: ['compras.ordenes:ver', 'facturacion.x:ver'] }))
    expect(p).toEqual(['almacen.kardex:ver', 'compras.ordenes:ver'])
  })
})
