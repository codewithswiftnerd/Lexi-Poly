import { useState } from 'react'
import { Plus } from 'lucide-react'
import { api, fieldErrors } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useFetch } from '../../hooks/useFetch'
import Button from '../../components/ui/Button'
import DialectSelect from '../../components/DialectSelect'
import { ConfirmDialog } from '../../components/ui/Modal'
import { Field, SelectInput, TextInput } from '../../components/ui/Field'
import { Alert, EmptyState, ErrorState, PageHeader, Spinner, Tabs } from '../../components/ui/misc'
import { ROLE_LABELS, formatDate } from '../../lib/format'

export default function Roles() {
  const toast = useToast()
  const [role, setRole] = useState('')
  const roles = useFetch(() => api.get('/admin/roles/', { role }), [role])
  const dialects = useFetch(() => api.get('/admin/dialects/'), [])
  const [form, setForm] = useState({ email: '', role: 'reviewer', dialect: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [remove, setRemove] = useState(null)

  const add = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    try {
      await api.post('/admin/roles/', form)
      toast(`${form.email} is now ${ROLE_LABELS[form.role].toLowerCase()} for this dialect`)
      setForm({ ...form, email: '' })
      roles.reload()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast(err.message, 'error')
    } finally { setBusy(false) }
  }

  const doRemove = async () => {
    setBusy(true)
    try {
      await api.del(`/admin/roles/${remove.id}/`)
      toast('Role removed')
      setRemove(null)
      roles.reload()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Reviewers and editors"
        subtitle="Appoint people from the community to check new words. Each appointment is for one dialect, and a person can hold several."
      />

      <form onSubmit={add} className="card mb-6 p-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <TextInput label="Their account email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={errors.email} hint="They need to sign up first." />
          <SelectInput label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} error={errors.role}>
            <option value="reviewer">Reviewer</option>
            <option value="editor">Editor</option>
            <option value="editor_in_chief">Editor-in-Chief</option>
          </SelectInput>
          <Field label="Dialect" required error={errors.dialect}>
            <DialectSelect dialects={dialects.data || []} value={form.dialect} onChange={(v) => setForm({ ...form, dialect: v })} allowAll={false} aria-label="Dialect" />
          </Field>
        </div>
        <div className="mt-4 flex justify-end">
          <Button type="submit" loading={busy} disabled={!form.email || !form.dialect}><Plus className="h-4 w-4" /> Appoint</Button>
        </div>
      </form>

      <Alert className="mb-6">
        A dialect works through reviewers and editors only once some are appointed. Until then you publish its words yourself from the Entries page. Words nobody decides on within a month are archived automatically, but only in dialects that have reviewers or editors.
      </Alert>

      <Tabs value={role} onChange={setRole} tabs={[['', 'Everyone'], ['reviewer', 'Reviewers'], ['editor', 'Editors'], ['editor_in_chief', 'Editors-in-Chief']]} />
      <div className="card mt-4 overflow-hidden">
        {roles.loading && <Spinner />}
        {roles.error && <div className="px-5"><ErrorState error={roles.error} onRetry={roles.reload} /></div>}
        {roles.data && !roles.loading && roles.data.length === 0 && <EmptyState title="Nobody appointed yet" />}
        {roles.data?.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-paper text-xs text-ink-faint">
                <tr><th className="px-5 py-3 font-medium">Person</th><th className="px-5 py-3 font-medium">Role</th><th className="px-5 py-3 font-medium">Dialect</th><th className="px-5 py-3 font-medium">Since</th><th className="px-5 py-3" /></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {roles.data.map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-3"><p className="font-medium">{r.user_name}</p><p className="text-ink-muted">{r.user_email}</p></td>
                    <td className="px-5 py-3">{ROLE_LABELS[r.role]}</td>
                    <td className="px-5 py-3">{r.dialect_name}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-ink-muted">{formatDate(r.created_at)}</td>
                    <td className="px-5 py-3 text-right"><Button variant="danger-ghost" size="sm" onClick={() => setRemove(r)}>Remove</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(remove)} onClose={() => setRemove(null)} onConfirm={doRemove} loading={busy} danger
        title="Remove this role" confirmLabel="Remove"
        message={remove ? `${remove.user_name} will no longer be ${ROLE_LABELS[remove.role].toLowerCase()} for ${remove.dialect_name}. Votes they already made still count.` : ''}
      />
    </div>
  )
}
