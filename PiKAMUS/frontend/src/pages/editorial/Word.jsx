import { useState } from 'react'
import { useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { api, fieldErrors } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useFetch } from '../../hooks/useFetch'
import EntryReader from '../../components/EntryReader'
import DecisionBox from '../../components/DecisionBox'
import Button from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Modal'
import { SelectInput, TextArea, TextInput } from '../../components/ui/Field'
import { Alert, Badge, ErrorState, Spinner } from '../../components/ui/misc'
import { POS_OPTIONS, formatDate } from '../../lib/format'

const FIELD_LABELS = {
  headword: 'Headword', ipa: 'IPA', part_of_speech: 'Part of speech', definition_ms: 'Malay meaning',
  definition_en: 'English meaning', example_sentence: 'Example', example_ms: 'Malay example', example_en: 'English example',
  editor_notes: 'Editor notes',
}
const EDIT_FIELDS = Object.keys(FIELD_LABELS)

const shorten = (v) => (!v ? '(empty)' : v.length > 80 ? `${v.slice(0, 80)}…` : v)

export default function EditorWord() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const outlet = useOutletContext()
  const { data: entry, loading, error, reload, setData } = useFetch(() => api.get(`/editorial/editor/entries/${id}/`), [id])
  const [form, setForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [finalNote, setFinalNote] = useState('')
  const [busy, setBusy] = useState('')
  const [confirmRestore, setConfirmRestore] = useState(false)

  const refreshed = (updated) => { setData(updated); outlet?.reloadSummary?.() }

  const startEdit = () => {
    setErrors({})
    setForm(EDIT_FIELDS.reduce((acc, f) => ({ ...acc, [f]: entry[f] || '' }), {}))
  }
  const set = (f) => (e) => setForm((s) => ({ ...s, [f]: e.target.value }))

  const save = async () => {
    setSaving(true)
    setErrors({})
    try {
      refreshed(await api.patch(`/editorial/editor/entries/${id}/`, form))
      setForm(null)
      toast('Changes saved')
    } catch (err) {
      setErrors(fieldErrors(err))
      toast(err.message, 'error')
    } finally { setSaving(false) }
  }

  const decide = async (decision, comment) => {
    try {
      const updated = await api.post(`/editorial/editor/entries/${id}/decision/`, { decision, comment })
      refreshed(updated)
      if (updated.status === 'approved') toast('Approved. It now waits for the Editor-in-Chief.')
      else if (updated.status === 'archived') toast('Rejected. The word has been archived.')
      else toast(decision === 'approve' ? 'Your approval is recorded' : 'Your rejection is recorded')
    } catch (err) { toast(err.message, 'error') }
  }

  const finalise = async (decision) => {
    setBusy(decision)
    try {
      refreshed(await api.post(`/editorial/editor/entries/${id}/final/`, { decision, notes: finalNote }))
      toast(decision === 'approve' ? 'Published. The word is now public.' : 'Rejected and archived')
      navigate('/editorial/final')
    } catch (err) { toast(err.message, 'error') } finally { setBusy('') }
  }

  const restore = async () => {
    setBusy('restore')
    try {
      refreshed(await api.post(`/editorial/editor/entries/${id}/restore/`))
      toast('Restored. The reviewers will look at it again.')
      setConfirmRestore(false)
    } catch (err) { toast(err.message, 'error') } finally { setBusy('') }
  }

  if (loading) return <Spinner />
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!entry) return null

  const perms = entry.permissions
  const votes = (entry.reviews || []).filter((v) => v.current)

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => navigate(-1)}>Back</Button>
        <div className="flex items-center gap-2">
          <Badge status={entry.status}>{entry.status_display}</Badge>
          {perms.can_edit && !form && <Button variant="secondary" size="sm" onClick={startEdit}>Change</Button>}
        </div>
      </div>

      {form ? (
        <section className="card space-y-4 p-5 sm:p-7">
          <h2 className="font-serif text-xl font-semibold">Change this word</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput label="Headword" required value={form.headword} onChange={set('headword')} error={errors.headword} />
            <TextInput label="IPA" value={form.ipa} onChange={set('ipa')} error={errors.ipa} hint="Without the slashes." />
          </div>
          <SelectInput label="Part of speech" value={form.part_of_speech} onChange={set('part_of_speech')} error={errors.part_of_speech}>
            {POS_OPTIONS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </SelectInput>
          <TextArea label="Meaning in Malay" rows={3} value={form.definition_ms} onChange={set('definition_ms')} error={errors.definition_ms} />
          <TextArea label="Meaning in English" rows={3} value={form.definition_en} onChange={set('definition_en')} error={errors.definition_en} />
          <TextArea label="Example sentence" rows={2} value={form.example_sentence} onChange={set('example_sentence')} error={errors.example_sentence} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextArea label="Malay translation of the example" rows={2} value={form.example_ms} onChange={set('example_ms')} error={errors.example_ms} />
            <TextArea label="English translation of the example" rows={2} value={form.example_en} onChange={set('example_en')} error={errors.example_en} />
          </div>
          <TextArea label="Notes for the other editors" rows={2} value={form.editor_notes} onChange={set('editor_notes')} error={errors.editor_notes} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setForm(null)} disabled={saving}>Cancel</Button>
            <Button onClick={save} loading={saving}>Save changes</Button>
          </div>
        </section>
      ) : (
        <EntryReader entry={entry} />
      )}

      {entry.status === 'reviewed' && !perms.can_edit && !form && entry.edited && (
        <Alert tone="info">Another editor has already changed this word, so only the Editor-in-Chief can change it now. If you disagree, say so in your comment below.</Alert>
      )}

      {entry.revisions.length > 0 && (
        <section className="card p-5">
          <h2 className="font-serif text-lg font-semibold">What was changed</h2>
          <ul className="mt-3 space-y-4">
            {entry.revisions.map((r) => (
              <li key={r.id} className="text-sm">
                <p className="font-medium">{r.editor_name} <span className="font-normal text-ink-muted">· {formatDate(r.created_at, true)}</span></p>
                <ul className="mt-1 space-y-1 text-ink-soft">
                  {Object.entries(r.changes).map(([field, [before, after]]) => (
                    <li key={field}>{FIELD_LABELS[field] || field}: was “{shorten(before)}”, now “{shorten(after)}”</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}

      {votes.length > 0 && (
        <section className="card p-5">
          <h2 className="font-serif text-lg font-semibold">Votes so far</h2>
          <ul className="mt-3 divide-y divide-line">
            {votes.map((v) => (
              <li key={v.id} className="py-2.5 text-sm">
                <p>
                  <span className="font-medium">{v.user_name}</span>
                  <span className="text-ink-muted"> ({v.stage}) </span>
                  <Badge status={v.decision === 'approve' ? 'approved' : 'rejected'}>{v.decision === 'approve' ? 'Approved' : 'Rejected'}</Badge>
                </p>
                {v.comment && <p className="mt-1 text-ink-soft">“{v.comment}”</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {perms.can_decide && <DecisionBox item={entry} onDecide={decide} who="editors" commentHint="Say why, especially if you reject or disagree with a change." />}

      {perms.can_finalise && (
        <section className="card p-5">
          <h2 className="font-serif text-lg font-semibold">Final approval</h2>
          <p className="mt-1 text-sm text-ink-muted">Two editors approved this word. Approving publishes it on the website straight away.</p>
          <TextArea className="mt-4" label="Note (kept in the archive if you reject)" rows={2} value={finalNote} onChange={(e) => setFinalNote(e.target.value)} />
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => finalise('reject')} loading={busy === 'reject'} disabled={Boolean(busy)}>Reject</Button>
            <Button onClick={() => finalise('approve')} loading={busy === 'approve'} disabled={Boolean(busy)}>Approve and publish</Button>
          </div>
        </section>
      )}

      {entry.status === 'archived' && (
        <section className="card p-5">
          <h2 className="font-serif text-lg font-semibold">Archived</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Kept for research. The contributor may still be able to confirm the word, so editors can contact them.
          </p>
          {perms.can_restore && (
            <div className="mt-4 flex justify-end">
              <Button variant="secondary" onClick={() => setConfirmRestore(true)}>Restore for another review</Button>
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={confirmRestore} onClose={() => setConfirmRestore(false)} onConfirm={restore} loading={busy === 'restore'}
        title="Restore this word" confirmLabel="Restore"
        message="The word goes back to the reviewers. Earlier votes no longer count."
      />
    </div>
  )
}
