import AddIcon from '@mui/icons-material/Add'
import RefreshIcon from '@mui/icons-material/Refresh'
import { Box, Button, Card, CardContent, Chip, Grid, Snackbar, Stack, Typography } from '@mui/material'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { api } from '../api/almacen'
import type { Movimiento } from '../api/types'
import { useAuth } from '../auth/authContext'
import { useCatalog } from '../cache/catalogContext'
import { DataTable, type Column } from '../components/DataTable'
import { ErrorAlert } from '../components/ErrorAlert'
import { PageHeader } from '../components/PageHeader'
import { AlmacenSelect, ProductoSelect } from '../components/selects'
import { useLive } from '../hooks/useLive'
import { fmtDateTime, fmtMoney, tipoMovimiento } from '../utils/format'
import { MovimientoDialog } from './MovimientoDialog'

export default function KardexPage() {
  const { productoId: param } = useParams()
  const productoId = param && Number.isInteger(Number(param)) ? Number(param) : null
  const navigate = useNavigate()
  const { puede } = useAuth()
  const productos = useCatalog('productos')
  const almacenes = useCatalog('almacenes')
  const [almacenId, setAlmacenId] = useState<number | null>(null)
  const [dialog, setDialog] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const none = () => Promise.resolve(undefined)
  const kardex = useLive(() => (productoId ? api.kardex(productoId, almacenId ?? undefined) : none()), `kardex-${productoId}-${almacenId}`)
  const producto = useLive(() => (productoId ? api.producto(productoId) : none()), `producto-${productoId}`)
  const reload = () => { kardex.reload(); producto.reload() }

  const codigo = (id: number) => almacenes.data.find((a) => a.id === id)?.codigo ?? `#${id}`
  const p = producto.data

  const columns: Column<Movimiento>[] = [
    { key: 'fecha', label: 'Fecha', render: (m) => <Box sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(m.creado_en)}</Box>, sortValue: (m) => m.id },
    { key: 'tipo', label: 'Tipo', render: (m) => { const t = tipoMovimiento(m.tipo); return <Chip size="small" variant="outlined" color={t.color} label={t.label} /> } },
    { key: 'almacen', label: 'Almacén', render: (m) => <Box sx={{ whiteSpace: 'nowrap' }}>{codigo(m.almacen_id)}</Box> },
    { key: 'entrada', label: 'Entrada', align: 'right', render: (m) => (m.cantidad > 0 ? <Box component="span" sx={{ color: 'success.main', fontWeight: 600 }}>{m.cantidad}</Box> : '') },
    { key: 'salida', label: 'Salida', align: 'right', render: (m) => (m.cantidad < 0 ? <Box component="span" sx={{ color: 'error.main', fontWeight: 600 }}>{-m.cantidad}</Box> : '') },
    { key: 'saldo', label: 'Saldo', align: 'right', render: (m) => <strong>{m.saldo}</strong> },
    { key: 'costo', label: 'Costo unit.', align: 'right', render: (m) => (m.costo_unitario == null ? '—' : fmtMoney(m.costo_unitario)), hideOnMobile: true },
    { key: 'ref', label: 'Referencia / motivo', render: (m) => [m.referencia, m.motivo].filter(Boolean).join(' · ') || '—', hideOnMobile: true },
    { key: 'usuario', label: 'Usuario', render: (m) => m.usuario ?? '—', hideOnMobile: true },
  ]

  return (
    <>
      <PageHeader
        title="Kárdex"
        subtitle="Historial de movimientos de un producto con el saldo del almacén tras cada uno"
        actions={productoId && (
          <>
            <Button startIcon={<RefreshIcon />} onClick={reload}>Recargar</Button>
            {(puede('almacen.movimientos:registrar') || puede('almacen.ajustes:registrar')) && <Button variant="contained" startIcon={<AddIcon />} onClick={() => setDialog(true)}>Registrar movimiento</Button>}
          </>
        )}
      />
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12, md: 7 }}>
          <ProductoSelect productos={productos.data} soloActivos={false} value={productoId} onChange={(id) => navigate(id ? `/kardex/${id}` : '/kardex')} />
        </Grid>
        <Grid size={{ xs: 12, md: 5 }}>
          <AlmacenSelect almacenes={almacenes.data} value={almacenId} onChange={setAlmacenId} allowEmpty emptyLabel="Todos los almacenes" soloActivos={false} />
        </Grid>
      </Grid>

      {!productoId ? (
        <Card><CardContent><Typography color="text.secondary">Elige un producto para ver su kárdex.</Typography></CardContent></Card>
      ) : (
        <>
          <ErrorAlert error={kardex.error || producto.error} onRetry={reload} />
          {p && (
            <Card sx={{ mb: 2 }}>
              <CardContent>
                <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} sx={{ alignItems: { md: 'center' } }}>
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>{p.codigo} — {p.nombre}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      Precio {fmtMoney(p.precio_venta)} · Costo promedio {fmtMoney(p.costo_promedio)} · Mínimo {p.stock_minimo} · {p.activo ? 'Activo' : 'Inactivo'}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }} useFlexGap>
                    <Chip color={p.stock_total <= p.stock_minimo ? 'warning' : 'primary'} label={`Total: ${p.stock_total}`} />
                    {p.stock_por_almacen.map((s) => <Chip key={s.almacen_id} variant="outlined" label={`${s.almacen_codigo}: ${s.cantidad}`} />)}
                  </Stack>
                </Stack>
              </CardContent>
            </Card>
          )}
          <DataTable
            columns={columns}
            rows={kardex.data ?? []}
            getRowId={(m) => m.id}
            loading={kardex.loading}
            emptyText="Este producto aún no tiene movimientos"
            initialRowsPerPage={25}
          />
        </>
      )}
      {dialog && productoId && (
        <MovimientoDialog
          productoId={productoId}
          onClose={() => setDialog(false)}
          onSaved={(m) => { setDialog(false); setToast(m); reload() }}
        />
      )}
      <Snackbar open={!!toast} autoHideDuration={4000} onClose={() => setToast(null)} message={toast} />
    </>
  )
}
