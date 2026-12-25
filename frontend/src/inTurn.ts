import { createContext, useContext } from 'react'
import type { Missing } from './missing'

/** The step in which something was last pressed or typed, by its id. */
export const WorkingIn = createContext<string | null>(null)

/** The steps come up one after another, each once nothing before it is waited on. The one being worked in stays where
 * an answer given in it opens a question above it, so that it is never taken away from under the bench's hands.
 *
 * Says of a step whether it has been reached. */
export function useInTurn(steps: string[], missing: Missing[], stepOf: (m: Missing) => string) {
  const working = useContext(WorkingIn)
  const open = missing.map((m) => steps.indexOf(stepOf(m))).filter((at) => at !== -1)
  const last = Math.max(Math.min(steps.length, ...open), working === null ? -1 : steps.indexOf(working))
  return (step: string): boolean => steps.indexOf(step) <= last
}
