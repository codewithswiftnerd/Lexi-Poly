import { useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { api } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useFetch } from '../../hooks/useFetch'
import Pager from '../../components/Pager'
import Button from '../../components/ui/Button'
import { AdminPage, FilterTabs } from '../../components/admin/kit'
import { EmptyState, ErrorState, Spinner } from '../../components/ui/misc'
import { ago, plural } from '../../lib/format'

export default function Requests() {
  const toast = useToast()
  const { stats, refreshStats } = useOutletContext()
  const [status, setStatus] = useState('open')
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState(null)
  const { data, loading, error, reload } = useFetch(() => api.get('/admin/requests/', { status, page }), [status, page])

  const mark = async (r, next) => {
    setBusy(r.id)
    try {
      await api.patch(`/admin/requests/${r.id}/`, { status: next })
      toast({ added: `“${r.text}” marked as added`, dismissed: `“${r.text}” dismissed`, open: `“${r.text}” is back on the list` }[next])
      reload()
      refreshStats()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(null) }
  }

  return (
    <AdminPage title="Requested words" help="Words visitors searched for, did not find, and asked for. Contributors see the open ones in their workspace. The most wanted come first.">
      <FilterTabs label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1) }} tabs={[['open', 'Open', stats?.open_requests], ['added', 'Added'], ['dismissed', 'Dismissed']]} />
      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !data && <Spinner />}
      {data && !loading && data.results.length === 0 && <EmptyState title={status === 'open' ? 'No open requests' : 'Nothing here'}>{status === 'open' ? 'When a search finds nothing, visitors can ask for the word. Their requests appear here.' : 'Requests you handle will be kept here.'}</EmptyState>}
      <ul className="divide-y divide-line">
        {data?.results.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
            <div className="min-w-0 flex-1 basis-60">
              <p className="break-words font-serif text-lg font-semibold">{r.text}</p>
              <p className="text-sm text-ink-muted">{r.dialect_name || 'Any dialect'}. Asked for {r.count === 1 ? 'once' : plural(r.count, 'time')}, last {ago(r.last_requested_at)}.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {r.status === 'open' ? (
                <>
                  <Button as={Link} to={`/admin/entries/new?meaning=${encodeURIComponent(r.text)}${r.dialect ? `&dialect=${r.dialect}` : ''}`}>Write it</Button>
                  <Button variant="secondary" disabled={busy === r.id} onClick={() => mark(r, 'added')}>Mark as added</Button>
                  <Button variant="ghost" disabled={busy === r.id} onClick={() => mark(r, 'dismissed')}>Dismiss</Button>
                </>
              ) : <Button variant="secondary" disabled={busy === r.id} onClick={() => mark(r, 'open')}>Put back on the list</Button>}
            </div>
          </li>
        ))}
      </ul>
      {data && <Pager page={page} count={data.count} onPage={setPage} />}
    </AdminPage>
  )
}
