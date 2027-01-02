// Larger text for older readers. Everything in the app is sized in rem, so changing the
// root font size scales the whole interface.
const KEY = 'pikamus_text_size'
export const TEXT_SIZES = { normal: '100%', large: '115%', larger: '130%' }

export function getTextSize() {
  try {
    const saved = localStorage.getItem(KEY)
    return saved && TEXT_SIZES[saved] ? saved : 'normal'
  } catch {
    return 'normal'
  }
}

export function applyTextSize(size) {
  const key = TEXT_SIZES[size] ? size : 'normal'
  document.documentElement.style.fontSize = TEXT_SIZES[key]
  try { localStorage.setItem(KEY, key) } catch { /* storage unavailable */ }
  return key
}

export function initTextSize() {
  applyTextSize(getTextSize())
}
