import { Link } from 'react-router-dom'
import { Bookmark } from 'lucide-react'
import { api } from '../api/client'
import { useFetch } from '../hooks/useFetch'
import { useSaved } from '../lib/saved'
import AudioPlayer from '../components/AudioPlayer'
import SaveButton from '../components/SaveButton'
import Button from '../components/ui/Button'
import { EmptyState, ErrorState, PageHeader, Spinner } from '../components/ui/misc'

export default function Saved() {
  const ids = useSaved()
  const { data, loading, error, reload } = useFetch(() => (ids.length ? api.get('/dictionary/cards/', { ids: ids.join(',') }) : Promise.resolve({ results: [] })), [ids.length === 0])
  // Words stay listed after un-saving until you leave, so a slip can be undone.
  const words = data?.results || []
  return (
    <div className="container-page max-w-3xl py-10 sm:py-14">
      <PageHeader title="Saved words" subtitle="Your list is kept on this device. No account needed." actions={words.length > 0 && <Button as={Link} to="/practise?deck=saved">Practise these</Button>} />
      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !data && <Spinner />}
      {data && words.length === 0 && <EmptyState icon={Bookmark} title="No saved words yet" action={<Link to="/languages" className="font-medium text-forest-700 underline underline-offset-4">Browse the dictionary</Link>}>Open any word and press Save to keep it here.</EmptyState>}
      <ul className="divide-y divide-line">
        {words.map((w) => (
          <li key={w.id} className="flex items-center gap-3 py-4">
            <Link to={`/dictionary/${w.dialect}/${encodeURIComponent(w.slug)}`} className="group min-w-0 flex-1">
              <span className="font-serif text-xl font-semibold group-hover:underline">{w.headword}</span> <span className="ml-1 text-sm text-ink-muted">{w.dialect_name}</span>
              <span className="block truncate text-[15px] text-ink-soft">{w.definition_en || w.definition_ms}</span>
            </Link>
            {w.audio_url && <AudioPlayer src={w.audio_url} compact label={`Listen to ${w.headword}`} />}
            <SaveButton id={w.id} word={w.headword} />
          </li>
        ))}
      </ul>
    </div>
  )
}
