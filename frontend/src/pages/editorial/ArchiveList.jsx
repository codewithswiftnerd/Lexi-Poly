import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Archive } from 'lucide-react'
import { api } from '../../api/client'
import { useFetch } from '../../hooks/useFetch'
import Pager from '../../components/Pager'
import { EmptyState, ErrorState, Spinner, Tabs } from '../../components/ui/misc'
import { formatDate } from '../../lib/format'

export default function EditorArchive() {
  const [active, setActive] = useState('true')
  const [page, setPage] = useState(1)
  const { data, loading, error, reload } = useFetch(() => api.get('/editorial/editor/archive/', { active, page }), [active, page])
  return (
    <div>
      <p className="mb-4 max-w-2xl text-sm text-ink-muted">
        Rejected and expired words are kept here. Some are rare or old words that only a few elders remember, so use the notes to contact the contributor or plan fieldwork.
      </p>
      <Tabs value={active} onChange={(v) => { setActive(v); setPage(1) }} tabs={[['true', 'Still archived'], ['', 'Including restored']]} />
      <div className="card mt-4">
        {loading && <Spinner />}
        {error && <div className="px-5"><ErrorState error={error} onRetry={reload} /></div>}
        {data && !loading && data.results.length === 0 && <EmptyState icon={Archive} title="The archive is empty" />}
        <ul className="divide-y divide-line">
          {data?.results.map((r) => (
            <li key={r.id}>
              <Link to={`/editorial/words/${r.entry.id}`} className="block px-5 py-4 hover:bg-paper">
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-serif text-xl font-semibold">{r.entry.headword}</span>
                  <span className="text-sm text-ink-muted">{r.entry.dialect_name} · {r.reason_display} · {formatDate(r.created_at)}</span>
                </p>
                {r.notes && <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{r.notes}</p>}
                {r.restored_at && <p className="mt-1 text-xs text-ink-faint">Restored {formatDate(r.restored_at)}</p>}
              </Link>
            </li>
          ))}
        </ul>
        {data && <Pager page={page} count={data.count} onPage={setPage} />}
      </div>
    </div>
  )
}
