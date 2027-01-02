import { useEffect } from 'react'
import { ArrowLeft, Search, X } from 'lucide-react'
import { STAGE_LABELS } from '../../lib/format'

/** Every admin page: a title, one line of help, the main action, then the content. */
export function AdminPage({ title, help, actions, children }) {
  useEffect(() => {
    const before = document.title
    document.title = `${title} | Pikamus admin`
    return () => { document.title = before }
  }, [title])
  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 py-7 sm:px-8 sm:py-10">
      <header className="mb-8 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">{title}</h1>
          {help && <p className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-ink-muted">{help}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  )
}

/** Underlined tabs with a count beside each name. */
export function FilterTabs({ tabs, value, onChange, label }) {
  return (
    <div className="flex gap-6 overflow-x-auto border-b border-line" role="group" aria-label={label}>
      {tabs.map(([key, name, count]) => {
        const on = key === value
        return (
          <button
            key={key} type="button" aria-pressed={on} onClick={() => onChange(key)}
            className={`-mb-px flex h-11 shrink-0 items-center gap-2 border-b-2 text-[15px] transition-colors focus-visible:ring-inset ${
              on ? 'border-forest-600 font-medium text-ink' : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            {name}
            {count !== undefined && count !== null && <span className={`text-sm tabular-nums ${on ? 'text-forest-600' : 'text-ink-muted'}`}>{count}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function SearchInput({ value, onChange, placeholder, className = '' }) {
  return (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-muted" />
      <input className="input h-11 px-10" placeholder={placeholder} aria-label={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label="Clear search" className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-2 text-ink-muted hover:text-ink"><X className="h-4 w-4" /></button>
      )}
    </div>
  )
}

const STAGE_DOT = {
  submitted: 'bg-clay-500', reviewed: 'bg-clay-500', approved: 'bg-clay-500', published: 'bg-forest-500', archived: 'bg-ink-faint', draft: 'bg-ink-faint',
}

/** Status in plain text with a coloured dot; easier to read down a column than a row of pills. */
export function Stage({ status, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap text-sm text-ink-soft ${className}`}>
      <span className={`h-2 w-2 shrink-0 rounded-full ${STAGE_DOT[status] || 'bg-ink-faint'}`} aria-hidden /> {STAGE_LABELS[status] || status}
    </span>
  )
}

/**
 * List on the left, the chosen item on the right, so nothing has to be opened and closed.
 * On phones it shows one at a time.
 */
export function SplitView({ list, detail, chosen, onBack, backLabel }) {
  return (
    <div className="mt-6 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-8 xl:grid-cols-[21rem_minmax(0,1fr)] xl:gap-12">
      <div className={`lg:sticky lg:top-24 lg:block lg:max-h-[calc(100vh-7.5rem)] lg:overflow-y-auto ${chosen ? 'hidden' : ''}`}>{list}</div>
      <div className={`min-w-0 lg:block ${chosen ? '' : 'hidden'}`}>
        <button type="button" onClick={onBack} className="-ml-2 mb-3 inline-flex h-10 items-center gap-2 rounded-lg px-2 text-[15px] text-ink-soft hover:bg-paper-deep lg:hidden">
          <ArrowLeft className="h-4 w-4" /> {backLabel}
        </button>
        {detail}
      </div>
    </div>
  )
}

export function SplitItem({ active, onClick, title, meta, end }) {
  return (
    <button
      type="button" onClick={onClick} aria-current={active || undefined}
      className={`flex w-full items-start justify-between gap-3 border-l-[3px] px-4 py-4 text-left transition-colors focus-visible:ring-inset ${
        active ? 'border-forest-600 lg:bg-forest-50' : 'border-transparent hover:bg-paper'
      }`}
    >
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-medium text-ink">{title}</span>
        <span className="mt-0.5 block text-sm leading-snug text-ink-muted">{meta}</span>
      </span>
      {end && <span className="shrink-0 pt-0.5 text-sm text-ink-muted">{end}</span>}
    </button>
  )
}

export function Facts({ rows }) {
  return (
    <dl className="divide-y divide-line border-y border-line">
      {rows.map(([name, value]) => (
        <div key={name} className="grid grid-cols-[8.5rem_1fr] gap-4 py-3 text-[15px] xl:grid-cols-[11rem_1fr]">
          <dt className="text-ink-muted">{name}</dt><dd className="break-words text-ink">{value || 'Not given'}</dd>
        </div>
      ))}
    </dl>
  )
}
