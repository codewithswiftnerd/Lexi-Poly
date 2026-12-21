import { Link } from 'react-router-dom'

export const APP_NAME = 'Pikamus'

export default function Logo({ className = '', compact = false }) {
  return (
    <Link to="/" className={`flex items-center ${className}`} aria-label="Pikamus home">
      <img
        src="/pikamus-logo.png"
        alt="Pikamus"
        className={compact ? 'h-5 w-auto' : 'h-7 w-auto'}
        draggable="false"
      />
    </Link>
  )
}
