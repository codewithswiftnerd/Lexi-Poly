import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { AlertTriangle, Eye, FilePlus2, Image as ImageIcon, Mic, Pencil, Plus, Send, Trash2 } from 'lucide-react'
import { api } from '../api/client'
import { useToast } from '../context/ToastContext'
import { useFetch } from '../hooks/useFetch'
import Button from '../components/ui/Button'
import Modal, { ConfirmDialog } from '../components/ui/Modal'
import { TextArea } from '../components/ui/Field'
import { Alert, Badge, EmptyState, ErrorState, PageHeader, Spinner, Tabs } from '../components/ui/misc'
import { formatDate } from '../lib/format'
import { useAuth } from '../context/AuthContext'
import EntryFormModal, { storageKey } from './EntryForm'

function SubmitDialog({ open, onClose, drafts, onDone }) {
  const toast = useToast()
  const complete = drafts.filter((d) => d.is_complete)
  const [selected, setSelected] = useState(() => new Set())
  const [note, setNote] = useState('')
  const [step, setStep] = useState('choose')
  const [busy, setBusy] = useState(false)

  const reset = () => { setSelected(new Set()); setNote(''); setStep('choose') }
  const close = () => { reset(); onClose() }
  const toggle = (id) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const allSelected = complete.length > 0 && complete.every((d) => selected.has(d.id))

  const submit = async () => {
    setBusy(true)
    try {
      const sub = await api.post('/workspace/submit/', { entry_ids: [...selected], note })
      toast(`${sub.entry_count} ${sub.entry_count === 1 ? 'entry' : 'entries'} submitted for review`)
      reset()
      onDone()
    } catch (err) {
      toast(err.message, 'error')
      setStep('choose')
    } finally { setBusy(false) }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title={step === 'confirm' ? 'Confirm submission' : 'Submit entries for review'}
      size="lg"
      footer={step === 'choose' ? (
        <>
          <Button variant="secondary" onClick={close}>Cancel</Button>
          <Button onClick={() => setStep('confirm')} disabled={!selected.size}>Continue ({selected.size})</Button>
        </>
      ) : (
        <>
          <Button variant="secondary" onClick={() => setStep('choose')} disabled={busy}>Back</Button>
          <Button onClick={submit} loading={busy}><Send className="h-4 w-4" /> Yes, submit {selected.size}</Button>
        </>
      )}
    >
      {step === 'choose' ? (
        <div className="space-y-4">
          {complete.length === 0 && <Alert tone="warn">None of your drafts are complete yet. Fill in all required fields and tick the declaration first.</Alert>}
          {complete.length > 0 && (
            <label className="flex items-center gap-3 text-sm font-medium">
              <input type="checkbox" className="h-4 w-4 accent-forest-600" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(complete.map((d) => d.id)))} />
              Select all complete drafts
            </label>
          )}
          <ul className="divide-y divide-line rounded-lg border border-line">
            {drafts.map((d) => (
              <li key={d.id} className="px-4 py-3">
                <label className={`flex items-start gap-3 ${d.is_complete ? 'cursor-pointer' : 'opacity-70'}`}>
                  <input type="checkbox" className="mt-1 h-4 w-4 accent-forest-600" disabled={!d.is_complete} checked={selected.has(d.id)} onChange={() => toggle(d.id)} />
                  <span className="min-w-0 flex-1">
                    <span className="font-serif text-lg font-semibold">{d.headword}</span>
                    <span className="ml-2 text-xs text-ink-faint">{d.dialect_name}</span>
                    {!d.is_complete && <span className="mt-0.5 block text-xs text-clay-600">Missing: {d.missing_fields.join(', ')}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <TextArea label="Note to the administrator (optional)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
        </div>
      ) : (
        <div className="space-y-3 text-sm text-ink-soft">
          <p>You are about to submit <strong className="text-ink">{selected.size}</strong> {selected.size === 1 ? 'entry' : 'entries'} for review.</p>
          <Alert tone="warn">After submission you can no longer edit or delete these entries. They will be checked by an administrator before publication.</Alert>
        </div>
      )}
    </Modal>
  )
}

export default function Workspace() {
  const toast = useToast()
  const { user } = useAuth()
  const navigate = useNavigate()
  const { id: entryId } = useParams()
  const location = useLocation()
  const formOpen = location.pathname === '/workspace/new' || Boolean(entryId)
  const entries = useFetch(() => api.get('/workspace/entries/'), [])
  const wanted = useFetch(() => api.get('/workspace/wanted/'), [])
  const submissions = useFetch(() => api.get('/workspace/submissions/'), [])
  const [tab, setTab] = useState('all')
  const [submitOpen, setSubmitOpen] = useState(false)
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const list = entries.data || []
  const inReview = (s) => ['submitted', 'reviewed', 'approved'].includes(s)
  const counts = useMemo(() => list.reduce((acc, e) => { const k = inReview(e.status) ? 'submitted' : e.status; return { ...acc, [k]: (acc[k] || 0) + 1 } }, {}), [list])
  const drafts = list.filter((e) => e.status === 'draft')
  const shown = tab === 'all' ? list : list.filter((e) => (tab === 'submitted' ? inReview(e.status) : e.status === tab))

  const doDelete = async () => {
    setDeleting(true)
    try {
      await api.del(`/workspace/entries/${toDelete.id}/`)
      try { localStorage.removeItem(storageKey(toDelete.id, user?.id)) } catch { /* ignore */ }
      entries.setData((d) => d.filter((e) => e.id !== toDelete.id))
      toast('Draft deleted')
      setToDelete(null)
    } catch (err) { toast(err.message, 'error') } finally { setDeleting(false) }
  }

  return (
    <div className="container-page py-10 sm:py-14">
      <PageHeader
        title="My workspace"
        subtitle="Add words as drafts, return to them any time, and submit them for review when they are ready."
      />

      {/* Workspace sketch: a large “Add word +” button, the words added below, Submit at the bottom. */}
      <button
        onClick={() => navigate('/workspace/new')}
        className="group mx-auto flex w-full max-w-md items-center justify-between rounded-2xl border-2 border-dashed border-forest-500/60 bg-white px-6 py-5 text-left transition-colors hover:border-forest-600 hover:bg-forest-50"
      >
        <span>
          <span className="block font-serif text-xl font-semibold text-ink">Add word</span>
          <span className="text-sm text-ink-muted">Headword, meanings, example, pictures and pronunciation</span>
        </span>
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-forest-600 text-white transition-transform group-hover:scale-105"><Plus className="h-6 w-6" /></span>
      </button>

      {wanted.data?.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xl font-semibold">Words people are looking for</h2>
          <p className="mb-3 mt-1 text-[15px] text-ink-muted">Visitors searched for these and found nothing. If you know one, press it to start writing.</p>
          <ul className="flex flex-wrap gap-2">
            {wanted.data.map((w) => (
              <li key={w.id}>
                <Link to={`/workspace/new?meaning=${encodeURIComponent(w.text)}${w.dialect ? `&dialect=${w.dialect}` : ''}`} className="block rounded-xl border border-line-strong bg-white px-4 py-2.5 hover:border-forest-600 hover:bg-forest-50">
                  <span className="font-serif text-[17px] font-semibold">{w.text}</span>
                  <span className="block text-sm text-ink-muted">{w.dialect_name || 'Any dialect'}{w.count > 1 ? `, asked ${w.count} times` : ''}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <h2 className="mb-3 mt-10 text-xl font-semibold">Words added</h2>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          ['all', 'All', list.length], ['draft', 'Drafts', counts.draft || 0], ['submitted', 'Submitted', counts.submitted || 0],
          ['published', 'Published', counts.published || 0], ['archived', 'Archived', counts.archived || 0],
        ]}
      />

      <div className="card mt-4">
        {entries.loading && <Spinner />}
        {entries.error && <div className="px-5"><ErrorState error={entries.error} onRetry={entries.reload} /></div>}
        {!entries.loading && !entries.error && shown.length === 0 && (
          <EmptyState icon={FilePlus2} title={tab === 'all' ? 'No words yet' : 'Nothing here'} action={tab === 'all' && <Button onClick={() => navigate('/workspace/new')}>Add your first word</Button>}>
            {tab === 'all' ? 'Start documenting your dialect by adding a word.' : 'No entries with this status.'}
          </EmptyState>
        )}
        <ul className="divide-y divide-line">
          {shown.map((e) => (
            <li key={e.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <Link to={`/workspace/${e.id}`} className="font-serif text-xl font-semibold hover:text-forest-700">{e.headword}</Link>
                  <span className="text-xs text-ink-faint">{e.dialect_name}</span>
                  <Badge status={e.status}>{e.status_display}</Badge>
                </div>
                <p className="mt-1 truncate text-sm text-ink-muted">{e.definition_en || e.definition_ms || 'No definition yet'}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-faint">
                  <span>{e.status === 'draft' ? `Edited ${formatDate(e.updated_at, true)}` : `Submitted ${formatDate(e.submitted_at, true)}`}</span>
                  <span className="inline-flex items-center gap-1"><ImageIcon className="h-3.5 w-3.5" />{e.images.length}</span>
                  <span className="inline-flex items-center gap-1"><Mic className="h-3.5 w-3.5" />{e.audio.length}</span>
                  {e.status === 'draft' && !e.is_complete && (
                    <span className="inline-flex items-center gap-1 text-clay-600"><AlertTriangle className="h-3.5 w-3.5" /> Incomplete: {e.missing_fields.join(', ')}</span>
                  )}
                  {e.status === 'draft' && e.is_complete && <span className="text-forest-600">Ready to submit</span>}
                </div>
              </div>
              <div className="flex gap-1">
                {e.is_editable ? (
                  <>
                    <Button variant="secondary" size="sm" onClick={() => navigate(`/workspace/${e.id}`)}><Pencil className="h-4 w-4" /> Edit</Button>
                    <Button variant="danger-ghost" size="sm" onClick={() => setToDelete(e)} aria-label={`Delete ${e.headword}`}><Trash2 className="h-4 w-4" /></Button>
                  </>
                ) : (
                  <Button variant="ghost" size="sm" onClick={() => navigate(e.status === 'published' ? `/dictionary/${e.dialect}/${e.slug}` : `/workspace/${e.id}`)}><Eye className="h-4 w-4" /> View</Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-8 flex flex-col items-center gap-2">
        <Button size="lg" className="w-full max-w-md" onClick={() => setSubmitOpen(true)} disabled={!drafts.length}>
          <Send className="h-4 w-4" /> Submit{drafts.length ? ` (${drafts.filter((d) => d.is_complete).length} ready of ${drafts.length} drafts)` : ''}
        </Button>
        <p className="text-xs text-ink-muted">{drafts.length ? 'You will be asked to confirm before anything is sent.' : 'Add a word first — drafts appear here until you submit them.'}</p>
      </div>

      {submissions.data?.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-xl font-semibold">Submission history</h2>
          <div className="card divide-y divide-line">
            {submissions.data.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                <span><span className="font-medium">#{s.id}</span> · {s.entry_count} {s.entry_count === 1 ? 'entry' : 'entries'} · {formatDate(s.submitted_at, true)}</span>
                <Badge status={s.status} />
              </div>
            ))}
          </div>
        </section>
      )}

      {formOpen && (
        <EntryFormModal
          key={entryId || 'new'}
          id={entryId}
          onClose={() => navigate('/workspace')}
          onSaved={() => entries.reload()}
        />
      )}
      <SubmitDialog open={submitOpen} onClose={() => setSubmitOpen(false)} drafts={drafts} onDone={() => { setSubmitOpen(false); entries.reload(); submissions.reload() }} />
      <ConfirmDialog
        open={Boolean(toDelete)} onClose={() => setToDelete(null)} onConfirm={doDelete} loading={deleting} danger
        title="Delete draft?" confirmLabel="Delete"
        message={toDelete ? `“${toDelete.headword}” and its images and recordings will be permanently deleted.` : ''}
      />
    </div>
  )
}
