import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import { api } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useFetch } from '../../hooks/useFetch'
import Button from '../../components/ui/Button'
import Modal from '../../components/ui/Modal'
import { TextArea } from '../../components/ui/Field'
import { Badge, EmptyState, ErrorState, Spinner } from '../../components/ui/misc'
import { daysLeft, formatDate } from '../../lib/format'

function Row({ label, children }) {
  return <div className="grid grid-cols-[9rem_1fr] gap-2 py-1 text-sm"><dt className="text-ink-muted">{label}</dt><dd>{children || '—'}</dd></div>
}

export default function EditorApplications() {
  const toast = useToast()
  const outlet = useOutletContext()
  const { isEditor, isChief } = useAuth()
  const { data, loading, error, reload } = useFetch(() => api.get('/editorial/editor/applications/'), [])
  const [open, setOpen] = useState(null)
  const [dec, setDec] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async () => {
    setBusy(true)
    try {
      const chief = dec.level === 'chief'
      await api.post(
        `/editorial/editor/applications/${dec.app.id}/${chief ? 'final' : 'decision'}/`,
        chief ? { decision: dec.type, notes: note } : { decision: dec.type, comment: note },
      )
      toast(chief ? (dec.type === 'approve' ? `${dec.app.full_name} is now a contributor` : 'Application rejected') : 'Your vote is recorded')
      setDec(null)
      setNote('')
      reload()
      outlet?.reloadSummary?.()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  return (
    <div className="card">
      {loading && <Spinner />}
      {error && <div className="px-5"><ErrorState error={error} onRetry={reload} /></div>}
      {data && !loading && data.length === 0 && <EmptyState title="No applications waiting">Nobody has applied to contribute to your dialects.</EmptyState>}
      <ul className="divide-y divide-line">
        {data?.map((a) => {
          const isOpen = open === a.id
          return (
            <li key={a.id}>
              <button onClick={() => setOpen(isOpen ? null : a.id)} className="flex w-full items-center gap-4 px-5 py-4 text-left hover:bg-paper" aria-expanded={isOpen}>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{a.full_name} <span className="font-normal text-ink-muted">· {a.dialect_name}</span></p>
                  <p className="truncate text-sm text-ink-muted">{a.village}, {a.district} · {a.approvals} of {a.approvals_required} editors approved · {daysLeft(a.deadline)}</p>
                </div>
                {a.stage === 'awaiting_chief' && <Badge status="approved">Waiting for the Editor-in-Chief</Badge>}
                {a.my_decision && <Badge status={a.my_decision === 'approve' ? 'approved' : 'rejected'}>{a.my_decision === 'approve' ? 'You approved' : 'You rejected'}</Badge>}
                <ChevronDown className={`h-4 w-4 text-ink-faint transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && (
                <div className="animate-fade-in border-t border-line bg-paper px-5 py-5">
                  <div className="grid gap-6 lg:grid-cols-2">
                    <dl>
                      <Row label="Age">{a.age}</Row>
                      <Row label="Phone">{a.phone_number}</Row>
                      <Row label="Email">{a.email}</Row>
                      <Row label="Village">{a.village}</Row>
                      <Row label="District/division">{a.district}</Row>
                      <Row label="State">{a.state}</Row>
                      <Row label="Applied">{formatDate(a.created_at)}</Row>
                    </dl>
                    <div>
                      <p className="mb-1 text-sm text-ink-muted">Why they can contribute</p>
                      <p className="whitespace-pre-line rounded-lg border border-line bg-white p-3 text-sm leading-relaxed">{a.reason}</p>
                      {a.helpers.length > 0 && (
                        <div className="mt-4 space-y-2">
                          <p className="text-sm text-ink-muted">Helping them</p>
                          {a.helpers.map((h) => (
                            <p key={h.id} className="rounded-lg border border-line bg-white p-3 text-sm">
                              <span className="font-medium">{h.full_name}</span> <span className="text-ink-muted">· {h.relationship_display}, age {h.age} · {h.phone_number}</span>
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  {a.votes.length > 0 && (
                    <ul className="mt-5 space-y-1 text-sm">
                      {a.votes.map((v, i) => (
                        <li key={i}><span className="font-medium">{v.user_name}</span> {v.decision === 'approve' ? 'approved' : 'rejected'}{v.comment && <span className="text-ink-soft"> — “{v.comment}”</span>}</li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-5 flex flex-wrap justify-end gap-2">
                    {isEditor && (
                      <>
                        <Button variant="secondary" onClick={() => setDec({ app: a, type: 'reject', level: 'editor' })}>Reject</Button>
                        <Button onClick={() => setDec({ app: a, type: 'approve', level: 'editor' })}>Approve</Button>
                      </>
                    )}
                    {isChief && (
                      <>
                        <Button variant="secondary" onClick={() => setDec({ app: a, type: 'reject', level: 'chief' })}>Reject as Editor-in-Chief</Button>
                        {a.stage === 'awaiting_chief' && <Button onClick={() => setDec({ app: a, type: 'approve', level: 'chief' })}>Give final approval</Button>}
                      </>
                    )}
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ul>

      <Modal
        open={Boolean(dec)} onClose={() => setDec(null)} size="sm"
        title={dec?.level === 'chief' ? (dec?.type === 'approve' ? 'Final approval' : 'Reject application') : (dec?.type === 'approve' ? 'Approve application' : 'Reject application')}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setDec(null)} disabled={busy}>Cancel</Button>
            <Button variant={dec?.type === 'approve' ? 'primary' : 'danger'} onClick={run} loading={busy}>{dec?.type === 'approve' ? 'Approve' : 'Reject'}</Button>
          </>
        )}
      >
        <p className="mb-4 text-sm text-ink-soft">
          {dec?.level === 'chief' && dec?.type === 'approve'
            ? `${dec?.app.full_name} will be able to add words for ${dec?.app.dialect_name}.`
            : `You are voting on ${dec?.app.full_name}'s application for ${dec?.app.dialect_name}.`}
        </p>
        <TextArea label={dec?.level === 'chief' ? 'Note to the applicant (optional)' : 'Comment (optional)'} rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
      </Modal>
    </div>
  )
}
