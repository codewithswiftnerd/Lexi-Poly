import { useEffect, useState } from 'react'
import { api } from '../api/client'

const caches = {}
const inflight = {}

export function invalidateDialects() {
  Object.keys(caches).forEach((k) => delete caches[k])
  Object.keys(inflight).forEach((k) => delete inflight[k])
}

/**
 * Active dialects from the database (never hardcoded).
 * Pass scope "apply" on the Be a Contributor form: it also lists private libraries.
 */
export function useDialects(scope = '') {
  const [state, setState] = useState({ dialects: caches[scope] || [], loading: !caches[scope], error: null })
  useEffect(() => {
    if (caches[scope]) return undefined
    let alive = true
    inflight[scope] = inflight[scope] || api.get('/languages/dialects/', scope ? { scope } : undefined)
    inflight[scope]
      .then((data) => { caches[scope] = data; if (alive) setState({ dialects: data, loading: false, error: null }) })
      .catch((error) => { delete inflight[scope]; if (alive) setState({ dialects: [], loading: false, error }) })
    return () => { alive = false }
  }, [scope])
  return state
}
