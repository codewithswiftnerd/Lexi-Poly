import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useDebounced, useFetch } from '../../hooks/useFetch'
import Avatar from '../../components/Avatar'
import Pager from '../../components/Pager'
import Button from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Modal'
import { AdminPage, FilterTabs, SearchInput } from '../../components/admin/kit'
import { EmptyState, ErrorState, Spinner } from '../../components/ui/misc'
import { formatDate } from '../../lib/format'

const ROLE = { member: 'Member', contributor: 'Contributor', admin: 'Administrator' }

export default function Users() {
  const toast = useToast()
  const { user: me } = useAuth()
  const [params] = useSearchParams()
  const [q, setQ] = useState(params.get('q') || '')
  const [role, setRole] = useState('')
  const [page, setPage] = useState(1)
  const dq = useDebounced(q.trim(), 300)
  const { data, loading, error, reload, setData } = useFetch(() => api.get('/admin/users/', { q: dq, role, page }), [dq, role, page])
  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(false)

  // "Find" links here with a person's email.
  useEffect(() => { if (params.get('q')) { setQ(params.get('q')); setRole(''); setPage(1) } }, [params])

  const apply = async () => {
    setBusy(true)
    try {
      const updated = await api.patch(`/admin/users/${confirm.user.id}/`, confirm.patch)
      setData((d) => ({ ...d, results: d.results.map((u) => (u.id === updated.id ? updated : u)) }))
      toast(confirm.done)
      setConfirm(null)
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  return (
    <AdminPage title="Users" help="Everyone with an account. People become contributors when you approve their application.">
      <FilterTabs label="Role" value={role} onChange={(v) => { setRole(v); setPage(1) }} tabs={[['', 'Everyone'], ['member', 'Members'], ['contributor', 'Contributors'], ['admin', 'Administrators']]} />
      <SearchInput className="mt-4 max-w-md" placeholder="Search name or email" value={q} onChange={(v) => { setQ(v); setPage(1) }} />
      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !data && <Spinner />}
      {data && !loading && data.results.length === 0 && <EmptyState title="No one matches">Check the spelling or choose another role.</EmptyState>}
      <ul className="mt-5 divide-y divide-line border-y border-line">
        {data?.results.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5">
            <Avatar user={u} />
            <div className="min-w-0 flex-1 basis-52">
              <p className="text-[15px] font-medium">{u.full_name}{u.id === me?.id && <span className="font-normal text-ink-muted"> (you)</span>}</p>
              <p className="truncate text-sm text-ink-muted">{u.email}</p>
            </div>
            <div className="w-40 text-sm text-ink-soft">
              {u.is_active ? (u.is_admin ? ROLE.admin : ROLE[u.profile?.role]) : <span className="text-red-700">Deactivated</span>}
              <span className="block text-ink-muted">Joined {formatDate(u.date_joined)}</span>
            </div>
            <div className="flex flex-wrap justify-end gap-1 md:w-[21rem]">
              {!u.is_admin && u.is_active && u.profile?.role === 'contributor' && (
                <Button variant="ghost" onClick={() => setConfirm({ user: u, patch: { role: 'member' }, done: `${u.full_name} can no longer add words`, title: 'Stop them adding words?', label: 'Stop contributing', message: `${u.full_name} will no longer be able to add or edit words. The words they already sent are kept.` })}>Stop contributing</Button>
              )}
              {!u.is_admin && (
                <Button variant={u.is_active ? 'danger-ghost' : 'secondary'} onClick={() => setConfirm(u.is_active
                  ? { user: u, patch: { is_active: false }, done: 'Account deactivated', title: 'Deactivate this account?', label: 'Deactivate', message: `${u.full_name} will be signed out and unable to log in.` }
                  : { user: u, patch: { is_active: true }, done: 'Account reactivated', title: 'Reactivate this account?', label: 'Reactivate', message: `${u.full_name} will be able to log in again.` })}>
                  {u.is_active ? 'Deactivate' : 'Reactivate'}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {data && <Pager page={page} count={data.count} onPage={setPage} />}
      <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} onConfirm={apply} loading={busy} title={confirm?.title} message={confirm?.message} confirmLabel={confirm?.label} danger={confirm?.patch?.is_active === false} />
    </AdminPage>
  )
}
