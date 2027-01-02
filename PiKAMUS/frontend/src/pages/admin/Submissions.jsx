import { useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router-dom'
import { api } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useFetch } from '../../hooks/useFetch'
import Pager from '../../components/Pager'
import Button from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Modal'
import { AdminPage, FilterTabs, SplitItem, SplitView, Stage } from '../../components/admin/kit'
import { EmptyState, ErrorState, Spinner } from '../../components/ui/misc'
import { IN_REVIEW, ago, formatDate, plural } from '../../lib/format'

const waiting = (s) => s.entries.filter((e) => IN_REVIEW.includes(e.status))

function Detail({ s, onPublish }) {
  const open = waiting(s)
  const link = (e) => `/admin/entries/${e.id}?submission=${s.id}`
  return (
    <article>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold">{plural(s.entries.length, 'word')} from {s.contributor_name}</h2>
          <p className="mt-1 text-[15px] text-ink-muted">Sent {formatDate(s.submitted_at, true)}. {open.length ? `${open.length} still to check.` : 'All checked.'}</p>
        </div>
        {open.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" className="h-11" onClick={onPublish}>Publish all {open.length}</Button>
            <Button as={Link} to={link(open[0])} className="h-11">Check one by one</Button>
          </div>
        )}
      </div>
      {s.contributor_note && <p className="mt-5 max-w-prose border-l-2 border-line-strong pl-4 text-base leading-relaxed text-ink-soft">“{s.contributor_note}”</p>}
      <ul className="mt-6 divide-y divide-line border-y border-line">
        {s.entries.map((e) => {
          const missing = [!e.ipa && 'IPA', !e.part_of_speech && 'part of speech'].filter(Boolean)
          return (
            <li key={e.id}>
              <Link to={link(e)} className="flex items-center justify-between gap-4 py-3.5 hover:bg-paper focus-visible:ring-inset">
                <span className="min-w-0">
                  <span className="font-serif text-lg font-semibold">{e.headword}</span>
                  <span className="block truncate text-[15px] text-ink-soft">{e.definition_en}</span>
                  <span className="block text-sm text-ink-muted">{e.dialect_name}{missing.length > 0 && <span className="text-clay-600">, needs {missing.join(' and ')}</span>}</span>
                </span>
                <Stage status={e.status} />
              </Link>
            </li>
          )
        })}
      </ul>
    </article>
  )
}

export default function Submissions() {
  const toast = useToast()
  const { stats, refreshStats } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? 'received'
  const openId = Number(params.get('open')) || null
  const [page, setPage] = useState(1)
  const { data, loading, error, reload } = useFetch(() => api.get('/admin/submissions/', { status, page }), [status, page])
  const [bulk, setBulk] = useState(null)
  const [busy, setBusy] = useState(false)

  const go = (patch) => setParams((now) => {
    const next = new URLSearchParams(now)
    Object.entries(patch).forEach(([k, v]) => (v === null ? next.delete(k) : next.set(k, v)))
    return next
  }, { replace: true })

  const list = data?.results || []
  const picked = list.find((s) => s.id === openId)
  const shown = picked || list[0]

  const publishAll = async () => {
    setBusy(true)
    try {
      const res = await api.post('/admin/entries/bulk/', { ids: waiting(bulk).map((e) => e.id), action: 'publish' })
      if (res.failed.length) toast(`${plural(res.done.length, 'word')} published. Not done: ${res.failed.map((f) => `${f.headword} (${f.error})`).join('; ')}`, 'error')
      else toast(`${plural(res.done.length, 'word')} published`)
      setBulk(null)
      reload()
      refreshStats()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  return (
    <AdminPage title="Submissions" help="Words arrive in batches. Open a batch, complete the IPA and part of speech, then publish.">
      <FilterTabs label="Status" value={status} onChange={(v) => { go({ status: v, open: null }); setPage(1) }} tabs={[['received', 'To check', stats?.open_submissions], ['processed', 'Finished'], ['', 'All']]} />
      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !data && <Spinner />}
      {data && !loading && list.length === 0 && <EmptyState title={status === 'received' ? 'Nothing to check' : 'No submissions here'}>{status === 'received' ? 'When a contributor sends words, the batch appears here.' : 'Choose another tab to see the rest.'}</EmptyState>}
      {list.length > 0 && (
        <SplitView
          chosen={Boolean(picked)} onBack={() => go({ open: null })} backLabel="All submissions"
          list={(
            <>
              <ul className="divide-y divide-line border-y border-line">
                {list.map((s) => <li key={s.id}><SplitItem active={s.id === shown.id} onClick={() => go({ open: s.id })} title={s.contributor_name} meta={waiting(s).length ? `${waiting(s).length} of ${s.entries.length} to check` : `${plural(s.entries.length, 'word')}, finished`} end={ago(s.submitted_at)} /></li>)}
              </ul>
              <Pager page={page} count={data.count} onPage={(p) => { setPage(p); go({ open: null }) }} />
            </>
          )}
          detail={<Detail s={shown} onPublish={() => setBulk(shown)} />}
        />
      )}
      <ConfirmDialog
        open={Boolean(bulk)} onClose={() => setBulk(null)} onConfirm={publishAll} loading={busy}
        title={`Publish ${plural(bulk ? waiting(bulk).length : 0, 'word')}?`} confirmLabel="Publish"
        message="Every word in this batch that is still being checked becomes visible to everyone. Words without a Malay or English meaning are skipped. Read them first."
      />
    </AdminPage>
  )
}
