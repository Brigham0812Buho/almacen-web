import SearchIcon from '@mui/icons-material/Search'
import {
  Box, InputAdornment, LinearProgress, Paper, Table, TableBody, TableCell, TableContainer, TableHead,
  TablePagination, TableRow, TableSortLabel, TextField, Toolbar, Typography,
} from '@mui/material'
import { useMemo, useState, type ReactNode } from 'react'
import { normalize } from '../utils/format'

export interface Column<T> {
  key: string
  label: string
  render: (row: T) => ReactNode
  align?: 'left' | 'right' | 'center'
  /** Valor para ordenar; sin él la columna no es ordenable. */
  sortValue?: (row: T) => string | number
  /** Oculta la columna en pantallas pequeñas. */
  hideOnMobile?: boolean
  width?: number | string
}

interface Props<T> {
  columns: Column<T>[]
  rows: T[]
  getRowId: (row: T) => string | number
  /** Texto en el que busca el cuadro de búsqueda. Sin él no hay búsqueda. */
  searchText?: (row: T) => string
  searchPlaceholder?: string
  toolbar?: ReactNode
  loading?: boolean
  emptyText?: string
  onRowClick?: (row: T) => void
  initialRowsPerPage?: number
  dense?: boolean
}

export function DataTable<T>({
  columns, rows, getRowId, searchText, searchPlaceholder = 'Buscar…', toolbar, loading, emptyText = 'Sin registros',
  onRowClick, initialRowsPerPage = 10, dense = true,
}: Props<T>) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(initialRowsPerPage)
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null)

  const filtered = useMemo(() => {
    const q = normalize(query.trim())
    let out = q && searchText ? rows.filter((r) => normalize(searchText(r)).includes(q)) : rows
    const col = sort && columns.find((c) => c.key === sort.key)
    if (sort && col?.sortValue) {
      const get = col.sortValue
      const factor = sort.dir === 'asc' ? 1 : -1
      out = [...out].sort((a, b) => {
        const va = get(a)
        const vb = get(b)
        return (typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'es')) * factor
      })
    }
    return out
  }, [rows, query, searchText, sort, columns])

  const maxPage = Math.max(0, Math.ceil(filtered.length / rowsPerPage) - 1)
  const currentPage = Math.min(page, maxPage)
  const visible = filtered.slice(currentPage * rowsPerPage, currentPage * rowsPerPage + rowsPerPage)
  const cellSx = (c: Column<T>) => (c.hideOnMobile ? { display: { xs: 'none', md: 'table-cell' } } : undefined)

  return (
    <Paper variant="outlined">
      {(searchText || toolbar) && (
        <Toolbar sx={{ gap: 1.5, flexWrap: 'wrap', py: 1.5, px: { xs: 1.5, sm: 2 } }}>
          {searchText && (
            <TextField
              size="small"
              placeholder={searchPlaceholder}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(0)
              }}
              sx={{ minWidth: { xs: '100%', sm: 260 }, flex: { xs: '1 1 100%', sm: '0 1 auto' } }}
              slotProps={{
                input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> },
                htmlInput: { 'aria-label': 'Buscar' },
              }}
            />
          )}
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center', flex: 1 }}>{toolbar}</Box>
        </Toolbar>
      )}
      <Box sx={{ height: 4 }}>{loading && <LinearProgress />}</Box>
      <TableContainer>
        <Table size={dense ? 'small' : 'medium'}>
          <TableHead>
            <TableRow>
              {columns.map((c) => (
                <TableCell key={c.key} align={c.align} sx={cellSx(c)} style={{ width: c.width }}>
                  {c.sortValue ? (
                    <TableSortLabel
                      active={sort?.key === c.key}
                      direction={sort?.key === c.key ? sort.dir : 'asc'}
                      onClick={() =>
                        setSort((s) => (s?.key === c.key ? { key: c.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: 'asc' }))
                      }
                    >
                      {c.label}
                    </TableSortLabel>
                  ) : (
                    c.label
                  )}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {visible.map((row) => (
              <TableRow
                key={getRowId(row)}
                hover
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                sx={onRowClick ? { cursor: 'pointer' } : undefined}
              >
                {columns.map((c) => (
                  <TableCell key={c.key} align={c.align} sx={cellSx(c)}>{c.render(row)}</TableCell>
                ))}
              </TableRow>
            ))}
            {!loading && visible.length === 0 && (
              <TableRow>
                <TableCell colSpan={columns.length}>
                  <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
                    {query ? `Nada coincide con “${query}”` : emptyText}
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination
        component="div"
        count={filtered.length}
        page={currentPage}
        onPageChange={(_, p) => setPage(p)}
        rowsPerPage={rowsPerPage}
        onRowsPerPageChange={(e) => {
          setRowsPerPage(Number(e.target.value))
          setPage(0)
        }}
        rowsPerPageOptions={[5, 10, 25, 50, 100]}
        labelRowsPerPage="Filas:"
        labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
      />
    </Paper>
  )
}
