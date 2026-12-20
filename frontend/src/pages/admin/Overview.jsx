import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { api } from '../../api/client'
import { useFetch } from '../../hooks/useFetch'
import { ErrorState, PageHeader, Spinner } from '../../components/ui/misc'

function Stat({ label, value, to, hint }) {
  const body = (
    <>
      <p className="text-sm text-ink-muted">{label}</p>
      <p className="mt-1 font-serif text-3xl font-semibold">{value ?? '—'}</p>
      {hint && <p className="mt-1 text-xs text-ink-faint">{hint}</p>}
    </>
  )
  return to
    ? <Link to={to} className="card block p-5 transition-shadow hover:shadow-soft">{body}</Link>
    : <div className="card p-5">{body}</div>
}

export default function Overview() {
  const { data, loading, error, reload } = useFetch(() => api.get('/admin/stats/'), [])
  return (
    <div>
      <PageHeader title="Overview" subtitle="What needs your attention across the platform." />
      {loading && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Stat label="Pending applications" value={data.pending_applications} to="/admin/applications" />
            <Stat label="Open submissions" value={data.open_submissions} to="/admin/submissions" />
            <Stat label="With reviewers" value={data.entries.submitted} to="/admin/entries?status=submitted" />
            <Stat label="With editors" value={data.entries.reviewed} to="/admin/entries?status=reviewed" />
            <Stat label="Waiting for final approval" value={data.entries.approved} to="/admin/entries?status=approved" />
            <Stat label="Published entries" value={data.entries.published} to="/admin/entries?status=published" />
            <Stat label="Need IPA or part of speech" value={data.entries.needs_editorial} to="/admin/entries?needs_editorial=true" />
            <Stat label="Registered users" value={data.users} to="/admin/users" hint={`${data.entries.drafts} contributor drafts in progress`} />
          </div>
          <div className="card mt-8 divide-y divide-line">
            {[
              ['/admin/entries/new', 'Add an entry directly'],
              ['/admin/languages', 'Manage languages and dialects'],
              ['/admin/roles', 'Appoint reviewers and editors'],
              ['/admin/export', 'Export a dictionary (PDF or Word)'],
            ].map(([to, label]) => (
              <Link key={to} to={to} className="flex items-center justify-between px-5 py-3.5 text-sm hover:bg-paper">
                {label} <ArrowRight className="h-4 w-4 text-ink-faint" />
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
