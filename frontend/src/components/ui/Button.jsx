import { forwardRef } from 'react'
import { Loader2 } from 'lucide-react'

const VARIANTS = {
  primary: 'bg-forest-600 text-white hover:bg-forest-700 disabled:bg-forest-600/50',
  secondary: 'border border-line-strong bg-white text-ink hover:bg-paper-deep disabled:text-ink-faint',
  ghost: 'text-ink-soft hover:bg-paper-deep hover:text-ink disabled:text-ink-faint',
  danger: 'bg-red-600 text-white hover:bg-red-700 disabled:bg-red-600/50',
  'danger-ghost': 'text-red-700 hover:bg-red-50',
}
const SIZES = {
  sm: 'h-8 px-3 text-sm gap-1.5',
  md: 'h-10 px-4 text-[15px] gap-2',
  lg: 'h-12 px-6 text-base gap-2',
  icon: 'h-10 w-10 justify-center',
  'icon-sm': 'h-8 w-8 justify-center',
}

const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', loading = false, className = '', children, disabled, as: As = 'button', type, ...props },
  ref,
) {
  return (
    <As
      ref={ref}
      type={As === 'button' ? type || 'button' : undefined}
      disabled={disabled || loading}
      className={`inline-flex shrink-0 items-center justify-center rounded-lg font-medium transition-colors disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </As>
  )
})

export default Button
