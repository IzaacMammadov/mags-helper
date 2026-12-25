import { useEffect, type Dispatch, type SetStateAction } from 'react'
import { upToDate } from './offences'
import type { Offence } from './types'

/** Keeps what a saved case holds of each offence to what is now known of it: a case is saved with its offences whole,
 * and what is said of one can change from one day to the next. One no longer there to be looked up is left as it was. */
export function useUpToDate<T extends { offence: Offence }>(entries: T[], setEntries: Dispatch<SetStateAction<T[]>>) {
  useEffect(() => {
    let cancelled = false
    for (const { offence } of entries) {
      upToDate(offence)
        .then((now) => {
          if (cancelled || now === offence) return
          setEntries((prev) => prev.map((e) => (e.offence === offence ? { ...e, offence: now } : e)))
        })
        .catch(() => {})
    }
    return () => {
      cancelled = true
    }
  }, [entries, setEntries])
}
