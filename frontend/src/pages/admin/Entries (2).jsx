import { useEffect, useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router-dom'
import { api } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useDebounced, useFetch } from '../../hooks/useFetch'
import Pager from '../../components/Pager'
import Button from '../../components/ui/Button'
import Modal, { ConfirmDialog } from '../../components/ui/Modal'
import { SelectInput, TextArea } from '../../components/ui/Field'
import DialectSelect from '../../components/DialectSelect'
import { AdminPage, FilterTabs, SearchInput, Stage } from '../../components/admin/kit'
import { EmptyState, ErrorState, Spinner } from '../../components/ui/misc'
import { ARCHIVE_REASONS, IN_REVIEW, ago, plural, posLabel } from '../../lib/format'

const GAPS = [['', 'Complete or not'], ['ipa', 'Without IPA'], ['pos', 'Without part of speech'], ['audio', 'Without a recording'], ['image', 'Without a picture'], ['example', 'Without an example']]

function gaps(e) {
  return [!e.ipa && 'IPA', !e.part_of_speech && 'part of speech', !e.audio.length && 'recording'].filter(Boolean)
}

export default function Entries() {
  const toast = useToast()
  const { stats, refreshStats } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const dialects = useFetch(() => api.get('/admin/dialects/'), [])
  const get = (k) => params.get(k) || ''
  const status = get('status')
  const page = Number(get('page') || 1)
  const [q, setQ] = useState(get('q'))
  const [showFilters, setShowFilters] = useState(false)
  const dq = useDebounced(q.trim(), 300)
  const [picked, setPicked] = useState(() => new Set())
  const [dialog, setDialog] = useState('')
  const [archiveForm, setArchiveForm] = useState({ reason: 'duplicate', notes: '' })
  const [busy, setBusy] = useState(false)

  const update = (patch) => setParams((now) => {
    const next = new URLSearchParams(now)
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    if (!('page' in patch)) next.delete('page')
    return next
  }, { replace: true })

  useEffect(() => { if (dq !== get('q')) update({ q: dq }) }, [dq]) // eslint-disable-line react-hooks/exhaustive-deps

  // Everything that describes this list. The word editor gets it too, so "next word" follows the same list.
  const filters = Object.fromEntries(['status', 'dialect', 'missing', 'needs_editorial', 'submission', 'contributor', 'q', 'ordering'].map((k) => [k, get(k)]).filter(([, v]) => v))
  const listKey = new URLSearchParams(filters).toString()
  const { data, loading, error, reload } = useFetch(() => api.get('/admin/entries/', { ...filters, page }), [listKey, page])
  useEffect(() => { setPicked(new Set()) }, [listKey, page])

  const rows = data?.results || []
  const chosen = rows.filter((e) => picked.has(e.id))
  const toPublish = chosen.filter((e) => IN_REVIEW.includes(e.status))
  const toArchive = chosen.filter((e) => e.status !== 'archived')
  const toggle = (id) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const allOn = rows.length > 0 && chosen.length === rows.length

  const bulk = async (action, list, extra = {}) => {
    setBusy(true)
    try {
      const res = await api.post('/admin/entries/bulk/', { ids: list.map((e) => e.id), action, ...extra })
      const verb = action === 'publish' ? 'published' : 'archived'
      if (res.failed.length) toast(`${plural(res.done.length, 'word')} ${verb}. Not done: ${res.failed.map((f) => `${f.headword} (${f.error})`).join('; ')}`, 'error')
      else toast(`${plural(res.done.length, 'word')} ${verb}`)
      setDialog('')
      setPicked(new Set())
      reload()
      refreshStats()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  const c = stats?.entries
  const filterCount = [get('dialect'), get('missing') || get('needs_editorial'), get('ordering')].filter(Boolean).length
  const filtered = Object.keys(filters).some((k) => k !== 'ordering')
  const link = (e) => `/admin/entries/${e.id}${listKey ? `?${listKey}` : ''}`

  return (
    <AdminPage title="Words" help="Every word contributors have sent, published or not. Drafts stay private to the contributor until they are sent.">
      <FilterTabs
        label="Status" value={status} onChange={(v) => update({ status: v })}
        tabs={[['', 'All'], ['submitted', 'With reviewers', c?.submitted], ['reviewed', 'With editors', c?.reviewed], ['approved', 'Final approval', c?.approved], ['published', 'Published', c?.published], ['archived', 'Archived', c?.archived]]}
      />
      <div className="mt-5 flex gap-3 xl:flex-row max-xl:flex-wrap">
        <SearchInput className="min-w-0 flex-1 xl:min-w-[16rem]" placeholder="Search words" value={q} onChange={setQ} />
        {/* Phones: the other choices stay folded away until they are needed. */}
        <button type="button" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)} className={`h-11 shrink-0 rounded-lg border px-4 text-[15px] sm:hidden ${showFilters || filterCount ? 'border-forest-600 text-forest-700' : 'border-line-strong text-ink-soft'}`}>Filter{filterCount ? ` (${filterCount})` : ''}</button>
        <div className={`w-full gap-3 sm:grid sm:grid-cols-3 xl:w-[39rem] ${showFilters ? 'grid' : 'hidden'}`}>
        <DialectSelect dialects={dialects.data || []} value={get('dialect')} onChange={(v) => update({ dialect: v })} className="h-11" aria-label="Dialect" />
        <SelectInput aria-label="Missing details" className="[&_select]:h-11 [&_select]:py-0" value={get('needs_editorial') ? 'ipa_pos' : get('missing')} onChange={(e) => update({ missing: e.target.value, needs_editorial: '' })}>
          {get('needs_editorial') && <option value="ipa_pos">Without IPA or part of speech</option>}
          {GAPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </SelectInput>
        <SelectInput aria-label="Order" className="[&_select]:h-11 [&_select]:py-0" value={get('ordering')} onChange={(e) => update({ ordering: e.target.value })}>
          <option value="">A to Z</option><option value="recent">Last changed</option><option value="waiting">Waiting longest</option>
        </SelectInput>
        </div>
      </div>

      <div className="mt-6 flex min-h-[2.75rem] items-center gap-4 text-[15px] text-ink-muted">
        {rows.length > 0 && (
          <label className="flex cursor-pointer items-center gap-3 py-2 pl-1"><input type="checkbox" className="h-[18px] w-[18px] accent-forest-600" checked={allOn} onChange={() => setPicked(allOn ? new Set() : new Set(rows.map((e) => e.id)))} aria-label="Select every word on this page" /></label>
        )}
        <span>{data ? plural(data.count, 'word') : ''}</span>
        {filtered && <button type="button" className="underline underline-offset-4 hover:text-ink" onClick={() => { setQ(''); setParams({}, { replace: true }) }}>Clear filters</button>}
      </div>

      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !data && <Spinner />}
      {data && rows.length === 0 && !loading && <EmptyState title="No words match">Try another status or clear the filters.</EmptyState>}
      {rows.length > 0 && (
        <ul className={`divide-y divide-line border-y border-line transition-opacity ${loading ? 'opacity-50' : ''}`}>
          {rows.map((e) => {
            const missing = gaps(e)
            return (
              <li key={e.id} className={`flex ${picked.has(e.id) ? 'bg-forest-50' : 'hover:bg-paper'}`}>
                <label className="flex shrink-0 cursor-pointer items-start py-[1.4rem] pl-1 pr-4"><input type="checkbox" className="h-[18px] w-[18px] accent-forest-600" checked={picked.has(e.id)} onChange={() => toggle(e.id)} aria-label={`Select ${e.headword}`} /></label>
                <Link to={link(e)} className="grid min-w-0 flex-1 gap-x-6 gap-y-1.5 py-[1.15rem] pr-2 focus-visible:ring-inset md:grid-cols-[minmax(0,1.7fr)_minmax(0,1.2fr)_8.5rem] md:items-center lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.1fr)_8.5rem]">
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-baseline gap-x-2.5"><span className="font-serif text-lg font-semibold">{e.headword}</span>{e.ipa && <span className="ipa text-[15px] text-ink-muted">/{e.ipa}/</span>}{e.part_of_speech && <span className="text-sm italic text-ink-muted">{posLabel(e.part_of_speech).toLowerCase()}</span>}</span>
                    <span className="block truncate text-[15px] text-ink-soft">{e.definition_en || e.definition_ms || 'No meaning yet'}</span>
                  </span>
                  <span className="min-w-0 text-sm text-ink-muted"><span className="text-ink-soft md:block">{e.dialect_name}</span><span className="md:hidden">, </span><span className="md:block md:truncate">{e.contributor_name || 'No contributor'}</span></span>
                  <span className="text-sm text-clay-600 md:hidden lg:block">{missing.length ? `Needs ${missing.join(', ')}` : ''}</span>
                  <span className="flex items-center gap-3 md:block"><Stage status={e.status} /><span className="block text-sm text-ink-muted md:pl-4">{ago(e.updated_at)}</span></span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {data && <div className="[&>div]:border-0 [&>div]:px-1"><Pager page={page} count={data.count} onPage={(p) => { update({ page: String(p) }); window.scrollTo(0, 0) }} /></div>}

      {chosen.length > 0 && (
        <div className="fixed inset-x-3 bottom-20 z-40 mx-auto flex max-w-2xl animate-rise-in flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-ink px-4 py-3 text-white shadow-lift sm:px-5 lg:bottom-6 lg:left-64" role="region" aria-label="Selected words">
          <span className="mr-auto text-[15px]">{chosen.length} selected <button type="button" className="ml-2 underline underline-offset-4 opacity-80 hover:opacity-100" onClick={() => setPicked(new Set())}>Clear</button></span>
          <Button variant="secondary" disabled={!toArchive.length} onClick={() => setDialog('archive')}>Archive</Button>
          <Button disabled={!toPublish.length} onClick={() => setDialog('publish')}>Publish</Button>
        </div>
      )}
      <ConfirmDialog
        open={dialog === 'publish'} onClose={() => setDialog('')} onConfirm={() => bulk('publish', toPublish)} loading={busy}
        title={`Publish ${plural(toPublish.length, 'word')}?`} confirmLabel="Publish"
        message={`${toPublish.map((e) => e.headword).slice(0, 8).join(', ')}${toPublish.length > 8 ? ` and ${toPublish.length - 8} more` : ''} will be visible to everyone, whatever stage they are at. Words without a Malay or English meaning are skipped.`}
      />
      <Modal
        open={dialog === 'archive'} onClose={() => setDialog('')} size="sm" title={`Archive ${plural(toArchive.length, 'word')}`}
        footer={<><Button variant="secondary" onClick={() => setDialog('')}>Cancel</Button><Button variant="danger" loading={busy} onClick={() => bulk('archive', toArchive, archiveForm)}>Archive</Button></>}
      >
        <p className="mb-4 text-[15px] text-ink-soft">They disappear from the public dictionary but are kept, and you can restore them.</p>
        <div className="space-y-4">
          <SelectInput label="Reason" value={archiveForm.reason} onChange={(e) => setArchiveForm({ ...archiveForm, reason: e.target.value })}>{ARCHIVE_REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</SelectInput>
          <TextArea label="Notes" rows={3} value={archiveForm.notes} onChange={(e) => setArchiveForm({ ...archiveForm, notes: e.target.value })} />
        </div>
      </Modal>
    </AdminPage>
  )
}
