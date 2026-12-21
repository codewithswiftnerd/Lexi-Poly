import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PenLine } from 'lucide-react'
import { api } from '../../api/client'
import { useFetch } from '../../hooks/useFetch'
import Pager from '../../components/Pager'
import { Badge, EmptyState, ErrorState, Spinner, Tabs } from '../../components/ui/misc'
import { daysLeft } from '../../lib/format'

/** A queue of words: "For review" (accepted by reviewers) or "Final approval" (approved by editors). */
export default function EditorList({ endpoint, emptyTitle, emptyText, showPendingTab = true, voteWord = 'editors' }) {
  const [pending, setPending] = useState(showPendingTab ? 'true' : '')
  const [page, setPage] = useState(1)
  const { data, loading, error, reload } = useFetch(() => api.get(endpoint, { pending, page }), [endpoint, pending, page])

  return (
    <div>
      {showPendingTab && (
        <Tabs value={pending} onChange={(v) => { setPending(v); setPage(1) }} tabs={[['true', 'Waiting for me'], ['', 'All']]} />
      )}
      <div className="card mt-4">
        {loading && <Spinner />}
        {error && <div className="px-5"><ErrorState error={error} onRetry={reload} /></div>}
        {data && !loading && data.results.length === 0 && <EmptyState icon={PenLine} title={emptyTitle}>{emptyText}</EmptyState>}
        <ul className="divide-y divide-line">
          {data?.results.map((e) => (
            <li key={e.id}>
              <Link to={`/editorial/words/${e.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-paper">
                <div className="min-w-0 flex-1">
                  <p className="font-serif text-xl font-semibold">{e.headword}</p>
                  <p className="truncate text-sm text-ink-muted">{e.dialect_name} · {e.definition_en}</p>
                </div>
                <div className="shrink-0 space-y-1 text-right text-sm">
                  {e.edited && <Badge status="neutral">Changed by an editor</Badge>}
                  {e.my_decision && <Badge status={e.my_decision === 'approve' ? 'approved' : 'rejected'}>{e.my_decision === 'approve' ? 'You approved' : 'You rejected'}</Badge>}
                  {e.status === 'reviewed' && <p className="text-xs text-ink-muted">{e.approvals} of {e.approvals_required} {voteWord} approved</p>}
                  <p className="text-xs text-ink-faint">{daysLeft(e.deadline)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        {data && <Pager page={page} count={data.count} onPage={setPage} />}
      </div>
    </div>
  )
}
