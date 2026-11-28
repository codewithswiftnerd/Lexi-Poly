import { useId } from 'react'

export function Field({ label, error, hint, required, children, className = '' }) {
  return (
    <div className={className}>
      {label && (
        <span className="label">
          {label}{required && <span className="ml-0.5 text-clay-500" aria-hidden>*</span>}
        </span>
      )}
      {children}
      {hint && !error && <p className="mt-1.5 text-xs text-ink-muted">{hint}</p>}
      {error && <p className="mt-1.5 text-xs text-red-700" role="alert">{error}</p>}
    </div>
  )
}

function useFieldId(id) {
  const auto = useId()
  return id || auto
}

export function TextInput({ label, error, hint, required, className, id, ...props }) {
  const fid = useFieldId(id)
  return (
    <label htmlFor={fid} className={`block ${className || ''}`}>
      <Field label={label} error={error} hint={hint} required={required}>
        <input id={fid} className={`input ${error ? 'input-error' : ''}`} aria-invalid={Boolean(error)} required={required} {...props} />
      </Field>
    </label>
  )
}

export function TextArea({ label, error, hint, required, className, id, rows = 3, ...props }) {
  const fid = useFieldId(id)
  return (
    <label htmlFor={fid} className={`block ${className || ''}`}>
      <Field label={label} error={error} hint={hint} required={required}>
        <textarea id={fid} rows={rows} className={`input resize-y ${error ? 'input-error' : ''}`} aria-invalid={Boolean(error)} required={required} {...props} />
      </Field>
    </label>
  )
}

export function SelectInput({ label, error, hint, required, className, id, children, ...props }) {
  const fid = useFieldId(id)
  return (
    <label htmlFor={fid} className={`block ${className || ''}`}>
      <Field label={label} error={error} hint={hint} required={required}>
        <select id={fid} className={`input appearance-none bg-[length:16px] bg-[right_0.75rem_center] bg-no-repeat pr-9 ${error ? 'input-error' : ''}`}
          style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%235C635E' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}
          aria-invalid={Boolean(error)} required={required} {...props}>
          {children}
        </select>
      </Field>
    </label>
  )
}

export function Checkbox({ label, description, error, className = '', ...props }) {
  return (
    <div className={className}>
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-line-strong text-forest-600 accent-forest-600" {...props} />
        <span className="text-sm text-ink-soft">
          <span className="font-medium text-ink">{label}</span>
          {description && <span className="mt-0.5 block text-ink-muted">{description}</span>}
        </span>
      </label>
      {error && <p className="mt-1.5 text-xs text-red-700" role="alert">{error}</p>}
    </div>
  )
}
