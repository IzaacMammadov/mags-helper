import { useEffect, useState } from 'react'
import { getGuideline } from './api'
import type { GuidelineFactors, Offence } from './types'

/** Loads an offence's sentencing guideline once. Both the offence information
 * rows and the assessment section read from it, so it is fetched here and shared
 * rather than requested twice. */
export function useGuideline(offence: Offence) {
  const [data, setData] = useState<GuidelineFactors | null>(null)
  const [loading, setLoading] = useState(Boolean(offence.guidelineUrl))
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!offence.guidelineUrl) return
    let cancelled = false
    getGuideline(offence.code)
      .then((d) => {
        if (!cancelled) setData(d)
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [offence.code, offence.guidelineUrl])

  return { data, loading, error }
}
