import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useFetch } from '../../hooks/useFetch'
import Pager from '../../components/Pager'
import Button from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Modal'
import { Badge, EmptyState, ErrorState, PageHeader, Spinner, Tabs } from '../../components/ui/misc'
import { formatDate } from '../../lib/format'

export default function Submissions() {
  const toast = useToast()
  const [status, setStatus] = useState('received')
  const [page, setPage] = useState(1)
  const { data, loading, error, reload } = useFetch(() => api.get('/admin/submissions/', { status, page }), [status, page])
  const [bulk, setBulk] = useState(null)
  const [busy, setBusy] = useState(false)

  const publishAll = async () => {
    setBusy(true)
    try {
      const ids = bulk.entries.filter((e) => ['submitted', 'reviewed', 'approved'].includes(e.status)).map((e) => e.id)
      const res = await api.post('/admin/entries/bulk/', { ids, action: 'publish' })
      if (res.failed.length) toast(`${res.done.length} published, ${res.failed.length} could not be: ${res.failed.map((f) => `${f.headword} (${f.error})`).join('; ')}`, 'error')
      else toast(`${res.done.length} entries published`)
      setBulk(null)
      reload()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  return (
    <div>
      <PageHeader title="Submissions" subtitle="Batches of entries contributors have sent for checking. Open an entry to add IPA and part of speech, then publish." />
      <Tabs value={status} onChange={(v) => { setStatus(v); setPage(1) }} tabs={[['received', 'Awaiting review'], ['processed', 'Processed'], ['', 'All']]} />
      <div className="mt-4 space-y-4">
        {loading && <Spinner />}
        {error && <ErrorState error={error} onRetry={reload} />}
        {data && !loading && data.results.length === 0 && <div className="card"><EmptyState title="No submissions">Nothing waiting here.</EmptyState></div>}
        {data?.results.map((s) => {
          const pending = s.entries.filter((e) => ['submitted', 'reviewed', 'approved'].includes(e.status)).length
          return (
            <section key={s.id} className="card">
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
                <div>
                  <p className="font-medium">Submission #{s.id} <span className="font-normal text-ink-muted">· {s.contributor_name}</span></p>
                  <p className="text-sm text-ink-muted">{formatDate(s.submitted_at, true)} · {s.entry_count} {s.entry_count === 1 ? 'entry' : 'entries'}{pending ? ` · ${pending} awaiting review` : ''}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge status={s.status} />
                  {pending > 0 && <Button size="sm" variant="secondary" onClick={() => setBulk(s)}>Publish all {pending}</Button>}
                </div>
              </header>
              {s.contributor_note && <p className="border-b border-line bg-paper px-5 py-3 text-sm italic text-ink-soft">“{s.contributor_note}”</p>}
              <ul className="divide-y divide-line">
                {s.entries.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                    <Link to={`/admin/entries/${e.id}`} className="font-serif text-lg font-semibold hover:text-forest-700">{e.headword} <span className="font-sans text-xs font-normal text-ink-faint">{e.dialect_name}</span></Link>
                    <Badge status={e.status} />
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
        {data && data.count > 50 && <div className="card"><Pager page={page} count={data.count} onPage={setPage} /></div>}
      </div>
      <ConfirmDialog
        open={Boolean(bulk)} onClose={() => setBulk(null)} onConfirm={publishAll} loading={busy}
        title="Publish all entries?" confirmLabel="Publish"
        message="All entries in this submission that are still awaiting review will become publicly visible. Entries missing a Malay or English definition will be skipped. Make sure you have checked them first."
      />
    </div>
  )
}
