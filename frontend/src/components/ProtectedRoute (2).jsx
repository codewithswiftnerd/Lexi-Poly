import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Spinner } from './ui/misc'

/** Guards routes in the UI. The API enforces the same rules server-side. */
export default function ProtectedRoute({ require = 'auth' }) {
  const { user, loading, isAdmin, isContributor, isReviewer, isEditor } = useAuth()
  const location = useLocation()

  if (loading) return <Spinner />
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />
  if (require === 'admin' && !isAdmin) return <Navigate to="/" replace />
  if (require === 'contributor' && !isContributor) return <Navigate to="/contribute" replace />
  if (require === 'reviewer' && !isReviewer) return <Navigate to="/" replace />
  if (require === 'editor' && !isEditor) return <Navigate to="/" replace />
  return <Outlet />
}
