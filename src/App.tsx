import { lazy, type ReactNode } from 'react'
import { createBrowserRouter, Navigate, RouterProvider, useLocation } from 'react-router'
import { Alert } from '@mui/material'
import { useAuth } from './auth/authContext'
import { Layout } from './components/Layout'
import LoginPage from './pages/LoginPage'

const ComprasPage = lazy(() => import('./pages/ComprasPage'))
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const ProductosPage = lazy(() => import('./pages/ProductosPage'))
const MovimientosPage = lazy(() => import('./pages/MovimientosPage'))
const KardexPage = lazy(() => import('./pages/KardexPage'))
const AlmacenesPage = lazy(() => import('./pages/AlmacenesPage'))
const CategoriasPage = lazy(() => import('./pages/CategoriasPage'))

/** Sin sesión, al login (y de vuelta a la página pedida al entrar). */
function RequireAuth({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const location = useLocation()
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return children
}

/** Pantallas en el orden del menú, con el permiso `:ver` que las muestra. */
const PANTALLAS: [ruta: string, permiso: string][] = [
  ['/', 'almacen.resumen:ver'], ['/productos', 'almacen.productos:ver'], ['/movimientos', 'almacen.movimientos:ver'],
  ['/kardex', 'almacen.kardex:ver'], ['/almacenes', 'almacen.almacenes:ver'], ['/compras', 'compras.ordenes:ver'],
  ['/categorias', 'almacen.categorias:ver'],
]

/** Pantalla sin su permiso `:ver`: a la primera que sí pueda ver. */
function Requiere({ permiso, children }: { permiso: string; children: ReactNode }) {
  const { puede } = useAuth()
  if (puede(permiso)) return children
  const destino = PANTALLAS.find(([, p]) => puede(p))
  return destino ? <Navigate to={destino[0]} replace />
    : <Alert severity="warning">Tu usuario no tiene acceso a ninguna pantalla del Almacén.</Alert>
}

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    path: '/',
    element: <RequireAuth><Layout /></RequireAuth>,
    children: [
      { index: true, element: <Requiere permiso="almacen.resumen:ver"><DashboardPage /></Requiere> },
      { path: 'compras', element: <Requiere permiso="compras.ordenes:ver"><ComprasPage /></Requiere> },
      { path: 'productos', element: <Requiere permiso="almacen.productos:ver"><ProductosPage /></Requiere> },
      { path: 'movimientos', element: <Requiere permiso="almacen.movimientos:ver"><MovimientosPage /></Requiere> },
      { path: 'kardex/:productoId?', element: <Requiere permiso="almacen.kardex:ver"><KardexPage /></Requiere> },
      { path: 'almacenes', element: <Requiere permiso="almacen.almacenes:ver"><AlmacenesPage /></Requiere> },
      { path: 'categorias', element: <Requiere permiso="almacen.categorias:ver"><CategoriasPage /></Requiere> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
