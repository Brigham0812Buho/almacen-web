import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, onUnauthorized } from '../api/almacen'
import { catalogCache } from '../cache'
import { AuthContext, type AuthContextValue } from './authContext'
import { sessionFromToken, sessionStore, type Session } from './session'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => sessionStore.get())
  const [notice, setNotice] = useState<string | null>(null)

  const logout = useCallback((reason?: string) => {
    sessionStore.set(null)
    setSession(null)
    setNotice(reason ?? null)
    void catalogCache.clear()
  }, [])

  const login = useCallback(async (usuario: string, password: string) => {
    const out = await api.login(usuario, password)
    const s = sessionFromToken(out)
    sessionStore.set(s)
    setNotice(null)
    setSession(s)
  }, [])

  // Cualquier 401 del backend (token vencido o inválido) cierra la sesión.
  useEffect(
    () => onUnauthorized((error) => logout(error.message || 'Tu sesión venció; vuelve a iniciar sesión')),
    [logout],
  )

  // Cierra la sesión justo cuando vence el token.
  useEffect(() => {
    if (!session) return
    const ms = session.expiresAt - Date.now()
    const timer = setTimeout(() => logout('Tu sesión venció; vuelve a iniciar sesión'), Math.min(Math.max(ms, 0), 2 ** 31 - 1))
    return () => clearTimeout(timer)
  }, [session, logout])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      usuario: session?.usuario ?? null,
      puede: (permiso: string) => !!session?.usuario.permisos?.includes(permiso),
      notice,
      login,
      logout,
    }),
    [session, notice, login, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
