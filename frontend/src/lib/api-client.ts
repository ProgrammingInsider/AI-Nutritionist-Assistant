import axios, { type AxiosError, type AxiosRequestConfig } from 'axios'

import { authStore } from '../auth/auth-store'

// Production builds default to /api, which Vercel forwards to the backend (see vercel.json).
const apiUrl = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:4000/api')

export const api = axios.create({
  baseURL: apiUrl,
  withCredentials: true,
})

type RetriableRequest = AxiosRequestConfig & { _retriedAfterRefresh?: boolean }

let refreshInFlight: Promise<string> | null = null

async function refreshAccessToken() {
  if (!refreshInFlight) {
    refreshInFlight = axios
      .post<{ accessToken: string }>(`${apiUrl}/auth/refresh`, undefined, { withCredentials: true })
      .then(({ data }) => {
        authStore.setAccessToken(data.accessToken)
        return data.accessToken
      })
      .finally(() => {
        refreshInFlight = null
      })
  }
  return refreshInFlight
}

api.interceptors.request.use((config) => {
  const accessToken = authStore.getState().accessToken
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`
  return config
})

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: unknown,
  ) {
    super(message)
  }
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<unknown>) => {
    const originalRequest = error.config as RetriableRequest | undefined
    const requestUrl = originalRequest?.url ?? ''
    const isAuthRequest = requestUrl.includes('/auth/login') || requestUrl.includes('/auth/refresh')

    if (error.response?.status === 401 && originalRequest && !originalRequest._retriedAfterRefresh && !isAuthRequest) {
      originalRequest._retriedAfterRefresh = true
      try {
        const accessToken = await refreshAccessToken()
        originalRequest.headers = {
          ...originalRequest.headers,
          Authorization: `Bearer ${accessToken}`,
        }
        return api.request(originalRequest)
      } catch {
        authStore.clear()
      }
    }

    const message =
      typeof error.response?.data === 'object' &&
      error.response.data !== null &&
      'message' in error.response.data &&
      typeof error.response.data.message === 'string'
        ? error.response.data.message
        : error.message || 'The API request failed.'

    return Promise.reject(new ApiClientError(message, error.response?.status ?? 0, error.response?.data))
  },
)

export async function apiRequest<T>(path: string, options: AxiosRequestConfig = {}): Promise<T> {
  const { data } = await api.request<T>({
    ...options,
    url: path,
    headers: {
      Accept: 'application/json',
      ...options.headers,
    },
  })

  return data
}

export default api
