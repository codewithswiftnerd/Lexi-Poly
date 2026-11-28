import { useEffect, useState } from 'react'
import { api } from '../api/client'

let cache = null
let inflight = null

export function invalidateDialects() { cache = null; inflight = null }

/** Public, active dialects from the database (never hardcoded). */
export function useDialects() {
  const [state, setState] = useState({ dialects: cache || [], loading: !cache, error: null })
  useEffect(() => {
    if (cache) return undefined
    let alive = true
    inflight = inflight || api.get('/languages/dialects/')
    inflight
      .then((data) => { cache = data; if (alive) setState({ dialects: data, loading: false, error: null }) })
      .catch((error) => { inflight = null; if (alive) setState({ dialects: [], loading: false, error }) })
    return () => { alive = false }
  }, [])
  return state
}
