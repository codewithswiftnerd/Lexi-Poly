export const STATUS_LABELS = {
  draft: 'Draft', submitted: 'Submitted', reviewed: 'With editors', published: 'Published', archived: 'Archived',
  pending: 'Pending', approved: 'Approved', rejected: 'Rejected', received: 'Received', processed: 'Processed',
}

export const POS_OPTIONS = [
  ['', '— Not set —'], ['noun', 'Noun'], ['verb', 'Verb'], ['adjective', 'Adjective'], ['adverb', 'Adverb'],
  ['pronoun', 'Pronoun'], ['preposition', 'Preposition'], ['conjunction', 'Conjunction'],
  ['interjection', 'Interjection'], ['numeral', 'Numeral'], ['classifier', 'Classifier'],
  ['particle', 'Particle'], ['determiner', 'Determiner'], ['phrase', 'Phrase'], ['other', 'Other'],
]

export const RELATIONSHIPS = [
  ['child', 'Child'], ['grandchild', 'Grandchild'], ['great_grandchild', 'Great-grandchild'], ['general_helper', 'General helper'],
]

export const ARCHIVE_REASONS = [
  ['rejected', 'Rejected submission'], ['expired', 'No decision in time'], ['duplicate', 'Duplicate'], ['superseded', 'Superseded'],
  ['withdrawn', 'Withdrawn from publication'], ['other', 'Other'],
]

export function formatDate(value, withTime = false) {
  if (!value) return '—'
  const d = new Date(value)
  return d.toLocaleString(undefined, withTime
    ? { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: 'numeric', month: 'short', year: 'numeric' })
}

export function posLabel(value) {
  return POS_OPTIONS.find(([k]) => k === value)?.[1] || ''
}

/** Group dialects by cluster for <optgroup>s. */
export function groupDialects(dialects = []) {
  const groups = new Map()
  dialects.forEach((d) => {
    const key = d.cluster_name || 'Other'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(d)
  })
  return [...groups.entries()]
}

/** "3 days left", "closes today", "overdue" — for the one-month review window. */
export function daysLeft(deadline) {
  if (!deadline) return ''
  const ms = new Date(deadline).getTime() - Date.now()
  const days = Math.ceil(ms / 86400000)
  if (days < 0) return 'past its deadline'
  if (days === 0) return 'closes today'
  return `${days} day${days === 1 ? '' : 's'} left`
}

export const ROLE_LABELS = { reviewer: 'Reviewer', editor: 'Editor', editor_in_chief: 'Editor-in-Chief' }

/** Where a word is, in the words administrators use. The first four are the path every word follows. */
export const STAGES = [
  ['submitted', 'With reviewers'], ['reviewed', 'With editors'], ['approved', 'Final approval'], ['published', 'Published'],
]
export const STAGE_LABELS = { ...Object.fromEntries(STAGES), draft: 'Draft', archived: 'Archived' }
export const IN_REVIEW = ['submitted', 'reviewed', 'approved']

export function plural(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`
}

/** "today", "yesterday", "5 days ago", then a plain date. */
export function ago(value) {
  if (!value) return ''
  const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((day(new Date()) - day(new Date(value))) / 86400000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 31) return `${days} days ago`
  return formatDate(value)
}

/** The first meaning of a definition: "To eat; to consume" becomes "to eat". */
export function firstMeaning(text) {
  return (text || '').split(/[;,.(/]/)[0].trim().toLowerCase()
}
