import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, Stack, Tab, Tabs, TextField, Typography,
} from '@mui/material'
import { useEffect, useState, type ChangeEvent } from 'react'
import { api } from '../api/almacen'
import { useAuth } from '../auth/authContext'
import type { Producto } from '../api/types'
import { useCatalog } from '../cache/catalogContext'
import { ErrorAlert } from '../components/ErrorAlert'
import { AlmacenSelect, ProductoSelect } from '../components/selects'
import { hasErrors, maxLen, number, required, toNumberOrNull, toTextOrNull, type Errors } from '../utils/validation'

export type TipoForm = 'entrada' | 'salida' | 'ajuste' | 'conteo' | 'transferencia'

const TABS: { value: TipoForm; label: string; help: string }[] = [
  { value: 'entrada', label: 'Entrada', help: 'Ingreso de mercadería (compra). Con costo unitario recalcula el costo promedio.' },
  { value: 'salida', label: 'Salida', help: 'Consumo, merma o salida manual. No puede dejar el stock en negativo.' },
  { value: 'ajuste', label: 'Ajuste', help: 'Corrección de inventario: suma o resta unidades (delta positivo o negativo).' },
  { value: 'conteo', label: 'Conteo', help: 'Inventario físico: deja el stock exactamente en la cantidad contada.' },
  { value: 'transferencia', label: 'Transferencia', help: 'Mueve unidades de un almacén a otro.' },
]

interface Form {
  producto_id: number | null; almacen_id: number | null; destino_id: number | null
  cantidad: string; costo_unitario: string; delta: string; referencia: string; motivo: string
}

const EMPTY: Form = { producto_id: null, almacen_id: null, destino_id: null, cantidad: '', costo_unitario: '', delta: '', referencia: '', motivo: '' }

function validate(tipo: TipoForm, f: Form): Errors<Form> {
  const e: Errors<Form> = {
    producto_id: f.producto_id ? undefined : 'Elige un producto',
    almacen_id: f.almacen_id ? undefined : 'Elige un almacén',
    motivo: tipo === 'ajuste' ? required(f.motivo, 200) : maxLen(f.motivo, 200),
    referencia: maxLen(f.referencia, 100),
  }
  if (tipo === 'entrada' || tipo === 'salida' || tipo === 'transferencia') e.cantidad = number(f.cantidad, { required: true, integer: true, gt: 0 })
  if (tipo === 'conteo') e.cantidad = number(f.cantidad, { required: true, integer: true, min: 0 })
  if (tipo === 'entrada') e.costo_unitario = number(f.costo_unitario, { min: 0, decimals: 4 })
  if (tipo === 'ajuste') e.delta = number(f.delta, { required: true, integer: true }) ?? (Number(f.delta) === 0 ? 'No puede ser 0' : undefined)
  if (tipo === 'transferencia') {
    e.destino_id = !f.destino_id ? 'Elige el almacén destino' : f.destino_id === f.almacen_id ? 'Debe ser distinto del origen' : undefined
  }
  return e
}

export function MovimientoDialog({ initial = 'entrada', productoId, onClose, onSaved }: {
  initial?: TipoForm; productoId?: number; onClose: () => void; onSaved: (mensaje: string) => void
}) {
  const productos = useCatalog('productos')
  const almacenes = useCatalog('almacenes')
  const { puede } = useAuth()
  // entradas, salidas y transferencias: movimientos; ajustes y conteos: ajustes
  const tabs = TABS.filter((t) => puede(['ajuste', 'conteo'].includes(t.value) ? 'almacen.ajustes:registrar' : 'almacen.movimientos:registrar'))
  const [tipo, setTipo] = useState<TipoForm>(tabs.some((t) => t.value === initial) ? initial : (tabs[0]?.value ?? initial))
  const [form, setForm] = useState<Form>({ ...EMPTY, producto_id: productoId ?? null })
  const [touched, setTouched] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [producto, setProducto] = useState<Producto | null>(null)
  const errors = touched ? validate(tipo, form) : {}

  // Stock actual del producto elegido (en vivo).
  useEffect(() => {
    if (!form.producto_id) return
    let alive = true
    api.producto(form.producto_id).then((p) => alive && setProducto(p), () => alive && setProducto(null))
    return () => {
      alive = false
    }
  }, [form.producto_id])

  // Primer almacén activo por defecto.
  const firstAlmacen = almacenes.data.find((a) => a.activo)?.id ?? null
  const almacenId = form.almacen_id ?? firstAlmacen
  const f = { ...form, almacen_id: almacenId }
  const stockEn = (id: number | null) => producto?.stock_por_almacen.find((s) => s.almacen_id === id)?.cantidad ?? 0
  const text = (k: keyof Form) => ({
    value: f[k] as string,
    onChange: (e: ChangeEvent<HTMLInputElement>) => setForm({ ...f, [k]: e.target.value }),
    error: !!errors[k], helperText: errors[k], fullWidth: true,
  })

  async function save() {
    setTouched(true)
    if (hasErrors(validate(tipo, f))) return
    setBusy(true)
    setError(null)
    const producto_id = f.producto_id!
    const almacen_id = f.almacen_id!
    const motivo = toTextOrNull(f.motivo)
    try {
      let mensaje: string
      if (tipo === 'entrada') {
        const m = await api.entrada({ producto_id, almacen_id, cantidad: Number(f.cantidad), costo_unitario: toNumberOrNull(f.costo_unitario), referencia: toTextOrNull(f.referencia), motivo })
        mensaje = `Entrada registrada. Nuevo saldo: ${m.saldo}`
      } else if (tipo === 'salida') {
        const m = await api.salida({ producto_id, almacen_id, cantidad: Number(f.cantidad), referencia: toTextOrNull(f.referencia), motivo })
        mensaje = `Salida registrada. Nuevo saldo: ${m.saldo}`
      } else if (tipo === 'ajuste') {
        const m = await api.ajuste({ producto_id, almacen_id, delta: Number(f.delta), motivo: f.motivo.trim() })
        mensaje = `Ajuste registrado. Nuevo saldo: ${m.saldo}`
      } else if (tipo === 'conteo') {
        const m = await api.conteo({ producto_id, almacen_id, cantidad_contada: Number(f.cantidad), motivo })
        mensaje = m ? `Conteo aplicado: ajuste de ${m.cantidad > 0 ? '+' : ''}${m.cantidad}. Saldo: ${m.saldo}` : 'El conteo coincide con el stock: no hubo ajuste'
      } else {
        await api.transferencia({ producto_id, origen_id: almacen_id, destino_id: f.destino_id!, cantidad: Number(f.cantidad), motivo })
        mensaje = `Transferencia registrada (${f.cantidad} u.)`
      }
      onSaved(mensaje)
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  const help = TABS.find((t) => t.value === tipo)!.help
  const cantidadLabel = tipo === 'conteo' ? 'Cantidad contada' : 'Cantidad'

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ pb: 0 }}>Registrar movimiento</DialogTitle>
      <Tabs
        value={tipo}
        onChange={(_, v: TipoForm) => { setTipo(v); setTouched(false); setError(null) }}
        variant="scrollable"
        allowScrollButtonsMobile
        sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}
      >
        {tabs.map((t) => <Tab key={t.value} value={t.value} label={t.label} />)}
      </Tabs>
      <DialogContent>
        <Alert severity="info" variant="outlined" sx={{ mb: 2 }}>{help}</Alert>
        <ErrorAlert error={error} />
        <Stack spacing={2}>
          <ProductoSelect productos={productos.data} value={f.producto_id} onChange={(id) => { setProducto(null); setForm({ ...f, producto_id: id }) }} error={errors.producto_id} />
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: tipo === 'transferencia' ? 6 : 12 }}>
              <AlmacenSelect almacenes={almacenes.data} label={tipo === 'transferencia' ? 'Origen' : 'Almacén'} value={f.almacen_id} onChange={(id) => setForm({ ...f, almacen_id: id })} error={errors.almacen_id} />
            </Grid>
            {tipo === 'transferencia' && (
              <Grid size={{ xs: 12, sm: 6 }}>
                <AlmacenSelect almacenes={almacenes.data.filter((a) => a.id !== f.almacen_id)} label="Destino" value={f.destino_id} onChange={(id) => setForm({ ...f, destino_id: id })} error={errors.destino_id} />
              </Grid>
            )}
          </Grid>
          {producto && f.producto_id && (
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="body2" color="text.secondary">Stock actual:</Typography>
              <Chip size="small" color="primary" label={`${almacenes.data.find((a) => a.id === f.almacen_id)?.codigo ?? ''}: ${stockEn(f.almacen_id)}`} />
              {tipo === 'transferencia' && f.destino_id && (
                <Chip size="small" variant="outlined" label={`${almacenes.data.find((a) => a.id === f.destino_id)?.codigo ?? ''}: ${stockEn(f.destino_id)}`} />
              )}
              <Typography variant="caption" color="text.secondary">(total {producto.stock_total})</Typography>
            </Box>
          )}
          <Grid container spacing={2}>
            {tipo === 'ajuste' ? (
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField label="Delta (+/−)" required type="number" {...text('delta')} helperText={errors.delta ?? 'Ej.: -2 por merma, 3 por sobrante'} slotProps={{ htmlInput: { step: 1 } }} />
              </Grid>
            ) : (
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField label={cantidadLabel} required type="number" {...text('cantidad')} slotProps={{ htmlInput: { min: tipo === 'conteo' ? 0 : 1, step: 1 } }} />
              </Grid>
            )}
            {tipo === 'entrada' && (
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField label="Costo unitario" type="number" {...text('costo_unitario')} helperText={errors.costo_unitario ?? 'Opcional; actualiza el costo promedio'} slotProps={{ htmlInput: { min: 0, step: '0.01' } }} />
              </Grid>
            )}
            {(tipo === 'entrada' || tipo === 'salida') && (
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField label={tipo === 'entrada' ? 'Referencia (guía / factura)' : 'Referencia'} {...text('referencia')} />
              </Grid>
            )}
            <Grid size={{ xs: 12, sm: tipo === 'entrada' || tipo === 'salida' ? 6 : 12 }}>
              <TextField label="Motivo" required={tipo === 'ajuste'} {...text('motivo')} />
            </Grid>
          </Grid>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" onClick={save} loading={busy}>Registrar</Button>
      </DialogActions>
    </Dialog>
  )
}
