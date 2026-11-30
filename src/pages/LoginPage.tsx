import StorageIcon from '@mui/icons-material/Storage'
import Visibility from '@mui/icons-material/Visibility'
import VisibilityOff from '@mui/icons-material/VisibilityOff'
import CloudIcon from '@mui/icons-material/Cloud'
import ScienceIcon from '@mui/icons-material/Science'
import {
  Alert, Box, Button, Card, CardContent, IconButton, InputAdornment, Stack, TextField, ToggleButton,
  ToggleButtonGroup, Typography,
} from '@mui/material'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAuth } from '../auth/authContext'
import { ErrorAlert } from '../components/ErrorAlert'
import { config, switchApiMode, type ApiMode } from '../config'

export default function LoginPage() {
  const { session, login, notice } = useAuth()
  const location = useLocation()
  const [usuario, setUsuario] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [touched, setTouched] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)

  if (session) {
    const from = (location.state as { from?: string } | null)?.from ?? '/'
    return <Navigate to={from} replace />
  }

  const errUsuario = touched && !usuario.trim() ? 'Ingresa tu usuario' : undefined
  const errPassword = touched && !password ? 'Ingresa tu contraseña' : undefined

  async function submit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (!usuario.trim() || !password) return
    setBusy(true)
    setError(null)
    try {
      await login(usuario.trim(), password)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2, bgcolor: 'background.default' }}>
      <Card sx={{ width: '100%', maxWidth: 400 }}>
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          <Stack spacing={1} sx={{ alignItems: 'center', mb: 3 }}>
            <StorageIcon color="primary" sx={{ fontSize: 44 }} />
            <Typography variant="h5" component="h1">Almacén</Typography>
            <Typography variant="body2" color="text.secondary">Inicia sesión con tu usuario del mini-ERP</Typography>
          </Stack>
          {notice && <Alert severity="warning" sx={{ mb: 2 }}>{notice}</Alert>}
          <ErrorAlert error={error} />
          <Stack component="form" spacing={2} onSubmit={submit} noValidate>
            <TextField
              label="Usuario"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              autoComplete="username"
              autoFocus
              required
              error={!!errUsuario}
              helperText={errUsuario}
            />
            <TextField
              label="Contraseña"
              type={show ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              error={!!errPassword}
              helperText={errPassword}
              slotProps={{
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton onClick={() => setShow((s) => !s)} edge="end" aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                        {show ? <VisibilityOff /> : <Visibility />}
                      </IconButton>
                    </InputAdornment>
                  ),
                },
              }}
            />
            <Button type="submit" variant="contained" size="large" loading={busy}>Ingresar</Button>
          </Stack>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 3, mb: 1, textAlign: 'center' }}>
            Origen de los datos
          </Typography>
          <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            value={config.apiMode}
            onChange={(_, mode: ApiMode | null) => mode && mode !== config.apiMode && switchApiMode(mode)}
          >
            <ToggleButton value="api"><CloudIcon fontSize="small" sx={{ mr: 1 }} />API real</ToggleButton>
            <ToggleButton value="mock"><ScienceIcon fontSize="small" sx={{ mr: 1 }} />Demo sin backend</ToggleButton>
          </ToggleButtonGroup>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, textAlign: 'center' }}>
            {config.apiMode === 'mock'
              ? 'Datos simulados en el navegador · admin/admin123 o vendedor/vendedor123'
              : `Servidor: ${config.apiUrl}`}
          </Typography>
        </CardContent>
      </Card>
    </Box>
  )
}
