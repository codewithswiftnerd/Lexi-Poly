export const STATUS_LABELS = {
  draft: 'Draft', submitted: 'Submitted', published: 'Published', archived: 'Archived',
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
  ['rejected', 'Rejected submission'], ['duplicate', 'Duplicate'], ['superseded', 'Superseded'],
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
