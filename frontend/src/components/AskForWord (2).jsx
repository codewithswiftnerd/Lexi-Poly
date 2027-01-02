import { useState } from 'react'
import { api } from '../api/client'
import { useToast } from '../context/ToastContext'
import { plural } from '../lib/format'
import Button from './ui/Button'

/** Shown when a search finds nothing: turns a dead end into a request contributors can see. */
export default function AskForWord({ text, dialect, dialectName }) {
  const toast = useToast()
  const [state, setState] = useState({ busy: false, count: 0 })
  const ask = async () => {
    setState({ busy: true, count: 0 })
    try {
      const r = await api.post('/dictionary/requests/', { text, dialect })
      setState({ busy: false, count: r.count })
    } catch (err) { toast(err.message, 'error'); setState({ busy: false, count: 0 }) }
  }
  if (state.count) {
    return <p className="text-[15px] text-ink-soft" role="status">Thank you. “{text}” is on the list contributors see{state.count > 1 ? `, and it has now been asked for ${plural(state.count, 'time')}` : ''}.</p>
  }
  return (
    <div className="flex flex-col items-center gap-2.5">
      <Button onClick={ask} loading={state.busy}>Ask the community for this word</Button>
      <p className="text-sm text-ink-muted">{dialectName ? `${dialectName} contributors` : 'Contributors'} will see it. You do not need an account.</p>
    </div>
  )
}
