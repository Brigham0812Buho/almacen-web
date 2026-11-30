/** Datos de demo del modo mock (mismos que la base AlmacenDemo, generados con semilla fija). */
import type { Almacen, Categoria, Movimiento, ProductoCatalogo } from '../api/types'

export interface MockUser { id: number; usuario: string; password: string; nombre: string; rol: string; activo: boolean }

export interface MockDb {
  version: 1
  usuarios: MockUser[]
  almacenes: Almacen[]
  categorias: Categoria[]
  productos: ProductoCatalogo[]
  /** "productoId:almacenId" → cantidad */
  stock: Record<string, number>
  movimientos: Movimiento[]
}

/** PRNG determinista (mulberry32): mismos datos en cada arranque. */
function prng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const PRODUCTOS: [string, string, string, number, number, number][] = [
  ['BEB-001', 'Agua mineral 625 ml', 'Bebidas', 1.5, 0.85, 40],
  ['BEB-002', 'Gaseosa 1.5 L', 'Bebidas', 6.5, 4.1, 30],
  ['BEB-003', 'Jugo de durazno 1 L', 'Bebidas', 5.2, 3.3, 20],
  ['BEB-004', 'Café molido 250 g', 'Bebidas', 14.9, 9.8, 15],
  ['ABA-001', 'Arroz extra 5 kg', 'Abarrotes', 24.9, 18.5, 25],
  ['ABA-002', 'Aceite vegetal 1 L', 'Abarrotes', 10.5, 7.6, 30],
  ['ABA-003', 'Azúcar rubia 1 kg', 'Abarrotes', 4.2, 3.05, 40],
  ['ABA-004', 'Fideos spaghetti 500 g', 'Abarrotes', 3.8, 2.4, 35],
  ['ABA-005', 'Leche evaporada 400 g', 'Abarrotes', 4.1, 3.1, 48],
  ['LIM-001', 'Detergente 2 kg', 'Limpieza', 22.5, 15.9, 12],
  ['LIM-002', 'Lejía 1 L', 'Limpieza', 3.9, 2.2, 20],
  ['PER-001', 'Jabón de tocador x3', 'Cuidado personal', 7.9, 5.1, 15],
  ['PER-002', 'Papel higiénico x4', 'Cuidado personal', 6.9, 4.6, 24],
  ['SNK-001', 'Papas fritas 150 g', 'Snacks', 5.5, 3.2, 20],
  ['SNK-002', 'Galletas de soda x6', 'Snacks', 3.5, 2.1, 30],
]

export const key = (productoId: number, almacenId: number) => `${productoId}:${almacenId}`

export function createSeed(now = Date.now()): MockDb {
  const rand = prng(7)
  const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1))
  const db: MockDb = {
    version: 1,
    usuarios: [
      { id: 1, usuario: 'admin', password: 'admin123', nombre: 'Administrador (demo)', rol: 'ADMIN', activo: true },
      { id: 2, usuario: 'vendedor', password: 'vendedor123', nombre: 'Vendedor (demo)', rol: 'VENDEDOR', activo: true },
    ],
    almacenes: [
      { id: 1, codigo: 'PRINCIPAL', nombre: 'Almacén principal', direccion: null, activo: true },
      { id: 2, codigo: 'TIENDA-CENTRO', nombre: 'Tienda Centro', direccion: 'Av. El Sol 345, Cusco', activo: true },
      { id: 3, codigo: 'TIENDA-SANBLAS', nombre: 'Tienda San Blas', direccion: 'Cuesta San Blas 120, Cusco', activo: true },
    ],
    categorias: ['General', 'Bebidas', 'Abarrotes', 'Limpieza', 'Cuidado personal', 'Snacks'].map((nombre, i) => ({ id: i + 1, nombre })),
    productos: [],
    stock: {},
    movimientos: [],
  }
  const catId = (n: string) => db.categorias.find((c) => c.nombre === n)!.id
  PRODUCTOS.forEach(([codigo, nombre, cat, precio, , minimo], i) => {
    db.productos.push({
      id: i + 1, codigo, sku: codigo, nombre, categoria_id: catId(cat), unidad: 'NIU', precio_venta: precio,
      costo_promedio: 0, gravado_igv: true, igv_rate: null, isc_rate: 0, icbper_unit: 0, stock_minimo: minimo, activo: true,
    })
  })

  // Historia de 14 días: compras, abastecimiento de tiendas, reposición y ventas.
  type Op = { p: number; a: number; delta: number; tipo: string; costo?: number; ref?: string; motivo?: string }
  const ops: Op[] = []
  PRODUCTOS.forEach(([, , , , costo, minimo], i) =>
    ops.push({ p: i + 1, a: 1, delta: minimo * int(3, 6), tipo: 'ENTRADA', costo, ref: `F001-${int(1000, 9999)}`, motivo: 'Compra a proveedor' }))
  PRODUCTOS.forEach(([, , , , , minimo], i) => {
    for (const destino of [2, 3]) {
      ops.push({ p: i + 1, a: 1, delta: -minimo, tipo: 'TRANSFERENCIA_SALIDA', ref: `TRF-PRINCIPAL-${destino}`, motivo: 'Abastecimiento de tienda' })
      ops.push({ p: i + 1, a: destino, delta: minimo, tipo: 'TRANSFERENCIA_ENTRADA', ref: `TRF-PRINCIPAL-${destino}`, motivo: 'Abastecimiento de tienda' })
    }
  })
  PRODUCTOS.forEach(([, , , , costo, minimo], i) =>
    ops.push({ p: i + 1, a: 1, delta: minimo, tipo: 'ENTRADA', costo: Math.round(costo * (1 + rand() * 0.08) * 100) / 100, ref: `F001-${int(1000, 9999)}`, motivo: 'Reposición' }))
  for (let n = 0; n < 70; n++) {
    const i = int(0, PRODUCTOS.length - 1)
    ops.push({ p: i + 1, a: int(1, 3), delta: -int(1, Math.max(2, Math.floor(PRODUCTOS[i][5] / 3))), tipo: 'SALIDA', ref: `B001-${String(int(100, 999)).padStart(8, '0')}`, motivo: 'Venta mostrador' })
  }
  ops.push({ p: 2, a: 2, delta: -2, tipo: 'AJUSTE', motivo: 'Botellas rotas' })
  ops.push({ p: 7, a: 1, delta: 3, tipo: 'AJUSTE', motivo: 'Sobrante en inventario' })
  // Tres productos quedan bajo el mínimo.
  for (const p of [4, 10, 14]) for (const a of [1, 2, 3]) ops.push({ p, a, delta: -100_000, tipo: 'SALIDA', ref: 'B001-00000999', motivo: 'Venta por volumen' })

  const span = 14 * 24 * 60 * 60 * 1000
  let id = 0
  ops.forEach((op, idx) => {
    const k = key(op.p, op.a)
    const actual = db.stock[k] ?? 0
    const dejar = op.delta === -100_000 ? (op.a === 1 ? 1 : 0) : null
    const delta = dejar !== null ? dejar - actual : op.delta
    if (delta === 0 || actual + delta < 0) return
    const prod = db.productos[op.p - 1]
    if (delta > 0 && op.costo !== undefined) {
      const total = totalStock(db, op.p)
      prod.costo_promedio = Math.round(((prod.costo_promedio * total + op.costo * delta) / (total + delta)) * 10000) / 10000
    }
    db.stock[k] = actual + delta
    const fecha = new Date(now - span + (span * idx) / ops.length - 30 * 60 * 1000)
    db.movimientos.push({
      id: ++id, producto_id: op.p, almacen_id: op.a, tipo: op.tipo, cantidad: delta, costo_unitario: op.costo ?? null,
      saldo: db.stock[k], referencia: op.ref ?? null, motivo: op.motivo ?? null, usuario: 'admin',
      creado_en: fecha.toISOString().replace('Z', ''),
    })
  })
  return db
}

export function totalStock(db: MockDb, productoId: number): number {
  return db.almacenes.reduce((s, a) => s + (db.stock[key(productoId, a.id)] ?? 0), 0)
}
