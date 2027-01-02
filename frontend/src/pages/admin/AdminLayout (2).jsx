import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Archive, BookMarked, Download, FileStack, Globe, Inbox, Languages, LayoutDashboard, LogOut, Menu, MessageCircleQuestion, Plus, Search, UserCog, Users, X } from 'lucide-react'
import { api } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import Avatar from '../../components/Avatar'
import Button from '../../components/ui/Button'
import QuickFind from '../../components/admin/QuickFind'

const GROUPS = [
  { items: [{ to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true }] },
  {
    name: 'To check',
    items: [
      { to: '/admin/applications', label: 'Applications', icon: Inbox, count: (s) => s.pending_applications },
      { to: '/admin/submissions', label: 'Submissions', icon: FileStack, count: (s) => s.open_submissions },
      { to: '/admin/requests', label: 'Requested words', icon: MessageCircleQuestion, count: (s) => s.open_requests },
    ],
  },
  {
    name: 'Dictionary',
    items: [
      { to: '/admin/entries', label: 'Words', icon: BookMarked },
      { to: '/admin/languages', label: 'Languages', icon: Languages },
      { to: '/admin/archive', label: 'Archive', icon: Archive },
      { to: '/admin/export', label: 'Export', icon: Download },
    ],
  },
  {
    name: 'People',
    items: [
      { to: '/admin/users', label: 'Users', icon: Users },
      { to: '/admin/roles', label: 'Reviewers and editors', icon: UserCog },
    ],
  },
]
const PAGES = [...GROUPS.flatMap((g) => g.items), { to: '/admin/entries/new', label: 'Add a word' }]
const PHONE_BAR = ['/admin', '/admin/applications', '/admin/submissions', '/admin/entries'].map((to) => PAGES.find((p) => p.to === to))

function SideNav({ stats, onLogout }) {
  const { user } = useAuth()
  const cls = ({ isActive }) => `flex h-11 items-center gap-3 rounded-lg px-3 text-[15px] transition-colors [@media(max-height:720px)]:h-9 [@media(max-height:600px)]:h-8 focus-visible:ring-white focus-visible:ring-offset-forest-800 ${
    isActive ? 'bg-white font-medium text-forest-800' : 'text-forest-100 hover:bg-white/10 hover:text-white'}`
  return (
    <div className="flex h-full flex-col bg-forest-800 text-white">
      <Link to="/admin" className="flex h-[4.5rem] shrink-0 items-center gap-3 px-6 [@media(max-height:720px)]:h-14" aria-label="Pikamus admin overview">
        <img src="/pikamus-logo.png" alt="Pikamus" className="h-6 w-auto brightness-0 invert" draggable="false" />
        <span className="text-sm text-forest-100">Admin</span>
      </Link>
      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Admin">
        {GROUPS.map((g) => (
          <div key={g.name || 'top'} className="mb-4 [@media(max-height:720px)]:mb-2">
            {g.name && <p className="px-3 pb-1 text-sm text-forest-100/70 [@media(max-height:720px)]:pb-0">{g.name}</p>}
            {g.items.map(({ to, label, icon: Icon, end, count }) => {
              const n = stats && count ? count(stats) : 0
              return (
                <NavLink key={to} to={to} end={end} className={cls}>
                  {({ isActive }) => (
                    <>
                      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden /> <span className="flex-1">{label}</span>
                      {n > 0 && <span className={`min-w-[1.6rem] rounded-full px-1.5 text-center text-sm font-medium leading-6 tabular-nums ${isActive ? 'bg-forest-100 text-forest-800' : 'bg-clay-100 text-clay-600'}`} aria-label={`${n} waiting`}>{n}</span>}
                    </>
                  )}
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>
      <div className="shrink-0 border-t border-white/15 p-3 [@media(max-height:720px)]:py-1.5">
        <Link to="/" className="flex h-11 items-center lg:hidden gap-3 rounded-lg px-3 text-[15px] text-forest-100 hover:bg-white/10 hover:text-white"><Globe className="h-[18px] w-[18px]" aria-hidden /> View website</Link>
        <div className="flex items-center gap-3 px-3 py-1.5">
          <Avatar user={user} />
          <Link to="/profile" className="min-w-0 flex-1 truncate text-[15px] hover:underline">{user?.full_name}</Link>
          <button type="button" onClick={onLogout} className="rounded-lg p-2 text-forest-100 hover:bg-white/10 hover:text-white" aria-label="Log out" title="Log out"><LogOut className="h-[18px] w-[18px]" /></button>
        </div>
      </div>
    </div>
  )
}

/** The admin has its own full-width frame, separate from the public website. */
export default function AdminLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const { logout } = useAuth()
  const [menu, setMenu] = useState(false)
  const [find, setFind] = useState(false)
  const [stats, setStats] = useState(null)

  // Counts in the menu. Pages call refreshStats() after they decide something.
  const refreshStats = useCallback(() => { api.get('/admin/stats/').then(setStats).catch(() => {}) }, [])
  useEffect(() => { refreshStats() }, [refreshStats, location.pathname])
  useEffect(() => { setMenu(false); window.scrollTo(0, 0) }, [location.pathname])
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setFind((v) => !v) }
      if (e.key === 'Escape') setMenu(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const onLogout = async () => { await logout(); navigate('/') }
  const editing = /^\/admin\/entries\/[^/]+$/.test(location.pathname)

  return (
    <div className="min-h-screen bg-white lg:pl-64">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[80] focus:rounded focus:bg-white focus:px-3 focus:py-2">Skip to content</a>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block"><SideNav stats={stats} onLogout={onLogout} /></aside>

      {menu && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <div className="absolute inset-0 animate-fade-in bg-ink/50" onClick={() => setMenu(false)} />
          <div className="absolute inset-y-0 left-0 w-[min(18rem,86vw)] shadow-lift">
            <SideNav stats={stats} onLogout={onLogout} />
            <button type="button" autoFocus onClick={() => setMenu(false)} className="absolute right-3 top-4 rounded-lg p-2.5 text-white hover:bg-white/10" aria-label="Close menu"><X className="h-5 w-5" /></button>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-white px-4 sm:px-8 lg:h-[4.5rem]">
        <button type="button" onClick={() => setMenu(true)} className="-ml-2 rounded-lg p-2.5 text-ink-soft hover:bg-paper-deep lg:hidden" aria-label="Open admin menu"><Menu className="h-6 w-6" /></button>
        <button type="button" onClick={() => setFind(true)} className="flex h-11 min-w-0 flex-1 items-center gap-3 rounded-lg border border-line-strong px-3.5 text-left text-[15px] text-ink-muted hover:border-forest-500 sm:max-w-md">
          <Search className="h-[18px] w-[18px] shrink-0" /> <span className="flex-1 truncate">Find a word, person or page</span>
          <kbd className="hidden rounded border border-line-strong px-1.5 font-sans text-xs leading-5 md:inline">Ctrl K</kbd>
        </button>
        <Link to="/" className="ml-auto hidden h-11 items-center gap-2 rounded-lg px-3 text-[15px] text-ink-soft hover:bg-paper-deep lg:flex"><Globe className="h-[18px] w-[18px]" aria-hidden /> View website</Link>
        <Button as={Link} to="/admin/entries/new" className="h-11" aria-label="Add a word"><Plus className="h-5 w-5" /> <span className="hidden sm:inline">Add a word</span></Button>
      </header>

      <main id="main" className="pb-20 lg:pb-10"><Outlet context={{ stats, refreshStats }} /></main>

      {/* Phones: the four pages used most, within reach of a thumb. Hidden in the word editor, which has its own bar. */}
      {!editing && (
        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Main admin pages">
          {PHONE_BAR.map(({ to, label, icon: Icon, end, count }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] tracking-tight focus-visible:ring-inset ${isActive ? 'font-medium text-forest-700' : 'text-ink-muted'}`}>
              <Icon className="h-5 w-5" aria-hidden /> {label}
              {stats && count && count(stats) > 0 && <span className="absolute left-1/2 top-1.5 ml-2 min-w-[1.1rem] rounded-full bg-clay-500 px-1 text-center text-[11px] font-medium leading-[1.1rem] text-white">{count(stats)}</span>}
            </NavLink>
          ))}
          <button type="button" onClick={() => setMenu(true)} className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] tracking-tight text-ink-muted"><Menu className="h-5 w-5" aria-hidden /> More</button>
        </nav>
      )}
      <QuickFind open={find} onClose={() => setFind(false)} pages={PAGES} />
    </div>
  )
}
