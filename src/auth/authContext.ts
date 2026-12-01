import { createContext, useContext } from 'react'
import type { Usuario } from '../api/types'
import type { Session } from './session'

export interface AuthContextValue {
  session: Session | null
  usuario: Usuario | null
  /** ¿La sesión tiene este permiso (`almacen.productos:editar`, `compras.ordenes:aprobar`…)? */
  puede: (permiso: string) => boolean
  /** Aviso para la pantalla de login (p. ej. "tu sesión venció"). */
  notice: string | null
  login: (usuario: string, password: string) => Promise<void>
  logout: (reason?: string) => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth requiere <AuthProvider>')
  return ctx
}
