import { useEffect, useRef } from 'react'

/** Run `close` each time `signal` changes, but never on mount — a charge added
 * after the bench has already moved on keeps its panels open to be worked on. */
export function useCollapseOn(signal: number, close: () => void) {
  const seen = useRef(signal)
  useEffect(() => {
    if (signal === seen.current) return
    seen.current = signal
    close()
  }, [signal, close])
}
