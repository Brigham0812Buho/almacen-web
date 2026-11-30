import { useCallback, useEffect, useRef, useState } from 'react'

export interface LiveState<T> {
  data: T | undefined
  loading: boolean
  error: unknown
  reload: () => void
}

/**
 * Datos que siempre se piden al servidor (stock, movimientos, reportes).
 * `key` identifica la consulta: cuando cambia, se vuelve a pedir.
 */
export function useLive<T>(fetcher: () => Promise<T>, key: string): LiveState<T> {
  const [tick, setTick] = useState(0)
  const [state, setState] = useState<{ data: T | undefined; error: unknown; done: string }>({
    data: undefined, error: null, done: '',
  })
  const id = `${key}#${tick}`
  const fetcherRef = useRef(fetcher)
  useEffect(() => {
    fetcherRef.current = fetcher
  })

  useEffect(() => {
    let alive = true
    fetcherRef.current().then(
      (data) => alive && setState({ data, error: null, done: id }),
      (error) => alive && setState((s) => ({ data: s.data, error, done: id })),
    )
    return () => {
      alive = false
    }
  }, [id])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { data: state.data, error: state.done === id ? state.error : null, loading: state.done !== id, reload }
}
