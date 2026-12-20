import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Archive, ArrowLeft, ExternalLink, RotateCcw, Send } from 'lucide-react'
import { api, fieldErrors, uploadFile } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useFetch } from '../../hooks/useFetch'
import Button from '../../components/ui/Button'
import Modal, { ConfirmDialog } from '../../components/ui/Modal'
import { Field, SelectInput, TextArea, TextInput } from '../../components/ui/Field'
import { Alert, Badge, ErrorState, Spinner } from '../../components/ui/misc'
import DialectSelect from '../../components/DialectSelect'
import MediaManager from '../../components/MediaManager'
import { ARCHIVE_REASONS, POS_OPTIONS, formatDate } from '../../lib/format'

const IPA_SYMBOLS = ['ə', 'ɨ', 'ɛ', 'ɔ', 'ɪ', 'ʊ', 'ʌ', 'æ', 'ɑ', 'ŋ', 'ɲ', 'ʔ', 'ʃ', 'ʒ', 'tʃ', 'dʒ', 'ɡ', 'ɣ', 'β', 'ɾ', 'ʎ', 'ː', 'ˈ', 'ˌ', '.', '̃']
const FIELDS = ['dialect', 'headword', 'ipa', 'part_of_speech', 'definition_ms', 'definition_en', 'example_sentence', 'example_ms', 'example_en', 'editor_notes']
const EMPTY = Object.fromEntries(FIELDS.map((f) => [f, '']))

function IpaInput({ value, onChange, error }) {
  const ref = useRef(null)
  const insert = (sym) => {
    const el = ref.current
    const start = el?.selectionStart ?? value.length
    const end = el?.selectionEnd ?? value.length
    const next = value.slice(0, start) + sym + value.slice(end)
    onChange(next)
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(start + sym.length, start + sym.length) })
  }
  return (
    <Field label="IPA pronunciation" error={error} hint="Without slashes, e.g. ˈba.ʔɨŋ">
      <input ref={ref} aria-label="IPA pronunciation" className={`input ipa text-lg ${error ? 'input-error' : ''}`} value={value} onChange={(e) => onChange(e.target.value)} maxLength={200} spellCheck={false} />
      <div className="mt-2 flex flex-wrap gap-1" aria-label="Insert IPA symbol">
        {IPA_SYMBOLS.map((s) => (
          <button key={s} type="button" onClick={() => insert(s)} className="ipa h-8 min-w-[2rem] rounded-md border border-line bg-white px-1.5 text-[15px] hover:border-forest-500 hover:text-forest-700">
            {s === '̃' ? '◌̃' : s}
          </button>
        ))}
      </div>
    </Field>
  )
}

export default function EntryEdit() {
  const { id } = useParams()
  const isNew = !id
  const navigate = useNavigate()
  const toast = useToast()
  const dialects = useFetch(() => api.get('/admin/dialects/'), [])
  const loaded = useFetch(() => (isNew ? Promise.resolve(null) : api.get(`/admin/entries/${id}/`)), [id])
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [acting, setActing] = useState('')
  const [images, setImages] = useState([])
  const [audio, setAudio] = useState([])
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [archiveForm, setArchiveForm] = useState({ reason: 'rejected', notes: '' })
  const [publishOpen, setPublishOpen] = useState(false)
  const [removeTarget, setRemoveTarget] = useState(null)

  const entry = loaded.data
  const apply = (e) => {
    setForm(Object.fromEntries(FIELDS.map((f) => [f, e[f] ?? ''])))
    setImages(e.images.map((i) => ({ key: `s${i.id}`, id: i.id, url: i.url, caption: i.caption })))
    setAudio(e.audio.map((a) => ({ key: `s${a.id}`, id: a.id, url: a.url, label: a.label })))
  }
  useEffect(() => { if (entry) apply(entry) }, [entry])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const save = async (e) => {
    e?.preventDefault()
    const v = {}
    if (!form.dialect) v.dialect = 'Choose a dialect.'
    if (!form.headword.trim()) v.headword = 'Headword is required.'
    setErrors(v)
    if (Object.keys(v).length) return null
    setSaving(true)
    try {
      const payload = { ...form, ipa: form.ipa.trim().replace(/^[/[]|[/\]]$/g, '') }
      if (isNew) {
        const created = await api.post('/admin/entries/', payload)
        for (const img of images.filter((i) => i.file)) {
          try { await uploadFile(`/admin/entries/${created.id}/images/`, 'image', img.file) } catch (err) { toast(err.message, 'error') }
        }
        for (const a of audio.filter((x) => x.file)) {
          try { await uploadFile(`/admin/entries/${created.id}/audio/`, 'audio', a.file, { label: a.label }) } catch (err) { toast(err.message, 'error') }
        }
        toast('Entry created')
        navigate(`/admin/entries/${created.id}`, { replace: true })
        return created
      }
      const updated = await api.patch(`/admin/entries/${id}/`, payload)
      loaded.setData(updated)
      toast('Changes saved')
      return updated
    } catch (err) {
      setErrors(fieldErrors(err))
      toast(err.message, 'error')
      return null
    } finally { setSaving(false) }
  }

  const act = async (action, body = {}) => {
    setActing(action)
    try {
      if (action === 'publish') {
        const saved = await save()
        if (!saved) return
      }
      const updated = await api.post(`/admin/entries/${id}/${action}/`, body)
      loaded.setData(updated)
      toast({ publish: 'Entry published', archive: 'Entry archived', restore: 'Entry restored' }[action])
      setArchiveOpen(false)
      setPublishOpen(false)
    } catch (err) { toast(err.message, 'error') } finally { setActing('') }
  }

  const addImage = async (file) => {
    const key = `l${Math.random().toString(36).slice(2)}`
    const url = URL.createObjectURL(file)
    if (isNew) { setImages((l) => [...l, { key, file, url }]); return }
    setImages((l) => [...l, { key, url, uploading: true }])
    try {
      const img = await uploadFile(`/admin/entries/${id}/images/`, 'image', file)
      setImages((l) => l.map((i) => (i.key === key ? { key: `s${img.id}`, id: img.id, url: img.url } : i)))
    } catch (err) { setImages((l) => l.filter((i) => i.key !== key)); toast(err.message, 'error') }
  }
  const addAudio = async (file) => {
    const key = `l${Math.random().toString(36).slice(2)}`
    const url = URL.createObjectURL(file)
    const label = file.name.startsWith('recording-') ? 'Recorded pronunciation' : file.name
    if (isNew) { setAudio((l) => [...l, { key, file, url, label }]); return }
    setAudio((l) => [...l, { key, url, label, uploading: true }])
    try {
      const a = await uploadFile(`/admin/entries/${id}/audio/`, 'audio', file, { label })
      setAudio((l) => l.map((x) => (x.key === key ? { key: `s${a.id}`, id: a.id, url: a.url, label: a.label } : x)))
    } catch (err) { setAudio((l) => l.filter((x) => x.key !== key)); toast(err.message, 'error') }
  }
  const removeMedia = async () => {
    const { kind, item } = removeTarget
    try {
      if (item.id) await api.del(`/admin/${kind === 'image' ? 'images' : 'audio'}/${item.id}/`)
      if (kind === 'image') setImages((l) => l.filter((i) => i.key !== item.key))
      else setAudio((l) => l.filter((a) => a.key !== item.key))
    } catch (err) { toast(err.message, 'error') }
    setRemoveTarget(null)
  }

  if (!isNew && loaded.loading) return <Spinner />
  if (!isNew && loaded.error) return <ErrorState error={loaded.error} onRetry={loaded.reload} />

  const status = entry?.status
  const inReview = ['submitted', 'reviewed', 'approved'].includes(status)
  const credit = entry?.contributor_credit

  return (
    <div className="max-w-4xl">
      <Link to="/admin/entries" className="mb-5 inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="h-4 w-4" /> All entries</Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold">{isNew ? 'New entry' : entry.headword}</h1>
          {!isNew && <p className="mt-1 text-sm text-ink-muted">{entry.dialect_name} · updated {formatDate(entry.updated_at, true)}</p>}
        </div>
        {!isNew && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge status={status}>{entry.status_display}</Badge>
            {status === 'published' && (
              <Button as={Link} to={`/dictionary/${entry.dialect}/${entry.slug}`} variant="ghost" size="sm" target="_blank"><ExternalLink className="h-4 w-4" /> View public page</Button>
            )}
          </div>
        )}
      </div>

      {!isNew && entry.missing_fields.length > 0 && inReview && (
        <Alert tone="warn" className="mb-5">Missing: {entry.missing_fields.join(', ')}</Alert>
      )}
      {isNew && <Alert className="mb-5">Entries created here are attributed to you and start as “Submitted”. Publish them when ready.</Alert>}

      <form onSubmit={save} className="space-y-6" noValidate>
        <section className="card space-y-5 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Dialect" required error={errors.dialect}>
              <DialectSelect dialects={dialects.data || []} value={form.dialect} onChange={(v) => setForm((f) => ({ ...f, dialect: v }))} allowAll={false} aria-label="Dialect" />
            </Field>
            <TextInput label="Headword" required value={form.headword} onChange={set('headword')} error={errors.headword} className="[&_input]:font-serif [&_input]:text-lg" maxLength={200} />
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_14rem]">
            <IpaInput value={form.ipa} onChange={(v) => setForm((f) => ({ ...f, ipa: v }))} error={errors.ipa} />
            <SelectInput label="Part of speech" value={form.part_of_speech} onChange={set('part_of_speech')} error={errors.part_of_speech}>
              {POS_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </SelectInput>
          </div>
          <TextArea label="Definition in Malay" rows={2} value={form.definition_ms} onChange={set('definition_ms')} error={errors.definition_ms} />
          <TextArea label="Definition in English" rows={2} value={form.definition_en} onChange={set('definition_en')} error={errors.definition_en} />
        </section>

        <section className="card space-y-5 p-6">
          <TextArea label="Example sentence" rows={2} value={form.example_sentence} onChange={set('example_sentence')} error={errors.example_sentence} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextArea label="Malay translation" rows={2} value={form.example_ms} onChange={set('example_ms')} error={errors.example_ms} />
            <TextArea label="English translation" rows={2} value={form.example_en} onChange={set('example_en')} error={errors.example_en} />
          </div>
        </section>

        <section className="card p-6">
          <MediaManager
            images={images} audio={audio} onAddImage={addImage} onAddAudio={addAudio}
            onRemoveImage={(item) => (item.id ? setRemoveTarget({ kind: 'image', item }) : setImages((l) => l.filter((i) => i.key !== item.key)))}
            onRemoveAudio={(item) => (item.id ? setRemoveTarget({ kind: 'audio', item }) : setAudio((l) => l.filter((a) => a.key !== item.key)))}
          />
        </section>

        <section className="card p-6">
          <TextArea label="Editorial notes (internal)" rows={2} value={form.editor_notes} onChange={set('editor_notes')} hint="Only visible to administrators." />
        </section>

        <div className="sticky bottom-0 -mx-4 flex flex-wrap justify-end gap-2 border-t border-line bg-paper/95 px-4 py-3 backdrop-blur-sm sm:mx-0 sm:rounded-xl sm:border">
          {!isNew && status === 'archived' && (
            <>
              <Button variant="secondary" onClick={() => act('restore', { to_status: 'submitted' })} loading={acting === 'restore'}><RotateCcw className="h-4 w-4" /> Restore for review</Button>
              <Button variant="secondary" onClick={() => act('restore', { to_status: 'published' })} disabled={Boolean(acting)}>Restore & publish</Button>
            </>
          )}
          {!isNew && (inReview || status === 'published') && (
            <Button variant="danger-ghost" onClick={() => { setArchiveForm({ reason: inReview ? 'rejected' : 'withdrawn', notes: '' }); setArchiveOpen(true) }}>
              <Archive className="h-4 w-4" /> {inReview ? 'Reject / archive' : 'Archive'}
            </Button>
          )}
          <Button type="submit" variant={inReview ? 'secondary' : 'primary'} loading={saving && !acting}>{isNew ? 'Create entry' : 'Save changes'}</Button>
          {!isNew && inReview && (
            <Button onClick={() => setPublishOpen(true)} disabled={saving}><Send className="h-4 w-4" /> Save & publish</Button>
          )}
        </div>
      </form>

      {!isNew && (
        <section className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="card p-5 text-sm">
            <h2 className="mb-2 font-sans text-xs font-semibold uppercase tracking-wider text-ink-muted">Contributor</h2>
            <p className="font-medium">{credit?.name || entry.contributor_name || '—'}</p>
            {entry.contributor_email && <p className="text-ink-muted">{entry.contributor_email}</p>}
            {credit?.village && <p className="text-ink-muted">{credit.village}{credit.district ? `, ${credit.district}` : ''}</p>}
            {credit?.helpers?.map((h) => <p key={h.name} className="text-ink-muted">Helper: {h.name} ({h.relationship})</p>)}
            <p className="mt-2 text-ink-muted">Declaration: {entry.declaration_accepted ? 'accepted' : 'not accepted'}</p>
          </div>
          <div className="card p-5 text-sm">
            <h2 className="mb-2 font-sans text-xs font-semibold uppercase tracking-wider text-ink-muted">History</h2>
            <p>Created {formatDate(entry.created_at, true)}</p>
            {entry.submitted_at && <p>Submitted {formatDate(entry.submitted_at, true)}{entry.submission && <> · <Link className="text-forest-700 hover:underline" to="/admin/submissions">submission #{entry.submission}</Link></>}</p>}
            {entry.published_at && <p>Published {formatDate(entry.published_at, true)}</p>}
            {entry.archive_records.map((r) => (
              <p key={r.id} className="mt-1 text-ink-muted">
                Archived {formatDate(r.created_at, true)} — {r.reason_display}{r.notes ? `: ${r.notes}` : ''}{r.restored_at ? ` (restored ${formatDate(r.restored_at)})` : ''}
              </p>
            ))}
          </div>
        </section>
      )}

      <Modal
        open={archiveOpen} onClose={() => setArchiveOpen(false)} size="sm" title="Archive entry"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setArchiveOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => act('archive', archiveForm)} loading={acting === 'archive'}>Archive</Button>
          </>
        )}
      >
        <p className="mb-4 text-sm text-ink-soft">Archived entries are hidden from the public dictionary but never deleted. You can restore them later.</p>
        <div className="space-y-4">
          <SelectInput label="Reason" value={archiveForm.reason} onChange={(e) => setArchiveForm({ ...archiveForm, reason: e.target.value })}>
            {ARCHIVE_REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </SelectInput>
          <TextArea label="Notes" rows={3} value={archiveForm.notes} onChange={(e) => setArchiveForm({ ...archiveForm, notes: e.target.value })} />
        </div>
      </Modal>
      <ConfirmDialog
        open={publishOpen} onClose={() => setPublishOpen(false)} onConfirm={() => act('publish')} loading={acting === 'publish'}
        title="Publish this entry?" confirmLabel="Publish"
        message={`“${form.headword}” will be saved and become visible in the public dictionary.${!form.ipa || !form.part_of_speech ? ' Note: IPA or part of speech is still empty.' : ''}`}
      />
      <ConfirmDialog open={Boolean(removeTarget)} onClose={() => setRemoveTarget(null)} onConfirm={removeMedia} danger title="Remove file?" confirmLabel="Remove" message="This file will be deleted from the entry." />
    </div>
  )
}
