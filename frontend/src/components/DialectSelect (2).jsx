import { groupDialects } from '../lib/format'

/** <select> of dialects grouped by language cluster. Data comes from the API. */
export default function DialectSelect({ dialects, value, onChange, allowAll = true, allLabel = 'All dialects', className = '', ...props }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`input appearance-none bg-[length:16px] bg-[right_0.75rem_center] bg-no-repeat pr-9 ${className}`}
      style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%235C635E' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}
      {...props}
    >
      {allowAll && <option value="">{allLabel}</option>}
      {!allowAll && <option value="" disabled>Select a dialect…</option>}
      {groupDialects(dialects).map(([cluster, items]) => (
        <optgroup key={cluster} label={cluster}>
          {items.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}
        </optgroup>
      ))}
    </select>
  )
}
