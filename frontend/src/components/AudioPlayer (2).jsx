import { useEffect, useRef, useState } from 'react'
import { Pause, Volume2 } from 'lucide-react'

export default function AudioPlayer({ src, label = 'Play pronunciation', compact = false }) {
  const ref = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const stop = () => setPlaying(false)
    el.addEventListener('ended', stop)
    el.addEventListener('pause', stop)
    return () => { el.removeEventListener('ended', stop); el.removeEventListener('pause', stop) }
  }, [])

  const toggle = async () => {
    const el = ref.current
    if (!el) return
    if (playing) { el.pause(); return }
    try { el.currentTime = 0; await el.play(); setPlaying(true); setError(false) } catch { setError(true) }
  }

  return (
    <>
      <audio ref={ref} src={src} preload="none" />
      <button
        type="button"
        onClick={toggle}
        className={`inline-flex items-center gap-2 rounded-full border text-sm transition-colors ${
          playing ? 'border-forest-600 bg-forest-600 text-white' : 'border-line-strong bg-white text-ink-soft hover:border-forest-500 hover:text-forest-700'
        } ${compact ? 'h-8 w-8 justify-center' : 'h-9 px-3.5'}`}
        aria-label={label}
        title={error ? 'This audio could not be played' : label}
      >
        {playing ? <Pause className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        {!compact && <span>{label}</span>}
      </button>
    </>
  )
}
