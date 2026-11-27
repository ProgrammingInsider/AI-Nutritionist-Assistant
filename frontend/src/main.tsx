import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import React from 'react'
import ReactDOM from 'react-dom/client'

import { router } from './router'
import { AuthSessionBootstrap } from './auth/auth-session-bootstrap'
import './styles.css'

const queryClient = new QueryClient()
const rootElement = document.getElementById('root')

if (!rootElement) throw new Error('Root element was not found.')

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthSessionBootstrap />
      <RouterProvider router={router} />
    </QueryClientProvider>
  </React.StrictMode>,
)
