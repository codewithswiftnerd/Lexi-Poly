import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import Button from './Button'

export default function Modal({ open, onClose, title, children, footer, size = 'md' }) {
  const panelRef = useRef(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  // Runs only when the modal opens/closes, so typing never steals focus.
  useEffect(() => {
    if (!open) return undefined
    const prev = document.activeElement
    const self = panelRef.current?.parentElement
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      // Only the top-most dialog reacts.
      const dialogs = document.querySelectorAll('[data-modal]')
      if (dialogs[dialogs.length - 1] === self) closeRef.current?.()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    setTimeout(() => {
      const body = panelRef.current?.querySelector('[data-modal-body]')
      const target = body?.querySelector('input:not([type=hidden]),textarea,select') || panelRef.current?.querySelector('button')
      target?.focus()
    }, 30)
    return () => {
      document.removeEventListener('keydown', onKey)
      const others = [...document.querySelectorAll('[data-modal]')].filter((d) => d !== self)
      if (!others.length) document.body.style.overflow = ''
      prev?.focus?.()
    }
  }, [open])

  if (!open) return null
  const width = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size]

  return createPortal(
    <div data-modal className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 animate-fade-in bg-ink/40" onClick={onClose} />
      <div ref={panelRef} className={`relative flex max-h-[92vh] w-full ${width} animate-rise-in flex-col rounded-t-2xl bg-white shadow-lift sm:rounded-2xl`}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="font-serif text-lg font-semibold">{title}</h2>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close"><X className="h-4 w-4" /></Button>
        </div>
        <div data-modal-body className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirm', danger = false, loading = false, children }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>Cancel</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
        </>
      )}
    >
      {message && <p className="text-sm leading-relaxed text-ink-soft">{message}</p>}
      {children}
    </Modal>
  )
}
