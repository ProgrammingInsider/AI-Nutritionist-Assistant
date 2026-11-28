import axios from 'axios'

import { api } from '../lib/api-client'
import { authStore, type AuthUser } from './auth-store'

// Production builds default to /api, which Vercel forwards to the backend (see vercel.json).
const apiUrl = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:4000/api')

type TokenResponse = { accessToken: string }

export async function restoreSession() {
  const store = authStore
  try {
    const { data } = await axios.post<TokenResponse>(`${apiUrl}/auth/refresh`, undefined, {
      withCredentials: true,
    })
    store.setAccessToken(data.accessToken)
    const response = await api.get<AuthUser>('/auth/me')
    store.setUser(response.data)
  } catch {
    store.clear()
  } finally {
    authStore.finishRestoring()
  }
}

export async function login(email: string, password: string) {
  const { data } = await api.post<TokenResponse>('/auth/login', { email, password })
  authStore.setAccessToken(data.accessToken)
  const response = await api.get<AuthUser>('/auth/me')
  authStore.setUser(response.data)
  return response.data
}

export async function logout() {
  try {
    await api.post('/auth/logout')
  } finally {
    authStore.clear()
  }
}
