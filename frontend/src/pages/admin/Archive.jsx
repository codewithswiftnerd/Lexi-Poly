import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/client'
import { useDebounced, useFetch } from '../../hooks/useFetch'
import Pager from '../../components/Pager'
import { Badge, EmptyState, ErrorState, PageHeader, Spinner, Tabs } from '../../components/ui/misc'
import { ARCHIVE_REASONS, formatDate } from '../../lib/format'

export default function Archive() {
  const [reason, setReason] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const dq = useDebounced(q.trim(), 300)
  const { data, loading, error, reload } = useFetch(() => api.get('/admin/archive/', { reason, q: dq, page }), [reason, dq, page])

  return (
    <div>
      <PageHeader title="Archive" subtitle="Every archive action is recorded with its reason and a snapshot of the entry. Nothing here has been deleted; open an entry to restore it." />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={reason} onChange={(v) => { setReason(v); setPage(1) }} tabs={[['', 'All'], ...ARCHIVE_REASONS.map(([v, l]) => [v, l.replace(' submission', '').replace(' from publication', '')])]} />
        <input className="input h-10 text-sm sm:w-64" placeholder="Search headword" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
      </div>
      <div className="card">
        {loading && <Spinner />}
        {error && <div className="px-5"><ErrorState error={error} onRetry={reload} /></div>}
        {data && !loading && data.results.length === 0 && <EmptyState title="Archive is empty" />}
        <ul className="divide-y divide-line">
          {data?.results.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <Link to={`/admin/entries/${r.entry.id}`} className="font-serif text-lg font-semibold hover:text-forest-700">{r.entry.headword}</Link>
                <span className="ml-2 text-xs text-ink-faint">{r.entry.dialect_name}</span>
                <p className="text-sm text-ink-muted">
                  {r.reason_display} · was {r.previous_status} · by {r.archived_by_name || '—'} on {formatDate(r.created_at, true)}
                </p>
                {r.notes && <p className="mt-1 text-sm italic text-ink-soft">“{r.notes}”</p>}
              </div>
              {r.restored_at ? <Badge status="approved">Restored {formatDate(r.restored_at)}</Badge> : <Badge status={r.entry.status} />}
            </li>
          ))}
        </ul>
        {data && <Pager page={page} count={data.count} onPage={setPage} />}
      </div>
    </div>
  )
}
