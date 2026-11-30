import {
  Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Table, TableBody, TableCell, TableHead,
  TableRow, TextField, Typography,
} from '@mui/material'
import { useEffect, useState } from 'react'
import { useCatalogs } from '../cache/catalogContext'
import type { CatalogMeta, CatalogName } from '../cache/db'
import { getCatalogTtlMinutes, setCatalogTtlMinutes } from '../config'

const LABELS: Record<CatalogName, string> = { almacenes: 'Almacenes', categorias: 'Categorías', productos: 'Productos' }
const time = new Intl.DateTimeFormat('es-PE', { timeStyle: 'medium' })

type Info = Array<{ name: CatalogName; meta: CatalogMeta | null; expiresAt: number | null }>

/** Estado de los catálogos en IndexedDB, TTL y botón para actualizarlos. */
export function CatalogStatusDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { cache, versions, refreshAll } = useCatalogs()
  const [info, setInfo] = useState<Info>([])
  const [ttl, setTtl] = useState(() => String(getCatalogTtlMinutes()))
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    let alive = true
    // Pequeña espera para que las lecturas disparadas por `versions` terminen.
    const t = setTimeout(() => void cache.info().then((i) => alive && setInfo(i)), 300)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [open, cache, versions, busy])

  const ttlNum = Number(ttl)
  const ttlError = !Number.isFinite(ttlNum) || ttlNum <= 0 ? 'Minutos mayores que 0' : undefined

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Catálogos guardados en el navegador</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Almacenes, categorías y productos se guardan en IndexedDB y no se vuelven a pedir hasta que vencen,
          se crean o editan registros, o pulsas “Actualizar catálogos”. El stock y los movimientos siempre se piden en vivo.
        </Typography>
        <Table size="small" sx={{ mb: 2 }}>
          <TableHead>
            <TableRow>
              <TableCell>Catálogo</TableCell>
              <TableCell align="right">Registros</TableCell>
              <TableCell>Descargado</TableCell>
              <TableCell>Vence</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {info.map(({ name, meta, expiresAt }) => (
              <TableRow key={name}>
                <TableCell>{LABELS[name]}</TableCell>
                <TableCell align="right">{meta?.count ?? '—'}</TableCell>
                <TableCell>{meta ? time.format(meta.updatedAt) : 'Sin descargar'}</TableCell>
                <TableCell>{expiresAt ? time.format(expiresAt) : '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'flex-start' } }}>
          <TextField
            label="Vigencia (TTL) en minutos"
            size="small"
            type="number"
            value={ttl}
            onChange={(e) => setTtl(e.target.value)}
            error={!!ttlError}
            helperText={ttlError ?? 'Se guarda en este navegador'}
            slotProps={{ htmlInput: { min: 1 } }}
          />
          <Button
            variant="outlined"
            disabled={!!ttlError || ttlNum === getCatalogTtlMinutes()}
            onClick={() => {
              setCatalogTtlMinutes(ttlNum)
              setBusy((b) => !b)
            }}
          >
            Guardar TTL
          </Button>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cerrar</Button>
        <Button
          variant="contained"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            await refreshAll()
            setBusy(false)
          }}
        >
          Actualizar catálogos
        </Button>
      </DialogActions>
    </Dialog>
  )
}
