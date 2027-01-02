import { useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { ArrowLeft, Bookmark, BookOpen, ChevronRight, ClipboardCheck, Columns3, GraduationCap, Home, Info, Languages, NotebookPen, PenLine, ShieldCheck, X } from 'lucide-react'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import Avatar from './Avatar'
import Logo from './Logo'
import TextSize from './TextSize'

let clusterCache = null

/**
 * Sliding menu from the sketches (pages 2 and 3):
 * main menu → "Language" opens a pop-out list of languages → choosing one
 * opens its dialects → choosing a dialect jumps into that dictionary.
 * Profile picture sits at the bottom of the menu.
 */
export default function Sidebar({ open, onClose }) {
  const { user, isContributor, isAdmin, isReviewer, isEditor } = useAuth()
  const panelRef = useRef(null)
  const [langOpen, setLangOpen] = useState(false)
  const [cluster, setCluster] = useState(null)
  const [clusters, setClusters] = useState(clusterCache)

  useEffect(() => {
    if (!open) { setLangOpen(false); setCluster(null); return undefined }
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    panelRef.current?.querySelector('button')?.focus()
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  useEffect(() => {
    if (!langOpen || clusters) return
    api.get('/languages/clusters/').then((d) => { clusterCache = d; setClusters(d) }).catch(() => setClusters([]))
  }, [langOpen, clusters])

  const tab = open ? 0 : -1
  const link = ({ isActive }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] transition-colors ${
      isActive ? 'bg-forest-50 font-medium text-forest-700' : 'text-ink-soft hover:bg-paper-deep hover:text-ink'
    }`
  const row = (active) =>
    `flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-[15px] transition-colors ${
      active ? 'bg-forest-50 font-medium text-forest-700' : 'text-ink-soft hover:bg-paper-deep hover:text-ink'
    }`

  const items = [
    { to: '/', label: 'Home', icon: Home, end: true },
    { lang: true, label: 'Language', icon: Languages },
    { to: '/compare', label: 'Compare dialects', icon: Columns3 },
    { to: '/practise', label: 'Practise', icon: GraduationCap },
    { to: '/saved', label: 'Saved words', icon: Bookmark },
    { to: '/about', label: 'About Us', icon: Info },
    { to: '/contribute', label: 'Be a Contributor', icon: NotebookPen },
  ]
  const extra = [
    isContributor && { to: '/workspace', label: 'My Workspace', icon: BookOpen },
    isReviewer && { to: '/review', label: 'Review words', icon: ClipboardCheck },
    isEditor && { to: '/editorial', label: 'Editorial desk', icon: PenLine },
    isAdmin && { to: '/admin', label: 'Admin Dashboard', icon: ShieldCheck },
  ].filter(Boolean)

  // On phones only the deepest panel is shown, with a back button.
  const depth = cluster ? 3 : langOpen ? 2 : 1
  const panel = 'flex h-full w-[min(18rem,85vw)] flex-col bg-paper'

  return (
    <div className={`fixed inset-0 z-50 ${open ? '' : 'pointer-events-none'}`} aria-hidden={!open}>
      <div className={`absolute inset-0 bg-ink/30 transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
      <div
        ref={panelRef}
        className={`absolute inset-y-0 left-0 flex shadow-lift transition-transform duration-300 ease-out ${open ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {/* Panel 1: main menu */}
        <aside className={`${panel} ${depth > 1 ? 'hidden sm:flex' : ''}`} aria-label="Main navigation">
          <div className="flex h-16 items-center justify-between border-b border-line px-5">
            <Logo />
            <button onClick={onClose} className="rounded-lg p-2 text-ink-muted hover:bg-paper-deep hover:text-ink" aria-label="Close menu" tabIndex={tab}>
              <X className="h-5 w-5" />
            </button>
          </div>
          <nav className="flex-1 overflow-y-auto px-3 py-4">
            <ul className="space-y-1">
              {items.map(({ to, label, icon: Icon, end, lang }) => (
                <li key={label}>
                  {lang ? (
                    <button className={row(langOpen)} onClick={() => { setLangOpen((v) => !v); setCluster(null) }} aria-expanded={langOpen} tabIndex={tab}>
                      <span className="flex items-center gap-3"><Icon className="h-[18px] w-[18px]" /> {label}</span>
                      <ChevronRight className={`h-4 w-4 transition-transform ${langOpen ? 'rotate-180 sm:rotate-0' : ''}`} />
                    </button>
                  ) : (
                    <NavLink to={to} end={end} className={link} tabIndex={tab}><Icon className="h-[18px] w-[18px]" /> {label}</NavLink>
                  )}
                </li>
              ))}
            </ul>
            {extra.length > 0 && (
              <>
                <p className="mb-2 mt-6 px-3 text-sm text-ink-muted">Your tools</p>
                <ul className="space-y-1">
                  {extra.map(({ to, label, icon: Icon }) => (
                    <li key={label}><NavLink to={to} className={link} tabIndex={tab}><Icon className="h-[18px] w-[18px]" /> {label}</NavLink></li>
                  ))}
                </ul>
              </>
            )}
          </nav>
          <TextSize tabIndex={tab} />
          <Link to={user ? '/profile' : '/login'} tabIndex={tab} className="flex items-center gap-3 border-t border-line px-5 py-4 hover:bg-paper-deep">
            <Avatar user={user} size="lg" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-ink">{user ? user.full_name : 'Log in'}</span>
              <span className="block truncate text-xs text-ink-muted">{user ? user.email : 'or create an account'}</span>
            </span>
          </Link>
        </aside>

        {/* Panel 2: languages */}
        {langOpen && (
          <aside className={`${panel} animate-fade-in border-l border-line ${depth > 2 ? 'hidden sm:flex' : ''}`} aria-label="Languages">
            <div className="flex h-16 items-center gap-2 border-b border-line px-3">
              <button className="rounded-lg p-2 text-ink-muted hover:bg-paper-deep sm:hidden" onClick={() => setLangOpen(false)} aria-label="Back"><ArrowLeft className="h-5 w-5" /></button>
              <span className="px-2 text-[15px] font-medium text-ink">Languages</span>
            </div>
            <ul className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {!clusters && <li className="px-3 py-2 text-sm text-ink-muted">Loading…</li>}
              {clusters?.map((c) => (
                <li key={c.id}>
                  <button className={row(cluster?.id === c.id)} onClick={() => setCluster(c)} tabIndex={tab}>
                    <span><span className="block">{c.name}</span>{c.region && <span className="block text-xs font-normal text-ink-faint">{c.region}</span>}</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </li>
              ))}
              {clusters?.length === 0 && <li className="px-3 py-2 text-sm text-ink-muted">No languages yet.</li>}
            </ul>
            <Link to="/languages" className="border-t border-line px-6 py-4 text-sm font-medium text-forest-700 hover:underline" tabIndex={tab}>View all languages</Link>
          </aside>
        )}

        {/* Panel 3: dialects of the chosen language */}
        {cluster && (
          <aside className={`${panel} animate-fade-in border-l border-line`} aria-label={`${cluster.name} dialects`}>
            <div className="flex h-16 items-center gap-2 border-b border-line px-3">
              <button className="rounded-lg p-2 text-ink-muted hover:bg-paper-deep sm:hidden" onClick={() => setCluster(null)} aria-label="Back"><ArrowLeft className="h-5 w-5" /></button>
              <span className="px-2 text-[15px] font-medium text-ink">{cluster.name}</span>
            </div>
            <ul className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {cluster.dialects.map((d) => (
                <li key={d.slug}>
                  <NavLink to={`/dictionary/${d.slug}`} className={link} tabIndex={tab}>
                    <span className="flex-1">{d.name}</span>
                    <span className="text-xs text-ink-faint">{d.entry_count ?? 0}</span>
                  </NavLink>
                </li>
              ))}
              {cluster.dialects.length === 0 && <li className="px-3 py-2 text-sm text-ink-muted">No dialects yet.</li>}
            </ul>
          </aside>
        )}
      </div>
    </div>
  )
}
