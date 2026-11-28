import { UserRound } from 'lucide-react'

export default function Avatar({ user, size = 'md' }) {
  const s = size === 'lg' ? 'h-11 w-11 text-sm' : 'h-9 w-9 text-xs'
  const initials = user ? `${user.first_name?.[0] || ''}${user.last_name?.[0] || ''}`.toUpperCase() : ''
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${s} ${user ? 'bg-forest-600 text-white' : 'border border-line-strong bg-white/70 text-ink-muted'}`}>
      {initials || <UserRound className="h-4 w-4" />}
    </span>
  )
}
