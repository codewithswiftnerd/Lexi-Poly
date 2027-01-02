import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useDebounced, useFetch } from '../../hooks/useFetch'
import Avatar from '../../components/Avatar'
import Pager from '../../components/Pager'
import Button from '../../components/ui/Button'
import Modal, { ConfirmDialog } from '../../components/ui/Modal'
import PersonPicker from '../../components/admin/PersonPicker'
import { AdminPage, FilterTabs, SearchInput } from '../../components/admin/kit'
import { EmptyState, ErrorState, Spinner } from '../../components/ui/misc'
import { ROLE_LABELS, formatDate } from '../../lib/format'

function roleName(u) {
  if (u.is_owner) return 'Owner'
  if (u.is_admin || u.profile?.role === 'admin') return 'Administrator'
  return u.profile?.role === 'contributor' ? 'Contributor' : 'Member'
}

/** What can be done with an account, each with what it means and the question asked before it happens. */
function actionsFor(u, me) {
  if (u.id === me?.id || u.is_owner) return []
  const isAdmin = roleName(u) === 'Administrator'
  if (isAdmin && !me?.is_owner) return []
  const list = []
  if (me?.is_owner && u.is_active) {
    list.push(isAdmin ? {
      key: 'unadmin', name: 'Remove as administrator', text: 'They keep their account but can no longer open the admin.',
      patch: { is_admin: false }, done: `${u.full_name} is no longer an administrator`, title: 'Remove as administrator?', label: 'Remove', danger: true,
      message: `${u.full_name} will lose access to the admin straight away. Everything they did stays.`,
    } : {
      key: 'admin', name: 'Make administrator', text: 'They can approve people, publish and archive words, and manage languages.',
      patch: { is_admin: true }, done: `${u.full_name} is now an administrator`, title: `Make ${u.full_name} an administrator?`, label: 'Make administrator',
      message: `${u.full_name} (${u.email}) will be able to use everything in the admin and see applicants’ phone numbers and emails. They cannot choose other administrators. You can undo this at any time.`,
    })
  }
  if (u.is_active && !isAdmin && u.profile?.role === 'contributor') {
    list.push({
      key: 'stop', name: 'Stop contributing', text: 'They can no longer add or edit words. What they already sent is kept.',
      patch: { role: 'member' }, done: `${u.full_name} can no longer add words`, title: 'Stop them adding words?', label: 'Stop contributing',
      message: `${u.full_name} will no longer be able to add or edit words. The words they already sent are kept.`,
    })
  }
  list.push(u.is_active ? {
    key: 'off', name: 'Deactivate account', text: 'They are signed out and cannot log in until you reactivate them.',
    patch: { is_active: false }, done: 'Account deactivated', title: 'Deactivate this account?', label: 'Deactivate', danger: true,
    message: `${u.full_name} will be signed out and unable to log in.`,
  } : {
    key: 'on', name: 'Reactivate account', text: 'They can log in again.',
    patch: { is_active: true }, done: 'Account reactivated', title: 'Reactivate this account?', label: 'Reactivate',
    message: `${u.full_name} will be able to log in again.`,
  })
  return list
}

function PersonDialog({ u, me, onAction, onClose }) {
  const actions = actionsFor(u, me)
  return (
    <Modal open onClose={onClose} title={u.full_name}>
      <dl className="grid grid-cols-[7rem_1fr] gap-x-4 gap-y-2 text-[15px]">
        <dt className="text-ink-muted">Email</dt><dd className="break-all">{u.email}</dd>
        <dt className="text-ink-muted">Role</dt><dd>{roleName(u)}{!u.is_active && <span className="text-red-700">, deactivated</span>}</dd>
        {u.editorial_roles.length > 0 && <><dt className="text-ink-muted">Also</dt><dd>{u.editorial_roles.map((r) => `${ROLE_LABELS[r.role]} for ${r.dialect_name}`).join(', ')}</dd></>}
        <dt className="text-ink-muted">Joined</dt><dd>{formatDate(u.date_joined)}</dd>
      </dl>
      {actions.length > 0 ? (
        <ul className="mt-6 divide-y divide-line border-t border-line">
          {actions.map((a) => (
            <li key={a.key} className="flex flex-col items-start gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
              <span><span className="block text-[15px] font-medium">{a.name}</span><span className="block text-[15px] leading-relaxed text-ink-muted">{a.text}</span></span>
              <Button variant={a.danger ? 'danger-ghost' : 'secondary'} className={`h-11 shrink-0 ${a.danger ? 'max-sm:-ml-4' : ''}`} onClick={() => onAction(u, a)}>{a.label}</Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 border-t border-line pt-4 text-[15px] leading-relaxed text-ink-muted">
          {u.id === me?.id ? <>This is you. Change your own details on <Link to="/profile" className="text-forest-700 underline underline-offset-4">your profile</Link>.</> : u.is_owner ? 'An owner’s account cannot be changed here.' : 'Only an owner can change an administrator’s account.'}
        </p>
      )}
    </Modal>
  )
}

export default function Users() {
  const toast = useToast()
  const { user: me } = useAuth()
  const [params] = useSearchParams()
  const [q, setQ] = useState(params.get('q') || '')
  const [role, setRole] = useState('')
  const [page, setPage] = useState(1)
  const dq = useDebounced(q.trim(), 300)
  const { data, loading, error, reload } = useFetch(() => api.get('/admin/users/', { q: dq, role, page }), [dq, role, page])
  const [person, setPerson] = useState(null)
  const [adding, setAdding] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(false)

  // "Find" links here with a person's email.
  useEffect(() => { if (params.get('q')) { setQ(params.get('q')); setRole(''); setPage(1) } }, [params])

  const ask = (u, action) => { setPerson(null); setAdding(false); setConfirm({ user: u, ...action }) }
  const apply = async () => {
    setBusy(true)
    try {
      await api.patch(`/admin/users/${confirm.user.id}/`, confirm.patch)
      toast(confirm.done)
      setConfirm(null)
      reload()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  return (
    <AdminPage
      title="Users" help="Everyone with an account. Press a person to see or change what they can do."
      actions={me?.is_owner && <Button variant="secondary" className="h-11" onClick={() => setAdding(true)}>Add an administrator</Button>}
    >
      <FilterTabs label="Role" value={role} onChange={(v) => { setRole(v); setPage(1) }} tabs={[['', 'Everyone'], ['member', 'Members'], ['contributor', 'Contributors'], ['admin', 'Administrators']]} />
      <SearchInput className="mt-5 max-w-md" placeholder="Search name or email" value={q} onChange={(v) => { setQ(v); setPage(1) }} />
      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !data && <Spinner />}
      {data && !loading && data.results.length === 0 && <EmptyState title="No one matches">Check the spelling or choose another role.</EmptyState>}
      {data?.results.length > 0 && (
        <ul className={`mt-6 divide-y divide-line border-y border-line transition-opacity ${loading ? 'opacity-50' : ''}`}>
          {data.results.map((u) => (
            <li key={u.id}>
              <button type="button" onClick={() => setPerson(u)} className="group grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 py-4 text-left hover:bg-paper focus-visible:ring-inset md:grid-cols-[auto_minmax(0,1.4fr)_minmax(0,1fr)_auto] md:gap-x-6">
                <Avatar user={u} />
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-medium">{u.full_name}{u.id === me?.id && <span className="font-normal text-ink-muted"> (you)</span>}</span>
                  <span className="block truncate text-sm text-ink-muted">{u.email}</span>
                  <span className="mt-0.5 block text-sm text-ink-soft md:hidden">{u.is_active ? roleName(u) : <span className="text-red-700">Deactivated</span>}</span>
                </span>
                <span className="hidden text-sm md:block">
                  <span className="block text-[15px] text-ink-soft">{u.is_active ? roleName(u) : <span className="text-red-700">Deactivated</span>}</span>
                  <span className="block text-ink-muted">Joined {formatDate(u.date_joined)}</span>
                </span>
                <span className="rounded-lg border border-line-strong px-4 py-2 text-[15px] font-medium group-hover:border-forest-600 group-hover:text-forest-700">{actionsFor(u, me).length ? 'Manage' : 'View'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {data && <Pager page={page} count={data.count} onPage={setPage} />}

      {person && <PersonDialog u={person} me={me} onAction={ask} onClose={() => setPerson(null)} />}
      {adding && (
        <PersonPicker
          title="Add an administrator" help="Administrators can use everything here except choosing other administrators. Pick someone who already has an account."
          action="Choose" onClose={() => setAdding(false)} onPick={(u) => ask(u, actionsFor(u, me).find((a) => a.key === 'admin'))}
          taken={(u) => (u.id === me?.id ? 'You' : ['Owner', 'Administrator'].includes(roleName(u)) ? `Already ${roleName(u).toLowerCase()}` : '')}
        />
      )}
      <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} onConfirm={apply} loading={busy} title={confirm?.title} message={confirm?.message} confirmLabel={confirm?.label} danger={Boolean(confirm?.danger)} />
    </AdminPage>
  )
}
