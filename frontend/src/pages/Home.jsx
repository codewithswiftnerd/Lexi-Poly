import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Plus } from 'lucide-react'
import SearchBox from '../components/SearchBox'
import { useAuth } from '../context/AuthContext'
import { useDialects } from '../hooks/useDialects'
import ContributeModal from './Contribute'

export default function Home() {
  const { dialects } = useDialects()
  const { isContributor } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const contributeOpen = location.pathname === '/contribute'

  return (
    <section className="relative -mt-16 flex min-h-[100svh] items-center overflow-hidden pt-16">
      <div className="absolute inset-0 -z-10 bg-[url('/hero-landscape.svg')] bg-cover bg-bottom" aria-hidden />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-paper/70 via-paper/30 to-transparent" aria-hidden />

      <div className="container-page w-full pb-[18vh]">
        <div className="mx-auto max-w-3xl text-center">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-forest-700">Community language archive</p>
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
            <Link to="/languages" className="inline-flex items-center gap-1 px-2 py-1.5 font-medium text-forest-700 hover:underline">
              All languages <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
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
