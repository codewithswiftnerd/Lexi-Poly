import { useEffect, useRef, useState } from 'react'
import { Mic, Square, Upload } from 'lucide-react'
import Button from './ui/Button'

const ACCEPT = '.mp3,.wav,.ogg,.oga,.opus,.webm,.m4a,.aac,audio/*'

function pickMime() {
  if (typeof MediaRecorder === 'undefined') return null
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']
  return options.find((m) => MediaRecorder.isTypeSupported?.(m)) || ''
}

function extFor(mime) {
  if (mime.includes('ogg')) return 'ogg'
  if (mime.includes('mp4')) return 'm4a'
  return 'webm'
}

/** Record in the browser or pick a file. Calls onFile(File) with the result. */
export default function AudioRecorder({ onFile, disabled, maxSeconds = 60 }) {
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')
  const recRef = useRef(null)
  const chunks = useRef([])
  const timer = useRef(null)
  const fileRef = useRef(null)
  const supported = typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia && pickMime() !== null

  useEffect(() => () => { clearInterval(timer.current); recRef.current?.stream?.getTracks().forEach((t) => t.stop()) }, [])

  const start = async () => {
    setError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mime = pickMime()
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
      chunks.current = []
      rec.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data) }
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        const type = rec.mimeType || mime || 'audio/webm'
        const blob = new Blob(chunks.current, { type })
        if (blob.size > 0) {
          onFile(new File([blob], `recording-${Date.now()}.${extFor(type)}`, { type: type.split(';')[0] }))
        }
      }
      rec.start()
      recRef.current = rec
      setRecording(true)
      setSeconds(0)
      timer.current = setInterval(() => {
        setSeconds((s) => {
          if (s + 1 >= maxSeconds) stop()
          return s + 1
        })
      }, 1000)
    } catch {
      setError('Microphone access was blocked. Allow microphone access or upload a file instead.')
    }
  }

  function stop() {
    clearInterval(timer.current)
    if (recRef.current?.state === 'recording') recRef.current.stop()
    setRecording(false)
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {supported && (recording ? (
          <Button variant="danger" onClick={stop}>
            <Square className="h-4 w-4" /> Stop · 0:{String(seconds).padStart(2, '0')}
          </Button>
        ) : (
          <Button variant="secondary" onClick={start} disabled={disabled}>
            <Mic className="h-4 w-4" /> Record pronunciation
          </Button>
        ))}
        <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={disabled || recording}>
          <Upload className="h-4 w-4" /> Upload audio file
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = '' }}
        />
      </div>
      {recording && <p className="mt-2 flex items-center gap-2 text-sm text-red-700"><span className="h-2 w-2 animate-pulse rounded-full bg-red-600" /> Recording… speak clearly near the microphone.</p>}
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  )
}
