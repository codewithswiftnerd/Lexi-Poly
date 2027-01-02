import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Link2, UserRound } from 'lucide-react'
import AudioPlayer from './AudioPlayer'
import SaveButton from './SaveButton'
import Modal from './ui/Modal'
import { Collapsible } from './ui/misc'
import { useToast } from '../context/ToastContext'
import { firstMeaning } from '../lib/format'

function Def({ lang, children }) {
  return (
    <div className="flex gap-3">
      <span className="mt-[3px] w-7 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-forest-600">{lang}</span>
      <p className="flex-1 text-[16px] leading-relaxed text-ink">{children}</p>
    </div>
  )
}

/** Full dictionary entry: used by the public dictionary preview panel. */
export default function EntryDetail({ entry, dialectSlug, letter }) {
  const toast = useToast()
  const [lightbox, setLightbox] = useState(null)
  const qs = letter ? `?letter=${encodeURIComponent(letter)}` : ''

  const copyLink = async () => {
    const url = `${window.location.origin}/dictionary/${dialectSlug}/${entry.slug}`
    try { await navigator.clipboard.writeText(url); toast('Link copied') } catch { toast(url) }
  }

  return (
    <article className="animate-rise-in" aria-labelledby="entry-headword">
      <header className="border-b border-line pb-6">
        <p className="mb-1 text-sm text-ink-muted">{entry.dialect.name}</p>
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
          <h2 id="entry-headword" className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">{entry.headword}</h2>
          {entry.ipa && <span className="ipa text-lg text-ink-muted">/{entry.ipa.replace(/^[/[]|[/\]]$/g, '')}/</span>}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {entry.part_of_speech_display && (
            <span className="rounded-full bg-paper-deep px-3 py-1 text-sm italic text-ink-soft">{entry.part_of_speech_display.toLowerCase()}</span>
          )}
          {entry.audio.map((a, i) => (
            <AudioPlayer key={a.id} src={a.url} label={entry.audio.length > 1 ? `Listen ${i + 1}` : 'Listen'} />
          ))}
          <span className="ml-auto flex"><SaveButton id={entry.id} word={entry.headword} />
          <button onClick={copyLink} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-ink-muted hover:bg-paper-deep hover:text-ink">
            <Link2 className="h-4 w-4" /> Copy link
          </button></span>
        </div>
      </header>

      <div className="mt-2">
        <Collapsible title="Definitions">
          <div className="space-y-3">
            {entry.definition_ms && <Def lang="BM">{entry.definition_ms}</Def>}
            {entry.definition_en && <Def lang="EN">{entry.definition_en}</Def>}
          </div>
        </Collapsible>

        {entry.example_sentence && (
          <Collapsible title="Example">
            <blockquote className="border-l-2 border-clay-500 pl-4">
              <p className="font-serif text-lg italic leading-relaxed text-ink">{entry.example_sentence}</p>
              <div className="mt-3 space-y-1.5 text-[15px] text-ink-muted">
                {entry.example_ms && <p><span className="mr-2 text-[11px] font-semibold uppercase tracking-wider text-forest-600">BM</span>{entry.example_ms}</p>}
                {entry.example_en && <p><span className="mr-2 text-[11px] font-semibold uppercase tracking-wider text-forest-600">EN</span>{entry.example_en}</p>}
              </div>
            </blockquote>
          </Collapsible>
        )}

        {entry.other_dialects?.length > 0 && (
          <Collapsible title="In other dialects">
            <ul className="space-y-1">
              {entry.other_dialects.map((w) => (
                <li key={w.id} className="flex items-center gap-3">
                  <Link to={`/dictionary/${w.dialect}/${encodeURIComponent(w.slug)}`} className="grid min-w-0 flex-1 grid-cols-[8.5rem_1fr] items-baseline gap-3 py-1.5 hover:underline sm:grid-cols-[10rem_1fr]">
                    <span className="text-[15px] text-ink-muted">{w.dialect_name}</span>
                    <span className="break-words font-serif text-lg font-semibold">{w.headword}</span>
                  </Link>
                  {w.audio_url && <AudioPlayer src={w.audio_url} compact label={`Listen to ${w.headword}`} />}
                </li>
              ))}
            </ul>
            {entry.definition_en && <Link to={`/compare?q=${encodeURIComponent(firstMeaning(entry.definition_en))}`} className="mt-2 inline-block text-[15px] text-forest-700 underline underline-offset-4">Compare every dialect</Link>}
          </Collapsible>
        )}

        {entry.images.length > 0 && (
          <Collapsible title="Images" count={entry.images.length}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {entry.images.map((img) => (
                <button key={img.id} onClick={() => setLightbox(img)} className="overflow-hidden rounded-lg border border-line bg-paper-deep">
                  <img src={img.url} alt={img.caption || entry.headword} loading="lazy" className="aspect-[4/3] w-full object-cover transition-transform duration-300 hover:scale-[1.03]" />
                </button>
              ))}
            </div>
          </Collapsible>
        )}

        {entry.contributor && (
          <Collapsible title="Contributor" defaultOpen={false}>
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-forest-50 text-forest-700"><UserRound className="h-4 w-4" /></span>
              <div className="text-sm">
                <p className="font-medium text-ink">{entry.contributor.name}</p>
                {(entry.contributor.village || entry.contributor.district) && (
                  <p className="text-ink-muted">{[entry.contributor.village, entry.contributor.district].filter(Boolean).join(', ')}</p>
                )}
                {entry.contributor.helpers?.length > 0 && (
                  <p className="mt-1 text-ink-muted">
                    Assisted by {entry.contributor.helpers.map((h) => `${h.name} (${h.relationship.toLowerCase()})`).join(', ')}
                  </p>
                )}
              </div>
            </div>
          </Collapsible>
        )}
      </div>

      <nav className="mt-8 grid grid-cols-2 gap-3 border-t border-line pt-5" aria-label="Adjacent words">
        {entry.previous ? (
          <Link to={`/dictionary/${dialectSlug}/${encodeURIComponent(entry.previous.slug)}${qs}`} className="group flex items-center gap-2 rounded-lg p-2 text-left hover:bg-paper-deep">
            <ChevronLeft className="h-4 w-4 text-ink-faint group-hover:text-ink" />
            <span><span className="block text-xs text-ink-faint">Previous</span><span className="font-serif font-semibold">{entry.previous.headword}</span></span>
          </Link>
        ) : <span />}
        {entry.next && (
          <Link to={`/dictionary/${dialectSlug}/${encodeURIComponent(entry.next.slug)}${qs}`} className="group flex items-center justify-end gap-2 rounded-lg p-2 text-right hover:bg-paper-deep">
            <span><span className="block text-xs text-ink-faint">Next</span><span className="font-serif font-semibold">{entry.next.headword}</span></span>
            <ChevronRight className="h-4 w-4 text-ink-faint group-hover:text-ink" />
          </Link>
        )}
      </nav>

      <Modal open={Boolean(lightbox)} onClose={() => setLightbox(null)} title={entry.headword} size="xl">
        {lightbox && (
          <figure>
            <img src={lightbox.url} alt={lightbox.caption || entry.headword} className="mx-auto max-h-[70vh] rounded-lg" />
            {lightbox.caption && <figcaption className="mt-3 text-center text-sm text-ink-muted">{lightbox.caption}</figcaption>}
          </figure>
        )}
      </Modal>
    </article>
  )
}
