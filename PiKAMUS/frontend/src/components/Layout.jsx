import { useCallback, useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { HeaderProvider } from '../context/HeaderContext'
import Header from './Header'
import Sidebar from './Sidebar'

export default function Layout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  const isHome = location.pathname === '/' || location.pathname === '/contribute'

  // Close the sidebar whenever the route changes.
  useEffect(() => { setMenuOpen(false) }, [location.pathname])
  // Scroll to top on page change, but not when opening words inside the same dictionary.
  const scrollKey = location.pathname.startsWith('/dictionary/')
    ? location.pathname.split('/').slice(0, 3).join('/')
    : location.pathname.startsWith('/workspace') ? '/workspace' : location.pathname
  useEffect(() => { window.scrollTo(0, 0) }, [scrollKey])

  const close = useCallback(() => setMenuOpen(false), [])

  return (
    <HeaderProvider>
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[80] focus:rounded focus:bg-white focus:px-3 focus:py-2">Skip to content</a>
      <Header onMenu={() => setMenuOpen(true)} />
      <Sidebar open={menuOpen} onClose={close} />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      {!isHome && (
        <footer className="border-t border-line py-8">
          <div className="container-page flex flex-col gap-2 text-sm text-ink-muted sm:flex-row sm:justify-between">
            <p>© {new Date().getFullYear()} Pikamus · Community language documentation</p>
            <div className="flex gap-4">
              <Link to="/compare" className="hover:text-ink">Compare</Link>
              <Link to="/practise" className="hover:text-ink">Practise</Link>
              <Link to="/about" className="hover:text-ink">About</Link>
              <Link to="/contribute" className="hover:text-ink">Contribute</Link>
              <Link to="/languages" className="hover:text-ink">Languages</Link>
            </div>
          </div>
        </footer>
      )}
    </div>
    </HeaderProvider>
  )
}
