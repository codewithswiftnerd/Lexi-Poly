import { NavLink, Outlet } from 'react-router-dom'
import { api } from '../../api/client'
import { useFetch } from '../../hooks/useFetch'
import { useAuth } from '../../context/AuthContext'
import { PageHeader } from '../../components/ui/misc'

export default function EditorLayout() {
  const { isChief } = useAuth()
  const { data: summary, reload } = useFetch(() => api.get('/editorial/editor/summary/'), [])
  const tabs = [
    ['/editorial', 'For review', summary?.for_review, true],
    ['/editorial/applications', 'Applications', summary?.applications],
    isChief && ['/editorial/final', 'Final approval', summary?.for_final],
    ['/editorial/archive', 'Archive', summary?.archived],
  ].filter(Boolean)

  const cls = ({ isActive }) =>
    `whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm transition-colors ${
      isActive ? 'bg-ink text-white' : 'text-ink-soft hover:bg-paper-deep'
    }`

  return (
    <div className="container-page py-10 sm:py-14">
      <PageHeader
        title="Editorial desk"
        subtitle="Words the reviewers accepted, people who applied to contribute, and the archive."
      />
      <nav className="-mx-1 mb-6 flex gap-1 overflow-x-auto pb-1" aria-label="Editorial desk">
        {tabs.map(([to, label, count, end]) => (
          <NavLink key={to} to={to} end={end} className={cls}>
            {label}{count !== undefined && count !== null && <span className="ml-1.5 opacity-60">{count}</span>}
          </NavLink>
        ))}
      </nav>
      <Outlet context={{ reloadSummary: reload }} />
    </div>
  )
}
