import { Link, useOutletContext } from 'react-router-dom'
import { api } from '../../api/client'
import { useFetch } from '../../hooks/useFetch'
import { AdminPage } from '../../components/admin/kit'
import { ErrorState, Spinner } from '../../components/ui/misc'
import { STAGES, ago, plural } from '../../lib/format'

function ToDo({ stats }) {
  const rows = [
    [stats.pending_applications, ['person has', 'people have'], 'applied to add words', '/admin/applications', 'Read applications'],
    [stats.open_submissions, ['batch', 'batches'], 'of new words to check', '/admin/submissions', 'Check words'],
    [stats.entries.approved, ['word', 'words'], 'approved by editors, waiting to be published', '/admin/entries?status=approved', 'See them'],
    [stats.open_requests, ['word', 'words'], 'visitors searched for and could not find', '/admin/requests', 'See requests'],
    [stats.entries.needs_editorial, ['word', 'words'], 'without IPA or a part of speech', '/admin/entries?needs_editorial=true', 'Complete them'],
  ].filter(([n]) => n > 0)
  if (!rows.length) return <p className="border-y border-line py-8 text-[15px] text-ink-muted">Nothing is waiting for you. New applications and words will show up here.</p>
  return (
    <ul className="divide-y divide-line border-y border-line">
      {rows.map(([n, [one, many], text, to, action]) => (
        <li key={to}>
          <Link to={to} className="group flex items-center gap-4 py-4 focus-visible:ring-inset sm:gap-6">
            <span className="w-12 shrink-0 text-right font-serif text-[1.75rem] font-semibold leading-none tabular-nums">{n}</span>
            <span className="flex-1 text-[15px] text-ink-soft sm:text-base">{n === 1 ? one : many} {text}</span>
            <span className="hidden shrink-0 rounded-lg border border-line-strong px-4 py-2 text-[15px] font-medium text-ink group-hover:border-forest-600 group-hover:bg-forest-600 group-hover:text-white sm:block">{action}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** The route each word takes, with how many words are at every stop right now. */
function WordPath({ entries }) {
  return (
    <ol className="grid grid-cols-4">
      {STAGES.map(([key, label], i) => {
        const done = key === 'published'
        return (
          <li key={key} className="relative">
            {i > 0 && <span className="absolute left-0 right-1/2 top-[1.65rem] h-0.5 bg-line-strong" aria-hidden />}
            {!done && <span className="absolute left-1/2 right-0 top-[1.65rem] h-0.5 bg-line-strong" aria-hidden />}
            <Link to={`/admin/entries?status=${key}`} className="group relative flex flex-col items-center gap-2 rounded-lg pb-2 text-center">
              <span className={`flex h-[3.4rem] min-w-[3.4rem] items-center justify-center rounded-full border-2 px-3 font-serif text-xl font-semibold tabular-nums transition-colors ${
                done ? 'border-forest-600 bg-forest-600 text-white' : 'border-line-strong bg-white group-hover:border-forest-600'}`}>{entries[key]}</span>
              <span className="text-sm text-ink-soft group-hover:underline sm:text-[15px]">{label}</span>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}

function Meter({ have, of, to, name }) {
  const pct = of ? Math.round((have / of) * 100) : 0
  const body = (
    <>
      <span className="flex items-baseline justify-between gap-2 text-sm"><span className="text-ink-muted">{name}</span><span className="whitespace-nowrap tabular-nums">{have}/{of}</span></span>
      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-forest-500" style={{ width: `${pct}%` }} /></span>
    </>
  )
  return have < of ? <Link to={to} className="block rounded hover:opacity-75" title={`${of - have} of ${of} without this. See them.`}>{body}</Link> : <span className="block">{body}</span>
}

function staffing(d, needed) {
  const r = d.people.reviewer || 0
  const e = d.people.editor || 0
  if (!r && !e) return 'Run by administrators'
  if (r < needed) return `${plural(r, 'reviewer')}, needs ${needed}`
  if (e < needed) return `${plural(e, 'editor')}, needs ${needed}`
  if (!d.people.editor_in_chief) return 'No Editor-in-Chief yet'
  return 'Fully staffed'
}

function Dialects({ dialects, needed }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {dialects.map((d) => (
        <li key={d.slug} className="grid gap-x-8 gap-y-5 py-6 md:grid-cols-[minmax(0,15rem)_1fr]">
          <div>
            <Link to={`/admin/entries?dialect=${d.slug}`} className="font-serif text-lg font-semibold hover:underline">{d.name}</Link>
            <p className="text-sm text-ink-muted">{d.published} published, {d.in_review} being checked</p>
            <Link to="/admin/roles" className="text-sm text-ink-muted underline decoration-line-strong underline-offset-4 hover:text-ink">{staffing(d, needed)}</Link>
          </div>
          {d.published > 0 ? (
            <div className="grid grid-cols-2 gap-x-8 gap-y-5 self-center xl:grid-cols-4">
              {[['Recordings', 'with_audio', 'audio'], ['IPA', 'with_ipa', 'ipa'], ['Part of speech', 'with_pos', 'pos'], ['Pictures', 'with_image', 'image']].map(([name, key, missing]) => (
                <Meter key={key} name={name} have={d[key]} of={d.published} to={`/admin/entries?dialect=${d.slug}&status=published&missing=${missing}`} />
              ))}
            </div>
          ) : <p className="self-center text-[15px] text-ink-muted">No published words yet.</p>}
        </li>
      ))}
    </ul>
  )
}

function WordList({ title, items, empty, verb }) {
  return (
    <section>
      <h2 className="mb-2 text-xl font-semibold">{title}</h2>
      {items.length === 0 ? <p className="border-t border-line py-4 text-[15px] text-ink-muted">{empty}</p> : (
        <ul className="divide-y divide-line border-t border-line">
          {items.map((w) => (
            <li key={w.id}>
              <Link to={`/admin/entries/${w.id}`} className="flex items-baseline justify-between gap-4 py-4 hover:bg-paper focus-visible:ring-inset">
                <span className="min-w-0"><span className="font-serif text-[17px] font-semibold">{w.headword}</span> <span className="text-[15px] text-ink-muted">{w.definition_en}</span><span className="block truncate text-sm text-ink-muted">{w.dialect_name}{w.contributor_name ? `, from ${w.contributor_name}` : ''}</span></span>
                <span className="shrink-0 text-sm text-ink-muted">{verb} {ago(w.at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default function Overview() {
  const { stats } = useOutletContext()
  const { data, error, reload } = useFetch(() => api.get('/admin/overview/'), [])
  return (
    <AdminPage title="Overview">
      {!stats && !error && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {stats && (
        <div className="space-y-14">
          <section><h2 className="mb-2 text-xl font-semibold">Waiting for you</h2><ToDo stats={stats} /></section>
          <section><h2 className="mb-5 text-xl font-semibold">Where the words are</h2><WordPath entries={stats.entries} /></section>
          {data && <section><h2 className="mb-2 text-xl font-semibold">Dialects</h2><Dialects dialects={data.dialects} needed={stats.approvals_required} /></section>}
          {data && (
            <div className="grid gap-x-12 gap-y-14 xl:grid-cols-2">
              <WordList title="Waiting longest" items={data.waiting} verb="sent" empty="No words are being checked right now." />
              <WordList title="Just published" items={data.latest} verb="" empty="Nothing has been published yet." />
            </div>
          )}
        </div>
      )}
    </AdminPage>
  )
}
