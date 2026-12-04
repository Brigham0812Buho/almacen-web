import AddIcon from '@mui/icons-material/Add'
import EditIcon from '@mui/icons-material/Edit'
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong'
import RefreshIcon from '@mui/icons-material/Refresh'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import PhotoCameraOutlinedIcon from '@mui/icons-material/PhotoCameraOutlined'
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent,
  DialogTitle, FormControlLabel, Grid, IconButton, InputAdornment, MenuItem, Stack, Switch, TextField, Tooltip, Typography,
} from '@mui/material'
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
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
import { aCentimos, desglosarPrecio, desdeCentimos, precioDesdeTotal } from '../utils/precioProducto'
import { hasErrors, number, pattern, required, toNumberOrNull, toTextOrNull, type Errors } from '../utils/validation'

interface Form {
  imagen_url: string
  codigo: string; sku: string; nombre: string; categoria_id: string; unidad: string; precio_venta: string
  gravado_igv: boolean; igv_rate: string; isc_rate: string; icbper_unit: string; stock_minimo: string; activo: boolean
}

const UNIDADES = [
  { v: 'NIU', l: 'NIU — unidad' }, { v: 'ZZ', l: 'ZZ — servicio' }, { v: 'KGM', l: 'KGM — kilogramo' },
  { v: 'LTR', l: 'LTR — litro' }, { v: 'MTR', l: 'MTR — metro' }, { v: 'BX', l: 'BX — caja' }, { v: 'PK', l: 'PK — paquete' },
]

function esImagenHttps(valor: string) {
  try {
    const url = new URL(valor.trim())
    return valor.trim().length <= 2048 && url.protocol === 'https:' && !url.username && !url.password
  } catch {
    return false
  }
}

function validate(f: Form, creating: boolean): Errors<Form> {
  return {
    codigo: creating ? required(f.codigo, 50) ?? pattern(f.codigo, /^[A-Za-z0-9._-]+$/, 'Solo letras, números, punto, guion y guion bajo') : undefined,
    sku: creating && f.sku.trim().length > 50 ? 'Máximo 50 caracteres' : undefined,
    nombre: required(f.nombre, 150),
    imagen_url: f.imagen_url.trim() && !esImagenHttps(f.imagen_url) ? 'Usa un enlace público HTTPS de hasta 2048 caracteres' : undefined,
    unidad: required(f.unidad, 10),
    precio_venta: number(f.precio_venta, { required: true, min: 0, decimals: 2, max: 99999999.99 }),
    isc_rate: f.gravado_igv ? number(f.isc_rate, { required: true, min: 0, max: 100, decimals: 2 }) : undefined,
    icbper_unit: number(f.icbper_unit, { required: true, min: 0, decimals: 2 }),
    stock_minimo: number(f.stock_minimo, { required: true, min: 0, integer: true }),
  }
}

function ProductoDialog({ producto, categorias, onClose, onSaved }: {
  producto: ProductoCatalogo | 'new'; categorias: Categoria[]; onClose: () => void; onSaved: () => void
}) {
  const [idCreado, setIdCreado] = useState<number>()
  const creating = producto === 'new' && idCreado === undefined
  const tieneArchivo = producto !== 'new' && (producto.imagen_url ?? '').startsWith('archivo:')
  const [form, setForm] = useState<Form>(producto === 'new'
    ? { imagen_url: '', codigo: '', sku: '', nombre: '', categoria_id: '', unidad: 'NIU', precio_venta: '', gravado_igv: true, igv_rate: '18', isc_rate: '0', icbper_unit: '0', stock_minimo: '0', activo: true }
    : {
        imagen_url: tieneArchivo ? '' : producto.imagen_url ?? '', codigo: producto.codigo, sku: producto.sku, nombre: producto.nombre, categoria_id: producto.categoria_id?.toString() ?? '',
        unidad: producto.unidad, precio_venta: String(producto.precio_venta), gravado_igv: producto.gravado_igv,
        igv_rate: producto.igv_rate == null ? '' : String(Number((producto.igv_rate * 100).toFixed(2))), isc_rate: String(producto.isc_rate),
        icbper_unit: String(producto.icbper_unit), stock_minimo: String(producto.stock_minimo), activo: producto.activo,
      })
  const [archivo, setArchivo] = useState<File>()
  const [vistaArchivo, setVistaArchivo] = useState<string>()
  const [quitarArchivo, setQuitarArchivo] = useState(false)
  useEffect(() => {
    if (!archivo) {
      setVistaArchivo(undefined)
      return
    }
    const url = URL.createObjectURL(archivo)
    setVistaArchivo(url)
    return () => URL.revokeObjectURL(url)
  }, [archivo])
  const [touched, setTouched] = useState(false)
  const [totalEditado, setTotalEditado] = useState<string | null>(null)
  const [avanzado, setAvanzado] = useState(false)
  const [usarEnlace, setUsarEnlace] = useState(!tieneArchivo && producto !== 'new' && Boolean(producto.imagen_url))
  const [fotoPendiente, setFotoPendiente] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const tasaConocida = !form.gravado_igv || Boolean(form.igv_rate)
  const impuestos = {
    igv: form.gravado_igv ? aCentimos(form.igv_rate) ?? 0 : 0,
    isc: aCentimos(form.gravado_igv ? form.isc_rate : producto === 'new' ? '0' : String(producto.isc_rate)) ?? 0,
    icbper: aCentimos(form.icbper_unit) ?? 0,
  }
  const baseIngresada = aCentimos(form.precio_venta)
  const totalIngresado = totalEditado === null ? null : aCentimos(totalEditado)
  const desglose = !tasaConocida ? null : totalEditado === null
    ? baseIngresada === null ? null : desglosarPrecio(baseIngresada, impuestos)
    : totalIngresado === null ? null : precioDesdeTotal(totalIngresado, impuestos)
  const precioBase = totalEditado === null
    ? baseIngresada === null ? form.precio_venta : desdeCentimos(baseIngresada)
    : desglose ? desdeCentimos(desglose.base) : ''
  const totalDistinto = desglose && totalIngresado !== null && desglose.total !== totalIngresado
  const formCalculado = { ...form, precio_venta: precioBase }
  const fallos = validate(formCalculado, creating)
  if (totalEditado === null && form.precio_venta.trim() && baseIngresada === null) {
    fallos.precio_venta = 'Ingresa un importe válido.'
  }
  const errors = touched ? fallos : {}

  const set = (k: keyof Form) => (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    setForm(prev => ({ ...prev, [k]: value }))
  }
  const field = (k: keyof Form) => ({ value: form[k] as string, onChange: set(k), error: !!errors[k], helperText: errors[k], fullWidth: true })

  function editarBase(event: ChangeEvent<HTMLInputElement>) {
    setTotalEditado(null)
    set('precio_venta')(event)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setTouched(true)
    if (hasErrors(fallos) || totalDistinto) {
      if (fallos.sku || fallos.isc_rate || fallos.icbper_unit) setAvanzado(true)
      if (fallos.imagen_url) setUsarEnlace(true)
      return
    }
    setBusy(true)
    setError(null)
    const common = {
      nombre: form.nombre.trim(),
      ...((!tieneArchivo || quitarArchivo || form.imagen_url.trim()) && !archivo
        ? { imagen_url: toTextOrNull(form.imagen_url) } : {}),
      categoria_id: toNumberOrNull(form.categoria_id),
      unidad: form.unidad.trim().toUpperCase(),
      precio_venta: Number(precioBase),
      gravado_igv: form.gravado_igv,
      ...(form.gravado_igv ? {
        igv_rate: form.igv_rate ? Number((Number(form.igv_rate) / 100).toFixed(4)) : null,
        isc_rate: Number(form.isc_rate),
      } : {}),
      icbper_unit: Number(form.icbper_unit),
      stock_minimo: Number(form.stock_minimo),
    }
    try {
      let id = producto === 'new' ? idCreado : producto.id
      if (id === undefined) {
        const nuevo = await api.crearProducto({
          ...common,
          codigo: form.codigo.trim(),
          sku: toTextOrNull(form.sku),
          isc_rate: common.isc_rate ?? 0,
        })
        id = nuevo.id
        setIdCreado(id)
      } else {
        await api.actualizarProducto(id, { ...common, activo: form.activo })
      }
      if (archivo) {
        setFotoPendiente(true)
        await api.subirImagen(id, archivo)
      }
      onSaved()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  const foto = vistaArchivo ?? (esImagenHttps(form.imagen_url) ? form.imagen_url.trim() : undefined)
  const fotoGuardada = tieneArchivo && !quitarArchivo
  const seccion = { border: 1, borderColor: 'divider', borderRadius: 2, p: { xs: 1.75, sm: 2.5 } }

  function elegirFoto(event: ChangeEvent<HTMLInputElement>) {
    const nuevaFoto = event.target.files?.[0]
    event.target.value = ''
    if (!nuevaFoto) return
    if (nuevaFoto.type && !['image/jpeg', 'image/png', 'image/webp'].includes(nuevaFoto.type)) {
      setError(new Error('Elige una foto JPG, PNG o WebP.'))
      return
    }
    if (nuevaFoto.size > 5 * 1024 * 1024) {
      setError(new Error('La foto supera 5 MB.'))
      return
    }
    setError(null)
    setArchivo(nuevaFoto)
    setUsarEnlace(false)
  }

  function quitarFoto() {
    if (archivo) {
      setArchivo(undefined)
      return
    }
    setForm(prev => ({ ...prev, imagen_url: '' }))
    setQuitarArchivo(true)
  }

  const cerrar = fotoPendiente ? onSaved : onClose

  return (
    <Dialog open onClose={busy ? undefined : cerrar} fullWidth maxWidth="md" aria-labelledby="producto-dialog-titulo">
      <Box component="form" onSubmit={save} noValidate sx={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <DialogTitle id="producto-dialog-titulo" sx={{ pb: 1.5 }}>
          {creating ? 'Nuevo producto' : 'Editar producto'}
          {!creating && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{form.codigo}</Typography>}
        </DialogTitle>
        <DialogContent dividers>
          <ErrorAlert error={error} onClose={() => setError(null)} />
          {fotoPendiente && !busy && <Alert severity="warning" sx={{ mb: 2 }}>
            Los datos del producto se guardaron. Vuelve a guardar para reintentar la foto o quítala para finalizar.
          </Alert>}
          {touched && hasErrors(errors) && <Alert severity="error" sx={{ mb: 2 }}>
            Revisa los campos marcados antes de guardar.
          </Alert>}
          <Box component="fieldset" disabled={busy} sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, md: 7 }}>
                <Stack spacing={2}>
                  <Box component="section" sx={seccion} aria-labelledby="producto-datos">
                    <Typography component="h3" variant="subtitle1" id="producto-datos" sx={{ fontWeight: 700, mb: 2 }}>Datos del producto</Typography>
                    <Grid container spacing={2}>
                      <Grid size={12}>
                        <TextField label="Nombre del producto" autoFocus required {...field('nombre')} />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField label="Código del producto" required disabled={!creating} {...field('codigo')}
                          helperText={errors.codigo ?? (creating ? 'Identificador único, por ejemplo CAFE-250.' : 'El código se fijó al crear el producto.')} />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField select label="Categoría" {...field('categoria_id')}>
                          <MenuItem value="">Sin categoría</MenuItem>
                          {categorias.map(c => <MenuItem key={c.id} value={String(c.id)}>{c.nombre}</MenuItem>)}
                        </TextField>
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField select label="Unidad de medida" required {...field('unidad')}>
                          {(UNIDADES.some(u => u.v === form.unidad) ? UNIDADES : [...UNIDADES, { v: form.unidad, l: form.unidad }]).map(u => (
                            <MenuItem key={u.v} value={u.v}>{u.l}</MenuItem>
                          ))}
                        </TextField>
                      </Grid>
                      {!creating && <Grid size={{ xs: 12, sm: 6 }} sx={{ display: 'flex', alignItems: 'center' }}>
                        <FormControlLabel label="Producto activo" control={<Switch checked={form.activo}
                          onChange={(_, activo) => setForm(prev => ({ ...prev, activo }))} />} />
                      </Grid>}
                    </Grid>
                  </Box>
                  <Box component="section" sx={seccion} aria-labelledby="producto-venta">
                    <Typography component="h3" variant="subtitle1" id="producto-venta" sx={{ fontWeight: 700, mb: 2 }}>Precio e inventario</Typography>
                    <Grid container spacing={2}>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <FormControlLabel label="Aplica IGV" control={<Switch checked={form.gravado_igv}
                          onChange={(_, gravado_igv) => setForm(prev => ({ ...prev, gravado_igv }))} />} />
                      </Grid>
                      {form.gravado_igv && <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField select label="Tasa de IGV" fullWidth
                          value={form.igv_rate === '10' || form.igv_rate === '18' ? form.igv_rate : ''}
                          onChange={set('igv_rate')}
                          slotProps={{
                            inputLabel: { shrink: true },
                            select: {
                              displayEmpty: true,
                              renderValue: (valor) => valor
                                ? `${valor} %`
                                : form.igv_rate ? `${form.igv_rate} % (guardada)` : 'Tasa general',
                            },
                          }}>
                          <MenuItem value="10">10 %</MenuItem>
                          <MenuItem value="18">18 %</MenuItem>
                        </TextField>
                      </Grid>}
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField label="Precio base" fullWidth required
                          value={totalEditado === null ? form.precio_venta : precioBase}
                          onChange={editarBase}
                          onBlur={() => {
                            if (totalEditado === null && baseIngresada !== null) {
                              setForm(prev => ({ ...prev, precio_venta: desdeCentimos(baseIngresada) }))
                            }
                          }}
                          error={Boolean(errors.precio_venta) && totalEditado === null}
                          helperText={totalEditado === null ? errors.precio_venta ?? 'Sin impuestos.' : 'Base calculada a partir del total.'}
                          slotProps={{ input: { startAdornment: <InputAdornment position="start">S/</InputAdornment> }, htmlInput: { inputMode: 'decimal' } }} />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField label="Total a cobrar" fullWidth disabled={!tasaConocida}
                          value={totalEditado ?? (desglose ? desdeCentimos(desglose.total) : '')}
                          onChange={e => setTotalEditado(e.target.value)}
                          onBlur={() => { if (totalIngresado !== null) setTotalEditado(desdeCentimos(totalIngresado)) }}
                          error={Boolean(totalDistinto || (totalEditado !== null && errors.precio_venta))}
                          helperText={!tasaConocida ? 'Elige 10 % o 18 % para calcularlo.'
                            : totalEditado !== null && errors.precio_venta ? 'Ingresa un importe válido.'
                            : 'Puedes editar la base o el total.'}
                          slotProps={{ input: { startAdornment: <InputAdornment position="start">S/</InputAdornment> }, htmlInput: { inputMode: 'decimal' } }} />
                      </Grid>
                      {desglose && <Grid size={12}>
                        <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }} aria-live="polite">
                          {form.gravado_igv && <Typography variant="body2">IGV <strong>{fmtMoney(desglose.igv / 100)}</strong></Typography>}
                          {desglose.isc > 0 && <Typography variant="body2">ISC <strong>{fmtMoney(desglose.isc / 100)}</strong></Typography>}
                          {desglose.icbper > 0 && <Typography variant="body2">ICBPER <strong>{fmtMoney(desglose.icbper / 100)}</strong></Typography>}
                        </Stack>
                        {(desglose.isc > 0 || desglose.icbper > 0) && <Typography variant="caption" color="text.secondary">
                          Total unitario de Facturación. La tienda en línea muestra el precio con IGV.
                        </Typography>}
                        {totalDistinto && <Alert severity="info" sx={{ mt: 1 }}
                          action={<Button color="inherit" size="small" onClick={() => setTotalEditado(desdeCentimos(desglose.total))}>
                            Usar {fmtMoney(desglose.total / 100)}
                          </Button>}>
                          Con una base de dos decimales, el total más cercano es {fmtMoney(desglose.total / 100)}.
                        </Alert>}
                      </Grid>}
                      <Grid size={12}>
                        <TextField label="Avisar con stock de" required type="number" {...field('stock_minimo')}
                          helperText={errors.stock_minimo ?? 'Umbral para la alerta de stock bajo.'}
                          slotProps={{ htmlInput: { min: 0, step: 1 } }} />
                      </Grid>
                    </Grid>
                    {creating && <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                      Para sumar existencias, registra una entrada después de guardar el producto.
                    </Typography>}
                  </Box>
                </Stack>
              </Grid>
              <Grid size={{ xs: 12, md: 5 }}>
                <Stack component="section" sx={seccion} spacing={1.5} aria-labelledby="producto-foto">
                  <Typography component="h3" variant="subtitle1" id="producto-foto" sx={{ fontWeight: 700 }}>Foto para la tienda</Typography>
                  <Box sx={{ aspectRatio: '4 / 3', maxHeight: 220, display: 'grid', placeItems: 'center',
                    borderRadius: 2, bgcolor: 'action.hover', overflow: 'hidden' }}>
                    {foto ? <Box component="img" src={foto} key={foto} alt="Vista previa de la foto" referrerPolicy="no-referrer"
                      sx={{ width: '100%', height: '100%', minHeight: 0, objectFit: 'contain' }} />
                      : <Stack spacing={0.5} sx={{ alignItems: 'center', color: 'text.secondary', textAlign: 'center', px: 1 }}>
                        <PhotoCameraOutlinedIcon />
                        <Typography variant="body2">{fotoGuardada ? 'Foto guardada en Almacén' : 'Aún no hay foto'}</Typography>
                      </Stack>}
                  </Box>
                  <Button component="label" variant="outlined" startIcon={<PhotoCameraOutlinedIcon />} disabled={busy}>
                    {foto || fotoGuardada ? 'Elegir otra foto' : 'Elegir foto'}
                    <input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={elegirFoto} />
                  </Button>
                  <Typography variant="caption" color="text.secondary">JPG, PNG o WebP · hasta 5 MB</Typography>
                  {archivo && <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{archivo.name}</Typography>}
                  <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
                    {!archivo && <Button size="small" onClick={() => setUsarEnlace(prev => !prev)} aria-expanded={usarEnlace}>
                      {usarEnlace ? 'Ocultar enlace' : 'Usar un enlace'}
                    </Button>}
                    {(archivo || fotoGuardada || form.imagen_url) && <Button size="small" color="inherit" onClick={quitarFoto}>
                      Quitar foto
                    </Button>}
                  </Stack>
                  {usarEnlace && !archivo && <TextField label="Enlace público HTTPS" type="url" {...field('imagen_url')} />}
                </Stack>
              </Grid>
              <Grid size={12}>
                <Accordion disableGutters elevation={0} expanded={avanzado} onChange={(_, abierto) => setAvanzado(abierto)}
                  sx={{ border: 1, borderColor: 'divider', borderRadius: '8px !important', '&::before': { display: 'none' } }}>
                  <AccordionSummary expandIcon={<ExpandMoreIcon />} id="producto-impuestos" aria-controls="producto-impuestos-panel">
                    <Typography sx={{ fontWeight: 700 }}>Impuestos y SKU</Typography>
                  </AccordionSummary>
                  <AccordionDetails>
                    <Grid container spacing={2}>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField label="SKU" disabled={!creating} {...field('sku')}
                          helperText={errors.sku ?? (creating ? 'Opcional. Puedes usar el mismo código.' : undefined)} />
                      </Grid>
                      {form.gravado_igv && <>
                        <Grid size={{ xs: 12, sm: 4 }}>
                          <TextField label="ISC (%)" type="number" {...field('isc_rate')}
                            slotProps={{ htmlInput: { min: 0, max: 100, step: '0.01' } }} />
                        </Grid>
                      </>}
                      <Grid size={{ xs: 12, sm: 4 }}>
                        <TextField label="ICBPER por unidad" type="number" {...field('icbper_unit')}
                          slotProps={{ htmlInput: { min: 0, step: '0.01' } }} />
                      </Grid>
                    </Grid>
                  </AccordionDetails>
                </Accordion>
              </Grid>
            </Grid>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 1.5 }}>
          <Button onClick={cerrar} disabled={busy}>{fotoPendiente ? 'Cerrar' : 'Cancelar'}</Button>
          <Button type="submit" variant="contained" loading={busy}>{creating ? 'Crear producto' : 'Guardar cambios'}</Button>
        </DialogActions>
      </Box>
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
