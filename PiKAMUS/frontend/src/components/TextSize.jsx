import { useState } from 'react'
import { applyTextSize, getTextSize } from '../lib/textSize'

const OPTIONS = [
  ['normal', 'Normal text', 'text-sm'],
  ['large', 'Large text', 'text-lg'],
  ['larger', 'Larger text', 'text-2xl'],
]

/** Three "A" buttons. The choice is remembered on this device. */
export default function TextSize({ tabIndex }) {
  const [size, setSize] = useState(getTextSize)
  const choose = (key) => setSize(applyTextSize(key))
  return (
    <div className="flex items-center justify-between border-t border-line px-5 py-3">
      <span className="text-sm text-ink-soft" id="text-size-label">Text size</span>
      <div className="flex items-center gap-1" role="group" aria-labelledby="text-size-label">
        {OPTIONS.map(([key, label, cls]) => (
          <button
            key={key}
            type="button"
            tabIndex={tabIndex}
            onClick={() => choose(key)}
            aria-label={label}
            aria-pressed={size === key}
            className={`flex h-9 w-9 items-center justify-center rounded-lg font-serif font-semibold leading-none transition-colors ${cls} ${
              size === key ? 'bg-ink text-white' : 'text-ink-soft hover:bg-paper-deep'
            }`}
          >
            A
          </button>
        ))}
      </div>
    </div>
  )
}
