import { Link, useSearchParams } from 'react-router-dom'
import { SearchX } from 'lucide-react'
import { api } from '../api/client'
import { useFetch } from '../hooks/useFetch'
import { useDialects } from '../hooks/useDialects'
import AskForWord from '../components/AskForWord'
import SearchBox from '../components/SearchBox'
import { EmptyState, ErrorState, Spinner } from '../components/ui/misc'
import { posLabel } from '../lib/format'

export default function SearchPage() {
  const [params] = useSearchParams()
  const q = params.get('q') || ''
  const dialect = params.get('dialect') || ''
  const { dialects } = useDialects()
  const { data, loading, error, reload } = useFetch(
    () => (q.trim() ? api.get('/dictionary/search/', { q, dialect }) : Promise.resolve(null)),
    [q, dialect],
  )
  const dialectName = dialects.find((d) => d.slug === dialect)?.name

  return (
    <div className="container-page py-8 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <SearchBox dialects={dialects} initialQuery={q} initialDialect={dialect} size="md" />
      </div>

      <div className="mx-auto mt-10 max-w-4xl">
        {!q.trim() && <EmptyState title="Search the dictionary">Type a word above to begin.</EmptyState>}
        {loading && q && <Spinner label="Searching…" />}
        {error && <ErrorState error={error} onRetry={reload} />}

        {data && !loading && (
          <>
            <p className="mb-4 text-sm text-ink-muted">
              {data.count} result{data.count === 1 ? '' : 's'} for <span className="font-medium text-ink">“{data.query}”</span>
              {dialectName ? ` in ${dialectName}` : ' across all dialects'}
            </p>

            {data.count > 0 && (
              <ul className="card divide-y divide-line">
                {data.results.map((r) => (
                  <li key={r.id}>
                    <Link to={`/dictionary/${r.dialect.slug}/${encodeURIComponent(r.slug)}`} className="flex flex-col gap-1 px-5 py-4 transition-colors hover:bg-paper sm:flex-row sm:items-baseline sm:justify-between">
                      <div className="min-w-0">
                        <span className="font-serif text-xl font-semibold">{r.headword}</span>
                        {r.part_of_speech && <span className="ml-2 text-sm italic text-ink-muted">{posLabel(r.part_of_speech).toLowerCase()}</span>}
                        <p className="mt-0.5 line-clamp-2 text-[15px] text-ink-soft">{r.definition_en || r.definition_ms}</p>
                        {r.matched_on === 'meaning' && <p className="mt-0.5 text-xs text-ink-faint">Found in the meaning</p>}
                      </div>
                      <span className="shrink-0 text-sm text-ink-muted">{r.dialect.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            {data.count === 0 && (
              <div className="card">
                <EmptyState icon={SearchX} title={`“${data.query}” is not in the dictionary yet`} action={<AskForWord key={`${data.query}|${dialect}`} text={data.query} dialect={dialect} dialectName={dialectName} />}>
                  {data.similar.length > 0 ? 'It may be one of the words below, spelled another way.' : `Check the spelling${dialectName ? ', or search all dialects' : ''}.`}
                </EmptyState>
              </div>
            )}

            {data.similar.length > 0 && (
              <div className="mt-8">
                <h2 className="mb-3 text-lg font-semibold">{data.count > 0 ? 'Similar words' : 'Did you mean'}</h2>
                <div className="flex flex-wrap gap-2">
                  {data.similar.map((s) => (
                    <Link key={`${s.dialect}-${s.slug}`} to={`/dictionary/${s.dialect}/${encodeURIComponent(s.slug)}`} className="rounded-full border border-line-strong bg-white px-4 py-2 transition-colors hover:border-forest-500">
                      <span className="font-serif font-semibold">{s.headword}</span>
                      <span className="ml-2 text-xs text-ink-faint">{s.dialect_name}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
