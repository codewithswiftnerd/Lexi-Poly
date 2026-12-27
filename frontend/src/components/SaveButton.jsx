import { Bookmark } from 'lucide-react'
import { toggleSaved, useSaved } from '../lib/saved'

export default function SaveButton({ id, word, compact = false }) {
  const on = useSaved().includes(id)
  return (
    <button
      type="button" onClick={() => toggleSaved(id)} aria-pressed={on} aria-label={compact ? `Save ${word}` : undefined} title={compact ? (on ? 'Saved' : 'Save') : undefined}
      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm hover:bg-paper-deep ${on ? 'font-medium text-forest-700' : 'text-ink-muted hover:text-ink'}`}
    >
      <Bookmark className={`h-4 w-4 ${on ? 'fill-current' : ''}`} /> {!compact && (on ? 'Saved' : 'Save')}
    </button>
  )
}
