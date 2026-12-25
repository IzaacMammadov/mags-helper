import { AUTHORITY_AREAS, AUTHORITY_OF, boroughOf } from './areas'
import { ELSEWHERE } from './healthBody'
import { OUTSIDE } from './postcode'

export { AUTHORITY_PICKS } from './areas'

/** Where the Defendant lives, for finding the local social services authority a request
 * under section 39A of the Mental Health Act 1983 goes to. As with the health body, the
 * postcode itself is not kept, only the area it leads to. */
export interface GuardianFrom {
  /** The authority's area the postcode leads to, or `OUTSIDE`. */
  found?: string | null
  noPostcode?: boolean
  /** The council area's code, or `ELSEWHERE`. */
  area?: string | null
  /** The authority's area as chosen, where nothing above settles it. */
  chosen?: string | null
}

/** The authority as it is named in a sentence. */
export const authorityFor = (area: string): string =>
  boroughOf(area) ? `the ${boroughOf(area)}` : `the local social services authority for ${area}`

/** The authority picked as guardian. A case saved while it was typed can hold anything, and is asked again. */
export const guardianPicked = (area: string | null | undefined): string | null =>
  area && AUTHORITY_AREAS.includes(area) ? area : null

/** The guardian as named in the order, or nothing where that is still to be said. */
export const guardianNamed = (kind: 'authority' | 'person' | null | undefined, name: string | null | undefined): string => {
  if (kind !== 'authority') return (name ?? '').trim()
  const area = guardianPicked(name)
  return area ? authorityFor(area) : ''
}

/** What is still to be asked, or the area of the authority once it is settled. */
export function guardianAuthority(from: GuardianFrom | null | undefined): {
  ask: 'postcode' | 'area' | 'chosen' | null
  area: string | null
  /** The authority is the court's to choose, section 39A allowing any it thinks
   * appropriate. */
  open: boolean
} {
  const byCouncil = Boolean(from?.area) || from?.noPostcode === true
  if (byCouncil ? from?.area === ELSEWHERE : from?.found === OUTSIDE) {
    const area = from?.chosen && AUTHORITY_AREAS.includes(from.chosen) ? from.chosen : null
    return { ask: area ? null : 'chosen', area, open: true }
  }
  if (byCouncil) {
    const area = from?.area ? (AUTHORITY_AREAS[AUTHORITY_OF[from.area]] ?? null) : null
    return { ask: area ? null : 'area', area, open: false }
  }
  const area = from?.found && AUTHORITY_AREAS.includes(from.found) ? from.found : null
  return { ask: area ? null : 'postcode', area, open: false }
}
