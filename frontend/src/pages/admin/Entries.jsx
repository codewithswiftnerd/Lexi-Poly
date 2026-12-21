import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Plus, Search } from 'lucide-react'
import { api } from '../../api/client'
import { useDebounced, useFetch } from '../../hooks/useFetch'
import { useDialects } from '../../hooks/useDialects'
import Pager from '../../components/Pager'
import Button from '../../components/ui/Button'
import DialectSelect from '../../components/DialectSelect'
import { Badge, EmptyState, ErrorState, PageHeader, Spinner, Tabs } from '../../components/ui/misc'
import { formatDate, posLabel } from '../../lib/format'

export default function Entries() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { dialects } = useDialects()
  const status = params.get('status') || ''
  const dialect = params.get('dialect') || ''
  const needsEditorial = params.get('needs_editorial') === 'true'
  const page = Number(params.get('page') || 1)
  const [q, setQ] = useState(params.get('q') || '')
  const dq = useDebounced(q.trim(), 300)

  const update = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    if (!('page' in patch)) next.delete('page')
    setParams(next, { replace: true })
  }

  const { data, loading, error, reload } = useFetch(
    () => api.get('/admin/entries/', { status, dialect, q: dq, page, needs_editorial: needsEditorial ? 'true' : '', ordering: ['submitted', 'reviewed', 'approved'].includes(status) ? 'recent' : '' }),
    [status, dialect, dq, page, needsEditorial],
  )

  return (
    <div>
      <PageHeader
        title="Lexical entries"
        subtitle="Submitted, published and archived entries. Contributor drafts stay private until submitted."
        actions={<Button onClick={() => navigate('/admin/entries/new')}><Plus className="h-4 w-4" /> Add entry</Button>}
      />
      <Tabs value={status} onChange={(v) => update({ status: v })} tabs={[['', 'All'], ['submitted', 'With reviewers'], ['reviewed', 'With editors'], ['approved', 'Final approval'], ['published', 'Published'], ['archived', 'Archived']]} />
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <input className="input h-10 pl-9 text-sm" placeholder="Search headword or definition" value={q} onChange={(e) => { setQ(e.target.value); update({ q: e.target.value.trim() }) }} />
        </div>
        <DialectSelect dialects={dialects} value={dialect} onChange={(v) => update({ dialect: v })} className="h-10 text-sm sm:w-56" aria-label="Dialect" />
        <label className="flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3 text-sm">
          <input type="checkbox" className="accent-forest-600" checked={needsEditorial} onChange={(e) => update({ needs_editorial: e.target.checked ? 'true' : '' })} />
          Missing IPA / POS
        </label>
      </div>

      <div className="card mt-4 overflow-hidden">
        {loading && <Spinner />}
        {error && <div className="px-5"><ErrorState error={error} onRetry={reload} /></div>}
        {data && !loading && data.results.length === 0 && <EmptyState title="No entries match">Try different filters.</EmptyState>}
        {data && !loading && data.results.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-paper text-xs uppercase tracking-wider text-ink-faint">
                <tr>
                  <th className="px-5 py-3 font-medium">Headword</th><th className="px-5 py-3 font-medium">Dialect</th>
                  <th className="px-5 py-3 font-medium">IPA / POS</th><th className="px-5 py-3 font-medium">Contributor</th>
                  <th className="px-5 py-3 font-medium">Updated</th><th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.results.map((e) => (
                  <tr key={e.id} className="cursor-pointer hover:bg-paper" onClick={() => navigate(`/admin/entries/${e.id}`)}>
                    <td className="px-5 py-3"><Link to={`/admin/entries/${e.id}`} className="font-serif text-base font-semibold hover:text-forest-700" onClick={(ev) => ev.stopPropagation()}>{e.headword}</Link><p className="max-w-xs truncate text-ink-muted">{e.definition_en}</p></td>
                    <td className="whitespace-nowrap px-5 py-3 text-ink-soft">{e.dialect_name}</td>
                    <td className="px-5 py-3">
                      {e.ipa ? <span className="ipa">/{e.ipa}/</span> : <span className="text-clay-600">no IPA</span>}
                      <span className="block text-xs text-ink-muted">{e.part_of_speech ? posLabel(e.part_of_speech) : <span className="text-clay-600">no POS</span>}</span>
                    </td>
                    <td className="px-5 py-3 text-ink-soft">{e.contributor_name || '—'}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-ink-muted">{formatDate(e.updated_at)}</td>
                    <td className="px-5 py-3"><Badge status={e.status}>{e.status_display}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pager page={page} count={data.count} onPage={(p) => update({ page: String(p) })} />}
      </div>
    </div>
  )
}
