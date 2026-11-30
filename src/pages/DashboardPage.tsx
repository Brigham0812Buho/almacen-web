import Inventory2Icon from '@mui/icons-material/Inventory2'
import PaidIcon from '@mui/icons-material/Paid'
import RefreshIcon from '@mui/icons-material/Refresh'
import ViewInArIcon from '@mui/icons-material/ViewInAr'
import WarehouseIcon from '@mui/icons-material/Warehouse'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import {
  Box, Button, Card, CardContent, CardHeader, Chip, Grid, LinearProgress, List, ListItem, ListItemText,
  Skeleton, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography,
} from '@mui/material'
import { BarChart } from '@mui/x-charts/BarChart'
import { PieChart } from '@mui/x-charts/PieChart'
import { useMemo, useState, type ReactNode } from 'react'
import { Link as RouterLink } from 'react-router'
import { api } from '../api/almacen'
import { config } from '../config'
import { useCatalog } from '../cache/catalogContext'
import { useChartPalette } from '../components/chartPalette'
import { ErrorAlert } from '../components/ErrorAlert'
import { PageHeader } from '../components/PageHeader'
import { useLive } from '../hooks/useLive'
import { fmtDateTime, fmtInt, fmtMoney, parseUtc, tipoMovimiento } from '../utils/format'

function Kpi({ label, value, icon, hint, tone = 'primary.main' }: {
  label: string; value: ReactNode; icon: ReactNode; hint?: ReactNode; tone?: string
}) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
        <Box sx={{ color: tone, bgcolor: 'action.hover', borderRadius: 2, p: 1, display: 'flex' }}>{icon}</Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" color="text.secondary">{label}</Typography>
          <Typography variant="h5" component="p" sx={{ fontWeight: 700, fontSize: { xs: '1.5rem', lg: '1.3rem', xl: '1.5rem' }, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{value}</Typography>
          {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
        </Box>
      </CardContent>
    </Card>
  )
}

const DIAS = 14

export default function DashboardPage() {
  const resumen = useLive(api.resumen, 'resumen')
  const valorizado = useLive(api.valorizado, 'valorizado')
  const bajo = useLive(api.bajoMinimo, 'bajo-minimo')
  const movs = useLive(() => api.movimientos({ limite: 300 }), 'movimientos-300')
  const productos = useCatalog('productos')
  const categorias = useCatalog('categorias')
  const almacenes = useCatalog('almacenes')
  const palette = useChartPalette()
  const [hoy] = useState(() => new Date())

  const reloadAll = () => [resumen, valorizado, bajo, movs].forEach((s) => s.reload())
  const error = resumen.error || valorizado.error || bajo.error || movs.error

  const top = useMemo(
    () => [...(valorizado.data?.items ?? [])].filter((i) => i.valor > 0).sort((a, b) => b.valor - a.valor).slice(0, 8),
    [valorizado.data],
  )

  // Valor del inventario por categoría (5 primeras + "Otros").
  const porCategoria = useMemo(() => {
    const catDe = new Map(productos.data.map((p) => [p.id, p.categoria_id]))
    const nombre = new Map(categorias.data.map((c) => [c.id, c.nombre]))
    const sum = new Map<string, number>()
    for (const i of valorizado.data?.items ?? []) {
      if (i.valor <= 0) continue
      const cid = catDe.get(i.producto_id)
      const key = (cid != null && nombre.get(cid)) || 'Sin categoría'
      sum.set(key, (sum.get(key) ?? 0) + i.valor)
    }
    const sorted = [...sum.entries()].sort((a, b) => b[1] - a[1])
    const head = sorted.slice(0, 5).map(([label, value], i) => ({ id: label, label, value, color: palette.series[i] }))
    const rest = sorted.slice(5).reduce((acc, [, v]) => acc + v, 0)
    return rest > 0 ? [...head, { id: 'otros', label: 'Otros', value: rest, color: palette.other }] : head
  }, [productos.data, categorias.data, valorizado.data, palette])

  // Entradas vs. salidas (unidades) de los últimos 14 días.
  const porDia = useMemo(() => {
    const dias: { dia: string; entradas: number; salidas: number }[] = []
    const fmt = new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: 'short' })
    const index = new Map<string, number>()
    for (let i = DIAS - 1; i >= 0; i--) {
      const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - i)
      index.set(d.toDateString(), dias.length)
      dias.push({ dia: fmt.format(d), entradas: 0, salidas: 0 })
    }
    for (const m of movs.data ?? []) {
      const pos = index.get(parseUtc(m.creado_en).toDateString())
      if (pos === undefined || m.tipo.startsWith('TRANSFERENCIA')) continue
      if (m.cantidad > 0) dias[pos].entradas += m.cantidad
      else dias[pos].salidas += -m.cantidad
    }
    return dias
  }, [movs.data, hoy])

  const nombreProducto = (id: number) => productos.data.find((p) => p.id === id)?.nombre ?? `#${id}`
  const codigoAlmacen = (id: number) => almacenes.data.find((a) => a.id === id)?.codigo ?? `#${id}`
  const r = resumen.data
  const loadingCharts = valorizado.loading && !valorizado.data

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={config.apiMode === 'mock' ? 'Stock, valor y movimientos simulados (demo sin backend)' : 'Stock, valor y movimientos en vivo desde almacen-api'}
        actions={<Button startIcon={<RefreshIcon />} onClick={reloadAll}>Recargar</Button>}
      />
      <ErrorAlert error={error} onRetry={reloadAll} />

      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[
          { label: 'Valor del inventario', value: r ? fmtMoney(r.valor_inventario) : null, icon: <PaidIcon />, hint: 'a costo promedio' },
          { label: 'Productos', value: r ? fmtInt(r.productos) : null, icon: <Inventory2Icon /> },
          { label: 'Unidades en stock', value: r ? fmtInt(r.unidades_en_stock) : null, icon: <ViewInArIcon /> },
          { label: 'Almacenes', value: r ? fmtInt(r.almacenes) : null, icon: <WarehouseIcon /> },
          {
            label: 'Bajo el mínimo', value: r ? fmtInt(r.bajo_minimo) : null, icon: <WarningAmberIcon />,
            tone: r && r.bajo_minimo > 0 ? 'warning.main' : 'success.main', hint: r ? (r.bajo_minimo > 0 ? 'requieren reposición' : 'todo en orden') : undefined,
          },
        ].map((k) => (
          <Grid key={k.label} size={{ xs: 12, sm: 6, lg: 2.4 }}>
            <Kpi label={k.label} icon={k.icon} tone={k.tone} hint={k.hint} value={k.value ?? <Skeleton width={80} />} />
          </Grid>
        ))}
      </Grid>

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader title="Productos con mayor valor en stock" subheader="Top 8, en soles a costo promedio" slotProps={{ title: { variant: 'subtitle1' } }} />
            <CardContent sx={{ pt: 0 }}>
              {loadingCharts ? <Skeleton variant="rounded" height={300} /> : top.length === 0 ? (
                <Typography color="text.secondary" sx={{ py: 6, textAlign: 'center' }}>Aún no hay stock valorizado.</Typography>
              ) : (
                <BarChart
                  height={300}
                  layout="horizontal"
                  dataset={top.map((i) => ({ nombre: i.nombre, valor: i.valor }))}
                  yAxis={[{ scaleType: 'band', dataKey: 'nombre', width: 150, valueFormatter: (v: string) => (v.length > 22 ? `${v.slice(0, 21)}…` : v) }]}
                  xAxis={[{ tickNumber: 5, valueFormatter: (v: number) => `S/ ${fmtInt(v)}` }]}
                  series={[{ dataKey: 'valor', label: 'Valor', color: palette.series[0], valueFormatter: (v) => fmtMoney(v) }]}
                  borderRadius={4}
                  hideLegend
                  margin={{ right: 28 }}
                  grid={{ vertical: true }}
                />
              )}
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader title="Valor por categoría" subheader="Participación en el valor del inventario" slotProps={{ title: { variant: 'subtitle1' } }} />
            <CardContent sx={{ pt: 0 }}>
              {loadingCharts ? <Skeleton variant="rounded" height={300} /> : porCategoria.length === 0 ? (
                <Typography color="text.secondary" sx={{ py: 6, textAlign: 'center' }}>Sin datos.</Typography>
              ) : (
                <PieChart
                  height={300}
                  series={[{
                    data: porCategoria,
                    innerRadius: 60,
                    paddingAngle: 1.5,
                    cornerRadius: 4,
                    valueFormatter: (v) => fmtMoney(v.value),
                    highlightScope: { fade: 'global', highlight: 'item' },
                  }]}
                  slotProps={{ legend: { direction: 'vertical', position: { vertical: 'middle', horizontal: 'end' } } }}
                />
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Card sx={{ mb: 2 }}>
            <CardHeader title={`Unidades que entran y salen — últimos ${DIAS} días`} subheader="Entradas, ventas, salidas y ajustes (sin transferencias)" slotProps={{ title: { variant: 'subtitle1' } }} />
            <CardContent sx={{ pt: 0 }}>
              {movs.loading && !movs.data ? <Skeleton variant="rounded" height={260} /> : (
                <BarChart
                  height={260}
                  dataset={porDia}
                  xAxis={[{ scaleType: 'band', dataKey: 'dia' }]}
                  series={[
                    { dataKey: 'entradas', label: 'Entradas', color: palette.series[0] },
                    { dataKey: 'salidas', label: 'Salidas', color: palette.series[1] },
                  ]}
                  borderRadius={4}
                  grid={{ horizontal: true }}
                />
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader
              title="Movimientos recientes"
              slotProps={{ title: { variant: 'subtitle1' } }}
              action={<Button component={RouterLink} to="/movimientos" size="small">Ver todos</Button>}
            />
            {movs.loading && <LinearProgress />}
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Fecha</TableCell>
                    <TableCell>Tipo</TableCell>
                    <TableCell>Producto</TableCell>
                    <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Almacén</TableCell>
                    <TableCell align="right">Cant.</TableCell>
                    <TableCell align="right">Saldo</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(movs.data ?? []).slice(0, 8).map((m) => {
                    const t = tipoMovimiento(m.tipo)
                    return (
                      <TableRow key={m.id} hover>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(m.creado_en)}</TableCell>
                        <TableCell><Chip size="small" variant="outlined" color={t.color} label={t.label} /></TableCell>
                        <TableCell>{nombreProducto(m.producto_id)}</TableCell>
                        <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{codigoAlmacen(m.almacen_id)}</TableCell>
                        <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>{m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}</TableCell>
                        <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>{m.saldo}</TableCell>
                      </TableRow>
                    )
                  })}
                  {movs.data?.length === 0 && (
                    <TableRow><TableCell colSpan={6} sx={{ textAlign: 'center', color: 'text.secondary', py: 3 }}>Sin movimientos todavía</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </Box>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader
              title="Productos bajo el mínimo"
              subheader="Stock total ≤ stock mínimo"
              slotProps={{ title: { variant: 'subtitle1' } }}
              avatar={<WarningAmberIcon color="warning" />}
            />
            {bajo.loading && <LinearProgress />}
            <List dense>
              {(bajo.data ?? []).map((p) => (
                <ListItem
                  key={p.id}
                  divider
                  secondaryAction={
                    <Button size="small" component={RouterLink} to={`/kardex/${p.id}`}>Kárdex</Button>
                  }
                >
                  <ListItemText
                    primary={`${p.codigo} — ${p.nombre}`}
                    secondary={
                      <Stack component="span" direction="row" spacing={1} sx={{ alignItems: 'center', mt: 0.5 }}>
                        <Chip component="span" size="small" color={p.stock_total === 0 ? 'error' : 'warning'} label={p.stock_total === 0 ? 'Sin stock' : 'Bajo mínimo'} />
                        <span>Stock {p.stock_total} / mín. {p.stock_minimo}</span>
                      </Stack>
                    }
                  />
                </ListItem>
              ))}
              {bajo.data?.length === 0 && (
                <ListItem><ListItemText primary="Ningún producto bajo el mínimo" secondary="Todo el stock está por encima de su mínimo" /></ListItem>
              )}
            </List>
          </Card>
        </Grid>
      </Grid>
    </>
  )
}
