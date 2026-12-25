import { guidelineOf, notesOf, offence, search } from './offences'
import type { FactorNotes, GuidelineFactors, Offence, SearchResult } from './types'

export class NotFoundError extends Error {}

export const SEARCH_PAGE_SIZE = 20

/** Offences known by their initials, and the words the CJS titles use instead. */
const ABBREVIATIONS: Record<string, string> = {
  abh: 'actual bodily harm',
  gbh: 'grievous bodily harm',
  twoc: 'take a motor vehicle without the owners consent',
  pwits: 'possess with intent to supply',
}

const inFull = (q: string): string =>
  q.replace(/[a-z]+/gi, (word) => ABBREVIATIONS[word.toLowerCase()] ?? word)

export const searchOffences = (q: string, offset = 0, signal?: AbortSignal): Promise<SearchResult[]> =>
  search(inFull(q), offset, SEARCH_PAGE_SIZE, signal)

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
function shared<T>(look: (code: string) => Promise<T>): (code: string) => Promise<T> {
  const held = new Map<string, Promise<T>>()
  return (code) => {
    let found = held.get(code)
    if (!found) {
      held.set(code, (found = look(code)))
      found.catch(() => held.delete(code))
    }
    return found
  }
}

export const getGuideline: (code: string) => Promise<GuidelineFactors> = shared(async (code) => {
  const found = await guidelineOf(code)
  if (!found) throw new NotFoundError(code)
  return found
})

/** What the guideline says about each aggravating and mitigating factor. */
export const getFactorNotes: (code: string) => Promise<FactorNotes> = shared(notesOf)
