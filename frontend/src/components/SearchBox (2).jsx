import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import { api } from '../api/client'
import { useDebounced } from '../hooks/useFetch'
import DialectSelect from './DialectSelect'
import Button from './ui/Button'

/**
 * Word search + dialect selector + search button, with live suggestions.
 * Desktop: side by side. Mobile: stacked.
 */
export default function SearchBox({ dialects, initialQuery = '', initialDialect = '', size = 'lg', autoFocus = false }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState(initialQuery)
  const [dialect, setDialect] = useState(initialDialect)
  const [suggestions, setSuggestions] = useState([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const debounced = useDebounced(query.trim(), 180)
  const wrapRef = useRef(null)
  const listId = useId()

  useEffect(() => { setQuery(initialQuery) }, [initialQuery])
  useEffect(() => { setDialect(initialDialect) }, [initialDialect])

  useEffect(() => {
    if (!debounced) { setSuggestions([]); return undefined }
    const ctrl = new AbortController()
    api.get('/dictionary/suggest/', { q: debounced, dialect }, { signal: ctrl.signal })
      .then((d) => { setSuggestions(d.results); setActive(-1) })
      .catch(() => {})
    return () => ctrl.abort()
  }, [debounced, dialect])

  useEffect(() => {
    const onDown = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  const go = (s) => {
    setOpen(false)
    navigate(`/dictionary/${s.dialect}/${encodeURIComponent(s.slug)}`)
  }

  const submit = (e) => {
    e.preventDefault()
    if (active >= 0 && suggestions[active]) { go(suggestions[active]); return }
    const q = query.trim()
    if (!q) return
    setOpen(false)
    const params = new URLSearchParams({ q })
    if (dialect) params.set('dialect', dialect)
    navigate(`/search?${params}`)
  }

  const onKeyDown = (e) => {
    if (!open || !suggestions.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % suggestions.length) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a <= 0 ? suggestions.length - 1 : a - 1)) }
    if (e.key === 'Escape') setOpen(false)
  }

  const h = size === 'lg' ? 'h-14 text-[17px]' : 'h-11'
  const showList = open && query.trim() && suggestions.length > 0

  return (
    <form onSubmit={submit} role="search" className="w-full">
      {/* Sketch: [ keyword search | language | 🔍 ] as one bar; the language part has a different opacity. */}
      <div className="flex flex-col gap-2 overflow-visible rounded-2xl border border-white/70 bg-white/85 p-1.5 shadow-soft backdrop-blur-sm sm:flex-row sm:items-stretch sm:gap-0">
        <div ref={wrapRef} className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-faint" />
          <input
            type="search"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(-1) }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder="Search a word or its meaning…"
            autoFocus={autoFocus}
            autoComplete="off"
            spellCheck={false}
            aria-label="Word to search"
            role="combobox"
            aria-expanded={Boolean(showList)}
            aria-controls={listId}
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            className={`w-full rounded-xl border-0 bg-transparent pl-12 pr-4 text-ink placeholder:text-ink-faint focus:outline-none focus:ring-2 focus:ring-forest-100 ${h}`}
          />
          {showList && (
            <ul id={listId} role="listbox" className="absolute left-0 right-0 top-full z-30 mt-2 animate-fade-in overflow-hidden rounded-xl border border-line bg-white py-1 shadow-lift">
              {suggestions.map((s, i) => (
                <li
                  key={`${s.dialect}-${s.slug}`}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => { e.preventDefault(); go(s) }}
                  className={`flex cursor-pointer items-baseline justify-between gap-3 px-4 py-2.5 hover:bg-paper-deep ${i === active ? 'bg-paper-deep' : ''}`}
                >
                  <span className="min-w-0">
                    <span className="font-serif text-[17px] font-semibold text-ink">{s.headword}</span>
                    {s.definition_en && <span className="ml-2 truncate text-sm text-ink-muted">{s.definition_en}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-ink-faint">{s.dialect_name}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex gap-1.5 sm:gap-0">
          <div className="flex-1 sm:w-52 sm:flex-none">
            <DialectSelect
              dialects={dialects}
              value={dialect}
              onChange={setDialect}
              aria-label="Language or dialect"
              className={`rounded-xl border-0 bg-paper-deep/80 focus:ring-forest-100 sm:rounded-none sm:border-l sm:border-line ${h}`}
            />
          </div>
          <Button type="submit" size="icon" aria-label="Search" className={`rounded-xl sm:ml-1.5 ${size === 'lg' ? 'h-14 w-14' : 'h-11 w-11'}`}>
            <Search className="h-5 w-5" />
          </Button>
        </div>
      </div>
    </form>
  )
}
