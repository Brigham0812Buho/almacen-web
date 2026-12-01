import { lazy, type ReactNode } from 'react'
import { createBrowserRouter, Navigate, RouterProvider, useLocation } from 'react-router'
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

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    path: '/',
    element: <RequireAuth><Layout /></RequireAuth>,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'compras', element: <ComprasPage /> },
      { path: 'productos', element: <ProductosPage /> },
      { path: 'movimientos', element: <MovimientosPage /> },
      { path: 'kardex/:productoId?', element: <KardexPage /> },
      { path: 'almacenes', element: <AlmacenesPage /> },
      { path: 'categorias', element: <CategoriasPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
