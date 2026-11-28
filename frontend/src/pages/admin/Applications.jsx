import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { api } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useFetch } from '../../hooks/useFetch'
import Pager from '../../components/Pager'
import Button from '../../components/ui/Button'
import Modal from '../../components/ui/Modal'
import { TextArea } from '../../components/ui/Field'
import { Badge, EmptyState, ErrorState, PageHeader, Spinner, Tabs } from '../../components/ui/misc'
import { formatDate } from '../../lib/format'

function Row({ label, children }) {
  return <div className="grid grid-cols-[9rem_1fr] gap-2 py-1 text-sm"><dt className="text-ink-muted">{label}</dt><dd className="text-ink">{children || '—'}</dd></div>
}

export default function Applications() {
  const toast = useToast()
  const [status, setStatus] = useState('pending')
  const [page, setPage] = useState(1)
  const [expanded, setExpanded] = useState(null)
  const [decision, setDecision] = useState(null)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const { data, loading, error, reload } = useFetch(() => api.get('/admin/applications/', { status, page }), [status, page])

  const decide = async () => {
    setBusy(true)
    try {
      await api.post(`/admin/applications/${decision.app.id}/decision/`, { decision: decision.type, notes })
      toast(decision.type === 'approve' ? `${decision.app.full_name} is now a contributor` : 'Application rejected')
      setDecision(null)
      setNotes('')
      reload()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  return (
    <div>
      <PageHeader title="Contributor applications" subtitle="Approve community members to contribute to a dialect." />
      <Tabs value={status} onChange={(v) => { setStatus(v); setPage(1) }} tabs={[['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['', 'All']]} />
      <div className="card mt-4">
        {loading && <Spinner />}
        {error && <div className="px-5"><ErrorState error={error} onRetry={reload} /></div>}
        {data && !loading && data.results.length === 0 && <EmptyState title="No applications">{status === 'pending' ? 'You are all caught up.' : 'Nothing to show.'}</EmptyState>}
        <ul className="divide-y divide-line">
          {data?.results.map((a) => {
            const open = expanded === a.id
            return (
              <li key={a.id}>
                <button onClick={() => setExpanded(open ? null : a.id)} className="flex w-full items-center gap-4 px-5 py-4 text-left hover:bg-paper" aria-expanded={open}>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-ink">{a.full_name} <span className="font-normal text-ink-muted">· {a.dialect_name}</span></p>
                    <p className="truncate text-sm text-ink-muted">{a.village}, {a.district} · applied {formatDate(a.created_at)}</p>
                  </div>
                  <Badge status={a.status} />
                  <ChevronDown className={`h-4 w-4 text-ink-faint transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && (
                  <div className="animate-fade-in border-t border-line bg-paper px-5 py-5">
                    <div className="grid gap-6 lg:grid-cols-2">
                      <dl>
                        <Row label="Account">{a.applicant_email}</Row>
                        <Row label="Age">{a.age}</Row>
                        <Row label="Phone">{a.phone_number}</Row>
                        <Row label="Email">{a.email}</Row>
                        <Row label="Village">{a.village}</Row>
                        <Row label="District/division">{a.district}</Row>
                        <Row label="State">{a.state}</Row>
                        <Row label="Dialect">{a.dialect_name}</Row>
                      </dl>
                      <div>
                        <p className="mb-1 text-sm text-ink-muted">Reason for eligibility</p>
                        <p className="whitespace-pre-line rounded-lg border border-line bg-white p-3 text-sm leading-relaxed">{a.reason}</p>
                        {a.helpers.length > 0 && (
                          <div className="mt-4">
                            <p className="mb-1 text-sm text-ink-muted">Assisting {a.helpers.length === 1 ? 'person' : 'people'}</p>
                            {a.helpers.map((h) => (
                              <div key={h.id} className="mb-2 rounded-lg border border-line bg-white p-3 text-sm">
                                <p className="font-medium">{h.full_name} <span className="font-normal text-ink-muted">· {h.relationship_display}, age {h.age}</span></p>
                                <p className="text-ink-muted">{h.phone_number}{h.email ? ` · ${h.email}` : ''}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    {a.status === 'pending' ? (
                      <div className="mt-5 flex justify-end gap-2">
                        <Button variant="secondary" onClick={() => setDecision({ app: a, type: 'reject' })}>Reject</Button>
                        <Button onClick={() => setDecision({ app: a, type: 'approve' })}>Approve</Button>
                      </div>
                    ) : (
                      <p className="mt-5 text-sm text-ink-muted">
                        {a.status === 'approved' ? 'Approved' : 'Rejected'} by {a.reviewed_by_name || 'an administrator'} on {formatDate(a.reviewed_at, true)}
                        {a.admin_notes && <> — “{a.admin_notes}”</>}
                      </p>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
        {data && <Pager page={page} count={data.count} onPage={setPage} />}
      </div>

      <Modal
        open={Boolean(decision)} onClose={() => setDecision(null)} size="sm"
        title={decision?.type === 'approve' ? 'Approve application' : 'Reject application'}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setDecision(null)} disabled={busy}>Cancel</Button>
            <Button variant={decision?.type === 'approve' ? 'primary' : 'danger'} onClick={decide} loading={busy}>{decision?.type === 'approve' ? 'Approve' : 'Reject'}</Button>
          </>
        )}
      >
        <p className="mb-4 text-sm text-ink-soft">
          {decision?.type === 'approve'
            ? `${decision?.app.full_name} will be able to add entries for ${decision?.app.dialect_name}.`
            : `${decision?.app.full_name} will see that the application was not approved.`}
        </p>
        <TextArea label="Note to the applicant (optional)" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={4000} />
      </Modal>
    </div>
  )
}
