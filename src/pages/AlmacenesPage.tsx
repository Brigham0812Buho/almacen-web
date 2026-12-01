import AddIcon from '@mui/icons-material/Add'
import EditIcon from '@mui/icons-material/Edit'
import {
  Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, Stack, Switch,
  TextField, Tooltip,
} from '@mui/material'
import { useState, type ChangeEvent } from 'react'
import { api } from '../api/almacen'
import type { Almacen } from '../api/types'
import { useAuth } from '../auth/authContext'
import { useCatalog, useCatalogs } from '../cache/catalogContext'
import { DataTable, type Column } from '../components/DataTable'
import { ErrorAlert } from '../components/ErrorAlert'
import { PageHeader } from '../components/PageHeader'
import { hasErrors, maxLen, pattern, required, toTextOrNull, type Errors } from '../utils/validation'

interface Form { codigo: string; nombre: string; direccion: string; activo: boolean }

function validate(f: Form, creating: boolean): Errors<Form> {
  return {
    codigo: creating ? required(f.codigo, 20) ?? pattern(f.codigo, /^[A-Za-z0-9_-]+$/, 'Solo letras, números, guion y guion bajo') : undefined,
    nombre: required(f.nombre, 100),
    direccion: maxLen(f.direccion, 300),
  }
}

function AlmacenDialog({ almacen, onClose, onSaved }: { almacen: Almacen | 'new'; onClose: () => void; onSaved: () => void }) {
  const creating = almacen === 'new'
  const [form, setForm] = useState<Form>(
    creating ? { codigo: '', nombre: '', direccion: '', activo: true }
      : { codigo: almacen.codigo, nombre: almacen.nombre, direccion: almacen.direccion ?? '', activo: almacen.activo },
  )
  const [touched, setTouched] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const errors = touched ? validate(form, creating) : {}
  const set = (k: keyof Form) => (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })

  async function save() {
    setTouched(true)
    if (hasErrors(validate(form, creating))) return
    setBusy(true)
    setError(null)
    try {
      if (creating) {
        await api.crearAlmacen({ codigo: form.codigo.trim().toUpperCase(), nombre: form.nombre.trim(), direccion: toTextOrNull(form.direccion) })
      } else {
        await api.actualizarAlmacen(almacen.id, { nombre: form.nombre.trim(), direccion: toTextOrNull(form.direccion), activo: form.activo })
      }
      onSaved()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{creating ? 'Nuevo almacén' : `Editar ${almacen.codigo}`}</DialogTitle>
      <DialogContent>
        <ErrorAlert error={error} />
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField label="Código" value={form.codigo} onChange={set('codigo')} disabled={!creating} required error={!!errors.codigo} helperText={errors.codigo ?? (creating ? 'Ej.: TIENDA1. No se puede cambiar después.' : undefined)} />
          <TextField label="Nombre" value={form.nombre} onChange={set('nombre')} required error={!!errors.nombre} helperText={errors.nombre} />
          <TextField label="Dirección" value={form.direccion} onChange={set('direccion')} error={!!errors.direccion} helperText={errors.direccion} multiline minRows={2} />
          {!creating && (
            <FormControlLabel control={<Switch checked={form.activo} onChange={(e) => setForm({ ...form, activo: e.target.checked })} />} label="Activo" />
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" onClick={save} loading={busy}>Guardar</Button>
      </DialogActions>
    </Dialog>
  )
}

export default function AlmacenesPage() {
  const { puede } = useAuth()
  const editar = puede('almacen.almacenes:editar')
  const almacenes = useCatalog('almacenes')
  const { invalidate } = useCatalogs()
  const [editing, setEditing] = useState<Almacen | 'new' | null>(null)

  const columns: Column<Almacen>[] = [
    { key: 'codigo', label: 'Código', render: (a) => <strong>{a.codigo}</strong>, sortValue: (a) => a.codigo },
    { key: 'nombre', label: 'Nombre', render: (a) => a.nombre, sortValue: (a) => a.nombre },
    { key: 'direccion', label: 'Dirección', render: (a) => a.direccion ?? '—', hideOnMobile: true },
    { key: 'activo', label: 'Estado', render: (a) => <Chip size="small" color={a.activo ? 'success' : 'default'} label={a.activo ? 'Activo' : 'Inactivo'} /> },
    ...(editar ? [{
      key: 'acciones', label: '', align: 'right' as const,
      render: (a: Almacen) => <Tooltip title="Editar"><IconButton size="small" onClick={() => setEditing(a)}><EditIcon fontSize="small" /></IconButton></Tooltip>,
    }] : []),
  ]

  return (
    <>
      <PageHeader
        title="Almacenes"
        subtitle="Depósitos y tiendas donde se guarda el stock"
        actions={editar && <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing('new')}>Nuevo almacén</Button>}
      />
      <ErrorAlert error={almacenes.error} onRetry={() => invalidate('almacenes')} />
      <DataTable
        columns={columns}
        rows={almacenes.data}
        getRowId={(a) => a.id}
        loading={almacenes.loading}
        searchText={(a) => `${a.codigo} ${a.nombre} ${a.direccion ?? ''}`}
        searchPlaceholder="Buscar por código, nombre o dirección"
      />
      {editing && (
        <AlmacenDialog
          almacen={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            void invalidate('almacenes')
          }}
        />
      )}
    </>
  )
}
