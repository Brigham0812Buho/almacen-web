import type { TokenOut, Usuario } from '../api/types'

/** Sesión guardada en localStorage (token JWT + usuario + vencimiento). */
export interface Session {
  token: string
  usuario: Usuario
  /** Epoch ms en que vence el token. */
  expiresAt: number
}

const KEY = 'almacen-web.session'

export function sessionFromToken(out: TokenOut, now = Date.now()): Session {
  return { token: out.access_token, usuario: out.usuario, expiresAt: now + out.expira_en * 1000 }
}

export function loadSession(now = Date.now()): Session | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as Session
    if (!s?.token || !s.usuario || typeof s.expiresAt !== 'number' || s.expiresAt <= now) {
      localStorage.removeItem(KEY)
      return null
    }
    return s
  } catch {
    return null
  }
}

export function saveSession(session: Session | null): void {
  try {
    if (session) localStorage.setItem(KEY, JSON.stringify(session))
    else localStorage.removeItem(KEY)
  } catch {
    // almacenamiento bloqueado: la sesión dura lo que la pestaña
  }
}

let current: Session | null = loadSession()

export const sessionStore = {
  get: () => current,
  set(session: Session | null) {
    current = session
    saveSession(session)
  },
  token: () => (current && current.expiresAt > Date.now() ? current.token : null),
}
