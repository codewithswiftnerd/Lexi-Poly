import { NavLink, Outlet } from 'react-router-dom'
import { Archive, BookMarked, Download, FileStack, Inbox, LayoutDashboard, Languages, UserCog, Users } from 'lucide-react'

const NAV = [
  ['/admin', 'Overview', LayoutDashboard, true],
  ['/admin/applications', 'Applications', Inbox],
  ['/admin/submissions', 'Submissions', FileStack],
  ['/admin/entries', 'Entries', BookMarked],
  ['/admin/languages', 'Languages', Languages],
  ['/admin/users', 'Users', Users],
  ['/admin/roles', 'Reviewers and editors', UserCog],
  ['/admin/archive', 'Archive', Archive],
  ['/admin/export', 'Export', Download],
]

export default function AdminLayout() {
  const cls = ({ isActive }) =>
    `flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors ${
      isActive ? 'bg-white font-medium text-ink shadow-soft' : 'text-ink-soft hover:bg-paper-deep hover:text-ink'
    }`
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:flex lg:gap-8 lg:py-10">
      <aside className="mb-6 lg:mb-0 lg:w-52 lg:shrink-0">
        <p className="mb-3 hidden px-3 text-xs font-semibold uppercase tracking-[0.1em] text-ink-faint lg:block">Administration</p>
        <nav className="-mx-1 flex gap-1 overflow-x-auto pb-1 lg:sticky lg:top-24 lg:mx-0 lg:flex-col" aria-label="Admin">
          {NAV.map(([to, label, Icon, end]) => (
            <NavLink key={to} to={to} end={end} className={cls}><Icon className="h-4 w-4" /> {label}</NavLink>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1"><Outlet /></div>
    </div>
  )
}
