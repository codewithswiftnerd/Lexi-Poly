import { useEffect, useState } from 'react'
import Button from './ui/Button'
import { TextArea } from './ui/Field'
import { daysLeft } from '../lib/format'

/**
 * Approve / reject with an optional comment. Shows where the vote stands.
 * `onDecide(decision, comment)` must return a promise.
 */
export default function DecisionBox({ item, onDecide, who = 'reviewers', approveLabel = 'Approve', rejectLabel = 'Reject', commentHint }) {
  const [comment, setComment] = useState(item.my_comment || '')
  const [busy, setBusy] = useState('')
  useEffect(() => { setComment(item.my_comment || '') }, [item.id, item.my_comment])

  const go = async (decision) => {
    setBusy(decision)
    try { await onDecide(decision, comment) } finally { setBusy('') }
  }
  const left = daysLeft(item.deadline)

  return (
    <section className="card p-5">
      <h2 className="font-serif text-lg font-semibold">Your decision</h2>
      <p className="mt-1 text-sm text-ink-muted">
        {item.approvals} of {item.approvals_required} {who} have approved
        {item.rejections > 0 && <>, {item.rejections} rejected (it is archived after {item.rejections_to_archive})</>}
        {left && <> · {left}</>}
      </p>
      {item.my_decision && (
        <p className="mt-3 rounded-lg bg-paper-deep px-3 py-2 text-sm">
          You {item.my_decision === 'approve' ? 'approved' : 'rejected'} this. You can change your mind until the vote is closed.
        </p>
      )}
      <TextArea
        className="mt-4" label="Comment (optional)" rows={3} maxLength={2000} value={comment}
        onChange={(e) => setComment(e.target.value)}
        hint={commentHint || 'Say why, especially if you reject. The editors can read it.'}
      />
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={() => go('reject')} loading={busy === 'reject'} disabled={Boolean(busy)}>{rejectLabel}</Button>
        <Button onClick={() => go('approve')} loading={busy === 'approve'} disabled={Boolean(busy)}>{approveLabel}</Button>
      </div>
    </section>
  )
}
