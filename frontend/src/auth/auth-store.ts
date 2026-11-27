import { useSyncExternalStore } from 'react'

export type UserRole = 'nutritionist' | 'patient'

export type AuthUser = {
  id: string
  email: string
  displayName: string
  role: UserRole
}

type AccessTokenPayload = {
  sub: string
  email: string
  role: UserRole
  exp: number
}

type AuthState = {
  accessToken: string | null
  user: AuthUser | null
  isRestoring: boolean
}

function decodeAccessToken(token: string): AccessTokenPayload | null {
  try {
    const encodedPayload = token.split('.')[1]
    if (!encodedPayload) return null
    const base64 = encodedPayload.replace(/-/g, '+').replace(/_/g, '/')
    const padding = '='.repeat((4 - (base64.length % 4)) % 4)
    const payload = JSON.parse(window.atob(base64 + padding)) as AccessTokenPayload
    if (!payload.sub || !payload.email || !['nutritionist', 'patient'].includes(payload.role)) return null
    return payload
  } catch {
    return null
  }
}

let state: AuthState = {
  accessToken: null,
  user: null,
  isRestoring: true,
}

const listeners = new Set<() => void>()

function update(next: Partial<AuthState>) {
  state = { ...state, ...next }
  listeners.forEach((listener) => listener())
}

export const authStore = {
  getState: () => state,
  setAccessToken(accessToken: string) {
    const payload = decodeAccessToken(accessToken)
    if (!payload) {
      update({ accessToken: null, user: null })
      return
    }
    update({
      accessToken,
      user: {
        id: payload.sub,
        email: payload.email,
        displayName: payload.email,
        role: payload.role,
      },
    })
  },
  setUser(user: AuthUser) {
    update({ user })
  },
  finishRestoring() {
    update({ isRestoring: false })
  },
  clear() {
    update({ accessToken: null, user: null, isRestoring: false })
  },
}

export function useAuthStore<T>(selector: (currentState: AuthState) => T) {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => selector(state),
    () => selector(state),
  )
}
