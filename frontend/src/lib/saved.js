import { useSyncExternalStore } from 'react'

// Saved words live on this device, so nobody needs an account to keep a list.
const KEY = 'pikamus_saved_words'
const listeners = new Set()

function read() {
  try {
    const ids = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(ids) ? ids.filter(Number.isInteger) : []
  } catch { return [] }
}
let saved = read()

function write(ids) {
  saved = ids
  try { localStorage.setItem(KEY, JSON.stringify(ids)) } catch { /* storage unavailable */ }
  listeners.forEach((l) => l())
}
window.addEventListener('storage', (e) => { if (e.key === KEY) { saved = read(); listeners.forEach((l) => l()) } })

export function toggleSaved(id) { write(saved.includes(id) ? saved.filter((x) => x !== id) : [id, ...saved].slice(0, 200)) }
export function saveAll(ids) { write([...new Set([...ids, ...saved])].slice(0, 200)) }

/** Ids of the saved words, newest first. */
export function useSaved() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => saved)
}
