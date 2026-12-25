import { OUTSIDE } from './postcode'
import { COUNCIL_AREAS, HEALTH_BODIES, WARDS } from './areas'

export { AREA_PICKS } from './areas'

/** What is known of where the Defendant lives, for finding the health body a request
 * under section 39 of the Mental Health Act 1983 goes to. The postcode itself is never
 * kept, only the body it leads to; and it is looked up in the page, so nothing is sent
 * anywhere. */
export interface InformationFrom {
  /** The body the postcode leads to, or `OUTSIDE`. */
  found?: string | null
  /** The postcode is not known, so the council area is asked for instead. */
  noPostcode?: boolean
  /** The council area's code, or `ELSEWHERE`. */
  area?: string | null
  /** The ward, where the area crosses a boundary between health bodies. */
  ward?: string | null
  /** The body itself, where neither settles it. */
  body?: string | null
}

export const ELSEWHERE = 'elsewhere'

export interface Pick {
  value: string
  label: string
}

export const wardPicks = (area: string): Pick[] =>
  (WARDS[area] ?? []).map(([name]) => ({ value: name, label: name }))

/** What is still to be asked, or the body once it is settled. Section 39(1)(a) names the
 * body for the area where the Defendant resides or last resided; section 39(1)(b) lets
 * the court choose another, which is all there is without such an area. */
export function healthBody(from: InformationFrom | null | undefined): {
  ask: 'postcode' | 'area' | 'ward' | 'body' | null
  body: string | null
  /** The bodies to choose from, where one is to be chosen. */
  choices: string[]
} {
  const area = from?.area ?? null
  const byPostcode = !area && !from?.noPostcode
  if (byPostcode && from?.found !== OUTSIDE) {
    const body = from?.found && HEALTH_BODIES.includes(from.found) ? from.found : null
    return { ask: body ? null : 'postcode', body, choices: [] }
  }
  const chosen = (choices: string[]) => {
    const body = from?.body && choices.includes(from.body) ? from.body : null
    return { ask: body ? null : ('body' as const), body, choices }
  }
  // Outside England and Wales there is no body for the area, so any may be chosen.
  if (byPostcode) return chosen([...HEALTH_BODIES, 'NHS England'])
  if (!area) return { ask: 'area', body: null, choices: [] }
  const found = COUNCIL_AREAS.find(([code]) => code === area)
  // One saved with the case may since have been merged into another.
  if (!found && area !== ELSEWHERE) return { ask: 'area', body: null, choices: [] }
  if (!found) return chosen([...HEALTH_BODIES, 'NHS England'])
  const settle = (bodies: number[]) =>
    bodies.length === 1
      ? { ask: null, body: HEALTH_BODIES[bodies[0]], choices: [] }
      : chosen(bodies.map((i) => HEALTH_BODIES[i]))
  if (found[3].length === 1) return settle(found[3])
  const ward = (WARDS[area] ?? []).find(([name]) => name === from?.ward)
  return ward ? settle(ward[1]) : { ask: 'ward', body: null, choices: [] }
}

/** The body as it is named in a sentence: a Local Health Board takes "the", which an
 * integrated care board and NHS England, both named "NHS …", do not. */
export const inSentence = (body: string | null): string =>
  body === null ? '' : body.startsWith('NHS ') ? body : `the ${body}`
