import AddIcon from '@mui/icons-material/Add'
import EditIcon from '@mui/icons-material/Edit'
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong'
import RefreshIcon from '@mui/icons-material/Refresh'
import {
  Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid, IconButton, MenuItem,
  Switch, TextField, Tooltip, Typography,
} from '@mui/material'
import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api/almacen'
import type { Categoria, ProductoCatalogo, StockAlmacen } from '../api/types'
import { useAuth } from '../auth/authContext'
import { useCatalog, useCatalogs } from '../cache/catalogContext'
import { DataTable, type Column } from '../components/DataTable'
import { ErrorAlert } from '../components/ErrorAlert'
import { PageHeader } from '../components/PageHeader'
import { useLive } from '../hooks/useLive'
import { fmtMoney } from '../utils/format'
import { hasErrors, number, pattern, required, toNumberOrNull, toTextOrNull, type Errors } from '../utils/validation'

interface Form {
  codigo: string; sku: string; nombre: string; categoria_id: string; unidad: string; precio_venta: string
  gravado_igv: boolean; igv_rate: string; isc_rate: string; icbper_unit: string; stock_minimo: string; activo: boolean
}

const UNIDADES = [
  { v: 'NIU', l: 'NIU — unidad' }, { v: 'ZZ', l: 'ZZ — servicio' }, { v: 'KGM', l: 'KGM — kilogramo' },
  { v: 'LTR', l: 'LTR — litro' }, { v: 'MTR', l: 'MTR — metro' }, { v: 'BX', l: 'BX — caja' }, { v: 'PK', l: 'PK — paquete' },
]

function validate(f: Form, creating: boolean): Errors<Form> {
  return {
    codigo: creating ? required(f.codigo, 50) ?? pattern(f.codigo, /^[A-Za-z0-9._-]+$/, 'Solo letras, números, punto, guion y guion bajo') : undefined,
    sku: creating && f.sku.trim().length > 50 ? 'Máximo 50 caracteres' : undefined,
    nombre: required(f.nombre, 150),
    unidad: required(f.unidad, 10),
    precio_venta: number(f.precio_venta, { required: true, min: 0, decimals: 2, max: 99999999.99 }),
    igv_rate: number(f.igv_rate, { min: 0, max: 1, decimals: 4 }),
    isc_rate: number(f.isc_rate, { required: true, min: 0, max: 100, decimals: 2 }),
    icbper_unit: number(f.icbper_unit, { required: true, min: 0, decimals: 2 }),
    stock_minimo: number(f.stock_minimo, { required: true, min: 0, integer: true }),
  }
}

function ProductoDialog({ producto, categorias, onClose, onSaved }: {
  producto: ProductoCatalogo | 'new'; categorias: Categoria[]; onClose: () => void; onSaved: () => void
}) {
  const creating = producto === 'new'
  const [form, setForm] = useState<Form>(creating
    ? { codigo: '', sku: '', nombre: '', categoria_id: '', unidad: 'NIU', precio_venta: '', gravado_igv: true, igv_rate: '', isc_rate: '0', icbper_unit: '0', stock_minimo: '0', activo: true }
    : {
        codigo: producto.codigo, sku: producto.sku, nombre: producto.nombre, categoria_id: producto.categoria_id?.toString() ?? '',
        unidad: producto.unidad, precio_venta: String(producto.precio_venta), gravado_igv: producto.gravado_igv,
        igv_rate: producto.igv_rate == null ? '' : String(producto.igv_rate), isc_rate: String(producto.isc_rate),
        icbper_unit: String(producto.icbper_unit), stock_minimo: String(producto.stock_minimo), activo: producto.activo,
      })
  const [touched, setTouched] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const errors = touched ? validate(form, creating) : {}
  const set = (k: keyof Form) => (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })
  const field = (k: keyof Form) => ({ value: form[k] as string, onChange: set(k), error: !!errors[k], helperText: errors[k], fullWidth: true })

  async function save() {
    setTouched(true)
    if (hasErrors(validate(form, creating))) return
    setBusy(true)
    setError(null)
    const common = {
      nombre: form.nombre.trim(),
      categoria_id: toNumberOrNull(form.categoria_id),
      unidad: form.unidad.trim().toUpperCase(),
      precio_venta: Number(form.precio_venta),
      gravado_igv: form.gravado_igv,
      igv_rate: toNumberOrNull(form.igv_rate),
      isc_rate: Number(form.isc_rate),
      icbper_unit: Number(form.icbper_unit),
      stock_minimo: Number(form.stock_minimo),
    }
    try {
      if (creating) await api.crearProducto({ ...common, codigo: form.codigo.trim(), sku: toTextOrNull(form.sku) })
      else await api.actualizarProducto(producto.id, { ...common, activo: form.activo })
      onSaved()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>{creating ? 'Nuevo producto' : `Editar ${producto.codigo}`}</DialogTitle>
      <DialogContent>
        <ErrorAlert error={error} />
        <Grid container spacing={2} sx={{ mt: 0.5 }}>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField label="Código" required disabled={!creating} {...field('codigo')} helperText={errors.codigo ?? (creating ? 'Se vincula con facturación' : undefined)} />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField label="SKU" disabled={!creating} {...field('sku')} helperText={errors.sku ?? (creating ? 'Por defecto = código' : undefined)} />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField select label="Unidad SUNAT" required {...field('unidad')}>
              {(UNIDADES.some((u) => u.v === form.unidad) ? UNIDADES : [...UNIDADES, { v: form.unidad, l: form.unidad }]).map((u) => (
                <MenuItem key={u.v} value={u.v}>{u.l}</MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, sm: 8 }}>
            <TextField label="Nombre" required {...field('nombre')} />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField select label="Categoría" {...field('categoria_id')}>
              <MenuItem value="">Sin categoría</MenuItem>
              {categorias.map((c) => <MenuItem key={c.id} value={String(c.id)}>{c.nombre}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField label="Precio de venta (sin IGV)" required type="number" {...field('precio_venta')} slotProps={{ htmlInput: { min: 0, step: '0.01' } }} />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField label="Stock mínimo" required type="number" {...field('stock_minimo')} slotProps={{ htmlInput: { min: 0, step: 1 } }} />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }} sx={{ display: 'flex', alignItems: 'center' }}>
            <FormControlLabel control={<Switch checked={form.gravado_igv} onChange={(e) => setForm({ ...form, gravado_igv: e.target.checked })} />} label="Gravado con IGV" />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField label="Tasa IGV (fracción)" type="number" {...field('igv_rate')} helperText={errors.igv_rate ?? 'Vacío = tasa global (0.18)'} slotProps={{ htmlInput: { min: 0, max: 1, step: '0.01' } }} />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField label="ISC (%)" type="number" {...field('isc_rate')} slotProps={{ htmlInput: { min: 0, max: 100, step: '0.01' } }} />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField label="ICBPER por unidad" type="number" {...field('icbper_unit')} slotProps={{ htmlInput: { min: 0, step: '0.01' } }} />
          </Grid>
          {!creating && (
            <Grid size={{ xs: 12, sm: 4 }} sx={{ display: 'flex', alignItems: 'center' }}>
              <FormControlLabel control={<Switch checked={form.activo} onChange={(e) => setForm({ ...form, activo: e.target.checked })} />} label="Activo" />
            </Grid>
          )}
        </Grid>
        {creating && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            El producto se crea sin stock. Registra su ingreso en Movimientos → Entrada.
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" onClick={save} loading={busy}>Guardar</Button>
      </DialogActions>
    </Dialog>
  )
}

type Fila = ProductoCatalogo & { stock_total: number | null; stock_por_almacen: StockAlmacen[] }

export default function ProductosPage() {
  const { puede } = useAuth()
  const editar = puede('almacen.productos:editar')
  const navigate = useNavigate()
  const productos = useCatalog('productos')
  const categorias = useCatalog('categorias')
  const { invalidate } = useCatalogs()
  // El stock siempre en vivo; el maestro de productos sale de IndexedDB.
  const stock = useLive(() => api.productos(), 'productos-stock')
  const [categoria, setCategoria] = useState('')
  const [soloActivos, setSoloActivos] = useState(true)
  const [editing, setEditing] = useState<ProductoCatalogo | 'new' | null>(null)

  // Si el servidor tiene productos que la caché no (creados en otra sesión), se refresca.
  useEffect(() => {
    if (!stock.data || productos.loading) return
    const cached = new Set(productos.data.map((p) => p.id))
    if (stock.data.length !== cached.size || stock.data.some((p) => !cached.has(p.id))) void invalidate('productos')
  }, [stock.data, productos.data, productos.loading, invalidate])

  const catNombre = useMemo(() => new Map(categorias.data.map((c) => [c.id, c.nombre])), [categorias.data])
  const rows = useMemo<Fila[]>(() => {
    const live = new Map((stock.data ?? []).map((p) => [p.id, p]))
    return productos.data
      .filter((p) => (!soloActivos || p.activo) && (!categoria || String(p.categoria_id ?? '') === categoria))
      .map((p) => ({ ...p, stock_total: live.get(p.id)?.stock_total ?? null, stock_por_almacen: live.get(p.id)?.stock_por_almacen ?? [] }))
  }, [productos.data, stock.data, soloActivos, categoria])

  const columns: Column<Fila>[] = [
    { key: 'codigo', label: 'Código', render: (p) => <strong>{p.codigo}</strong>, sortValue: (p) => p.codigo },
    {
      key: 'nombre', label: 'Producto', sortValue: (p) => p.nombre,
      render: (p) => (
        <Box>
          {p.nombre}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
            {(p.categoria_id != null && catNombre.get(p.categoria_id)) || 'Sin categoría'} · {p.unidad}
          </Typography>
        </Box>
      ),
    },
    { key: 'precio', label: 'Precio', align: 'right', render: (p) => fmtMoney(p.precio_venta), sortValue: (p) => p.precio_venta, hideOnMobile: true },
    { key: 'costo', label: 'Costo prom.', align: 'right', render: (p) => fmtMoney(p.costo_promedio), sortValue: (p) => p.costo_promedio, hideOnMobile: true },
    {
      key: 'stock', label: 'Stock', align: 'right', sortValue: (p) => p.stock_total ?? -1,
      render: (p) => p.stock_total == null ? '…' : (
        <Chip
          size="small"
          variant={p.stock_total <= p.stock_minimo ? 'filled' : 'outlined'}
          color={p.stock_total === 0 ? 'error' : p.stock_total <= p.stock_minimo ? 'warning' : 'default'}
          label={`${p.stock_total}${p.stock_total <= p.stock_minimo ? ` (mín. ${p.stock_minimo})` : ''}`}
        />
      ),
    },
    {
      key: 'por-almacen', label: 'Por almacén', hideOnMobile: true,
      render: (p) => p.stock_por_almacen.length === 0 ? <Typography variant="caption" color="text.secondary">—</Typography> : (
        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
          {p.stock_por_almacen.map((s) => <Chip key={s.almacen_id} size="small" variant="outlined" label={`${s.almacen_codigo}: ${s.cantidad}`} />)}
        </Box>
      ),
    },
    { key: 'estado', label: 'Estado', render: (p) => <Chip size="small" color={p.activo ? 'success' : 'default'} label={p.activo ? 'Activo' : 'Inactivo'} />, hideOnMobile: true },
    {
      key: 'acciones', label: '', align: 'right',
      render: (p) => (
        <Box sx={{ whiteSpace: 'nowrap' }}>
          <Tooltip title="Kárdex"><IconButton size="small" onClick={() => navigate(`/kardex/${p.id}`)}><ReceiptLongIcon fontSize="small" /></IconButton></Tooltip>
          {editar && <Tooltip title="Editar"><IconButton size="small" onClick={() => setEditing(p)}><EditIcon fontSize="small" /></IconButton></Tooltip>}
        </Box>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        title="Productos"
        subtitle="Catálogo (guardado en el navegador) con stock en vivo por almacén"
        actions={
          <>
            <Button startIcon={<RefreshIcon />} onClick={stock.reload}>Stock</Button>
            {editar && <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing('new')}>Nuevo producto</Button>}
          </>
        }
      />
      <ErrorAlert error={productos.error || stock.error} onRetry={() => { void invalidate('productos'); stock.reload() }} />
      <DataTable
        columns={columns}
        rows={rows}
        getRowId={(p) => p.id}
        loading={productos.loading || stock.loading}
        searchText={(p) => `${p.codigo} ${p.sku} ${p.nombre}`}
        searchPlaceholder="Buscar por código, SKU o nombre"
        emptyText={productos.data.length ? 'Ningún producto con estos filtros' : 'Aún no hay productos'}
        toolbar={
          <>
            <TextField select size="small" label="Categoría" value={categoria} onChange={(e) => setCategoria(e.target.value)} sx={{ minWidth: 180 }}>
              <MenuItem value="">Todas</MenuItem>
              {categorias.data.map((c) => <MenuItem key={c.id} value={String(c.id)}>{c.nombre}</MenuItem>)}
            </TextField>
            <FormControlLabel control={<Switch checked={soloActivos} onChange={(e) => setSoloActivos(e.target.checked)} />} label="Solo activos" />
          </>
        }
      />
      {editing && (
        <ProductoDialog
          producto={editing}
          categorias={categorias.data}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            void invalidate('productos')
            stock.reload()
          }}
        />
      )}
    </>
  )
}
