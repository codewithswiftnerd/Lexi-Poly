import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ClipboardCheck } from 'lucide-react'
import { api } from '../api/client'
import { useToast } from '../context/ToastContext'
import { useFetch } from '../hooks/useFetch'
import Pager from '../components/Pager'
import EntryReader from '../components/EntryReader'
import DecisionBox from '../components/DecisionBox'
import Button from '../components/ui/Button'
import { Badge, EmptyState, ErrorState, PageHeader, Spinner, Tabs } from '../components/ui/misc'
import { daysLeft } from '../lib/format'

export function ReviewQueue() {
  const [pending, setPending] = useState('true')
  const [page, setPage] = useState(1)
  const { data, loading, error, reload } = useFetch(
    () => api.get('/editorial/review/queue/', { pending, page }),
    [pending, page],
  )
  return (
    <div className="container-page py-10 sm:py-14">
      <PageHeader
        title="Words to review"
        subtitle="Read each word and say whether it is genuine for your dialect. When two reviewers approve, it goes on to the editors."
      />
      <Tabs
        value={pending}
        onChange={(v) => { setPending(v); setPage(1) }}
        tabs={[['true', 'Waiting for me'], ['', 'All in my dialects']]}
      />
      <div className="card mt-4">
        {loading && <Spinner />}
        {error && <div className="px-5"><ErrorState error={error} onRetry={reload} /></div>}
        {data && !loading && data.results.length === 0 && (
          <EmptyState icon={ClipboardCheck} title="Nothing to review right now">
            {pending ? 'You have decided on every word that is waiting.' : 'No words are waiting for reviewers in your dialects.'}
          </EmptyState>
        )}
        <ul className="divide-y divide-line">
          {data?.results.map((e) => (
            <li key={e.id}>
              <Link to={`/review/${e.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-paper">
                <div className="min-w-0 flex-1">
                  <p className="font-serif text-xl font-semibold">{e.headword}</p>
                  <p className="truncate text-sm text-ink-muted">{e.dialect_name} · {e.definition_en}</p>
                </div>
                <div className="shrink-0 text-right text-sm">
                  {e.my_decision && <Badge status={e.my_decision === 'approve' ? 'approved' : 'rejected'}>{e.my_decision === 'approve' ? 'You approved' : 'You rejected'}</Badge>}
                  <p className="mt-1 text-xs text-ink-faint">{daysLeft(e.deadline)}</p>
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

export function ReviewWord() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { data: entry, loading, error, reload, setData } = useFetch(() => api.get(`/editorial/review/entries/${id}/`), [id])

  const decide = async (decision, comment) => {
    try {
      const updated = await api.post(`/editorial/review/entries/${id}/decision/`, { decision, comment })
      setData(updated)
      if (updated.status !== 'submitted') {
        toast(updated.status === 'archived' ? 'Rejected. The word has been archived.' : 'Approved. It now goes to the editors.')
        navigate('/review')
      } else {
        toast(decision === 'approve' ? 'Your approval is recorded' : 'Your rejection is recorded')
      }
    } catch (err) { toast(err.message, 'error') }
  }

  return (
    <div className="container-page py-8 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <Button variant="ghost" size="sm" className="mb-4 -ml-2" onClick={() => navigate('/review')}>Back to the list</Button>
        {loading && <Spinner />}
        {error && <ErrorState error={error} onRetry={reload} />}
        {entry && (
          <div className="space-y-5">
            <EntryReader entry={entry} />
            {entry.permissions.can_decide
              ? <DecisionBox item={entry} onDecide={decide} who="reviewers" />
              : <p className="text-sm text-ink-muted">This word is no longer waiting for reviewers.</p>}
          </div>
        )}
      </div>
    </div>
  )
}
