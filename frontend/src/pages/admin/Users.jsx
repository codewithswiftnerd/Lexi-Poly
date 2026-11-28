import { useState } from 'react'
import { Search } from 'lucide-react'
import { api } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useDebounced, useFetch } from '../../hooks/useFetch'
import Pager from '../../components/Pager'
import Button from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Modal'
import { Badge, EmptyState, ErrorState, PageHeader, Spinner, Tabs } from '../../components/ui/misc'
import { formatDate } from '../../lib/format'

export default function Users() {
  const toast = useToast()
  const [q, setQ] = useState('')
  const [role, setRole] = useState('')
  const [page, setPage] = useState(1)
  const dq = useDebounced(q, 300)
  const { data, loading, error, reload, setData } = useFetch(() => api.get('/admin/users/', { q: dq, role, page }), [dq, role, page])
  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(false)

  const apply = async () => {
    setBusy(true)
    try {
      const updated = await api.patch(`/admin/users/${confirm.user.id}/`, confirm.patch)
      setData((d) => ({ ...d, results: d.results.map((u) => (u.id === updated.id ? updated : u)) }))
      toast('User updated')
      setConfirm(null)
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  return (
    <div>
      <PageHeader title="Users" subtitle="Everyone with an account. Contributor status is granted by approving an application." />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={role} onChange={(v) => { setRole(v); setPage(1) }} tabs={[['', 'All'], ['member', 'Members'], ['contributor', 'Contributors'], ['admin', 'Admins']]} />
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <input className="input h-10 pl-9 text-sm" placeholder="Search name or email" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
        </div>
      </div>
      <div className="card overflow-hidden">
        {loading && <Spinner />}
        {error && <div className="px-5"><ErrorState error={error} onRetry={reload} /></div>}
        {data && !loading && data.results.length === 0 && <EmptyState title="No users found" />}
        {data && data.results.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-paper text-xs uppercase tracking-wider text-ink-faint">
                <tr><th className="px-5 py-3 font-medium">Name</th><th className="px-5 py-3 font-medium">Role</th><th className="px-5 py-3 font-medium">Joined</th><th className="px-5 py-3 font-medium">Status</th><th className="px-5 py-3" /></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.results.map((u) => (
                  <tr key={u.id} className={u.is_active ? '' : 'opacity-60'}>
                    <td className="px-5 py-3"><p className="font-medium text-ink">{u.full_name}</p><p className="text-ink-muted">{u.email}</p></td>
                    <td className="px-5 py-3 capitalize">{u.is_admin ? 'admin' : u.profile?.role}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-ink-muted">{formatDate(u.date_joined)}</td>
                    <td className="px-5 py-3">{u.is_active ? <Badge status="approved">Active</Badge> : <Badge status="rejected">Deactivated</Badge>}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      {!u.is_admin && u.profile?.role === 'contributor' && (
                        <Button variant="ghost" size="sm" onClick={() => setConfirm({ user: u, patch: { role: 'member' }, title: 'Revoke contributor access?', message: `${u.full_name} will no longer be able to add or edit entries. Their existing entries are kept.` })}>Revoke contributor</Button>
                      )}
                      {!u.is_admin && (
                        <Button variant={u.is_active ? 'danger-ghost' : 'ghost'} size="sm" onClick={() => setConfirm({ user: u, patch: { is_active: !u.is_active }, title: u.is_active ? 'Deactivate account?' : 'Reactivate account?', message: u.is_active ? `${u.full_name} will be signed out and unable to log in.` : `${u.full_name} will be able to log in again.` })}>
                          {u.is_active ? 'Deactivate' : 'Reactivate'}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pager page={page} count={data.count} onPage={setPage} />}
      </div>
      <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} onConfirm={apply} loading={busy} title={confirm?.title} message={confirm?.message} danger={confirm?.patch?.is_active === false} />
    </div>
  )
}
