import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { api } from '../api/client'
import SearchBox from '../components/SearchBox'
import AudioPlayer from '../components/AudioPlayer'
import { useFetch } from '../hooks/useFetch'
import { useAuth } from '../context/AuthContext'
import { useDialects } from '../hooks/useDialects'
import ContributeModal from './Contribute'

export default function Home() {
  const { dialects } = useDialects()
  const { isContributor } = useAuth()
  const today = useFetch(() => api.get('/dictionary/today/'), [])
  const word = today.data?.word
  const location = useLocation()
  const navigate = useNavigate()
  const contributeOpen = location.pathname === '/contribute'

  return (
    <section className="relative -mt-16 flex min-h-[100svh] items-center overflow-hidden pt-16">
      <div className="absolute inset-0 -z-10 bg-[url('/hero-bamboo.jpg')] bg-cover bg-center" aria-hidden />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-paper/80 via-paper/60 to-paper/40" aria-hidden />

      <div className="container-page w-full py-12 sm:pb-[14vh]">
        <div className="mx-auto max-w-3xl text-center">
          <h1 className="text-balance text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl md:text-6xl">
            Every word carries a world.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-[17px] leading-relaxed text-ink-soft">
            Search the living dictionary of indigenous languages, documented by the communities who speak them.
          </p>
        </div>

        <div className="mx-auto mt-10 max-w-4xl">
          <SearchBox dialects={dialects} />
        </div>

        {dialects.length > 0 && (
          <div className="mx-auto mt-8 flex max-w-4xl flex-wrap items-center justify-center gap-2 text-sm">
            <span className="text-ink-muted">Browse:</span>
            {dialects.map((d) => (
              <Link key={d.slug} to={`/dictionary/${d.slug}`} className="rounded-full border border-line-strong bg-white/80 px-3.5 py-1.5 text-ink-soft backdrop-blur-sm transition-colors hover:border-forest-500 hover:text-forest-700">
                {d.name}
              </Link>
            ))}
            <Link to="/languages" className="px-2 py-1.5 font-medium text-forest-700 hover:underline">
              All languages
            </Link>
          </div>
        )}

        {word && (
          <div className="mx-auto mt-10 flex max-w-xl items-center gap-4 rounded-2xl bg-white/90 px-5 py-4 backdrop-blur-sm">
            <Link to={`/dictionary/${word.dialect}/${encodeURIComponent(word.slug)}`} className="group min-w-0 flex-1">
              <span className="block text-sm text-ink-muted">Today’s word, from {word.dialect_name}</span>
              <span className="flex flex-wrap items-baseline gap-x-3"><span className="font-serif text-2xl font-semibold group-hover:underline">{word.headword}</span><span className="text-ink-soft">{word.definition_en || word.definition_ms}</span></span>
            </Link>
            {word.audio_url && <AudioPlayer src={word.audio_url} label="Listen" />}
          </div>
        )}
        {word && (
          <p className="mt-4 text-center text-[15px]">
            <span className="inline-block rounded-full bg-white/90 px-4 py-1.5 text-ink-soft"><Link to="/compare" className="font-medium text-forest-700 hover:underline">Compare dialects</Link> or <Link to="/practise" className="font-medium text-forest-700 hover:underline">practise words</Link></span>
          </p>
        )}
      </div>

      {/* Contributor home page (sketch): a "+" workspace button appears once approved. */}
      {isContributor && (
        <Link
          to="/workspace"
          className="fixed bottom-6 right-6 z-30 flex h-14 items-center gap-2 rounded-full bg-forest-600 pl-4 pr-5 font-medium text-white shadow-lift transition-colors hover:bg-forest-700"
          aria-label="Open my workspace"
        >
          <Plus className="h-6 w-6" /> <span className="hidden sm:inline">Workspace</span>
        </Link>
      )}

      {contributeOpen && <ContributeModal onClose={() => navigate('/')} />}
    </section>
  )
}
