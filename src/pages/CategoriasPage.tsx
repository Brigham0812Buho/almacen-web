import AddIcon from '@mui/icons-material/Add'
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from '@mui/material'
import { useMemo, useState } from 'react'
import { api } from '../api/almacen'
import type { Categoria } from '../api/types'
import { useAuth } from '../auth/authContext'
import { useCatalog, useCatalogs } from '../cache/catalogContext'
import { DataTable, type Column } from '../components/DataTable'
import { ErrorAlert } from '../components/ErrorAlert'
import { PageHeader } from '../components/PageHeader'
import { required } from '../utils/validation'

function NuevaCategoria({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [nombre, setNombre] = useState('')
  const [touched, setTouched] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const err = touched ? required(nombre, 100) : undefined

  async function save() {
    setTouched(true)
    if (required(nombre, 100)) return
    setBusy(true)
    setError(null)
    try {
      await api.crearCategoria(nombre.trim())
      onSaved()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Nueva categoría</DialogTitle>
      <DialogContent>
        <ErrorAlert error={error} />
        <TextField
          label="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} required fullWidth autoFocus
          error={!!err} helperText={err} sx={{ mt: 1 }}
          onKeyDown={(e) => e.key === 'Enter' && void save()}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" onClick={save} loading={busy}>Guardar</Button>
      </DialogActions>
    </Dialog>
  )
}

export default function CategoriasPage() {
  const { puede } = useAuth()
  const editar = puede('almacen.categorias:editar')
  const categorias = useCatalog('categorias')
  const productos = useCatalog('productos')
  const { invalidate } = useCatalogs()
  const [creating, setCreating] = useState(false)

  const conteo = useMemo(() => {
    const m = new Map<number, number>()
    for (const p of productos.data) if (p.categoria_id != null) m.set(p.categoria_id, (m.get(p.categoria_id) ?? 0) + 1)
    return m
  }, [productos.data])

  const columns: Column<Categoria>[] = [
    { key: 'id', label: 'ID', render: (c) => c.id, sortValue: (c) => c.id, width: 80 },
    { key: 'nombre', label: 'Nombre', render: (c) => c.nombre, sortValue: (c) => c.nombre },
    { key: 'productos', label: 'Productos', align: 'right', render: (c) => conteo.get(c.id) ?? 0, sortValue: (c) => conteo.get(c.id) ?? 0 },
  ]

  return (
    <>
      <PageHeader
        title="Categorías"
        subtitle="Agrupan los productos del catálogo"
        actions={editar && <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreating(true)}>Nueva categoría</Button>}
      />
      <ErrorAlert error={categorias.error} onRetry={() => invalidate('categorias')} />
      <DataTable
        columns={columns}
        rows={categorias.data}
        getRowId={(c) => c.id}
        loading={categorias.loading}
        searchText={(c) => c.nombre}
        searchPlaceholder="Buscar categoría"
      />
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
        El backend permite crear categorías; no tiene ruta para editarlas ni eliminarlas.
      </Typography>
      {creating && (
        <NuevaCategoria
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false)
            void invalidate('categorias')
          }}
        />
      )}
    </>
  )
}
