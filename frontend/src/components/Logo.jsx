import { Link } from 'react-router-dom'

export const APP_NAME = 'Lexi-Poly'

export default function Logo({ className = '', compact = false }) {
  return (
    <Link to="/" className={`flex items-center gap-2.5 ${className}`} aria-label="Lexi-Poly home">
      <svg viewBox="0 0 64 64" className={compact ? 'h-7 w-7' : 'h-8 w-8'} aria-hidden>
        <rect width="64" height="64" rx="14" fill="#2F5D50" />
        <path d="M20 16v32h24" fill="none" stroke="#FAF7F2" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="42" cy="22" r="5" fill="#E9B98A" />
      </svg>
      {!compact && <span className="font-serif text-xl font-semibold tracking-tight text-ink">{APP_NAME}</span>}
    </Link>
  )
}
