import AudioPlayer from './AudioPlayer'
import { posLabel } from '../lib/format'

function Block({ label, children }) {
  if (!children) return null
  return (
    <div>
      <h3 className="mb-1 text-sm font-medium text-ink-muted">{label}</h3>
      <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink">{children}</p>
    </div>
  )
}

/** A word as submitted, laid out for a reviewer or editor to read. No contact details are shown. */
export default function EntryReader({ entry }) {
  const credit = entry.contributor_credit
  const pos = entry.part_of_speech_display || posLabel(entry.part_of_speech)
  return (
    <article className="card p-5 sm:p-7">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="font-serif text-3xl font-semibold tracking-tight">{entry.headword}</h2>
        {entry.ipa && <span className="ipa text-lg text-ink-soft">/{entry.ipa}/</span>}
        {pos && <span className="italic text-ink-muted">{pos.toLowerCase()}</span>}
      </div>
      <p className="mt-1 text-sm text-ink-muted">{entry.dialect_name}</p>

      {entry.audio?.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {entry.audio.map((a, i) => (
            <AudioPlayer key={a.id} src={a.url} label={entry.audio.length > 1 ? `Listen ${i + 1}` : 'Listen'} />
          ))}
        </div>
      )}

      <div className="mt-6 space-y-5">
        <Block label="Meaning in Malay">{entry.definition_ms}</Block>
        <Block label="Meaning in English">{entry.definition_en}</Block>
        {entry.example_sentence && (
          <div>
            <h3 className="mb-1 text-sm font-medium text-ink-muted">Example</h3>
            <p className="font-serif text-lg italic">{entry.example_sentence}</p>
            {entry.example_ms && <p className="mt-1 text-[15px] text-ink-soft">Malay: {entry.example_ms}</p>}
            {entry.example_en && <p className="text-[15px] text-ink-soft">English: {entry.example_en}</p>}
          </div>
        )}
        {entry.editor_notes && <Block label="Editor notes">{entry.editor_notes}</Block>}
      </div>

      {entry.images?.length > 0 && (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {entry.images.map((img) => (
            <img key={img.id} src={img.url} alt={img.caption || entry.headword} loading="lazy" className="aspect-[4/3] w-full rounded-lg object-cover" />
          ))}
        </div>
      )}

      {credit && (
        <p className="mt-6 border-t border-line pt-4 text-sm text-ink-muted">
          Contributed by <span className="font-medium text-ink">{credit.name}</span>
          {credit.village ? `, ${credit.village}` : ''}{credit.district ? `, ${credit.district}` : ''}
          {credit.helpers?.length > 0 && <> · helped by {credit.helpers.map((h) => `${h.name} (${h.relationship.toLowerCase()})`).join(', ')}</>}
        </p>
      )}
    </article>
  )
}
