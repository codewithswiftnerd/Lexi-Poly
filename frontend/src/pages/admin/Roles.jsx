import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { X } from 'lucide-react'
import { api, fieldErrors } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useDebounced, useFetch } from '../../hooks/useFetch'
import Avatar from '../../components/Avatar'
import Button from '../../components/ui/Button'
import Modal, { ConfirmDialog } from '../../components/ui/Modal'
import { AdminPage, SearchInput } from '../../components/admin/kit'
import { ErrorState, Spinner } from '../../components/ui/misc'
import { ROLE_LABELS, plural } from '../../lib/format'

/** Pick someone who already has an account, by name or email. */
function AppointDialog({ slot, onClose, onDone }) {
  const toast = useToast()
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(null)
  const dq = useDebounced(q.trim(), 250)
  const { data, loading } = useFetch(() => api.get('/admin/users/', { q: dq, page_size: 8 }), [dq])
  const have = new Set(slot.people.map((p) => p.user_email.toLowerCase()))
  const role = ROLE_LABELS[slot.role]

  const appoint = async (u) => {
    setBusy(u.id)
    try {
      await api.post('/admin/roles/', { email: u.email, role: slot.role, dialect: slot.dialect.slug })
      toast(`${u.full_name} is now ${slot.role === 'reviewer' ? 'a reviewer' : slot.role === 'editor' ? 'an editor' : 'Editor-in-Chief'} for ${slot.dialect.name}`)
      onDone()
    } catch (err) { toast(Object.values(fieldErrors(err))[0] || err.message, 'error'); setBusy(null) }
  }

  return (
    <Modal open onClose={onClose} title={`Add ${slot.role === 'reviewer' ? 'a reviewer' : slot.role === 'editor' ? 'an editor' : 'an Editor-in-Chief'} for ${slot.dialect.name}`}>
      <SearchInput placeholder="Search name or email" value={q} onChange={setQ} />
      <p className="mt-2 text-sm text-ink-muted">They need a Pikamus account first.</p>
      <ul className="mt-3 divide-y divide-line">
        {(data?.results || []).filter((u) => u.is_active).map((u) => (
          <li key={u.id} className="flex items-center gap-3 py-2.5">
            <Avatar user={u} />
            <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium">{u.full_name}</span><span className="block truncate text-sm text-ink-muted">{u.email}</span></span>
            {have.has(u.email.toLowerCase()) ? <span className="text-sm text-ink-muted">Already {role}</span> : <Button variant="secondary" size="sm" loading={busy === u.id} disabled={Boolean(busy)} onClick={() => appoint(u)}>Appoint</Button>}
          </li>
        ))}
      </ul>
      {!loading && data?.results.length === 0 && <p className="py-6 text-center text-[15px] text-ink-muted">No account matches. Ask them to sign up first.</p>}
    </Modal>
  )
}

export default function Roles() {
  const toast = useToast()
  const { stats } = useOutletContext()
  const needed = stats?.approvals_required ?? 2
  const roles = useFetch(() => api.get('/admin/roles/'), [])
  const dialects = useFetch(() => api.get('/admin/dialects/'), [])
  const [slot, setSlot] = useState(null)
  const [remove, setRemove] = useState(null)
  const [busy, setBusy] = useState(false)

  const doRemove = async () => {
    setBusy(true)
    try {
      await api.del(`/admin/roles/${remove.id}/`)
      toast('Role removed')
      setRemove(null)
      roles.reload()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  const ready = roles.data && dialects.data
  const error = roles.error || dialects.error
  return (
    <AdminPage title="Reviewers and editors" help={`Each dialect has its own team. A word needs ${plural(needed, 'reviewer')}, then ${plural(needed, 'editor')}, to approve it before the Editor-in-Chief publishes it.`}>
      {error && <ErrorState error={error} onRetry={() => { roles.reload(); dialects.reload() }} />}
      {!ready && !error && <Spinner />}
      <div className="divide-y divide-line border-t border-line">
        {ready && dialects.data.map((d) => {
          const team = roles.data.filter((r) => r.dialect === d.slug)
          return (
            <section key={d.slug} className="py-6">
              <h2 className="text-xl font-semibold">{d.name}</h2>
              {team.length === 0 && <p className="mt-0.5 text-[15px] text-ink-muted">No team yet, so administrators check and publish these words themselves.</p>}
              <div className="mt-4 grid gap-x-10 gap-y-6 md:grid-cols-3">
                {Object.keys(ROLE_LABELS).map((role) => {
                  const people = team.filter((r) => r.role === role)
                  const short = role !== 'editor_in_chief' && team.length > 0 && people.length < needed
                  return (
                    <div key={role}>
                      <h3 className="font-sans text-[15px] font-medium">{role === 'editor_in_chief' ? 'Editor-in-Chief' : `${ROLE_LABELS[role]}s`}{short && <span className="font-normal text-clay-600">, {needed - people.length} more needed</span>}</h3>
                      <ul className="mt-2 space-y-1">
                        {people.map((r) => (
                          <li key={r.id} className="flex items-center gap-2 text-[15px]">
                            <span className="min-w-0 flex-1 truncate" title={r.user_email}>{r.user_name}</span>
                            <button type="button" onClick={() => setRemove(r)} className="rounded-lg p-2 text-ink-muted hover:bg-red-50 hover:text-red-700" aria-label={`Remove ${r.user_name} as ${ROLE_LABELS[role]}`} title="Remove"><X className="h-4 w-4" /></button>
                          </li>
                        ))}
                      </ul>
                      <Button variant="secondary" size="sm" className="mt-2 h-9" onClick={() => setSlot({ dialect: d, role, people })}>Add {role === 'reviewer' ? 'a reviewer' : role === 'editor' ? 'an editor' : 'an Editor-in-Chief'}</Button>
                    </div>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
      {ready && <p className="border-t border-line pt-5 text-[15px] leading-relaxed text-ink-muted">Once a dialect has a team, words nobody decides on within the review period are archived automatically. You can always publish or restore a word yourself.</p>}
      {slot && <AppointDialog slot={slot} onClose={() => setSlot(null)} onDone={() => { setSlot(null); roles.reload() }} />}
      <ConfirmDialog
        open={Boolean(remove)} onClose={() => setRemove(null)} onConfirm={doRemove} loading={busy} danger title="Remove this role?" confirmLabel="Remove"
        message={remove ? `${remove.user_name} will no longer be ${ROLE_LABELS[remove.role]} for ${remove.dialect_name}. Votes they already made still count.` : ''}
      />
    </AdminPage>
  )
}
