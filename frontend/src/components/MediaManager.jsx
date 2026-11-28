import { useRef, useState } from 'react'
import { ImagePlus, Loader2, Trash2 } from 'lucide-react'
import AudioPlayer from './AudioPlayer'
import AudioRecorder from './AudioRecorder'
import Button from './ui/Button'

export const IMAGE_ACCEPT = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp'
const MAX_IMAGE_MB = 5
const MAX_AUDIO_MB = 10

export function checkImage(file) {
  if (!/\.(jpe?g|png|webp)$/i.test(file.name)) return 'Only JPG, PNG or WebP images are allowed.'
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) return `Images must be ${MAX_IMAGE_MB} MB or smaller.`
  return ''
}

export function checkAudio(file) {
  if (!/\.(mp3|wav|ogg|oga|opus|webm|m4a|mp4|aac)$/i.test(file.name)) return 'Allowed audio: MP3, WAV, OGG, WebM, M4A, AAC.'
  if (file.size > MAX_AUDIO_MB * 1024 * 1024) return `Audio must be ${MAX_AUDIO_MB} MB or smaller.`
  return ''
}

/**
 * Images + audio editor. `images` / `audio` items: { key, url, caption?, label?, uploading? }.
 * The parent decides whether files upload immediately or are queued until the entry exists.
 */
export default function MediaManager({ images, audio, onAddImage, onRemoveImage, onAddAudio, onRemoveAudio, disabled, maxImages = 6, maxAudio = 3 }) {
  const fileRef = useRef(null)
  const [error, setError] = useState('')

  const addImages = (files) => {
    setError('')
    const list = Array.from(files).slice(0, Math.max(0, maxImages - images.length))
    list.forEach((f) => {
      const problem = checkImage(f)
      if (problem) setError(problem)
      else onAddImage(f)
    })
  }

  const addAudio = (f) => {
    setError('')
    const problem = checkAudio(f)
    if (problem) setError(problem)
    else onAddAudio(f)
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="label mb-0">Images <span className="font-normal text-ink-faint">(optional, up to {maxImages})</span></span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {images.map((img) => (
            <figure key={img.key} className="group relative overflow-hidden rounded-lg border border-line bg-paper-deep">
              <img src={img.url} alt={img.caption || 'Entry image'} className="aspect-[4/3] w-full object-cover" />
              {img.uploading && <div className="absolute inset-0 flex items-center justify-center bg-white/60"><Loader2 className="h-5 w-5 animate-spin text-forest-600" /></div>}
              {!disabled && !img.uploading && (
                <button type="button" onClick={() => onRemoveImage(img)} className="absolute right-1.5 top-1.5 rounded-md bg-white/90 p-1.5 text-red-700 shadow-soft hover:bg-white" aria-label="Remove image">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </figure>
          ))}
          {!disabled && images.length < maxImages && (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong text-sm text-ink-muted transition-colors hover:border-forest-500 hover:text-forest-700"
            >
              <ImagePlus className="h-5 w-5" /> Add image
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" multiple accept={IMAGE_ACCEPT} className="hidden" onChange={(e) => { addImages(e.target.files); e.target.value = '' }} />
        <p className="mt-1.5 text-xs text-ink-muted">JPG, PNG or WebP, up to {MAX_IMAGE_MB} MB each.</p>
      </div>

      <div>
        <span className="label">Audio pronunciation <span className="font-normal text-ink-faint">(up to {maxAudio})</span></span>
        {audio.length > 0 && (
          <ul className="mb-3 space-y-2">
            {audio.map((a, i) => (
              <li key={a.key} className="flex items-center gap-3 rounded-lg border border-line bg-white px-3 py-2">
                {a.uploading ? <Loader2 className="h-4 w-4 animate-spin text-forest-600" /> : <AudioPlayer src={a.url} compact label={`Play recording ${i + 1}`} />}
                <span className="flex-1 truncate text-sm text-ink-soft">{a.label || `Recording ${i + 1}`}</span>
                {!disabled && !a.uploading && (
                  <Button variant="danger-ghost" size="icon-sm" onClick={() => onRemoveAudio(a)} aria-label="Remove audio"><Trash2 className="h-4 w-4" /></Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!disabled && audio.length < maxAudio && <AudioRecorder onFile={addAudio} />}
        <p className="mt-1.5 text-xs text-ink-muted">Record directly or upload MP3, WAV, OGG, WebM or M4A, up to {MAX_AUDIO_MB} MB.</p>
      </div>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    </div>
  )
}
