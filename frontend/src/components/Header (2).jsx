import { Link } from 'react-router-dom'
import { Menu } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useHeader } from '../context/HeaderContext'
import Avatar from './Avatar'
import Logo from './Logo'

/** Top bar from the sketches: menu + brand (or page title) on the left, profile picture on the right. */
export default function Header({ onMenu }) {
  const { user, loading } = useAuth()
  const { title } = useHeader()

  return (
    <header className="sticky top-0 z-40 border-b border-white/40 bg-white/55 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <button onClick={onMenu} className="-ml-2 rounded-lg p-2 text-ink-soft hover:bg-white/70 hover:text-ink" aria-label="Open menu">
          <Menu className="h-6 w-6" />
        </button>
        {title ? (
          <span className="flex min-w-0 items-center gap-3">
            <Logo compact />
            <span className="truncate font-serif text-xl font-semibold tracking-tight">{title}</span>
          </span>
        ) : <Logo />}
        <div className="ml-auto">
          {loading ? <div className="h-9 w-9" /> : (
            <Link
              to={user ? '/profile' : '/login'}
              className="flex items-center gap-2 rounded-full p-0.5 opacity-90 transition-opacity hover:opacity-100"
              aria-label={user ? 'Your profile' : 'Log in'}
              title={user ? user.full_name : 'Log in'}
            >
              {user && <span className="hidden text-sm font-medium text-ink sm:inline">{user.first_name}</span>}
              <Avatar user={user} />
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
