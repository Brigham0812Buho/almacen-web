import CategoryIcon from '@mui/icons-material/Category'
import DarkModeIcon from '@mui/icons-material/DarkMode'
import DashboardIcon from '@mui/icons-material/Dashboard'
import Inventory2Icon from '@mui/icons-material/Inventory2'
import LightModeIcon from '@mui/icons-material/LightMode'
import LogoutIcon from '@mui/icons-material/Logout'
import MenuIcon from '@mui/icons-material/Menu'
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import ScienceIcon from '@mui/icons-material/Science'
import CloudIcon from '@mui/icons-material/Cloud'
import StorageIcon from '@mui/icons-material/Storage'
import SwapHorizIcon from '@mui/icons-material/SwapHoriz'
import SyncIcon from '@mui/icons-material/Sync'
import WarehouseIcon from '@mui/icons-material/Warehouse'
import {
  AppBar, Avatar, Box, Chip, Divider, Drawer, IconButton, List, ListItemButton, ListItemIcon, ListItemText,
  Menu, MenuItem, Snackbar, Toolbar, Tooltip, Typography, useMediaQuery,
} from '@mui/material'
import { useColorScheme, useTheme } from '@mui/material/styles'
import { Suspense, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth/authContext'
import { useCatalogs } from '../cache/catalogContext'
import { config, switchApiMode } from '../config'
import { CatalogStatusDialog } from './CatalogStatusDialog'
import { PageLoader } from './PageLoader'

const DRAWER = 240

const NAV = [
  { to: '/', label: 'Dashboard', icon: <DashboardIcon />, permiso: 'almacen.resumen:ver' },
  { to: '/productos', label: 'Productos', icon: <Inventory2Icon />, permiso: 'almacen.productos:ver' },
  { to: '/movimientos', label: 'Movimientos', icon: <SwapHorizIcon />, permiso: 'almacen.movimientos:ver' },
  { to: '/kardex', label: 'Kárdex', icon: <ReceiptLongIcon />, permiso: 'almacen.kardex:ver' },
  { to: '/almacenes', label: 'Almacenes', icon: <WarehouseIcon />, permiso: 'almacen.almacenes:ver' },
  { to: '/compras', label: 'Compras', icon: <WarehouseIcon />, permiso: 'compras.ordenes:ver' },
  { to: '/categorias', label: 'Categorías', icon: <CategoryIcon />, permiso: 'almacen.categorias:ver' },
]

export function Layout() {
  const theme = useTheme()
  const desktop = useMediaQuery(theme.breakpoints.up('md'))
  const [mobileOpen, setMobileOpen] = useState(false)
  const [catalogOpen, setCatalogOpen] = useState(false)
  const [userMenu, setUserMenu] = useState<HTMLElement | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const { usuario, puede, logout } = useAuth()
  const edita = puede('almacen.productos:editar')
  const { refreshAll, cache } = useCatalogs()
  const { mode, systemMode, setMode } = useColorScheme()
  const location = useLocation()
  const dark = (mode === 'system' ? systemMode : mode) === 'dark'

  const drawer = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Toolbar sx={{ gap: 1.5 }}>
        <StorageIcon color="primary" />
        <Box>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.1 }}>Almacén</Typography>
          <Typography variant="caption" color="text.secondary">Mini-ERP</Typography>
        </Box>
      </Toolbar>
      <Divider />
      <List sx={{ px: 1, flex: 1 }}>
        {NAV.filter((item) => puede(item.permiso)).map((item) => {
          const selected = item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to)
          return (
            <ListItemButton
              key={item.to}
              component={NavLink}
              to={item.to}
              selected={selected}
              onClick={() => setMobileOpen(false)}
              sx={{ borderRadius: 2, mb: 0.5 }}
            >
              <ListItemIcon sx={{ minWidth: 40 }}>{item.icon}</ListItemIcon>
              <ListItemText primary={item.label} />
            </ListItemButton>
          )
        })}
      </List>
      <Divider />
      <Box sx={{ p: 2 }}>
        <Chip
          size="small"
          color={edita ? 'primary' : 'default'}
          label={`${usuario?.rol ?? ''} · ${edita ? 'edita' : 'solo consulta'}`}
        />
      </Box>
    </Box>
  )

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar
        position="fixed"
        color="inherit"
        elevation={0}
        sx={{ borderBottom: 1, borderColor: 'divider', width: { md: `calc(100% - ${DRAWER}px)` }, ml: { md: `${DRAWER}px` } }}
      >
        <Toolbar sx={{ gap: 1 }}>
          {!desktop && (
            <IconButton edge="start" onClick={() => setMobileOpen(true)} aria-label="Abrir menú">
              <MenuIcon />
            </IconButton>
          )}
          <Typography variant="h6" sx={{ flex: 1 }} noWrap>
            {NAV.find((n) => (n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to)))?.label ?? 'Almacén'}
          </Typography>
          {config.apiMode === 'mock' && (
            <Tooltip title="Datos simulados en el navegador: no se llama a almacen-api">
              <Chip icon={<ScienceIcon />} color="secondary" size="small" label={desktop ? 'Demo sin backend' : 'Demo'} />
            </Tooltip>
          )}
          <Tooltip title="Actualizar catálogos (almacenes, categorías, productos)">
            <IconButton
              onClick={async () => {
                await refreshAll()
                setToast('Catálogos actualizados desde el servidor')
              }}
              aria-label="Actualizar catálogos"
            >
              <SyncIcon />
            </IconButton>
          </Tooltip>
          <Tooltip title={dark ? 'Tema claro' : 'Tema oscuro'}>
            <IconButton onClick={() => setMode(dark ? 'light' : 'dark')} aria-label="Cambiar tema">
              {dark ? <LightModeIcon /> : <DarkModeIcon />}
            </IconButton>
          </Tooltip>
          <Tooltip title={usuario?.nombre ?? ''}>
            <IconButton onClick={(e) => setUserMenu(e.currentTarget)} aria-label="Cuenta">
              <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main', fontSize: 14 }}>
                {usuario?.usuario.slice(0, 2).toUpperCase()}
              </Avatar>
            </IconButton>
          </Tooltip>
          <Menu anchorEl={userMenu} open={!!userMenu} onClose={() => setUserMenu(null)}>
            <Box sx={{ px: 2, py: 1 }}>
              <Typography variant="subtitle2">{usuario?.nombre}</Typography>
              <Typography variant="caption" color="text.secondary">{usuario?.usuario} · {usuario?.rol}</Typography>
            </Box>
            <Divider />
            <MenuItem onClick={() => { setUserMenu(null); setCatalogOpen(true) }}>
              <ListItemIcon><StorageIcon fontSize="small" /></ListItemIcon>
              Catálogos en caché…
            </MenuItem>
            <MenuItem onClick={() => setMode(mode === 'system' ? (dark ? 'light' : 'dark') : 'system')}>
              <ListItemIcon>{dark ? <DarkModeIcon fontSize="small" /> : <LightModeIcon fontSize="small" />}</ListItemIcon>
              {mode === 'system' ? 'Tema: según el sistema' : `Tema: ${dark ? 'oscuro' : 'claro'} (usar el del sistema)`}
            </MenuItem>
            <Divider />
            {config.apiMode === 'mock' ? (
              <MenuItem onClick={() => switchApiMode('api')}>
                <ListItemIcon><CloudIcon fontSize="small" /></ListItemIcon>
                Usar la API real
              </MenuItem>
            ) : (
              <MenuItem onClick={() => switchApiMode('mock')}>
                <ListItemIcon><ScienceIcon fontSize="small" /></ListItemIcon>
                Usar demo sin backend
              </MenuItem>
            )}
            {config.apiMode === 'mock' && (
              <MenuItem
                onClick={async () => {
                  const { resetMockDb } = await import('../mock/mockServer')
                  resetMockDb()
                  await cache.clear()
                  window.location.reload()
                }}
              >
                <ListItemIcon><RestartAltIcon fontSize="small" /></ListItemIcon>
                Restablecer datos de demo
              </MenuItem>
            )}
            <MenuItem onClick={() => { setUserMenu(null); logout() }}>
              <ListItemIcon><LogoutIcon fontSize="small" /></ListItemIcon>
              Cerrar sesión
            </MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>

      <Box component="nav" sx={{ width: { md: DRAWER }, flexShrink: { md: 0 } }}>
        <Drawer
          variant={desktop ? 'permanent' : 'temporary'}
          open={desktop || mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{ '& .MuiDrawer-paper': { width: DRAWER, boxSizing: 'border-box' } }}
        >
          {drawer}
        </Drawer>
      </Box>

      <Box component="main" sx={{ flexGrow: 1, minWidth: 0, p: { xs: 2, sm: 3 }, bgcolor: 'background.default' }}>
        <Toolbar />
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </Box>

      <CatalogStatusDialog open={catalogOpen} onClose={() => setCatalogOpen(false)} />
      <Snackbar open={!!toast} autoHideDuration={3000} onClose={() => setToast(null)} message={toast} />
    </Box>
  )
}
