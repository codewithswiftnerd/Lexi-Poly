import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Lock, RotateCcw, Save } from 'lucide-react'
import { api, fieldErrors, uploadFile } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useFetch } from '../hooks/useFetch'
import Button from '../components/ui/Button'
import Modal, { ConfirmDialog } from '../components/ui/Modal'
import { Checkbox, Field, TextArea, TextInput } from '../components/ui/Field'
import { Alert, Badge, ErrorState, Spinner } from '../components/ui/misc'
import DialectSelect from '../components/DialectSelect'
import MediaManager from '../components/MediaManager'

const TEXT_FIELDS = ['dialect', 'headword', 'definition_ms', 'definition_en', 'example_sentence', 'example_ms', 'example_en']
const REQUIRED = {
  dialect: 'Choose a dialect.', headword: 'Enter the word.', definition_ms: 'Enter the Malay definition.',
  definition_en: 'Enter the English definition.', example_sentence: 'Enter an example sentence.',
  example_ms: 'Enter the Malay translation.', example_en: 'Enter the English translation.',
}
const EMPTY = { dialect: '', headword: '', definition_ms: '', definition_en: '', example_sentence: '', example_ms: '', example_en: '', declaration_accepted: false }

let currentUid = 'anon'
export const storageKey = (id, uid = currentUid) => `lexipoly:entry:${uid}:${id || 'new'}`
function readLocal(id) { try { return JSON.parse(localStorage.getItem(storageKey(id)) || 'null') } catch { return null } }
function writeLocal(id, data) { try { localStorage.setItem(storageKey(id), JSON.stringify({ ...data, _savedAt: Date.now() })) } catch { /* quota */ } }
function clearLocal(id) { try { localStorage.removeItem(storageKey(id)) } catch { /* ignore */ } }

function pick(entry) {
  const out = { ...EMPTY }
  Object.keys(EMPTY).forEach((k) => { out[k] = entry?.[k] ?? EMPTY[k] })
  return out
}
const same = (a, b) => Object.keys(EMPTY).every((k) => (a?.[k] ?? '') === (b?.[k] ?? ''))

/**
 * Lexical entry pop-up (workspace sketch, page 2): Dialect [select], Headword, … with Cancel / Add.
 * Opened from the workspace at /workspace/new or /workspace/:id so it survives a refresh.
 */
export default function EntryFormModal({ id, onClose, onSaved }) {
  const isNew = !id
  const navigate = useNavigate()
  const toast = useToast()
  const { user } = useAuth()
  const [params] = useSearchParams()
  currentUid = user?.id ?? 'anon'
  const myDialects = useFetch(() => api.get('/contributors/my-dialects/'), [])
  const loaded = useFetch(() => (isNew ? Promise.resolve(null) : api.get(`/workspace/entries/${id}/`)), [id])

  const [form, setForm] = useState(EMPTY)
  const [serverForm, setServerForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [restored, setRestored] = useState(false)
  const [saving, setSaving] = useState('')
  const [images, setImages] = useState([])
  const [audio, setAudio] = useState([])
  const [removeTarget, setRemoveTarget] = useState(null)
  const ready = useRef(false)

  // Initialise from server, then overlay any unsaved local changes (refresh/close-safe).
  useEffect(() => {
    if (!isNew && !loaded.data) return
    // Opened from "Words people are looking for": start with the word that was asked for.
    const base = isNew ? { ...EMPTY, definition_en: params.get('meaning') || '', dialect: params.get('dialect') || '' } : pick(loaded.data)
    const local = readLocal(id)
    const editable = isNew || loaded.data?.is_editable
    if (editable && local && !same(local, base)) {
      setForm(pick(local))
      setRestored(true)
    } else {
      setForm(base)
    }
    setServerForm(base)
    if (loaded.data) {
      setImages(loaded.data.images.map((i) => ({ key: `s${i.id}`, id: i.id, url: i.url, caption: i.caption })))
      setAudio(loaded.data.audio.map((a) => ({ key: `s${a.id}`, id: a.id, url: a.url, label: a.label })))
    }
    ready.current = true
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded.data, isNew])

  // Default the dialect when the contributor has exactly one.
  useEffect(() => {
    if (isNew && !form.dialect && myDialects.data?.length === 1) setForm((f) => ({ ...f, dialect: myDialects.data[0].slug }))
  }, [isNew, myDialects.data, form.dialect])

  const editable = isNew || Boolean(loaded.data?.is_editable)
  const dirty = !same(form, serverForm)

  // Autosave typing to localStorage.
  useEffect(() => {
    if (!ready.current || !editable) return undefined
    const t = setTimeout(() => { if (dirty) writeLocal(id, form); else clearLocal(id) }, 400)
    return () => clearTimeout(t)
  }, [form, dirty, editable, id])

  // Warn before leaving with unsaved changes or uploads in progress.
  useEffect(() => {
    const busy = dirty || images.some((i) => i.uploading) || audio.some((a) => a.uploading)
    const handler = (e) => { if (busy) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty, images, audio])

  // Revoke local preview URLs on unmount.
  const previews = useRef([])
  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL(u)), [])
  const preview = (file) => { const u = URL.createObjectURL(file); previews.current.push(u); return u }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const validate = (full) => {
    const v = {}
    const keys = full ? Object.keys(REQUIRED) : ['dialect', 'headword']
    keys.forEach((k) => { if (!String(form[k] || '').trim()) v[k] = REQUIRED[k] })
    if (full && !form.declaration_accepted) v.declaration_accepted = 'Please confirm the declaration.'
    return v
  }

  async function uploadQueued(entryId) {
    let failed = 0
    for (const img of images.filter((i) => i.file)) {
      try { await uploadFile(`/workspace/entries/${entryId}/images/`, 'image', img.file, { caption: img.caption || '' }) } catch (err) { failed += 1; toast(err.message, 'error') }
    }
    for (const a of audio.filter((x) => x.file)) {
      try { await uploadFile(`/workspace/entries/${entryId}/audio/`, 'audio', a.file, { label: a.label || '' }) } catch (err) { failed += 1; toast(err.message, 'error') }
    }
    return failed
  }

  const save = async (full) => {
    const v = validate(full)
    setErrors(v)
    if (Object.keys(v).length) { toast(full ? 'Please complete the required fields.' : 'A dialect and headword are needed to save a draft.', 'error'); return }
    setSaving(full ? 'add' : 'later')
    try {
      const payload = { ...form }
      TEXT_FIELDS.forEach((k) => { payload[k] = String(payload[k] || '').trim() })
      const saved = isNew ? await api.post('/workspace/entries/', payload) : await api.patch(`/workspace/entries/${id}/`, payload)
      clearLocal(isNew ? null : id)
      let failed = 0
      if (isNew) failed = await uploadQueued(saved.id)
      setServerForm(pick(saved))
      if (failed) {
        toast('Draft saved, but some files did not upload. You can add them again.', 'error')
        onSaved?.()
        navigate(`/workspace/${saved.id}`, { replace: true })
        return
      }
      toast(full ? `“${saved.headword}” added to your workspace` : 'Draft saved')
      onSaved?.()
      onClose()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast(err.message, 'error')
    } finally { setSaving('') }
  }

  // ---- media handlers: queue for new entries, upload immediately for existing drafts ----
  const addImage = async (file) => {
    const key = `l${Math.random().toString(36).slice(2)}`
    if (isNew) { setImages((l) => [...l, { key, file, url: preview(file) }]); return }
    setImages((l) => [...l, { key, url: preview(file), uploading: true }])
    try {
      const img = await uploadFile(`/workspace/entries/${id}/images/`, 'image', file)
      setImages((l) => l.map((i) => (i.key === key ? { key: `s${img.id}`, id: img.id, url: img.url } : i)))
    } catch (err) {
      setImages((l) => l.filter((i) => i.key !== key))
      toast(err.message, 'error')
    }
  }
  const addAudio = async (file) => {
    const key = `l${Math.random().toString(36).slice(2)}`
    const label = file.name.startsWith('recording-') ? 'Recorded pronunciation' : file.name
    if (isNew) { setAudio((l) => [...l, { key, file, url: preview(file), label }]); return }
    setAudio((l) => [...l, { key, url: preview(file), label, uploading: true }])
    try {
      const a = await uploadFile(`/workspace/entries/${id}/audio/`, 'audio', file, { label })
      setAudio((l) => l.map((x) => (x.key === key ? { key: `s${a.id}`, id: a.id, url: a.url, label: a.label } : x)))
    } catch (err) {
      setAudio((l) => l.filter((x) => x.key !== key))
      toast(err.message, 'error')
    }
  }
  const confirmRemove = async () => {
    const { kind, item } = removeTarget
    try {
      if (item.id) await api.del(`/workspace/${kind === 'image' ? 'images' : 'audio'}/${item.id}/`)
      if (kind === 'image') setImages((l) => l.filter((i) => i.key !== item.key))
      else setAudio((l) => l.filter((a) => a.key !== item.key))
    } catch (err) { toast(err.message, 'error') }
    setRemoveTarget(null)
  }

  const discardLocal = () => { clearLocal(isNew ? null : id); setForm(serverForm); setRestored(false) }

  const missing = useMemo(() => Object.keys(validate(true)).length, [form]) // eslint-disable-line react-hooks/exhaustive-deps

  const entry = loaded.data
  const title = isNew ? 'Add a word' : (entry ? `${entry.headword}` : 'Word')

  let body
  if (!isNew && loaded.loading) body = <Spinner />
  else if (!isNew && loaded.error) body = <ErrorState error={loaded.error} onRetry={loaded.reload} />
  else body = (
    <form id="entry-form" onSubmit={(e) => { e.preventDefault(); save(true) }} noValidate className="space-y-6">
      {entry && <div className="flex items-center gap-2 text-sm text-ink-muted"><Badge status={entry.status} /> {entry.is_editable ? 'Draft — only you can see this.' : ''}</div>}
      {!editable && entry && (
        <Alert tone="info" title="This entry is locked">
          It was submitted on {new Date(entry.submitted_at).toLocaleString()} and can no longer be changed. An administrator will review it.
        </Alert>
      )}
      {restored && editable && (
        <Alert tone="warn" title="Unsaved changes restored">
          We recovered text you typed earlier but didn't save. <button type="button" onClick={discardLocal} className="ml-1 inline-flex items-center gap-1 font-medium underline"><RotateCcw className="h-3.5 w-3.5" /> Discard them</button>
        </Alert>
      )}
      {myDialects.data && myDialects.data.length === 0 && isNew && <Alert tone="warn">You are not approved for any active dialect yet.</Alert>}

      <fieldset disabled={!editable} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Dialect" required error={errors.dialect}>
            <DialectSelect
              dialects={myDialects.data || (entry ? [{ slug: entry.dialect, name: entry.dialect_name, cluster_name: '' }] : [])}
              value={form.dialect} onChange={(v) => setForm((f) => ({ ...f, dialect: v }))} allowAll={false}
              className={errors.dialect ? 'input-error' : ''} aria-label="Dialect"
            />
          </Field>
          <TextInput label="Headword" required value={form.headword} onChange={set('headword')} error={errors.headword} placeholder="The word itself" className="[&_input]:font-serif [&_input]:text-lg" maxLength={200} />
        </div>
        <TextArea label="Definition in Malay" required rows={2} value={form.definition_ms} onChange={set('definition_ms')} error={errors.definition_ms} maxLength={4000} />
        <TextArea label="Definition in English" required rows={2} value={form.definition_en} onChange={set('definition_en')} error={errors.definition_en} maxLength={4000} />
        <TextArea label="Example sentence" required rows={2} value={form.example_sentence} onChange={set('example_sentence')} error={errors.example_sentence} hint="A natural sentence in the dialect that uses this word." maxLength={2000} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextArea label="Malay translation of example" required rows={2} value={form.example_ms} onChange={set('example_ms')} error={errors.example_ms} maxLength={2000} />
          <TextArea label="English translation of example" required rows={2} value={form.example_en} onChange={set('example_en')} error={errors.example_en} maxLength={2000} />
        </div>
      </fieldset>

      <section className="rounded-xl border border-line bg-paper p-4 sm:p-5">
        <p className="mb-4 text-sm text-ink-muted">{isNew ? 'Pictures and recordings are uploaded when you click Add.' : 'Files upload as soon as you add them.'}</p>
        <MediaManager
          images={images} audio={audio} disabled={!editable}
          onAddImage={addImage} onAddAudio={addAudio}
          onRemoveImage={(item) => (item.id ? setRemoveTarget({ kind: 'image', item }) : setImages((l) => l.filter((i) => i.key !== item.key)))}
          onRemoveAudio={(item) => (item.id ? setRemoveTarget({ kind: 'audio', item }) : setAudio((l) => l.filter((a) => a.key !== item.key)))}
        />
      </section>

      {(entry?.ipa || entry?.part_of_speech) && (
        <section className="text-sm">
          {entry.ipa && <p><span className="text-ink-muted">IPA:</span> <span className="ipa">/{entry.ipa}/</span></p>}
          {entry.part_of_speech && <p><span className="text-ink-muted">Part of speech:</span> {entry.part_of_speech}</p>}
        </section>
      )}

      {editable && (
        <>
          <Checkbox
            label="Declaration"
            description="I confirm that this word and example are, to the best of my knowledge, accurate for the dialect selected, that I have the right to share any images and recordings I upload, and that Pikamus may publish them in its dictionary with credit to me."
            checked={form.declaration_accepted}
            onChange={(e) => setForm((f) => ({ ...f, declaration_accepted: e.target.checked }))}
            error={errors.declaration_accepted}
          />
          <p className="text-xs text-ink-muted">IPA pronunciation and part of speech are completed later by the editorial team.</p>
        </>
      )}
      {!editable && entry && <p className="flex items-center gap-2 text-sm text-ink-muted"><Lock className="h-4 w-4" /> Read-only</p>}
    </form>
  )

  const footer = editable ? (
    <>
      <span className="mr-auto self-center text-xs text-ink-muted">{missing ? `${missing} required item${missing === 1 ? '' : 's'} left` : 'All required fields complete'}{dirty ? ' · unsaved text kept on this device' : ''}</span>
      <Button variant="ghost" onClick={onClose} disabled={Boolean(saving)}>Cancel</Button>
      <Button variant="secondary" onClick={() => save(false)} loading={saving === 'later'} disabled={Boolean(saving)}><Save className="h-4 w-4" /> Save for later</Button>
      <Button type="submit" form="entry-form" loading={saving === 'add'} disabled={Boolean(saving)}>{isNew ? 'Add' : 'Save'}</Button>
    </>
  ) : <Button variant="secondary" onClick={onClose}>Close</Button>

  return (
    <>
      <Modal open onClose={onClose} title={title} size="lg" footer={footer}>{body}</Modal>
      <ConfirmDialog
        open={Boolean(removeTarget)} onClose={() => setRemoveTarget(null)} onConfirm={confirmRemove} danger
        title={`Remove ${removeTarget?.kind === 'image' ? 'image' : 'recording'}?`} confirmLabel="Remove"
        message="This file will be deleted from the entry."
      />
    </>
  )
}
