import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ChevronLeft, ChevronRight, Keyboard } from 'lucide-react'
import { api, fieldErrors, uploadFile } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useFetch } from '../../hooks/useFetch'
import Button from '../../components/ui/Button'
import Modal, { ConfirmDialog } from '../../components/ui/Modal'
import { Field, SelectInput, TextArea, TextInput } from '../../components/ui/Field'
import { Stage } from '../../components/admin/kit'
import { ErrorState, Spinner } from '../../components/ui/misc'
import DialectSelect from '../../components/DialectSelect'
import MediaManager from '../../components/MediaManager'
import { ARCHIVE_REASONS, IN_REVIEW, POS_OPTIONS, STAGES, formatDate } from '../../lib/format'

const IPA_SYMBOLS = ['ə', 'ɨ', 'ɛ', 'ɔ', 'ɪ', 'ʊ', 'ʌ', 'æ', 'ɑ', 'ŋ', 'ɲ', 'ʔ', 'ʃ', 'ʒ', 'tʃ', 'dʒ', 'ɡ', 'ɣ', 'β', 'ɾ', 'ʎ', 'ː', 'ˈ', 'ˌ', '.', '̃']
const FIELDS = ['dialect', 'headword', 'ipa', 'part_of_speech', 'definition_ms', 'definition_en', 'example_sentence', 'example_ms', 'example_en', 'editor_notes']
const EMPTY = Object.fromEntries(FIELDS.map((f) => [f, '']))
const fromEntry = (e) => Object.fromEntries(FIELDS.map((f) => [f, e[f] ?? '']))
const IPA_NAMES = { 'ː': 'long', 'ˈ': 'main stress', 'ˌ': 'second stress', '.': 'syllable break', '̃': 'nasal' }

function IpaInput({ value, onChange, error }) {
  const ref = useRef(null)
  const [keys, setKeys] = useState(false)
  const insert = (sym) => {
    const el = ref.current
    const start = el?.selectionStart ?? value.length
    const end = el?.selectionEnd ?? value.length
    const next = value.slice(0, start) + sym + value.slice(end)
    onChange(next)
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(start + sym.length, start + sym.length) })
  }
  return (
    <Field label="IPA pronunciation" error={error}>
      <div className="flex gap-2">
        <input ref={ref} aria-label="IPA pronunciation" className={`input ipa text-lg ${error ? 'input-error' : ''}`} value={value} onChange={(e) => onChange(e.target.value)} maxLength={200} spellCheck={false} placeholder="without slashes" />
        <button type="button" onClick={() => setKeys((v) => !v)} aria-expanded={keys} className={`flex shrink-0 items-center gap-2 rounded-lg border px-3 text-[15px] ${keys ? 'border-forest-600 bg-forest-50 text-forest-700' : 'border-line-strong text-ink-soft hover:bg-paper-deep'}`}>
          <Keyboard className="h-5 w-5" /> Symbols
        </button>
      </div>
      {keys && (
        <div className="mt-2 flex animate-fade-in flex-wrap gap-1.5 rounded-lg bg-paper p-2.5" role="group" aria-label="Insert IPA symbol">
          {IPA_SYMBOLS.map((s) => (
            <button key={s} type="button" onClick={() => insert(s)} title={IPA_NAMES[s]} aria-label={IPA_NAMES[s] || s} className="ipa h-10 min-w-[2.5rem] rounded-md border border-line bg-white px-2 text-lg hover:border-forest-500 hover:text-forest-700">
              {s === '̃' ? '◌̃' : s}
            </button>
          ))}
        </div>
      )}
    </Field>
  )
}

function Section({ title, help, children }) {
  return (
    <section className="border-t border-line py-8 first:border-t-0 first:pt-0">
      <h2 className="text-lg font-semibold">{title}</h2>
      {help && <p className="mt-0.5 text-[15px] text-ink-muted">{help}</p>}
      <div className="mt-5 space-y-6">{children}</div>
    </section>
  )
}

/** Where this word is on its way to being published. */
function WordStage({ status }) {
  const at = STAGES.findIndex(([k]) => k === status)
  if (at < 0) return <Stage status={status} className="text-[15px]" />
  return (
    <ol>
      {STAGES.map(([key, label], i) => (
        <li key={key} className="relative flex items-center gap-3 pb-3 last:pb-0" aria-current={i === at ? 'step' : undefined}>
          {i < STAGES.length - 1 && <span className={`absolute left-[7px] top-4 h-full w-0.5 ${i < at ? 'bg-forest-600' : 'bg-line-strong'}`} aria-hidden />}
          <span className={`relative h-4 w-4 shrink-0 rounded-full border-2 ${i < at || (i === at && key === 'published') ? 'border-forest-600 bg-forest-600' : i === at ? 'border-forest-600 bg-white ring-4 ring-forest-100' : 'border-line-strong bg-white'}`} aria-hidden />
          <span className={`text-[15px] ${i === at ? 'font-medium text-ink' : 'text-ink-muted'}`}>{label}</span>
        </li>
      ))}
    </ol>
  )
}

export default function EntryEdit() {
  const { id } = useParams()
  const { refreshStats } = useOutletContext()
  const [params] = useSearchParams()
  const listKey = params.toString()
  const isNew = !id
  const navigate = useNavigate()
  const toast = useToast()
  const dialects = useFetch(() => api.get('/admin/dialects/'), [])
  const loaded = useFetch(() => (isNew ? Promise.resolve(null) : api.get(`/admin/entries/${id}/`)), [id])
  // The words before and after this one in the list we came from.
  const near = useFetch(() => (isNew ? Promise.resolve(null) : api.get(`/admin/entries/${id}/neighbours/`, Object.fromEntries(params))), [id, listKey])
  const blank = isNew ? { ...EMPTY, dialect: params.get('dialect') || '', definition_en: params.get('meaning') || '' } : EMPTY
  const [form, setForm] = useState(blank)
  const [base, setBase] = useState(blank)
  const [leaveTo, setLeaveTo] = useState(null)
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
    setForm(fromEntry(e))
    setBase(fromEntry(e))
    setImages(e.images.map((i) => ({ key: `s${i.id}`, id: i.id, url: i.url, caption: i.caption })))
    setAudio(e.audio.map((a) => ({ key: `s${a.id}`, id: a.id, url: a.url, label: a.label })))
  }
  useEffect(() => { if (entry) { apply(entry); setErrors({}) } }, [entry])

  const dirty = FIELDS.some((f) => form[f] !== base[f]) || (isNew && (images.length > 0 || audio.length > 0))
  const uploading = [...images, ...audio].some((m) => m.uploading)

  // Never lose typing: ask before any link on the page, or closing the tab, throws it away.
  useEffect(() => {
    if (!dirty && !uploading) return undefined
    const onUnload = (e) => { e.preventDefault(); e.returnValue = '' }
    const onClick = (e) => {
      const a = e.target.closest?.('a[href]')
      if (!a || a.target === '_blank' || a.origin !== window.location.origin || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return
      e.preventDefault()
      e.stopPropagation()
      setLeaveTo(a.pathname + a.search)
    }
    window.addEventListener('beforeunload', onUnload)
    document.addEventListener('click', onClick, true)
    return () => { window.removeEventListener('beforeunload', onUnload); document.removeEventListener('click', onClick, true) }
  }, [dirty, uploading])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const save = async (e, quiet = false) => {
    e?.preventDefault()
    const v = {}
    if (!form.dialect) v.dialect = 'Choose a dialect.'
    if (!form.headword.trim()) v.headword = 'Headword is required.'
    setErrors(v)
    if (Object.keys(v).length) { toast('A word needs a dialect and a headword before it can be saved.', 'error'); return null }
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
        toast('Word added. It is not public until you publish it.')
        setBase(form)
        navigate(`/admin/entries/${created.id}`, { replace: true })
        return created
      }
      const updated = await api.patch(`/admin/entries/${id}/`, payload)
      loaded.setData(updated)
      if (!quiet) toast('Changes saved')
      return updated
    } catch (err) {
      setErrors(fieldErrors(err))
      toast(err.message, 'error')
      return null
    } finally { setSaving(false) }
  }

  const act = async (action, body = {}, thenNext = false) => {
    setActing(action)
    try {
      if (action === 'publish') {
        const saved = await save(null, true)
        if (!saved) { setPublishOpen(false); return }
      }
      const updated = await api.post(`/admin/entries/${id}/${action}/`, body)
      toast(`“${updated.headword}” ${{ publish: 'published', archive: 'archived', restore: 'restored' }[action]}`)
      setArchiveOpen(false)
      setPublishOpen(false)
      refreshStats()
      if (thenNext && near.data?.next) { setBase(form); navigate(withList(near.data.next)); window.scrollTo(0, 0); return }
      loaded.setData(updated)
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

  // Ctrl S (Cmd S) saves, as it does in any editor.
  const saveRef = useRef(save)
  saveRef.current = save
  useEffect(() => {
    const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveRef.current() } }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const withList = (wordId) => `/admin/entries/${wordId}${listKey ? `?${listKey}` : ''}`
  const backTo = params.get('submission') ? `/admin/submissions?status=&open=${params.get('submission')}` : `/admin/entries${!isNew && listKey ? `?${listKey}` : ''}`

  if (!isNew && loaded.error) return <div className="px-8"><ErrorState error={loaded.error} onRetry={loaded.reload} /></div>
  if (!isNew && (!entry || String(entry.id) !== String(id))) return <Spinner />

  const status = entry?.status
  const inReview = IN_REVIEW.includes(status)
  const credit = entry?.contributor_credit

  const needs = [
    ...[['headword', 'headword'], ['definition_ms', 'Malay meaning'], ['definition_en', 'English meaning'], ['ipa', 'IPA'], ['part_of_speech', 'part of speech'], ['example_sentence', 'example']].filter(([k]) => !form[k].trim()).map(([, l]) => l),
    ...(audio.length ? [] : ['recording']),
  ]
  const sentence = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`)

  const saveButton = (
    <Button type="submit" form="word-form" variant={inReview ? 'secondary' : 'primary'} className="h-11 flex-1" loading={saving && !acting} disabled={uploading}>
      {isNew ? 'Add word' : 'Save'}
    </Button>
  )
  const publishButton = !isNew && inReview && <Button className="h-11 flex-1" onClick={() => setPublishOpen(true)} disabled={saving || uploading}>Publish</Button>
  const n = near.data

  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 pb-20 pt-6 sm:px-8 xl:pb-0">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link to={backTo} className="-ml-2 inline-flex h-10 items-center gap-2 rounded-lg px-2 text-[15px] text-ink-soft hover:bg-paper-deep"><ArrowLeft className="h-4 w-4" /> {params.get('submission') ? 'Back to the submission' : 'Back to words'}</Link>
        {n && n.total > 1 && (
          <div className="flex items-center gap-2 text-[15px] text-ink-muted">
            {n.position && <span className="mr-1 tabular-nums">{n.position} of {n.total}</span>}
            {[[n.previous, 'Previous word', ChevronLeft], [n.next, 'Next word', ChevronRight]].map(([to, label, Icon]) => (to
              ? <Link key={label} to={withList(to)} aria-label={label} title={label} className="rounded-lg border border-line-strong p-2.5 text-ink hover:bg-paper-deep"><Icon className="h-5 w-5" /></Link>
              : <span key={label} className="rounded-lg border border-line p-2.5 text-line-strong" aria-hidden><Icon className="h-5 w-5" /></span>))}
          </div>
        )}
      </div>

      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_19rem] xl:gap-12">
        <div>
          <h1 className="break-words text-4xl font-semibold tracking-tight">{isNew ? 'Add a word' : entry.headword}</h1>
          <p className="mb-7 mt-1.5 text-[15px] text-ink-muted">{isNew ? 'It is credited to you and stays hidden until you publish it.' : `${entry.dialect_name}. Last changed ${formatDate(entry.updated_at, true)}.`}</p>

          {/* On smaller screens the status panel comes after the form, so say the main thing here too. */}
          {!isNew && (
            <div className="mb-8 rounded-xl bg-paper px-4 py-3.5 text-[15px] xl:hidden">
              <Stage status={status} className="!text-[15px] font-medium" />
              {needs.length > 0 && <p className="mt-1 text-clay-600">Still needs: {sentence(needs)}.</p>}
            </div>
          )}

          <form id="word-form" onSubmit={save} noValidate>
            <Section title="The word">
              <div className="grid gap-5 sm:grid-cols-2">
                <TextInput label="Headword" required value={form.headword} onChange={set('headword')} error={errors.headword} className="[&_input]:font-serif [&_input]:text-lg" maxLength={200} />
                <Field label="Dialect" required error={errors.dialect}>
                  <DialectSelect dialects={dialects.data || []} value={form.dialect} onChange={(v) => setForm((f) => ({ ...f, dialect: v }))} allowAll={false} aria-label="Dialect" className="h-[2.95rem]" />
                </Field>
              </div>
              <div className="grid items-start gap-5 sm:grid-cols-[minmax(0,1fr)_11rem]">
                <IpaInput value={form.ipa} onChange={(v) => setForm((f) => ({ ...f, ipa: v }))} error={errors.ipa} />
                <SelectInput label="Part of speech" value={form.part_of_speech} onChange={set('part_of_speech')} error={errors.part_of_speech} className="[&_select]:h-[2.95rem]">
                  {POS_OPTIONS.map(([v, l]) => <option key={v} value={v}>{v ? l : 'Not set'}</option>)}
                </SelectInput>
              </div>
            </Section>
            <Section title="Meaning">
              <div className="grid gap-5 sm:grid-cols-2">
                <TextArea label="In Malay" rows={3} value={form.definition_ms} onChange={set('definition_ms')} error={errors.definition_ms} />
                <TextArea label="In English" rows={3} value={form.definition_en} onChange={set('definition_en')} error={errors.definition_en} />
              </div>
            </Section>
            <Section title="Example">
              <TextArea label="Sentence in the dialect" rows={2} value={form.example_sentence} onChange={set('example_sentence')} error={errors.example_sentence} />
              <div className="grid gap-5 sm:grid-cols-2">
                <TextArea label="Malay translation" rows={2} value={form.example_ms} onChange={set('example_ms')} error={errors.example_ms} />
                <TextArea label="English translation" rows={2} value={form.example_en} onChange={set('example_en')} error={errors.example_en} />
              </div>
            </Section>
            <Section title="Pictures and sound" help={isNew ? 'These upload when you add the word.' : 'These save as soon as you add them.'}>
              <MediaManager
                images={images} audio={audio} onAddImage={addImage} onAddAudio={addAudio}
                onRemoveImage={(item) => (item.id ? setRemoveTarget({ kind: 'image', item }) : setImages((l) => l.filter((i) => i.key !== item.key)))}
                onRemoveAudio={(item) => (item.id ? setRemoveTarget({ kind: 'audio', item }) : setAudio((l) => l.filter((a) => a.key !== item.key)))}
              />
            </Section>
            <Section title="Private notes" help="Readers and contributors do not see these.">
              <TextArea aria-label="Private notes" rows={3} value={form.editor_notes} onChange={set('editor_notes')} />
            </Section>
          </form>
        </div>

        <aside className="mt-2 space-y-7 border-t border-line pt-7 xl:mt-0 xl:border-t-0 xl:pt-0">
          <div className="xl:sticky xl:top-24">
            <div className="rounded-xl bg-paper p-5">
              {!isNew && <WordStage status={status} />}
              <p className={`text-[15px] leading-relaxed ${isNew ? '' : 'mt-5'} ${needs.length ? 'text-clay-600' : 'text-ink-soft'}`}>{needs.length ? `Still needs: ${sentence(needs)}.` : 'Every detail is filled in.'}</p>
              <div className="mt-5 hidden flex-wrap gap-2 xl:flex">{saveButton}{publishButton}</div>
              <p className="mt-2.5 hidden text-sm text-ink-muted xl:block" aria-live="polite">{uploading ? 'A file is still uploading.' : dirty ? 'You have unsaved changes.' : isNew ? '' : 'Everything is saved.'}</p>
              {!isNew && (
                <div className="mt-4 flex flex-col items-start gap-1 border-t border-line pt-3">
                  {status === 'published' && <Button as={Link} to={`/dictionary/${entry.dialect}/${entry.slug}`} variant="ghost" className="-ml-4" target="_blank">See the public page</Button>}
                  {status === 'archived' ? (
                    <>
                      <Button variant="ghost" className="-ml-4" onClick={() => act('restore', { to_status: 'submitted' })} loading={acting === 'restore'}>Restore and check again</Button>
                      <Button variant="ghost" className="-ml-4" onClick={() => act('restore', { to_status: 'published' })} disabled={Boolean(acting)}>Restore and publish</Button>
                    </>
                  ) : (
                    <Button variant="danger-ghost" className="-ml-4" onClick={() => { setArchiveForm({ reason: inReview ? 'rejected' : 'withdrawn', notes: '' }); setArchiveOpen(true) }}>{inReview ? 'Reject this word' : 'Take it down'}</Button>
                  )}
                </div>
              )}
            </div>

            {!isNew && (
              <div className="mt-7 space-y-6 text-[15px]">
                <div>
                  <h2 className="mb-1 text-base font-semibold">Contributor</h2>
                  <p>{credit?.name || entry.contributor_name || 'Not recorded'}</p>
                  {credit?.village && <p className="text-ink-muted">{credit.village}{credit.district ? `, ${credit.district}` : ''}</p>}
                  {entry.contributor_email && <a href={`mailto:${entry.contributor_email}`} className="break-all text-ink-muted hover:underline">{entry.contributor_email}</a>}
                  {credit?.helpers?.map((h) => <p key={h.name} className="text-ink-muted">Helped by {h.name} ({h.relationship.toLowerCase()})</p>)}
                  {!entry.declaration_accepted && <p className="text-clay-600">The declaration was not accepted.</p>}
                </div>
                <div>
                  <h2 className="mb-1 text-base font-semibold">History</h2>
                  <ul className="space-y-1 text-ink-muted">
                    <li>Written {formatDate(entry.created_at)}</li>
                    {entry.submitted_at && <li>Sent {formatDate(entry.submitted_at)}{entry.submission && <>, in <Link className="underline underline-offset-4 hover:text-ink" to={`/admin/submissions?status=&open=${entry.submission}`}>this batch</Link></>}</li>}
                    {entry.archive_records.map((r) => (
                      <li key={r.id}>Archived {formatDate(r.created_at)}: {r.reason_display.toLowerCase()}{r.notes ? `. ${r.notes}` : ''}{r.restored_at ? ` (restored ${formatDate(r.restored_at)})` : ''}</li>
                    ))}
                    {entry.published_at && <li>Published {formatDate(entry.published_at)}</li>}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-line bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-8 lg:left-64 xl:hidden">
        <span className="mr-auto hidden text-[15px] text-ink-muted sm:block">{uploading ? 'A file is still uploading.' : dirty ? 'You have unsaved changes.' : isNew ? '' : 'Everything is saved.'}</span>
        <div className="flex flex-1 gap-2 sm:max-w-xs">{saveButton}{publishButton}</div>
      </div>

      <Modal
        open={archiveOpen} onClose={() => setArchiveOpen(false)} size="sm" title={inReview ? 'Reject this word' : 'Take this word down'}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setArchiveOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => act('archive', archiveForm)} loading={acting === 'archive'}>{inReview ? 'Reject' : 'Take down'}</Button>
          </>
        )}
      >
        <p className="mb-4 text-[15px] text-ink-soft">It moves to the archive, hidden from readers but never deleted. You can restore it later.</p>
        <div className="space-y-4">
          <SelectInput label="Reason" value={archiveForm.reason} onChange={(e) => setArchiveForm({ ...archiveForm, reason: e.target.value })}>
            {ARCHIVE_REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </SelectInput>
          <TextArea label="Notes" rows={3} value={archiveForm.notes} onChange={(e) => setArchiveForm({ ...archiveForm, notes: e.target.value })} />
        </div>
      </Modal>
      <Modal
        open={publishOpen} onClose={() => setPublishOpen(false)} size="md" title={`Publish “${form.headword}”?`}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setPublishOpen(false)} disabled={acting === 'publish'}>Cancel</Button>
            {n?.next && <Button variant="secondary" onClick={() => act('publish', {}, true)} disabled={acting === 'publish'}>Publish and open next</Button>}
            <Button onClick={() => act('publish')} loading={acting === 'publish'}>Publish</Button>
          </>
        )}
      >
        <p className="text-[15px] leading-relaxed text-ink-soft">Your changes are saved and the word becomes visible to everyone.{needs.length > 0 && ` It still needs: ${sentence(needs)}.`}</p>
      </Modal>
      <ConfirmDialog
        open={Boolean(leaveTo)} onClose={() => setLeaveTo(null)} danger title="Leave without saving?" confirmLabel="Leave"
        message="What you changed on this word will be lost." onConfirm={() => { const to = leaveTo; setLeaveTo(null); setForm(base); navigate(to) }}
      />
      <ConfirmDialog open={Boolean(removeTarget)} onClose={() => setRemoveTarget(null)} onConfirm={removeMedia} danger title="Remove file?" confirmLabel="Remove" message="This file will be deleted from the word." />
    </div>
  )
}
