import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CheckCircle2, Plus, Trash2 } from 'lucide-react'
import { api, fieldErrors } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useFetch } from '../hooks/useFetch'
import { useDialects } from '../hooks/useDialects'
import Button from '../components/ui/Button'
import Modal from '../components/ui/Modal'
import { Checkbox, Field, SelectInput, TextArea, TextInput } from '../components/ui/Field'
import { Alert, Badge, Spinner } from '../components/ui/misc'
import DialectSelect from '../components/DialectSelect'
import { RELATIONSHIPS, formatDate } from '../lib/format'

const EMPTY_HELPER = { full_name: '', age: '', relationship: 'grandchild', phone_number: '', email: '' }
const PHONE_RE = /^\+?[0-9 ()-]{7,20}$/
const EMAIL_RE = /^\S+@\S+\.\S+$/

function validateDetails(form) {
  const e = {}
  if (!form.full_name.trim()) e.full_name = 'Full name is required.'
  const age = Number(form.age)
  if (!form.age || !Number.isInteger(age) || age < 5 || age > 120) e.age = 'Enter an age between 5 and 120.'
  if (!PHONE_RE.test(form.phone_number.trim())) e.phone_number = 'Enter a valid phone number.'
  if (!EMAIL_RE.test(form.email.trim())) e.email = 'Enter a valid email address.'
  if (!form.village.trim()) e.village = 'Village of origin is required.'
  if (!form.district.trim()) e.district = 'District/division is required.'
  if (!form.state.trim()) e.state = 'State is required.'
  if (!form.dialect) e.dialect = 'Choose the dialect you will contribute to.'
  if (form.reason.trim().length < 20) e.reason = 'Please explain in at least 20 characters.'
  return e
}

function validateHelpers(helpers) {
  const e = {}
  helpers.forEach((h, i) => {
    if (!h.full_name.trim()) e[`helper_${i}_full_name`] = 'Name is required.'
    const a = Number(h.age)
    if (!h.age || !Number.isInteger(a) || a < 5 || a > 120) e[`helper_${i}_age`] = 'Enter a valid age.'
    if (!PHONE_RE.test(h.phone_number.trim())) e[`helper_${i}_phone_number`] = 'Enter a valid phone number.'
    if (h.email && !EMAIL_RE.test(h.email.trim())) e[`helper_${i}_email`] = 'Enter a valid email address.'
  })
  return e
}

/**
 * "Be a contributor" pop-up over the homepage (contributor sketch, pages 2–3):
 * step 1 personal details → Next → step 2 assistant form (for elders) → Submit.
 */
export default function ContributeModal({ onClose }) {
  const { user, loading: authLoading, isContributor, refresh } = useAuth()
  const toast = useToast()
  const { dialects } = useDialects('apply')
  const apps = useFetch(() => (user ? api.get('/contributors/applications/') : Promise.resolve([])), [user?.id])
  const [step, setStep] = useState(1)
  const [form, setForm] = useState({ full_name: '', age: '', phone_number: '', email: '', village: '', district: '', state: 'Sarawak', dialect: '', reason: '' })
  const [hasHelper, setHasHelper] = useState(false)
  const [helpers, setHelpers] = useState([{ ...EMPTY_HELPER }])
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)

  useEffect(() => {
    if (!user) return
    setForm((f) => ({
      ...f,
      full_name: f.full_name || `${user.first_name} ${user.last_name}`,
      email: f.email || user.email,
      phone_number: f.phone_number || user.profile?.phone_number || '',
      village: f.village || user.profile?.village || '',
      district: f.district || user.profile?.district || '',
    }))
  }, [user])

  const clearError = (k) => setErrors((er) => { if (!er[k]) return er; const n = { ...er }; delete n[k]; return n })
  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); clearError(k) }
  const setHelper = (i, k) => (e) => { setHelpers(helpers.map((h, j) => (j === i ? { ...h, [k]: e.target.value } : h))); clearError(`helper_${i}_${k}`) }

  const next = () => {
    const v = validateDetails(form)
    setErrors(v)
    if (Object.keys(v).length) { toast('Please correct the highlighted fields.', 'error'); return }
    setStep(2)
  }

  const submit = async () => {
    const v = hasHelper ? validateHelpers(helpers) : {}
    setErrors(v)
    if (Object.keys(v).length) { toast('Please correct the helper details.', 'error'); return }
    setBusy(true)
    try {
      const created = await api.post('/contributors/applications/', {
        ...form, age: Number(form.age),
        helpers: hasHelper ? helpers.map((h) => ({ ...h, age: Number(h.age) })) : [],
      })
      setDone(created)
      refresh()
    } catch (err) {
      const fe = fieldErrors(err)
      setErrors(fe)
      if (Object.keys(fe).some((k) => !k.startsWith('helper'))) setStep(1)
      toast(err.message, 'error')
    } finally { setBusy(false) }
  }

  let title = 'Be a contributor'
  let body
  let footer = null

  if (authLoading || (user && apps.loading)) {
    body = <Spinner />
  } else if (!user) {
    body = (
      <div className="py-4 text-center">
        <p className="text-ink-soft">Contributors are community members who know their dialect well. Elders can be assisted by a child, grandchild or another helper.</p>
        <p className="mt-3 text-sm text-ink-muted">You need an account before applying. Browsing the dictionary does not require one.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Button as={Link} to="/register?next=/contribute">Create account</Button>
          <Button as={Link} to="/login?next=/contribute" variant="secondary">Log in</Button>
        </div>
      </div>
    )
  } else if (done) {
    title = 'Application received'
    body = (
      <div className="py-4 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-forest-600" />
        <p className="mt-4 text-ink-soft">Thank you. An administrator will review your application to contribute to <strong className="text-ink">{done.dialect_name}</strong>. Once approved, a <strong className="text-ink">+</strong> workspace button will appear on your homepage.</p>
      </div>
    )
    footer = <Button onClick={onClose}>Done</Button>
  } else if (step === 1) {
    title = 'Be a contributor · Step 1 of 2'
    body = (
      <div className="space-y-4">
        {isContributor && <Alert tone="info">You are already a contributor. Go to <Link to="/workspace" className="font-medium underline">your workspace</Link>, or apply for another dialect below.</Alert>}
        {apps.data?.length > 0 && (
          <div className="rounded-lg border border-line">
            {apps.data.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5 text-sm last:border-0">
                <span><span className="font-medium">{a.dialect_name}</span> <span className="text-ink-muted">· applied {formatDate(a.created_at)}</span></span>
                <Badge status={a.status} />
              </div>
            ))}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="Full name" required value={form.full_name} onChange={set('full_name')} error={errors.full_name} />
          <TextInput label="Age" type="number" min={5} max={120} required value={form.age} onChange={set('age')} error={errors.age} />
          <TextInput label="Phone number" type="tel" required value={form.phone_number} onChange={set('phone_number')} error={errors.phone_number} placeholder="+60 12-345 6789" />
          <TextInput label="Email address" type="email" required value={form.email} onChange={set('email')} error={errors.email} />
          <TextInput label="Village of origin" required value={form.village} onChange={set('village')} error={errors.village} />
          <TextInput label="District / division" required value={form.district} onChange={set('district')} error={errors.district} />
          <TextInput label="State" required value={form.state} onChange={set('state')} error={errors.state} />
          <Field label="Language / dialect" required error={errors.dialect}>
            <DialectSelect dialects={dialects} value={form.dialect} onChange={(v) => { setForm({ ...form, dialect: v }); clearError('dialect') }} allowAll={false} className={errors.dialect ? 'input-error' : ''} aria-label="Dialect" />
          </Field>
        </div>
        <TextArea
          label="Why are you eligible to contribute?" required rows={3} value={form.reason} onChange={set('reason')} error={errors.reason}
          hint="For example: you are a native speaker, how long you have spoken the dialect, your role in the community."
        />
      </div>
    )
    footer = (
      <>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={next}>Next <ArrowRight className="h-4 w-4" /></Button>
      </>
    )
  } else {
    title = 'Assistant form (for elders) · Step 2 of 2'
    body = (
      <div className="space-y-5">
        <p className="text-sm text-ink-muted">Optional. Add someone who helps you type, record or use the website — for example a child or grandchild.</p>
        <Checkbox label="Someone is assisting me" checked={hasHelper} onChange={(e) => setHasHelper(e.target.checked)} />
        {hasHelper && (
          <div className="space-y-5">
            {helpers.map((h, i) => (
              <div key={i} className="rounded-xl border border-line bg-paper p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-sm font-semibold">Helper {helpers.length > 1 ? i + 1 : ''}</p>
                  {helpers.length > 1 && <Button variant="danger-ghost" size="sm" onClick={() => setHelpers(helpers.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /> Remove</Button>}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextInput label="Full name" required value={h.full_name} onChange={setHelper(i, 'full_name')} error={errors[`helper_${i}_full_name`]} />
                  <TextInput label="Age" type="number" required value={h.age} onChange={setHelper(i, 'age')} error={errors[`helper_${i}_age`]} />
                  <SelectInput label="Relationship to you" required value={h.relationship} onChange={setHelper(i, 'relationship')}>
                    {RELATIONSHIPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </SelectInput>
                  <TextInput label="Phone number" type="tel" required value={h.phone_number} onChange={setHelper(i, 'phone_number')} error={errors[`helper_${i}_phone_number`]} />
                  <TextInput label="Email address" type="email" value={h.email} onChange={setHelper(i, 'email')} error={errors[`helper_${i}_email`]} className="sm:col-span-2" />
                </div>
              </div>
            ))}
            {helpers.length < 3 && <Button variant="secondary" size="sm" onClick={() => setHelpers([...helpers, { ...EMPTY_HELPER }])}><Plus className="h-4 w-4" /> Add another helper</Button>}
          </div>
        )}
        <p className="text-xs text-ink-muted">Published words credit your name and village. Age, phone and email are only seen by administrators.</p>
      </div>
    )
    footer = (
      <>
        <Button variant="secondary" onClick={() => setStep(1)} disabled={busy}><ArrowLeft className="h-4 w-4" /> Back</Button>
        <Button onClick={submit} loading={busy}>Submit application</Button>
      </>
    )
  }

  return <Modal open onClose={onClose} title={title} size="lg" footer={footer}>{body}</Modal>
}
