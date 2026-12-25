import { useEffect, useRef, useState } from 'react'
import { getGuideline, guidelineKey } from './api'
import { analogousAt, analogousOnes, generalGuideline } from './offences'
import type { GuidelineFactors, Offence } from './types'

/** Loads what is held under a key, once for as long as that is the key. Nothing where there is none. */
function useLoaded<T>(key: string | null, load: () => Promise<T>) {
  const [held, setHeld] = useState<{ key: string; data: T | null; error: boolean } | null>(null)

  const latest = useRef(load)
  useEffect(() => {
    latest.current = load
  })

  useEffect(() => {
    if (key === null) return
    let cancelled = false
    latest
      .current()
      .then((data) => {
        if (!cancelled) setHeld({ key, data, error: false })
      })
      .catch(() => {
        if (!cancelled) setHeld({ key, data: null, error: true })
      })
    return () => {
      cancelled = true
    }
  }, [key])

  const own = held && held.key === key ? held : null
  return { data: own?.data ?? null, loading: key !== null && own === null, error: own?.error ?? false }
}

/** Loads an offence's sentencing guideline once. */
export const useGuideline = (offence: Offence) =>
  useLoaded<GuidelineFactors>(offence.guidelineUrl ? guidelineKey(offence) : null, () => getGuideline(offence))

/** The guideline at an address, to sentence an analogous offence by. */
export const useAnalogous = (url: string | null) => useLoaded<GuidelineFactors>(url, () => analogousAt(url!))

/** Those there are to pick from, null until they are loaded. */
export const useAnalogousOnes = () => useLoaded('analogous', analogousOnes).data

/** The General guideline, where it is wanted. */
export const useGeneral = (wanted: boolean) => useLoaded<GuidelineFactors>(wanted ? 'general' : null, generalGuideline)
