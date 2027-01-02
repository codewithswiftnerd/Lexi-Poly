import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, getToken, setToken } from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(Boolean(getToken()))

  const refresh = useCallback(async () => {
    if (!getToken()) { setUser(null); setLoading(false); return null }
    try {
      const me = await api.get('/auth/me/')
      setUser(me)
      return me
    } catch {
      setUser(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  useEffect(() => {
    const onUnauthorized = () => setUser(null)
    window.addEventListener('lexipoly:unauthorized', onUnauthorized)
    return () => window.removeEventListener('lexipoly:unauthorized', onUnauthorized)
  }, [])

  const login = useCallback(async (email, password) => {
    const data = await api.post('/auth/login/', { email, password })
    setToken(data.token)
    setUser(data.user)
    return data.user
  }, [])

  const register = useCallback(async (payload) => {
    const data = await api.post('/auth/register/', payload)
    setToken(data.token)
    setUser(data.user)
    return data.user
  }, [])

  const logout = useCallback(async () => {
    try { await api.post('/auth/logout/') } catch { /* token may already be invalid */ }
    setToken(null)
    setUser(null)
  }, [])

  const value = useMemo(() => {
    const roles = (user?.editorial_roles || []).map((r) => r.role)
    return {
      user, loading, login, register, logout, refresh, setUser,
      isAuthenticated: Boolean(user),
      isAdmin: Boolean(user?.is_admin),
      isContributor: Boolean(user?.is_contributor),
      isReviewer: roles.includes('reviewer'),
      isEditor: roles.includes('editor') || roles.includes('editor_in_chief'),
      isChief: roles.includes('editor_in_chief'),
    }
  }, [user, loading, login, register, logout, refresh])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
