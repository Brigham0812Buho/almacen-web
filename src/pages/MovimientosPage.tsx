import AddIcon from '@mui/icons-material/Add'
import RefreshIcon from '@mui/icons-material/Refresh'
import { Box, Button, Chip, MenuItem, Snackbar, TextField, Typography } from '@mui/material'
import { useState } from 'react'
import { Link as RouterLink } from 'react-router'
import { api } from '../api/almacen'
import type { Movimiento } from '../api/types'
import { useAuth } from '../auth/authContext'
import { useCatalog } from '../cache/catalogContext'
import { DataTable, type Column } from '../components/DataTable'
import { ErrorAlert } from '../components/ErrorAlert'
import { PageHeader } from '../components/PageHeader'
import { AlmacenSelect } from '../components/selects'
import { useLive } from '../hooks/useLive'
import { fmtDateTime, fmtMoney, TIPOS_MOVIMIENTO, tipoMovimiento } from '../utils/format'
import { MovimientoDialog } from './MovimientoDialog'

export default function MovimientosPage() {
  const { puede } = useAuth()
  const productos = useCatalog('productos')
  const almacenes = useCatalog('almacenes')
  const [tipo, setTipo] = useState('')
  const [almacenId, setAlmacenId] = useState<number | null>(null)
  const [referencia, setReferencia] = useState('')
  const [limite, setLimite] = useState(200)
  const [dialog, setDialog] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  // Movimientos: siempre en vivo (filtros del backend: tipo, almacén, referencia exacta, límite).
  const filtros = { tipo: tipo || undefined, almacen_id: almacenId ?? undefined, referencia: referencia.trim() || undefined, limite }
  const movs = useLive(() => api.movimientos(filtros), JSON.stringify(filtros))

  const prod = (id: number) => productos.data.find((p) => p.id === id)
  const alm = (id: number) => almacenes.data.find((a) => a.id === id)

  const columns: Column<Movimiento>[] = [
    { key: 'id', label: '#', render: (m) => m.id, sortValue: (m) => m.id, hideOnMobile: true },
    { key: 'fecha', label: 'Fecha', render: (m) => <Box sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(m.creado_en)}</Box>, sortValue: (m) => m.creado_en },
    { key: 'tipo', label: 'Tipo', render: (m) => { const t = tipoMovimiento(m.tipo); return <Chip size="small" variant="outlined" color={t.color} label={t.label} /> }, sortValue: (m) => m.tipo },
    {
      key: 'producto', label: 'Producto', sortValue: (m) => prod(m.producto_id)?.nombre ?? '',
      render: (m) => {
        const p = prod(m.producto_id)
        return (
          <Box>
            <RouterLink to={`/kardex/${m.producto_id}`} style={{ color: 'inherit' }}>{p?.nombre ?? `Producto #${m.producto_id}`}</RouterLink>
            {p && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{p.codigo}</Typography>}
          </Box>
        )
      },
    },
    { key: 'almacen', label: 'Almacén', render: (m) => <Box sx={{ whiteSpace: 'nowrap' }}>{alm(m.almacen_id)?.codigo ?? `#${m.almacen_id}`}</Box>, sortValue: (m) => alm(m.almacen_id)?.codigo ?? '' },
    {
      key: 'cantidad', label: 'Cantidad', align: 'right', sortValue: (m) => m.cantidad,
      render: (m) => <Box component="span" sx={{ color: m.cantidad > 0 ? 'success.main' : 'error.main', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}</Box>,
    },
    { key: 'saldo', label: 'Saldo', align: 'right', render: (m) => m.saldo, sortValue: (m) => m.saldo },
    { key: 'costo', label: 'Costo unit.', align: 'right', render: (m) => (m.costo_unitario == null ? '—' : fmtMoney(m.costo_unitario)), hideOnMobile: true },
    {
      key: 'ref', label: 'Referencia / motivo', hideOnMobile: true,
      render: (m) => (
        <Box>
          {m.referencia && <Typography variant="body2">{m.referencia}</Typography>}
          {m.motivo && <Typography variant="caption" color="text.secondary">{m.motivo}</Typography>}
          {!m.referencia && !m.motivo && '—'}
        </Box>
      ),
    },
    { key: 'usuario', label: 'Usuario', render: (m) => m.usuario ?? '—', hideOnMobile: true },
  ]

  return (
    <>
      <PageHeader
        title="Movimientos"
        subtitle="Entradas, salidas, ajustes, conteos, transferencias y ventas (en vivo)"
        actions={
          <>
            <Button startIcon={<RefreshIcon />} onClick={movs.reload}>Recargar</Button>
            {(puede('almacen.movimientos:registrar') || puede('almacen.ajustes:registrar')) && <Button variant="contained" startIcon={<AddIcon />} onClick={() => setDialog(true)}>Registrar movimiento</Button>}
          </>
        }
      />
      <ErrorAlert error={movs.error} onRetry={movs.reload} />
      <DataTable
        columns={columns}
        rows={movs.data ?? []}
        getRowId={(m) => m.id}
        loading={movs.loading}
        searchText={(m) => `${prod(m.producto_id)?.nombre ?? ''} ${prod(m.producto_id)?.codigo ?? ''} ${m.referencia ?? ''} ${m.motivo ?? ''} ${m.usuario ?? ''}`}
        searchPlaceholder="Buscar en producto, referencia, motivo…"
        emptyText="No hay movimientos con estos filtros"
        initialRowsPerPage={25}
        toolbar={
          <>
            <TextField select size="small" label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} sx={{ minWidth: 170 }}>
              <MenuItem value="">Todos</MenuItem>
              {Object.entries(TIPOS_MOVIMIENTO).map(([k, v]) => <MenuItem key={k} value={k}>{v.label}</MenuItem>)}
            </TextField>
            <Box sx={{ minWidth: 190 }}>
              <AlmacenSelect almacenes={almacenes.data} value={almacenId} onChange={setAlmacenId} allowEmpty soloActivos={false} size="small" />
            </Box>
            <TextField size="small" label="Referencia exacta" value={referencia} onChange={(e) => setReferencia(e.target.value)} sx={{ minWidth: 170 }} />
            <TextField select size="small" label="Últimos" value={limite} onChange={(e) => setLimite(Number(e.target.value))} sx={{ width: 110 }}>
              {[50, 200, 500, 1000].map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
            </TextField>
          </>
        }
      />
      {dialog && (
        <MovimientoDialog
          onClose={() => setDialog(false)}
          onSaved={(mensaje) => {
            setDialog(false)
            setToast(mensaje)
            movs.reload()
          }}
        />
      )}
      <Snackbar open={!!toast} autoHideDuration={4000} onClose={() => setToast(null)} message={toast} />
    </>
  )
}
