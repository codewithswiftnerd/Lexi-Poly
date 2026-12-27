import { useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import { api } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useFetch } from '../../hooks/useFetch'
import Pager from '../../components/Pager'
import Button from '../../components/ui/Button'
import Modal from '../../components/ui/Modal'
import { TextArea } from '../../components/ui/Field'
import { AdminPage, Facts, FilterTabs, SplitItem, SplitView } from '../../components/admin/kit'
import { Badge, EmptyState, ErrorState, Spinner } from '../../components/ui/misc'
import { ago, formatDate } from '../../lib/format'

function Detail({ a, onDecide }) {
  return (
    <article>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold">{a.full_name}</h2>
          <p className="mt-1 text-[15px] text-ink-muted">Wants to contribute to {a.dialect_name}. Applied {ago(a.created_at)}.</p>
        </div>
        {a.status === 'pending' ? (
          <div className="flex gap-2">
            <Button variant="secondary" className="h-11" onClick={() => onDecide('reject')}>Reject</Button>
            <Button className="h-11" onClick={() => onDecide('approve')}>Approve</Button>
          </div>
        ) : <Badge status={a.status} />}
      </div>
      {a.status !== 'pending' && (
        <p className="mt-4 rounded-lg bg-paper px-4 py-3 text-[15px] text-ink-soft">
          {a.status === 'approved' ? 'Approved' : 'Rejected'} by {a.reviewed_by_name || 'an administrator'} on {formatDate(a.reviewed_at, true)}.{a.admin_notes && ` “${a.admin_notes}”`}
        </p>
      )}
      <h3 className="mb-2 mt-7 text-lg font-semibold">Why they can contribute</h3>
      <p className="max-w-prose whitespace-pre-line break-words text-base leading-relaxed">{a.reason}</p>
      <h3 className="mb-2 mt-7 text-lg font-semibold">About them</h3>
      <Facts rows={[
        ['Age', a.age], ['Village', a.village], ['District or division', a.district], ['State', a.state],
        ['Phone', <a className="hover:underline" href={`tel:${a.phone_number}`}>{a.phone_number}</a>],
        ['Email', <a className="hover:underline" href={`mailto:${a.email}`}>{a.email}</a>],
        ...(a.applicant_email && a.applicant_email !== a.email ? [['Account email', a.applicant_email]] : []),
      ]} />
      {a.helpers.length > 0 && (
        <>
          <h3 className="mb-2 mt-7 text-lg font-semibold">Who helps them</h3>
          <ul className="divide-y divide-line border-y border-line">
            {a.helpers.map((h) => (
              <li key={h.id} className="py-3 text-[15px]"><span className="font-medium">{h.full_name}</span>, {h.relationship_display.toLowerCase()}, {h.age} years old<span className="block text-ink-muted">{h.phone_number}{h.email ? `, ${h.email}` : ''}</span></li>
            ))}
          </ul>
        </>
      )}
    </article>
  )
}

export default function Applications() {
  const toast = useToast()
  const { stats, refreshStats } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? 'pending'
  const openId = Number(params.get('open')) || null
  const [page, setPage] = useState(1)
  const [decision, setDecision] = useState(null)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const { data, loading, error, reload } = useFetch(() => api.get('/admin/applications/', { status, page }), [status, page])

  const go = (patch) => setParams((now) => {
    const next = new URLSearchParams(now)
    Object.entries(patch).forEach(([k, v]) => (v === null ? next.delete(k) : next.set(k, v)))
    return next
  }, { replace: true })

  const list = data?.results || []
  const picked = list.find((a) => a.id === openId)
  const shown = picked || list[0]

  const decide = async () => {
    setBusy(true)
    try {
      await api.post(`/admin/applications/${decision.app.id}/decision/`, { decision: decision.type, notes })
      toast(decision.type === 'approve' ? `${decision.app.full_name} is now a contributor` : 'Application rejected')
      setDecision(null)
      setNotes('')
      go({ open: null })
      reload()
      refreshStats()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }
  const approve = decision?.type === 'approve'

  return (
    <AdminPage title="Applications" help="People who asked to add words. Once approved, they can write in the dialect they applied for.">
      <FilterTabs label="Status" value={status} onChange={(v) => { go({ status: v, open: null }); setPage(1) }} tabs={[['pending', 'Waiting', stats?.pending_applications], ['approved', 'Approved'], ['rejected', 'Rejected'], ['', 'All']]} />
      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !data && <Spinner />}
      {data && !loading && list.length === 0 && <EmptyState title={status === 'pending' ? 'No one is waiting' : 'No applications here'}>{status === 'pending' ? 'New applications will appear here, and you will see the number in the menu.' : 'Choose another tab to see the rest.'}</EmptyState>}
      {list.length > 0 && (
        <SplitView
          chosen={Boolean(picked)} onBack={() => go({ open: null })} backLabel="All applications"
          list={(
            <>
              <ul className="divide-y divide-line border-y border-line">
                {list.map((a) => <li key={a.id}><SplitItem active={a.id === shown.id} onClick={() => go({ open: a.id })} title={a.full_name} meta={`${a.dialect_name}, ${a.village}`} end={ago(a.created_at)} /></li>)}
              </ul>
              <Pager page={page} count={data.count} onPage={(p) => { setPage(p); go({ open: null }) }} />
            </>
          )}
          detail={<Detail key={shown.id} a={shown} onDecide={(type) => { setNotes(''); setDecision({ app: shown, type }) }} />}
        />
      )}
      <Modal
        open={Boolean(decision)} onClose={() => setDecision(null)} size="sm" title={approve ? 'Approve application' : 'Reject application'}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setDecision(null)} disabled={busy}>Cancel</Button>
            <Button variant={approve ? 'primary' : 'danger'} onClick={decide} loading={busy}>{approve ? 'Approve' : 'Reject'}</Button>
          </>
        )}
      >
        <p className="mb-4 text-[15px] text-ink-soft">{approve ? `${decision?.app.full_name} will be able to add words in ${decision?.app.dialect_name}.` : `${decision?.app.full_name} will be told that the application was not approved.`}</p>
        <TextArea label="Note to the applicant (optional)" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={4000} />
      </Modal>
    </AdminPage>
  )
}
