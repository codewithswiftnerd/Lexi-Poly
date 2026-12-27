import { useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { api } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useDebounced, useFetch } from '../../hooks/useFetch'
import Pager from '../../components/Pager'
import Button from '../../components/ui/Button'
import { SelectInput } from '../../components/ui/Field'
import { AdminPage, SearchInput } from '../../components/admin/kit'
import { EmptyState, ErrorState, Spinner } from '../../components/ui/misc'
import { ARCHIVE_REASONS, STAGE_LABELS, formatDate } from '../../lib/format'

export default function Archive() {
  const toast = useToast()
  const { refreshStats } = useOutletContext()
  const [reason, setReason] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState(null)
  const dq = useDebounced(q.trim(), 300)
  const { data, loading, error, reload } = useFetch(() => api.get('/admin/archive/', { reason, q: dq, page }), [reason, dq, page])

  const restore = async (r) => {
    setBusy(r.id)
    try {
      await api.post(`/admin/entries/${r.entry.id}/restore/`, { to_status: 'submitted' })
      toast(`“${r.entry.headword}” is back with the words to check`)
      reload()
      refreshStats()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(null) }
  }

  return (
    <AdminPage title="Archive" help="Rejected, duplicate and withdrawn words, with the reason and who archived them. Nothing here is deleted.">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_16rem]">
        <SearchInput placeholder="Search archived words" value={q} onChange={(v) => { setQ(v); setPage(1) }} />
        <SelectInput aria-label="Reason" className="[&_select]:h-11 [&_select]:py-0" value={reason} onChange={(e) => { setReason(e.target.value); setPage(1) }}>
          <option value="">Any reason</option>
          {ARCHIVE_REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </SelectInput>
      </div>
      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !data && <Spinner />}
      {data && !loading && data.results.length === 0 && <EmptyState title={q || reason ? 'No archived words match' : 'The archive is empty'} />}
      <ul className="mt-5 divide-y divide-line">
        {data?.results.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-4">
            <div className="min-w-0 flex-1 basis-64">
              <Link to={`/admin/entries/${r.entry.id}`} className="font-serif text-lg font-semibold hover:underline">{r.entry.headword}</Link>
              <span className="ml-2.5 text-sm text-ink-muted">{r.entry.dialect_name}</span>
              <p className="text-[15px] text-ink-soft">{r.reason_display}{r.notes && <>: “{r.notes}”</>}</p>
              <p className="text-sm text-ink-muted">{r.archived_by_name ? `By ${r.archived_by_name}` : 'Automatically'} on {formatDate(r.created_at)}. It was: {(STAGE_LABELS[r.previous_status] || r.previous_status).toLowerCase()}.</p>
            </div>
            {r.restored_at || r.entry.status !== 'archived'
              ? <span className="text-sm text-ink-muted">Restored {formatDate(r.restored_at)}</span>
              : <Button variant="secondary" loading={busy === r.id} onClick={() => restore(r)}>Restore</Button>}
          </li>
        ))}
      </ul>
      {data && <Pager page={page} count={data.count} onPage={setPage} />}
    </AdminPage>
  )
}
