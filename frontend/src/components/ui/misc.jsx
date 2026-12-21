import { useState } from 'react'
import { AlertCircle, ChevronDown, Info, Loader2 } from 'lucide-react'
import { STATUS_LABELS } from '../../lib/format'

const BADGE = {
  draft: 'bg-paper-deep text-ink-soft border-line-strong',
  submitted: 'bg-clay-50 text-clay-600 border-clay-100',
  reviewed: 'bg-clay-50 text-clay-600 border-clay-100',
  published: 'bg-forest-50 text-forest-700 border-forest-100',
  archived: 'bg-zinc-100 text-zinc-600 border-zinc-200',
  pending: 'bg-clay-50 text-clay-600 border-clay-100',
  approved: 'bg-forest-50 text-forest-700 border-forest-100',
  rejected: 'bg-red-50 text-red-700 border-red-100',
  received: 'bg-clay-50 text-clay-600 border-clay-100',
  processed: 'bg-forest-50 text-forest-700 border-forest-100',
  neutral: 'bg-paper-deep text-ink-soft border-line',
}

export function Badge({ status, children, className = '' }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${BADGE[status] || BADGE.neutral} ${className}`}>
      {children || STATUS_LABELS[status] || status}
    </span>
  )
}

export function Spinner({ label = 'Loading…', className = '' }) {
  return (
    <div className={`flex items-center justify-center gap-2 py-10 text-sm text-ink-muted ${className}`} role="status">
      <Loader2 className="h-4 w-4 animate-spin" /> {label}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      {Icon && <div className="mb-4 rounded-full bg-paper-deep p-3 text-ink-muted"><Icon className="h-6 w-6" /></div>}
      <h3 className="font-serif text-lg font-semibold">{title}</h3>
      {children && <div className="mt-1.5 max-w-md text-sm leading-relaxed text-ink-muted">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Alert({ tone = 'info', title, children, className = '' }) {
  const tones = {
    info: 'border-forest-100 bg-forest-50 text-forest-800',
    warn: 'border-clay-100 bg-clay-50 text-clay-600',
    error: 'border-red-100 bg-red-50 text-red-800',
  }
  const Icon = tone === 'info' ? Info : AlertCircle
  return (
    <div className={`flex gap-3 rounded-lg border px-4 py-3 text-sm ${tones[tone]} ${className}`} role={tone === 'error' ? 'alert' : undefined}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={title ? 'mt-0.5 opacity-90' : ''}>{children}</div>}
      </div>
    </div>
  )
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="py-8">
      <Alert tone="error" title="Something went wrong">
        {error?.message || 'Please try again.'}
        {onRetry && <button onClick={onRetry} className="ml-2 font-medium underline">Retry</button>}
      </Alert>
    </div>
  )
}

export function Collapsible({ title, defaultOpen = true, children, count }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="border-t border-line first:border-t-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between py-3.5 text-left"
        aria-expanded={open}
      >
        <span className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">
          {title}{count !== undefined && <span className="ml-1.5 text-ink-faint">({count})</span>}
        </span>
        <ChevronDown className={`h-4 w-4 text-ink-faint transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      <div className={`grid transition-all duration-200 ${open ? 'grid-rows-[1fr] pb-5 opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
        <div className="overflow-hidden">{children}</div>
      </div>
    </section>
  )
}

export function PageHeader({ title, subtitle, actions, kicker }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {kicker && <p className="mb-1 text-xs font-semibold uppercase tracking-[0.1em] text-forest-600">{kicker}</p>}
        <h1 className="text-3xl font-semibold tracking-tight sm:text-[2.1rem]">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="-mx-1 flex gap-1 overflow-x-auto pb-1" role="tablist">
      {tabs.map(([key, label, count]) => (
        <button
          key={key}
          role="tab"
          aria-selected={value === key}
          onClick={() => onChange(key)}
          className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm transition-colors ${
            value === key ? 'bg-ink text-white' : 'text-ink-soft hover:bg-paper-deep'
          }`}
        >
          {label}{count !== undefined && count !== null && <span className="ml-1.5 opacity-60">{count}</span>}
        </button>
      ))}
    </div>
  )
}
