/**
 * Permisos por pantalla y acción (`sistema.pantalla:accion`), catálogo de erp-gateway.
 * almacen-api envía los de almacén en `usuario.permisos`; el token del gateway trae todos en
 * `perms`. Lo que falte (backend o token antiguos) se deduce del rol de dbo.Users.
 */
const ALMACEN_VER = ['almacen.resumen:ver', 'almacen.productos:ver', 'almacen.movimientos:ver', 'almacen.kardex:ver',
  'almacen.almacenes:ver', 'almacen.categorias:ver']
const COMPRAS_VER = ['compras.resumen:ver', 'compras.ordenes:ver', 'compras.recepciones:ver', 'compras.facturas:ver',
  'compras.proveedores:ver']

export const PERMISOS_ADMIN = [
  ...ALMACEN_VER, 'almacen.productos:editar', 'almacen.movimientos:registrar', 'almacen.ajustes:registrar',
  'almacen.almacenes:editar', 'almacen.categorias:editar', 'almacen.sincronizacion:ejecutar',
  ...COMPRAS_VER, 'compras.ordenes:crear', 'compras.ordenes:aprobar', 'compras.ordenes:anular',
  'compras.recepciones:registrar', 'compras.recepciones:anular', 'compras.facturas:registrar', 'compras.facturas:anular',
  'compras.proveedores:editar', 'compras.proveedores:activar',
]

export const PERMISOS_VENDEDOR = [
  ...ALMACEN_VER, ...COMPRAS_VER,
  'compras.ordenes:crear', 'compras.facturas:registrar', 'compras.proveedores:editar', 'compras.recepciones:registrar',
]

/** `perms` del JWT del gateway (undefined si el token no lo trae, p. ej. el de almacen-api). */
function permisosDelToken(token?: string): string[] | undefined {
  try {
    const b64 = (token?.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/')
    const perms = JSON.parse(atob(b64)).perms
    return Array.isArray(perms) ? perms : undefined
  } catch {
    return undefined
  }
}

/** Permisos efectivos de la sesión (almacén y compras). */
export function permisosDe(usuario: { rol?: string; permisos?: string[] } | null | undefined, token?: string): string[] {
  if (!usuario) return []
  const jwt = permisosDelToken(token)
  const p = usuario.permisos
  const back = Array.isArray(p) && p.every((x) => x.includes('.')) ? p : undefined
  const rol = usuario.rol === 'ADMIN' ? PERMISOS_ADMIN : usuario.rol === 'VENDEDOR' ? PERMISOS_VENDEDOR : []
  const de = (sistema: string, lista: string[]) => lista.filter((x) => x.startsWith(sistema + '.'))
  const almacen = back ? de('almacen', back) : jwt ? de('almacen', jwt) : de('almacen', rol)
  const comprasBack = back && de('compras', back)
  const compras = jwt ? de('compras', jwt) : comprasBack?.length ? comprasBack : de('compras', rol)
  return [...almacen, ...compras]
}
