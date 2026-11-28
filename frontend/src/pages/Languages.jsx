import { Link } from 'react-router-dom'
import { ArrowRight, Languages } from 'lucide-react'
import { api } from '../api/client'
import { useFetch } from '../hooks/useFetch'
import { EmptyState, ErrorState, PageHeader, Spinner } from '../components/ui/misc'

export default function LanguagesPage() {
  const { data, loading, error, reload } = useFetch(() => api.get('/languages/clusters/'), [])

  return (
    <div className="container-page py-10 sm:py-14">
      <PageHeader
        kicker="Languages"
        title="Choose a language and dialect"
        subtitle="Each language cluster contains its own dialects. Every dialect has a separate dictionary."
      />
      {loading && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.length === 0 && <EmptyState icon={Languages} title="No languages yet">Administrators have not added any languages yet.</EmptyState>}
      <div className="space-y-12">
        {data?.map((cluster) => (
          <section key={cluster.id}>
            <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-line pb-3">
              <h2 className="text-2xl font-semibold">{cluster.name}</h2>
              {cluster.region && <span className="text-sm text-ink-muted">{cluster.region}</span>}
            </div>
            {cluster.description && <p className="mb-5 max-w-2xl text-ink-soft">{cluster.description}</p>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {cluster.dialects.map((d) => (
                <Link key={d.slug} to={`/dictionary/${d.slug}`} className="card group flex items-center justify-between p-5 transition-shadow hover:shadow-soft">
                  <div>
                    <h3 className="font-serif text-lg font-semibold">{d.name}</h3>
                    <p className="mt-0.5 text-sm text-ink-muted">{d.entry_count ?? 0} published {d.entry_count === 1 ? 'word' : 'words'}</p>
                  </div>
                  <ArrowRight className="h-5 w-5 text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-forest-600" />
                </Link>
              ))}
              {cluster.dialects.length === 0 && <p className="text-sm text-ink-muted">No dialects available yet.</p>}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
