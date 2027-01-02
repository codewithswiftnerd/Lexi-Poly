import { useState } from 'react'
import { api } from '../../api/client'
import { useDebounced, useFetch } from '../../hooks/useFetch'
import Avatar from '../Avatar'
import Button from '../ui/Button'
import Modal from '../ui/Modal'
import { SearchInput } from './kit'

/** Pick someone who already has an account, by name or email. `taken(user)` explains why a person cannot be picked. */
export default function PersonPicker({ title, help, action, taken, busyId, onPick, onClose }) {
  const [q, setQ] = useState('')
  const dq = useDebounced(q.trim(), 250)
  const { data, loading } = useFetch(() => api.get('/admin/users/', { q: dq, page_size: 8 }), [dq])
  const people = (data?.results || []).filter((u) => u.is_active)
  return (
    <Modal open onClose={onClose} title={title}>
      {help && <p className="mb-4 text-[15px] leading-relaxed text-ink-soft">{help}</p>}
      <SearchInput placeholder="Search name or email" value={q} onChange={setQ} />
      <ul className="mt-3 divide-y divide-line">
        {people.map((u) => {
          const reason = taken(u)
          return (
            <li key={u.id} className="flex items-center gap-3 py-3">
              <Avatar user={u} />
              <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium">{u.full_name}</span><span className="block truncate text-sm text-ink-muted">{u.email}</span></span>
              {reason ? <span className="shrink-0 text-sm text-ink-muted">{reason}</span> : <Button variant="secondary" size="sm" className="h-10 shrink-0" loading={busyId === u.id} disabled={Boolean(busyId)} onClick={() => onPick(u)}>{action}</Button>}
            </li>
          )
        })}
      </ul>
      {!loading && people.length === 0 && <p className="py-6 text-center text-[15px] text-ink-muted">No account matches. They need to sign up on Pikamus first.</p>}
    </Modal>
  )
}
