import { guidelineOf, notesOf, offence, search } from './offences'
import type { FactorNotes, GuidelineFactors, Offence, SearchResult } from './types'

export { searchGrows } from './offences'

export class NotFoundError extends Error {}

export const SEARCH_PAGE_SIZE = 20

export const searchOffences = (q: string, offset = 0, signal?: AbortSignal): Promise<SearchResult[]> =>
  search(q, offset, SEARCH_PAGE_SIZE, signal)

export async function getOffence(code: string): Promise<Offence> {
  const found = await offence(code)
  if (!found) throw new NotFoundError(code)
  return found
}

/** What to tell the user when an offence lookup fails, in either search field. */
export function lookupError(e: unknown, code: string): string {
  if (e instanceof NotFoundError) {
    return `No offence found for “${code}”. Check the code, or type part of the offence title to search.`
  }
  return 'The list of offences could not be loaded. Check the internet connection and try again.'
}

// A guideline, and what it says of its factors, is read by more than one part of the page — the
// charge's own card, and the sentence worked out for it further down — so each is put together once
// per offence and shared. A failed lookup is not kept, so the next reader tries again.
function shared<T>(look: (offence: Offence) => Promise<T>): (offence: Offence) => Promise<T> {
  const held = new Map<string, Promise<T>>()
  return (offence) => {
    const key = guidelineKey(offence)
    let found = held.get(key)
    if (!found) {
      held.set(key, (found = look(offence)))
      found.catch(() => held.delete(key))
    }
    return found
  }
}

/** What an offence's guideline is held under: the offence, and which guideline applies where that was asked. */
export const guidelineKey = (offence: Offence): string =>
  offence.guidelineChosen ? `${offence.code} ${offence.guidelineUrl}` : offence.code

export const getGuideline: (offence: Offence) => Promise<GuidelineFactors> = shared(async (offence) => {
  const found = await guidelineOf(offence)
  if (!found) throw new NotFoundError(offence.code)
  return found
})

/** What the guideline says about each aggravating and mitigating factor. */
export const getFactorNotes: (offence: Offence) => Promise<FactorNotes> = shared(notesOf)
