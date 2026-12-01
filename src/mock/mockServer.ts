/**
 * Backend falso de almacen-api para el modo "mock": implementa los mismos
 * endpoints, reglas y formato de error ({"detail":{"code","message"}}) sobre
 * datos en memoria. Se conecta al cliente HTTP como `fetchImpl`, así que la app
 * (auth, 401, errores, caché) funciona igual que con el backend real.
 *
 * Los datos se guardan en localStorage (si se pide) para sobrevivir a recargas.
 */
import type { Almacen, Movimiento, Producto, ProductoCatalogo } from '../api/types'
import { createSeed, key, totalStock, type MockDb } from './seed'
import { permisosDe } from '../auth/permisos'

const STORAGE_KEY = 'almacen-web.mockdb'
const TOKEN_MINUTES = 480

class Fail extends Error {
  readonly status: number
  readonly code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

const notFound = (m: string) => new Fail(404, 'NOT_FOUND', m)
const invalid = (m: string) => new Fail(400, 'INVALID_DATA', m)

/** 422 con el formato de FastAPI/Pydantic. */
class Validation extends Error {
  readonly items: { loc: string[]; msg: string; type: string; ctx?: Record<string, unknown> }[]
  constructor(items: Validation['items']) {
    super('validation')
    this.items = items
  }
}

export interface MockOptions {
  /** Base de datos inicial; por defecto la guardada o la semilla. */
  db?: MockDb
  /** Guarda los cambios en localStorage (por defecto false). */
  persist?: boolean
  /** Latencia simulada en ms (por defecto 0). */
  latencyMs?: number
  now?: () => number
}

export function loadMockDb(): MockDb {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const db = JSON.parse(raw) as MockDb
      if (db?.version === 1) return db
    }
  } catch {
    // sin almacenamiento: semilla nueva
  }
  return createSeed()
}

export function resetMockDb(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // nada que borrar
  }
}

export function createMockFetch(options: MockOptions = {}): typeof fetch & { db: MockDb } {
  const db = options.db ?? (options.persist ? loadMockDb() : createSeed())
  const now = options.now ?? Date.now
  const save = () => {
    if (!options.persist) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
    } catch {
      // cuota llena o bloqueado: sigue en memoria
    }
  }

  // ------------------------------------------------------------ helpers de dominio
  const almacen = (id: number) => db.almacenes.find((a) => a.id === id) ?? fail(notFound(`Almacén ${id} no encontrado`))
  const producto = (id: number) => db.productos.find((p) => p.id === id) ?? fail(notFound(`Producto ${id} no encontrado`))
  const stockEn = (p: number, a: number) => db.stock[key(p, a)] ?? 0
  const productoOut = (p: ProductoCatalogo): Producto => ({
    ...p,
    stock_total: totalStock(db, p.id),
    stock_por_almacen: db.almacenes
      .filter((a) => key(p.id, a.id) in db.stock)
      .map((a) => ({ almacen_id: a.id, almacen_codigo: a.codigo, cantidad: stockEn(p.id, a.id) })),
  })
  const nextId = (rows: { id: number }[]) => rows.reduce((m, r) => Math.max(m, r.id), 0) + 1

  function aplicar(p: ProductoCatalogo, a: Almacen, delta: number, tipo: string, extra: {
    referencia?: string | null; motivo?: string | null; usuario: string; costo?: number | null; permitirInactivo?: boolean
  }): Movimiento {
    if (delta === 0) throw invalid('La cantidad no puede ser 0')
    if (!a.activo) throw new Fail(409, 'INACTIVE', `El almacén ${a.codigo} está inactivo`)
    if (!p.activo && delta < 0 && !extra.permitirInactivo) throw new Fail(409, 'INACTIVE', `El producto ${p.codigo} está inactivo`)
    const actual = stockEn(p.id, a.id)
    if (actual + delta < 0) {
      throw new Fail(409, 'INSUFFICIENT_STOCK', `Stock insuficiente de ${p.codigo} en ${a.codigo}: hay ${actual}, se piden ${-delta}`)
    }
    if (delta > 0 && extra.costo != null) {
      const total = totalStock(db, p.id)
      p.costo_promedio = Math.round(((p.costo_promedio * total + extra.costo * delta) / (total + delta)) * 10000) / 10000
    }
    db.stock[key(p.id, a.id)] = actual + delta
    const mov: Movimiento = {
      id: nextId(db.movimientos), producto_id: p.id, almacen_id: a.id, tipo, cantidad: delta,
      costo_unitario: extra.costo ?? null, saldo: actual + delta, referencia: extra.referencia ?? null,
      motivo: extra.motivo ?? null, usuario: extra.usuario, creado_en: new Date(now()).toISOString().replace('Z', ''),
    }
    db.movimientos.push(mov)
    return mov
  }

  // ------------------------------------------------------------ auth
  function usuarioDe(headers: Headers) {
    const auth = headers.get('Authorization')
    if (!auth?.startsWith('Bearer ')) {
      throw new Fail(401, 'UNAUTHORIZED', 'Falta iniciar sesión (Authorization: Bearer <token>) o X-API-Key')
    }
    const [, id, exp] = auth.slice(7).split('.')
    const u = db.usuarios.find((x) => x.id === Number(id))
    if (!u || !(Number(exp) > now())) throw new Fail(401, 'UNAUTHORIZED', 'Sesión inválida o vencida; vuelve a iniciar sesión')
    if (!u.activo) throw new Fail(401, 'UNAUTHORIZED', 'El usuario no existe o está desactivado')
    return u
  }
  // Como almacen-api: los permisos de almacén del rol (ver auth/permisos.ts).
  const permisos = (u: { rol: string }) => permisosDe({ rol: u.rol }).filter((p) => p.startsWith('almacen.'))
  const exige = (u: { rol: string }, permiso: string) => {
    if (!permisos(u).includes(permiso)) throw new Fail(403, 'FORBIDDEN', `Requiere el permiso ${permiso}`)
  }
  /** Permiso de cada escritura según la ruta. */
  const permisoEscritura = (path: string) =>
    path.startsWith('/almacenes') ? 'almacen.almacenes:editar'
      : path.startsWith('/categorias') ? 'almacen.categorias:editar'
        : /^\/movimientos\/(ajustes|conteos)/.test(path) ? 'almacen.ajustes:registrar'
          : path.startsWith('/movimientos') ? 'almacen.movimientos:registrar'
            : path.startsWith('/productos') ? 'almacen.productos:editar'
              : 'almacen.sincronizacion:ejecutar'

  // ------------------------------------------------------------ validación de cuerpos
  type Rule = { name: string; type: 'int' | 'num' | 'str' | 'bool'; required?: boolean; gt?: number; ge?: number; le?: number; min?: number; max?: number; pattern?: RegExp }
  function check(body: Record<string, unknown>, rules: Rule[]) {
    const errors: Validation['items'] = []
    for (const r of rules) {
      const v = body[r.name]
      const loc = ['body', r.name]
      if (v === undefined || v === null) {
        if (r.required) errors.push({ loc, msg: 'Field required', type: 'missing' })
        continue
      }
      if (r.type === 'str') {
        const s = String(v).trim()
        if (r.min && s.length < r.min) errors.push({ loc, msg: 'String too short', type: 'string_too_short', ctx: { min_length: r.min } })
        else if (r.max && s.length > r.max) errors.push({ loc, msg: 'String too long', type: 'string_too_long', ctx: { max_length: r.max } })
        else if (r.pattern && !r.pattern.test(s)) errors.push({ loc, msg: 'String should match pattern', type: 'string_pattern_mismatch' })
        continue
      }
      if (r.type === 'bool') continue
      const n = Number(v)
      if (typeof v === 'boolean' || !Number.isFinite(n) || (r.type === 'int' && !Number.isInteger(n))) {
        errors.push({ loc, msg: 'Input should be a valid number', type: r.type === 'int' ? 'int_parsing' : 'decimal_parsing' })
      } else if (r.gt !== undefined && n <= r.gt) errors.push({ loc, msg: `Input should be greater than ${r.gt}`, type: 'greater_than', ctx: { gt: r.gt } })
      else if (r.ge !== undefined && n < r.ge) errors.push({ loc, msg: `Input should be greater than or equal to ${r.ge}`, type: 'greater_than_equal', ctx: { ge: r.ge } })
      else if (r.le !== undefined && n > r.le) errors.push({ loc, msg: `Input should be less than or equal to ${r.le}`, type: 'less_than_equal', ctx: { le: r.le } })
    }
    if (errors.length) throw new Validation(errors)
  }
  const str = (v: unknown) => (v == null ? null : String(v).trim() || null)

  // ------------------------------------------------------------ rutas
  type Ctx = { method: string; path: string; query: URLSearchParams; body: Record<string, unknown>; headers: Headers }
  type Result = { status: number; body: unknown }
  const ok = (body: unknown, status = 200): Result => ({ status, body })

  function route({ method, path, query, body, headers }: Ctx): Result {
    const seg = path.split('/').filter(Boolean)
    const is = (m: string, pattern: string) => {
      if (m !== method) return null
      const parts = pattern.split('/').filter(Boolean)
      if (parts.length !== seg.length) return null
      const params: Record<string, string> = {}
      for (let i = 0; i < parts.length; i++) {
        if (parts[i].startsWith(':')) params[parts[i].slice(1)] = seg[i]
        else if (parts[i] !== seg[i]) return null
      }
      return params
    }
    let m: Record<string, string> | null

    if (is('GET', '/ping')) return ok({ msg: 'pong', servicio: 'almacen-api (mock)' })

    if (is('POST', '/auth/login')) {
      check(body, [{ name: 'usuario', type: 'str', required: true, min: 1, max: 50 }, { name: 'password', type: 'str', required: true, min: 1, max: 200 }])
      const u = db.usuarios.find((x) => x.usuario === String(body.usuario).trim())
      if (!u || !u.activo || u.password !== body.password) throw new Fail(401, 'INVALID_CREDENTIALS', 'Usuario o contraseña incorrectos')
      const exp = now() + TOKEN_MINUTES * 60_000
      return ok({
        access_token: `mock.${u.id}.${exp}`, token_type: 'bearer', expira_en: TOKEN_MINUTES * 60,
        usuario: { id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol, permisos: permisos(u) },
      })
    }

    const u = usuarioDe(headers)
    const write = method !== 'GET'
    if (write) exige(u, permisoEscritura(path))

    if (is('GET', '/auth/me')) return ok({ id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol, permisos: permisos(u) })

    // almacenes
    if (is('GET', '/almacenes')) return ok([...db.almacenes].sort((a, b) => a.codigo.localeCompare(b.codigo)))
    if (is('POST', '/almacenes')) {
      check(body, [
        { name: 'codigo', type: 'str', required: true, min: 1, max: 20, pattern: /^[A-Za-z0-9_-]+$/ },
        { name: 'nombre', type: 'str', required: true, min: 1, max: 100 }, { name: 'direccion', type: 'str', max: 300 },
      ])
      const codigo = String(body.codigo).trim().toUpperCase()
      if (db.almacenes.some((a) => a.codigo === codigo)) throw new Fail(409, 'DUPLICATE', `Ya existe el almacén ${codigo}`)
      const a: Almacen = { id: nextId(db.almacenes), codigo, nombre: String(body.nombre).trim(), direccion: str(body.direccion), activo: true }
      db.almacenes.push(a)
      return ok(a, 201)
    }
    if ((m = is('PATCH', '/almacenes/:id'))) {
      check(body, [{ name: 'nombre', type: 'str', min: 1, max: 100 }, { name: 'direccion', type: 'str', max: 300 }])
      const a = almacen(Number(m.id))
      if (body.nombre != null) a.nombre = String(body.nombre).trim()
      if (body.direccion != null) a.direccion = str(body.direccion)
      if (body.activo != null) a.activo = Boolean(body.activo)
      return ok(a)
    }
    if ((m = is('GET', '/almacenes/:id/stock'))) {
      const a = almacen(Number(m.id))
      return ok(db.productos
        .filter((p) => key(p.id, a.id) in db.stock)
        .map((p) => ({ almacen_id: a.id, almacen_codigo: a.codigo, cantidad: stockEn(p.id, a.id) })))
    }

    // categorías
    if (is('GET', '/categorias')) return ok([...db.categorias].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')))
    if (is('POST', '/categorias')) {
      check(body, [{ name: 'nombre', type: 'str', required: true, min: 1, max: 100 }])
      const nombre = String(body.nombre).trim()
      if (db.categorias.some((c) => c.nombre === nombre)) throw new Fail(409, 'DUPLICATE', `Ya existe la categoría ${nombre}`)
      const c = { id: nextId(db.categorias), nombre }
      db.categorias.push(c)
      return ok(c, 201)
    }

    // productos
    const listar = (soloActivos: boolean) => {
      const q = (query.get('q') ?? '').trim().toLowerCase()
      const cat = Number(query.get('categoria_id')) || null
      return db.productos
        .filter((p) => (!soloActivos || p.activo) && (!cat || p.categoria_id === cat)
          && (!q || [p.nombre, p.codigo, p.sku].some((s) => s.toLowerCase().includes(q))))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
        .map(productoOut)
    }
    if (is('GET', '/productos')) return ok(listar(query.get('solo_activos') === 'true'))
    if (is('GET', '/productos/bajo-minimo')) return ok(listar(true).filter((p) => p.stock_total <= p.stock_minimo))
    const productoRules: Rule[] = [
      { name: 'nombre', type: 'str', min: 1, max: 150 }, { name: 'unidad', type: 'str', max: 10 },
      { name: 'precio_venta', type: 'num', ge: 0 }, { name: 'igv_rate', type: 'num', ge: 0, le: 1 },
      { name: 'isc_rate', type: 'num', ge: 0, le: 100 }, { name: 'icbper_unit', type: 'num', ge: 0 },
      { name: 'stock_minimo', type: 'int', ge: 0 }, { name: 'categoria_id', type: 'int' },
    ]
    if (is('POST', '/productos')) {
      check(body, [
        { name: 'codigo', type: 'str', required: true, min: 1, max: 50, pattern: /^[A-Za-z0-9._-]+$/ },
        { name: 'sku', type: 'str', max: 50 }, { name: 'nombre', type: 'str', required: true, min: 1, max: 150 },
        { name: 'precio_venta', type: 'num', required: true, ge: 0 }, ...productoRules,
      ])
      const codigo = String(body.codigo).trim().toUpperCase()
      const sku = str(body.sku) ?? codigo
      if (db.productos.some((p) => p.codigo === codigo)) throw new Fail(409, 'DUPLICATE', `Ya existe un producto con código ${codigo}`)
      if (db.productos.some((p) => p.sku === sku)) throw new Fail(409, 'DUPLICATE', `Ya existe un producto con SKU ${sku}`)
      const categoria = body.categoria_id == null ? null : Number(body.categoria_id)
      if (categoria && !db.categorias.some((c) => c.id === categoria)) throw notFound(`Categoría ${categoria} no encontrada`)
      const p: ProductoCatalogo = {
        id: nextId(db.productos), codigo, sku, nombre: String(body.nombre).trim(), categoria_id: categoria,
        unidad: str(body.unidad) ?? 'NIU', precio_venta: Number(body.precio_venta), costo_promedio: 0,
        gravado_igv: body.gravado_igv == null ? true : Boolean(body.gravado_igv),
        igv_rate: body.igv_rate == null ? null : Number(body.igv_rate), isc_rate: Number(body.isc_rate ?? 0),
        icbper_unit: Number(body.icbper_unit ?? 0), stock_minimo: Number(body.stock_minimo ?? 0), activo: true,
      }
      db.productos.push(p)
      return ok(productoOut(p), 201)
    }
    if ((m = is('GET', '/productos/:id'))) return ok(productoOut(producto(Number(m.id))))
    if ((m = is('PATCH', '/productos/:id'))) {
      check(body, productoRules)
      const p = producto(Number(m.id))
      const campos = ['nombre', 'categoria_id', 'unidad', 'precio_venta', 'gravado_igv', 'igv_rate', 'isc_rate', 'icbper_unit', 'stock_minimo', 'activo'] as const
      for (const c of campos) if (body[c] != null) (p as unknown as Record<string, unknown>)[c] = typeof body[c] === 'string' ? String(body[c]).trim() : body[c]
      return ok(productoOut(p))
    }
    if ((m = is('GET', '/productos/:id/kardex'))) {
      const p = producto(Number(m.id))
      const a = Number(query.get('almacen_id')) || null
      return ok(db.movimientos.filter((x) => x.producto_id === p.id && (!a || x.almacen_id === a)).sort((x, y) => y.id - x.id).slice(0, 500))
    }

    // movimientos
    if (is('GET', '/movimientos')) {
      const tipo = query.get('tipo')
      const a = Number(query.get('almacen_id')) || null
      const ref = query.get('referencia')
      const limite = Number(query.get('limite') ?? 200)
      if (limite > 1000) throw new Validation([{ loc: ['query', 'limite'], msg: 'Input should be less than or equal to 1000', type: 'less_than_equal', ctx: { le: 1000 } }])
      return ok(db.movimientos
        .filter((x) => (!tipo || x.tipo === tipo) && (!a || x.almacen_id === a) && (!ref || x.referencia === ref))
        .sort((x, y) => y.id - x.id).slice(0, limite))
    }
    const base: Rule[] = [{ name: 'producto_id', type: 'int', required: true, gt: 0 }, { name: 'almacen_id', type: 'int', required: true, gt: 0 }]
    const extra = { usuario: u.usuario }
    if (is('POST', '/movimientos/entradas')) {
      check(body, [...base, { name: 'cantidad', type: 'int', required: true, gt: 0 }, { name: 'costo_unitario', type: 'num', ge: 0 }, { name: 'referencia', type: 'str', max: 100 }, { name: 'motivo', type: 'str', max: 200 }])
      return ok(aplicar(producto(Number(body.producto_id)), almacen(Number(body.almacen_id)), Number(body.cantidad), 'ENTRADA', {
        ...extra, costo: body.costo_unitario == null ? null : Number(body.costo_unitario), referencia: str(body.referencia), motivo: str(body.motivo),
      }), 201)
    }
    if (is('POST', '/movimientos/salidas')) {
      check(body, [...base, { name: 'cantidad', type: 'int', required: true, gt: 0 }, { name: 'referencia', type: 'str', max: 100 }, { name: 'motivo', type: 'str', max: 200 }])
      return ok(aplicar(producto(Number(body.producto_id)), almacen(Number(body.almacen_id)), -Number(body.cantidad), 'SALIDA', {
        ...extra, referencia: str(body.referencia), motivo: str(body.motivo),
      }), 201)
    }
    if (is('POST', '/movimientos/ajustes')) {
      check(body, [...base, { name: 'delta', type: 'int', required: true }, { name: 'motivo', type: 'str', min: 1, max: 200 }])
      return ok(aplicar(producto(Number(body.producto_id)), almacen(Number(body.almacen_id)), Number(body.delta), 'AJUSTE', {
        ...extra, motivo: str(body.motivo) ?? 'AJUSTE', permitirInactivo: true,
      }), 201)
    }
    if (is('POST', '/movimientos/conteos')) {
      check(body, [...base, { name: 'cantidad_contada', type: 'int', required: true, ge: 0 }, { name: 'motivo', type: 'str', max: 200 }])
      const p = producto(Number(body.producto_id))
      const a = almacen(Number(body.almacen_id))
      const delta = Number(body.cantidad_contada) - stockEn(p.id, a.id)
      if (delta === 0) return ok(null)
      return ok(aplicar(p, a, delta, 'AJUSTE', { ...extra, motivo: str(body.motivo) ?? 'INVENTARIO FISICO', permitirInactivo: true }))
    }
    if (is('POST', '/movimientos/transferencias')) {
      check(body, [
        { name: 'producto_id', type: 'int', required: true, gt: 0 }, { name: 'origen_id', type: 'int', required: true, gt: 0 },
        { name: 'destino_id', type: 'int', required: true, gt: 0 }, { name: 'cantidad', type: 'int', required: true, gt: 0 },
        { name: 'motivo', type: 'str', max: 200 },
      ])
      if (body.origen_id === body.destino_id) throw invalid('El almacén de origen y destino deben ser distintos')
      const p = producto(Number(body.producto_id))
      const origen = almacen(Number(body.origen_id))
      const destino = almacen(Number(body.destino_id))
      // Todo o nada, como la transacción del backend.
      if (!destino.activo) throw new Fail(409, 'INACTIVE', `El almacén ${destino.codigo} está inactivo`)
      const ref = `TRF-${origen.codigo}-${destino.codigo}`
      const salida = aplicar(p, origen, -Number(body.cantidad), 'TRANSFERENCIA_SALIDA', { ...extra, referencia: ref, motivo: str(body.motivo) })
      const entrada = aplicar(p, destino, Number(body.cantidad), 'TRANSFERENCIA_ENTRADA', { ...extra, referencia: ref, motivo: str(body.motivo) })
      salida.referencia = entrada.referencia = `${ref}-${salida.id}`
      return ok([salida, entrada], 201)
    }

    // reportes
    const valorizado = () => {
      const items = [...db.productos].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((p) => {
        const stock = totalStock(db, p.id)
        return { producto_id: p.id, codigo: p.codigo, nombre: p.nombre, stock, costo_promedio: p.costo_promedio, valor: Math.round(p.costo_promedio * stock * 100) / 100 }
      })
      return { items, total: Math.round(items.reduce((s, i) => s + i.valor, 0) * 100) / 100 }
    }
    if (is('GET', '/reportes/valorizado')) return ok(valorizado())
    if (is('GET', '/reportes/resumen')) {
      return ok({
        productos: db.productos.length,
        almacenes: db.almacenes.length,
        unidades_en_stock: Object.values(db.stock).reduce((s, n) => s + n, 0),
        bajo_minimo: listar(true).filter((p) => p.stock_total <= p.stock_minimo).length,
        valor_inventario: valorizado().total,
      })
    }

    throw new Fail(404, '__NOT_FOUND__', 'Not Found')
  }

  const mockFetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    if (options.latencyMs) await new Promise((r) => setTimeout(r, options.latencyMs))
    const url = new URL(typeof input === 'string' || input instanceof URL ? input.toString() : input.url, 'http://mock.local')
    const method = (init.method ?? 'GET').toUpperCase()
    const headers = new Headers(init.headers)
    let body: Record<string, unknown> = {}
    if (typeof init.body === 'string' && init.body) {
      try {
        body = JSON.parse(init.body) as Record<string, unknown>
      } catch {
        return json(422, { detail: [{ loc: ['body'], msg: 'JSON decode error', type: 'json_invalid' }] })
      }
    }
    try {
      const result = route({ method, path: url.pathname, query: url.searchParams, body, headers })
      if (method !== 'GET') save()
      return json(result.status, result.body)
    } catch (error) {
      if (error instanceof Validation) return json(422, { detail: error.items })
      if (error instanceof Fail) {
        if (error.code === '__NOT_FOUND__') return json(404, { detail: 'Not Found' })
        return json(error.status, { detail: { code: error.code, message: error.message } })
      }
      console.error('[mock] error interno', error)
      return json(500, { detail: { code: 'INTERNAL_ERROR', message: 'Error interno del servidor (mock)' } })
    }
  }
  return Object.assign(mockFetch as typeof fetch, { db })
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function fail(error: Error): never {
  throw error
}
