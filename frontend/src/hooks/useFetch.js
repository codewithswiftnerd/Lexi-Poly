import { useCallback, useEffect, useRef, useState } from 'react'

/** Runs an async loader and tracks data/loading/error. Re-runs when deps change. */
export function useFetch(loader, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null })
  const loaderRef = useRef(loader)
  loaderRef.current = loader
  const seq = useRef(0)

  const run = useCallback(async () => {
    const id = ++seq.current
    setState((s) => ({ ...s, loading: true, error: null }))
    try {
      const data = await loaderRef.current()
      if (id === seq.current) setState({ data, loading: false, error: null })
      return data
    } catch (error) {
      if (error?.name === 'AbortError') return null
      if (id === seq.current) setState((s) => ({ ...s, loading: false, error }))
      return null
    }
  }, [])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { run() }, deps)

  const setData = useCallback((updater) => {
    setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater }))
  }, [])

  return { ...state, reload: run, setData }
}

export function useDebounced(value, delay = 200) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return v
}
