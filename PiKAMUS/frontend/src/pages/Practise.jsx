import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Volume2 } from 'lucide-react'
import { api } from '../api/client'
import { useToast } from '../context/ToastContext'
import { useDialects } from '../hooks/useDialects'
import { firstMeaning } from '../lib/format'
import { saveAll, useSaved } from '../lib/saved'
import AudioPlayer from '../components/AudioPlayer'
import Button from '../components/ui/Button'
import { PageHeader } from '../components/ui/misc'

const ROUND = 10
const CHOICES = 4
const shuffle = (list) => {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

/** Four choices per question. Wrong choices are real meanings of other words, the same part of speech where possible. */
function makeQuestions(deck, pool, field, mode) {
  const usable = deck.filter((w) => w[field] && (mode === 'read' || w.audio_url))
  return shuffle(usable).slice(0, ROUND).map((word) => {
    const seen = new Set([firstMeaning(word[field])])
    const others = []
    const ranked = [...shuffle(pool)].sort((a, b) => (b.part_of_speech === word.part_of_speech) - (a.part_of_speech === word.part_of_speech))
    for (const w of ranked) {
      const key = firstMeaning(w[field])
      // The same word can have two entries, and both meanings would be right.
      if (!key || seen.has(key) || w.headword.toLowerCase() === word.headword.toLowerCase()) continue
      seen.add(key)
      others.push(w[field])
      if (others.length === CHOICES - 1) break
    }
    return { word, answer: word[field], choices: shuffle([word[field], ...others]) }
  }).filter((q) => q.choices.length === CHOICES)
}

function Question({ q, mode, number, total, onNext }) {
  const [picked, setPicked] = useState(null)
  const audio = useRef(null)
  const done = picked !== null
  const play = useCallback(() => { const el = audio.current; if (el) { el.currentTime = 0; el.play().catch(() => {}) } }, [])
  useEffect(() => { if (mode === 'listen') play() }, [mode, play])
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const i = Number(e.key) - 1
      if (!done && q.choices[i] !== undefined) setPicked(q.choices[i])
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [done, q])
  const right = picked === q.answer

  return (
    <div>
      <div className="flex items-center gap-4 text-[15px] tabular-nums text-ink-muted">
        <span>{number} of {total}</span>
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-forest-500 transition-all" style={{ width: `${((number - (done ? 0 : 1)) / total) * 100}%` }} /></span>
      </div>
      <div className="flex min-h-[11rem] flex-col items-center justify-center py-6 text-center">
        {mode === 'listen' && !done ? (
          <button type="button" onClick={play} className="flex h-24 w-24 items-center justify-center rounded-full bg-forest-600 text-white hover:bg-forest-700" aria-label="Play the word again"><Volume2 className="h-10 w-10" /></button>
        ) : (
          <>
            <h2 className="break-words text-5xl font-semibold tracking-tight">{q.word.headword}</h2>
            <div className="mt-3 flex items-center gap-3 text-ink-muted">{q.word.ipa && <span className="ipa text-lg">/{q.word.ipa}/</span>}{q.word.audio_url && <button type="button" onClick={play} className="rounded-full p-2 hover:bg-paper-deep hover:text-ink" aria-label="Listen"><Volume2 className="h-5 w-5" /></button>}</div>
          </>
        )}
        {q.word.audio_url && <audio ref={audio} src={q.word.audio_url} preload="auto" />}
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {q.choices.map((c, i) => {
          const state = !done ? 'border-line-strong bg-white hover:border-forest-600 hover:bg-forest-50'
            : c === q.answer ? 'border-forest-600 bg-forest-600 text-white'
              : c === picked ? 'border-red-600 bg-red-50 text-red-800' : 'border-line bg-white text-ink-muted'
          return (
            <button key={c} type="button" disabled={done} onClick={() => setPicked(c)} className={`flex min-h-[3.75rem] items-center gap-3 rounded-xl border px-4 py-3 text-left text-[17px] transition-colors ${state}`}>
              <span className="text-sm opacity-60" aria-hidden>{i + 1}</span> <span className="line-clamp-3">{c}</span>
            </button>
          )
        })}
      </div>
      <div className="mt-6 flex min-h-[3.5rem] flex-wrap items-center justify-between gap-4" aria-live="polite">
        {done && (
          <>
            <p className="text-[17px]">{right ? 'That is right.' : <>Not this time. <span className="font-serif font-semibold">{q.word.headword}</span> means {firstMeaning(q.answer)}.</>}</p>
            <Button size="lg" autoFocus onClick={() => onNext(right)}>{number === total ? 'See how you did' : 'Next word'}</Button>
          </>
        )}
      </div>
    </div>
  )
}

function Result({ results, onAgain, onChange }) {
  const toast = useToast()
  const missed = results.filter((r) => !r.right).map((r) => r.word)
  const score = results.length - missed.length
  return (
    <div>
      <PageHeader title={missed.length ? `${score} of ${results.length} right` : `All ${results.length} right`} subtitle={missed.length ? 'These are the ones to look at again.' : 'Try another dialect, or listen instead of reading.'} />
      {missed.length > 0 && (
        <ul className="mb-8 divide-y divide-line border-y border-line">
          {missed.map((w) => (
            <li key={w.id} className="flex items-center gap-4 py-3.5">
              <Link to={`/dictionary/${w.dialect}/${encodeURIComponent(w.slug)}`} className="min-w-0 flex-1 hover:underline"><span className="font-serif text-xl font-semibold">{w.headword}</span><span className="ml-3 text-ink-soft">{w.definition_en || w.definition_ms}</span></Link>
              {w.audio_url && <AudioPlayer src={w.audio_url} compact label={`Listen to ${w.headword}`} />}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="lg" onClick={onAgain}>Another round</Button>
        {missed.length > 0 && <Button size="lg" variant="secondary" onClick={() => { saveAll(missed.map((w) => w.id)); toast('Added to your saved words') }}>Save these words</Button>}
        <Button size="lg" variant="ghost" onClick={onChange}>Change dialect</Button>
      </div>
    </div>
  )
}

function Choice({ name, value, onChange, options, label }) {
  return (
    <fieldset>
      <legend className="mb-2.5 font-serif text-lg font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, text]) => (
          <label key={v} className={`cursor-pointer rounded-xl border px-4 py-3 text-base has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-forest-500 ${value === v ? 'border-forest-600 bg-forest-600 text-white' : 'border-line-strong bg-white hover:border-forest-600'}`}>
            <input type="radio" className="sr-only" name={name} checked={value === v} onChange={() => onChange(v)} /> {text}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Ten quick questions made from published words. */
export default function Practise() {
  const [params] = useSearchParams()
  const { dialects } = useDialects()
  const saved = useSaved()
  const [deck, setDeck] = useState(params.get('deck') || params.get('dialect') || '')
  const [mode, setMode] = useState('read')
  const [field, setField] = useState('definition_en')
  const [round, setRound] = useState(null)
  const [results, setResults] = useState([])
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const withWords = dialects.filter((d) => d.entry_count > 0)
  const chosen = deck || withWords[0]?.slug || (saved.length ? 'saved' : '')

  const start = async () => {
    setBusy(true)
    setProblem('')
    try {
      const mine = chosen === 'saved'
      const own = (await api.get('/dictionary/cards/', mine ? { ids: saved.join(',') } : { dialect: chosen })).results
      // Short lists borrow wrong answers from the rest of the dictionary.
      const pool = mine || own.length < 12 ? [...own, ...(await api.get('/dictionary/cards/')).results] : own
      const questions = makeQuestions(own, pool, field, mode)
      if (!questions.length) {
        setRound(null)
        setProblem(mode === 'listen' ? 'There are not enough recordings here yet. Try reading instead.' : 'There are not enough words here yet. Try another list.')
      } else { setResults([]); setRound({ questions, key: Date.now() }); window.scrollTo(0, 0) }
    } catch (err) { setProblem(err.message) } finally { setBusy(false) }
  }

  const at = results.length
  return (
    <div className="container-page max-w-3xl py-10 sm:py-14">
      {!round && (
        <>
          <PageHeader title="Practise" subtitle="Ten quick questions from words the community has published." />
          <div className="space-y-7">
            <Choice name="deck" label="Which words?" value={chosen} onChange={setDeck} options={[...withWords.map((d) => [d.slug, d.name]), ...(saved.length ? [['saved', `My saved words (${saved.length})`]] : [])]} />
            <Choice name="mode" label="How?" value={mode} onChange={setMode} options={[['read', 'Read the word'], ['listen', 'Listen to the word']]} />
            <Choice name="field" label="Meanings in" value={field} onChange={setField} options={[['definition_en', 'English'], ['definition_ms', 'Malay']]} />
            {problem && <p className="text-[15px] text-clay-600" role="alert">{problem}</p>}
            <Button size="lg" onClick={start} loading={busy} disabled={!chosen}>Start</Button>
          </div>
        </>
      )}
      {round && at < round.questions.length && (
        <Question key={`${round.key}-${at}`} q={round.questions[at]} mode={mode} number={at + 1} total={round.questions.length} onNext={(right) => setResults((r) => [...r, { word: round.questions[at].word, right }])} />
      )}
      {round && at >= round.questions.length && <Result results={results} onAgain={start} onChange={() => setRound(null)} />}
    </div>
  )
}
