import { Autocomplete, MenuItem, TextField } from '@mui/material'
import type { Almacen, ProductoCatalogo } from '../api/types'

/** Selector de producto (lee el catálogo de IndexedDB). */
export function ProductoSelect({
  productos, value, onChange, error, label = 'Producto', soloActivos = true, disabled,
}: {
  productos: ProductoCatalogo[]
  value: number | null
  onChange: (id: number | null) => void
  error?: string
  label?: string
  soloActivos?: boolean
  disabled?: boolean
}) {
  const options = soloActivos ? productos.filter((p) => p.activo || p.id === value) : productos
  const selected = productos.find((p) => p.id === value) ?? null
  return (
    <Autocomplete
      options={options}
      value={selected}
      disabled={disabled}
      onChange={(_, p) => onChange(p?.id ?? null)}
      getOptionLabel={(p) => `${p.codigo} — ${p.nombre}`}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      noOptionsText="Sin productos"
      renderInput={(params) => <TextField {...params} label={label} required error={!!error} helperText={error} />}
    />
  )
}

/** Selector de almacén (lee el catálogo de IndexedDB). */
export function AlmacenSelect({
  almacenes, value, onChange, error, label = 'Almacén', allowEmpty, emptyLabel = 'Todos', soloActivos = true, required = true, size,
}: {
  size?: 'small' | 'medium'
  almacenes: Almacen[]
  value: number | null
  onChange: (id: number | null) => void
  error?: string
  label?: string
  allowEmpty?: boolean
  emptyLabel?: string
  soloActivos?: boolean
  required?: boolean
}) {
  const options = soloActivos ? almacenes.filter((a) => a.activo || a.id === value) : almacenes
  return (
    <TextField
      select
      label={label}
      size={size}
      value={value ?? ''}
      required={required && !allowEmpty}
      error={!!error}
      helperText={error}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      fullWidth
    >
      {allowEmpty && <MenuItem value="">{emptyLabel}</MenuItem>}
      {options.map((a) => (
        <MenuItem key={a.id} value={a.id}>{a.codigo} — {a.nombre}</MenuItem>
      ))}
    </TextField>
  )
}
