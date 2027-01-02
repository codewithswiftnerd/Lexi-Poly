import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { BookOpen, Search, X } from 'lucide-react'
import { api } from '../api/client'
import { useDebounced, useFetch } from '../hooks/useFetch'
import EntryDetail from '../components/EntryDetail'
import { useHeaderTitle } from '../context/HeaderContext'
import Button from '../components/ui/Button'
import { EmptyState, ErrorState, Spinner } from '../components/ui/misc'

function AlphabetBar({ letters, other, active, onSelect }) {
  const btn = (key, label, count) => {
    const isActive = active === key
    const empty = count === 0
    return (
      <button
        key={key}
        onClick={() => onSelect(isActive ? '' : key)}
        disabled={empty && !isActive}
        aria-pressed={isActive}
        title={count !== undefined ? `${count} word${count === 1 ? '' : 's'}` : undefined}
        className={`flex h-11 min-w-[2.5rem] flex-1 items-center justify-center border-r border-line font-serif text-[15px] font-semibold transition-colors last:border-r-0 ${
          isActive ? 'bg-forest-600 text-white' : empty ? 'cursor-default bg-paper/60 text-ink-faint/50' : 'bg-white text-ink-soft hover:bg-forest-50 hover:text-forest-700'
        }`}
      >
        {label}
      </button>
    )
  }
  return (
    <nav aria-label="Filter by letter" className="flex overflow-x-auto rounded-xl border border-line-strong bg-white">
      <button
        onClick={() => onSelect('')}
        aria-pressed={!active}
        className={`flex h-11 shrink-0 items-center border-r border-line px-4 text-sm font-medium ${!active ? 'bg-ink text-white' : 'bg-white text-ink-soft hover:bg-paper-deep'}`}
      >
        All
      </button>
      {letters.map((l) => btn(l.letter, l.letter, l.count))}
      {other > 0 && btn('#', '#', other)}
    </nav>
  )
}

export default function DictionaryPage() {
  const { dialect, slug } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const letter = params.get('letter') || ''
  const [filter, setFilter] = useState(params.get('q') || '')
  const q = useDebounced(filter.trim(), 250)
  const activeRef = useRef(null)
  const listRef = useRef(null)

  const dialectInfo = useFetch(() => api.get(`/languages/dialects/${dialect}/`), [dialect])
  useHeaderTitle(dialectInfo.data?.name)
  const letterIndex = useFetch(() => api.get('/dictionary/letters/', { dialect }), [dialect])

  // Word list with "load more" pagination.
  const [list, setList] = useState({ items: [], next: null, count: 0, loading: true, error: null, page: 1 })
  useEffect(() => {
    let alive = true
    setList((l) => ({ ...l, loading: true, error: null }))
    api.get('/dictionary/entries/', { dialect, letter, q, page: 1, page_size: 100 })
      .then((d) => alive && setList({ items: d.results, next: d.next, count: d.count, loading: false, error: null, page: 1 }))
      .catch((error) => alive && setList((l) => ({ ...l, loading: false, error })))
    return () => { alive = false }
  }, [dialect, letter, q])

  const loadMore = async () => {
    const page = list.page + 1
    setList((l) => ({ ...l, loading: true }))
    try {
      const d = await api.get('/dictionary/entries/', { dialect, letter, q, page, page_size: 100 })
      setList((l) => ({ items: [...l.items, ...d.results], next: d.next, count: d.count, loading: false, error: null, page }))
    } catch (error) {
      setList((l) => ({ ...l, loading: false, error }))
    }
  }

  // Keep ?q= in the URL so filtered views can be shared.
  useEffect(() => {
    const next = new URLSearchParams(params)
    if (q) next.set('q', q); else next.delete('q')
    if (next.toString() !== params.toString()) setParams(next, { replace: true })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const entry = useFetch(() => (slug ? api.get(`/dictionary/entries/${dialect}/${slug}/`) : Promise.resolve(null)), [dialect, slug])

  // Keep the selected word visible: scroll only the word list on desktop,
  // and bring the expanded word under the sticky bars on phones.
  useEffect(() => {
    const item = activeRef.current
    const listEl = listRef.current
    if (!item || !listEl) return
    if (window.matchMedia('(min-width: 1024px)').matches) {
      const top = item.offsetTop // the list is position:relative, so this is relative to it
      if (top < listEl.scrollTop || top + item.offsetHeight > listEl.scrollTop + listEl.clientHeight) {
        listEl.scrollTo({ top: Math.max(0, top - listEl.clientHeight / 3), behavior: 'smooth' })
      }
    } else {
      const y = item.getBoundingClientRect().top + window.scrollY - 136
      window.scrollTo({ top: y, behavior: 'smooth' })
    }
  }, [slug, list.items.length])

  const selectLetter = (l) => {
    const next = new URLSearchParams()
    if (l) next.set('letter', l)
    navigate(`/dictionary/${dialect}${slug ? `/${slug}` : ''}?${next}`, { replace: false })
    setFilter('')
  }

  if (dialectInfo.error?.status === 404) {
    return (
      <div className="container-page py-16">
        <EmptyState icon={BookOpen} title="Dialect not found" action={<Link to="/languages" className="font-medium text-forest-700 hover:underline">See all languages</Link>}>
          This dialect does not exist or is not available yet.
        </EmptyState>
      </div>
    )
  }

  const qs = letter ? `?letter=${encodeURIComponent(letter)}` : ''
  const d = dialectInfo.data

  return (
    <div className="container-page py-6 sm:py-10">
      <div className="mb-5">
        <Link to="/languages" className="text-[15px] text-ink-muted hover:underline">{d?.cluster_name || 'Dictionary'}</Link>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">{d?.name || ' '}</h1>
        {d && <p className="mt-1 text-[15px] text-ink-muted">{d.entry_count} published {d.entry_count === 1 ? 'word' : 'words'}{d.entry_count > 3 && <>. <Link to={`/practise?dialect=${d.slug}`} className="text-forest-700 underline underline-offset-4">Practise them</Link></>}</p>}
      </div>

      <div className="sticky top-16 z-20 -mx-4 mb-6 bg-paper/95 px-4 py-2 backdrop-blur-sm sm:mx-0 sm:px-0">
        <AlphabetBar letters={letterIndex.data?.letters || []} other={letterIndex.data?.other || 0} active={letter} onSelect={selectLetter} />
      </div>

      <div className="grid gap-8 lg:grid-cols-[300px_1fr]">
        {/* Word list (hidden on mobile while reading an entry) */}
        <aside aria-label="Words">
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={`Filter ${d?.name || ''} words…`}
              className="input h-10 pl-9 pr-9 text-sm"
              aria-label="Filter words"
            />
            {filter && (
              <button onClick={() => setFilter('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-faint hover:text-ink" aria-label="Clear filter"><X className="h-4 w-4" /></button>
            )}
          </div>
          <p className="mb-2 px-1 text-xs text-ink-faint">
            {list.loading && !list.items.length ? 'Loading…' : `${list.count} word${list.count === 1 ? '' : 's'}${letter ? ` starting with “${letter}”` : ''}`}
          </p>
          {list.error && <ErrorState error={list.error} />}
          <ul ref={listRef} className="relative overflow-hidden rounded-xl border border-line bg-white lg:max-h-[calc(100vh-16rem)] lg:overflow-y-auto">
            {list.items.map((w) => {
              const isActive = w.slug === slug
              return (
                <li key={w.id} ref={isActive ? activeRef : undefined} className="border-b border-line last:border-b-0">
                  <Link
                    to={isActive ? `/dictionary/${dialect}${qs}` : `/dictionary/${dialect}/${encodeURIComponent(w.slug)}${qs}`}
                    aria-current={isActive ? 'page' : undefined}
                    aria-expanded={isActive}
                    className={`block px-4 py-3 transition-colors ${isActive ? 'bg-forest-50' : 'hover:bg-paper'}`}
                  >
                    <span className={`font-serif text-[17px] font-semibold ${isActive ? 'text-forest-700' : 'text-ink'}`}>{w.headword}</span>
                    {w.definition_en && <span className="mt-0.5 block truncate text-sm text-ink-muted">{w.definition_en}</span>}
                  </Link>
                  {/* Phones: the word expands in place with its collapsible details (sketch 4). */}
                  {isActive && (
                    <div className="border-t border-line px-4 py-5 lg:hidden">
                      {entry.loading && <Spinner />}
                      {entry.error && <ErrorState error={entry.error} onRetry={entry.reload} />}
                      {entry.data && !entry.loading && <EntryDetail entry={entry.data} dialectSlug={dialect} letter={letter} />}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          {!list.loading && list.items.length === 0 && !list.error && (
            <EmptyState icon={BookOpen} title={q || letter ? 'No matching words' : 'No words yet'}>
              {q || letter ? 'Try another letter or clear the filter.' : 'Published words for this dialect will appear here.'}
            </EmptyState>
          )}
          {list.next && (
            <Button variant="secondary" className="mt-3 w-full" onClick={loadMore} loading={list.loading}>Load more</Button>
          )}
        </aside>

        {/* Preview / details panel */}
        <section className="hidden min-w-0 lg:block" aria-live="polite">
          <div className="card min-h-[24rem] p-5 sm:p-8">
            {!slug && (
              <EmptyState icon={BookOpen} title="Select a word">Choose a word from the list to see its meaning, pronunciation and examples.</EmptyState>
            )}
            {slug && entry.loading && <Spinner />}
            {slug && entry.error && (entry.error.status === 404
              ? <EmptyState icon={BookOpen} title="Word not found">This word is not in the published dictionary.</EmptyState>
              : <ErrorState error={entry.error} onRetry={entry.reload} />)}
            {slug && entry.data && !entry.loading && <EntryDetail entry={entry.data} dialectSlug={dialect} letter={letter} />}
          </div>
        </section>
      </div>
    </div>
  )
}
