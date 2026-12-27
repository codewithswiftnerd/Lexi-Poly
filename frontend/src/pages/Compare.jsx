import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { useFetch } from '../hooks/useFetch'
import AudioPlayer from '../components/AudioPlayer'
import Button from '../components/ui/Button'
import { ErrorState, PageHeader, Spinner } from '../components/ui/misc'
import { firstMeaning } from '../lib/format'

function DialectRow({ d }) {
  return (
    <li className="grid gap-x-8 gap-y-3 py-6 sm:grid-cols-[13rem_1fr]">
      <h2 className="text-lg font-semibold sm:pt-1.5">{d.name}</h2>
      {d.words.length === 0 ? <p className="text-[15px] text-ink-muted sm:pt-2">Not recorded yet. <Link to="/contribute" className="underline underline-offset-4 hover:text-ink">Do you know it?</Link></p> : (
        <ul className="space-y-4">
          {d.words.map((w) => (
            <li key={w.id} className="flex items-start gap-4">
              <Link to={`/dictionary/${w.dialect}/${encodeURIComponent(w.slug)}`} className="group min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-3"><span className="font-serif text-3xl font-semibold tracking-tight group-hover:underline">{w.headword}</span>{w.ipa && <span className="ipa text-ink-muted">/{w.ipa}/</span>}</span>
                <span className="block text-[15px] text-ink-soft">{[w.definition_en, w.definition_ms].filter(Boolean).join(' / ')}</span>
              </Link>
              {w.audio_url && <AudioPlayer src={w.audio_url} label="Listen" />}
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

/** One meaning, and how each dialect says it. */
export default function Compare() {
  const [params, setParams] = useSearchParams()
  const q = (params.get('q') || '').trim()
  const [text, setText] = useState(q)
  useEffect(() => { setText(q) }, [q])
  const { data, loading, error, reload } = useFetch(() => (q ? api.get('/dictionary/compare/', { q }) : Promise.resolve(null)), [q])
  // Suggestions come from words that really are in the dictionary.
  const cards = useFetch(() => api.get('/dictionary/cards/'), [])
  const ideas = useMemo(() => [...new Set((cards.data?.results || []).map((w) => firstMeaning(w.definition_en)).filter((m) => m && m.length <= 18))].slice(0, 6), [cards.data])

  return (
    <div className="container-page py-10 sm:py-14">
      <PageHeader title="Compare dialects" subtitle="Type a meaning in English or Malay and see how each dialect says it." />
      <form className="flex max-w-xl gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) setParams({ q: text.trim() }) }} role="search">
        <input className="input h-12 text-[17px]" value={text} onChange={(e) => setText(e.target.value)} placeholder="house, or rumah" aria-label="Meaning" maxLength={100} />
        <Button type="submit" className="h-12 px-6">Compare</Button>
      </form>
      {ideas.length > 0 && (
        <p className="mt-3 text-[15px] text-ink-muted">Try {ideas.map((m, i) => (
          <span key={m}>{i > 0 && (i === ideas.length - 1 ? ' or ' : ', ')}<Link to={`/compare?q=${encodeURIComponent(m)}`} className="text-forest-700 underline underline-offset-4 hover:text-forest-800">{m}</Link></span>
        ))}.</p>
      )}
      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && q && <Spinner />}
      {data && !loading && (
        <section className="mt-9" aria-live="polite">
          <p className="mb-2 text-[15px] text-ink-muted">{data.found ? `“${data.query}” is recorded in ${data.found} of ${data.dialects.length} dialects.` : `No dialect has a word for “${data.query}” yet.`}</p>
          <ul className="divide-y divide-line-strong border-y border-line-strong">{data.dialects.map((d) => <DialectRow key={d.slug} d={d} />)}</ul>
        </section>
      )}
    </div>
  )
}
