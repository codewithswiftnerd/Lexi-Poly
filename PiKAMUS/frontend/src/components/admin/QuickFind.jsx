import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import { api } from '../../api/client'
import { useDebounced } from '../../hooks/useFetch'
import { STAGE_LABELS } from '../../lib/format'

/** Find any word, person or page from anywhere in the admin. Opens with Ctrl K (Cmd K on a Mac). */
export default function QuickFind({ open, onClose, pages }) {
  const [q, setQ] = useState('')
  const [found, setFound] = useState({ words: [], people: [] })
  const [active, setActive] = useState(0)
  const [busy, setBusy] = useState(false)
  const dq = useDebounced(q.trim(), 200)
  const boxRef = useRef(null)

  useEffect(() => { if (open) { setQ(''); setFound({ words: [], people: [] }); setActive(0) } }, [open])

  useEffect(() => {
    if (!open || !dq) { setFound({ words: [], people: [] }); return undefined }
    const ctrl = new AbortController()
    const opts = { signal: ctrl.signal }
    setBusy(true)
    Promise.all([
      api.get('/admin/entries/', { q: dq, page_size: 6 }, opts),
      api.get('/admin/users/', { q: dq, page_size: 4 }, opts),
    ]).then(([words, people]) => { setFound({ words: words.results, people: people.results }); setActive(0); setBusy(false) })
      .catch((e) => { if (e.name !== 'AbortError') setBusy(false) })
    return () => ctrl.abort()
  }, [dq, open])

  if (!open) return null
  const typed = q.trim().toLowerCase()
  const groups = [
    ['Words', found.words.map((w) => ({ key: `w${w.id}`, to: `/admin/entries/${w.id}`, name: w.headword, note: w.definition_en, end: `${w.dialect_name}, ${STAGE_LABELS[w.status].toLowerCase()}`, word: true }))],
    ['People', found.people.map((u) => ({ key: `u${u.id}`, to: `/admin/users?q=${encodeURIComponent(u.email)}`, name: u.full_name, note: u.email }))],
    ['Pages', pages.filter((p) => !typed || p.label.toLowerCase().includes(typed)).map((p) => ({ key: p.to, to: p.to, name: p.label }))],
  ].filter(([, items]) => items.length)
  const flat = groups.flatMap(([, items]) => items)

  const onKey = (e) => {
    if (e.key === 'Escape') { onClose(); return }
    if (e.key === 'Enter') { e.preventDefault(); boxRef.current?.querySelector('[data-active=true]')?.click(); return }
    if (!flat.length || !['ArrowDown', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    const next = (active + (e.key === 'ArrowDown' ? 1 : -1) + flat.length) % flat.length
    setActive(next)
    boxRef.current?.querySelectorAll('[data-row]')[next]?.scrollIntoView({ block: 'nearest' })
  }

  return createPortal(
    <div className="fixed inset-0 z-[65] flex items-start justify-center px-3 pt-[10vh]" role="dialog" aria-modal="true" aria-label="Find">
      <div className="absolute inset-0 animate-fade-in bg-ink/40" onClick={onClose} />
      <div ref={boxRef} className="relative w-full max-w-xl overflow-hidden rounded-xl bg-white shadow-lift" onKeyDown={onKey}>
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="h-5 w-5 shrink-0 text-ink-muted" />
          {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
          <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setActive(0) }} placeholder="Type a word, a meaning, a name or a page" aria-label="Find" className="h-14 w-full bg-transparent text-[17px] placeholder:text-ink-muted focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0" />
          <button type="button" onClick={onClose} className="rounded-md px-2 py-1 text-sm text-ink-muted hover:bg-paper-deep">Close</button>
        </div>
        <div className="max-h-[55vh] overflow-y-auto p-2">
          {groups.map(([name, items]) => (
            <div key={name} className="mb-1">
              <p className="px-3 py-1.5 text-sm text-ink-muted">{name}</p>
              {items.map((it) => {
                const on = flat.indexOf(it) === active
                return (
                  <Link
                    key={it.key} to={it.to} data-row data-active={on} tabIndex={-1} onClick={onClose} onMouseMove={() => setActive(flat.indexOf(it))}
                    className={`flex items-baseline justify-between gap-3 rounded-lg px-3 py-2.5 ${on ? 'bg-forest-50' : ''}`}
                  >
                    <span className="min-w-0 truncate"><span className={it.word ? 'font-serif text-[17px] font-semibold' : 'text-[15px]'}>{it.name}</span>{it.note && <span className="ml-2 text-sm text-ink-muted">{it.note}</span>}</span>
                    {it.end && <span className="hidden shrink-0 text-sm text-ink-muted sm:inline">{it.end}</span>}
                  </Link>
                )
              })}
            </div>
          ))}
          {!flat.length && <p className="px-3 py-8 text-center text-[15px] text-ink-muted">{busy ? 'Looking…' : `Nothing found for “${q.trim()}”.`}</p>}
        </div>
      </div>
    </div>,
    document.body,
  )
}
