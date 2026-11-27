import { useEffect } from 'react'

import { restoreSession } from './auth-session'

export function AuthSessionBootstrap() {
  useEffect(() => {
    void restoreSession()
  }, [])

  return null
}
