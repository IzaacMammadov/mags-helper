// Which health body answers for which council area and postcode, for a request under section 39(1)(a)
// of the Mental Health Act 1983, and which local social services authority, for one under section 39A:
// the county council where there is one, and otherwise the council itself. Loaded from areas.json,
// which backend/areas.py writes from the Office for National Statistics' lookups and its Postcode
// Directory.
// Contains OS data © Crown copyright and database right 2026. Contains Royal Mail data
// © Royal Mail copyright and database right 2026. Source: Office for National Statistics
// licensed under the Open Government Licence v3.0.
import type { Pick } from './healthBody'

/** The integrated care boards, then the Local Health Boards of Wales. */
export let HEALTH_BODIES: string[] = []

/** Each council area: its code, its name, its county where it has one, and the index above
 * of its health body — or bodies, where the area crosses a boundary. */
export let COUNCIL_AREAS: [code: string, name: string, county: string, bodies: number[]][] = []

/** The wards of the areas which cross a boundary, by the area's code. */
export let WARDS: Record<string, [name: string, bodies: number[]][]> = {}

/** The area each authority is for, as it is said after "for". */
export let AUTHORITY_AREAS: string[] = []

/** The index above for each council area, by its code. */
export let AUTHORITY_OF: Record<string, number> = {}

/** A line for each first half of a postcode. After it, the digits which can begin the
 * second half, each run followed by two characters for the body: its place in
 * HEALTH_BODIES in base 36, or one past the end for a postcode outside England and
 * Wales. Then the exceptions: the digit, "!", the body, and the pairs of letters it has. */
export let POSTCODES = ''

/** Laid out as POSTCODES is, with the place in AUTHORITY_AREAS instead. */
export let AUTHORITY_POSTCODES = ''

export let AREA_PICKS: Pick[] = []
export let AUTHORITY_PICKS: Pick[] = []

export const hasAreas = () => HEALTH_BODIES.length > 0

const ROYAL = ['Greenwich', 'Kensington and Chelsea', 'Kingston upon Thames', 'Windsor and Maidenhead']
const LONDON = [
  'Barking and Dagenham', 'Barnet', 'Bexley', 'Brent', 'Bromley', 'Camden', 'Croydon', 'Ealing', 'Enfield', 'Hackney',
  'Hammersmith and Fulham', 'Haringey', 'Harrow', 'Havering', 'Hillingdon', 'Hounslow', 'Islington', 'Lambeth', 'Lewisham',
  'Merton', 'Newham', 'Redbridge', 'Richmond upon Thames', 'Southwark', 'Sutton', 'Tower Hamlets', 'Waltham Forest',
  'Wandsworth',
]
/** The name of an authority which goes by its borough. */
export const boroughOf = (area: string): string | null =>
  ROYAL.includes(area)
    ? `Royal Borough of ${area}`
    : LONDON.includes(area)
      ? `London Borough of ${area}`
      : area === 'Westminster'
        ? 'City of Westminster'
        : null

export function takeAreas(sent: unknown): void {
  const its = sent as {
    bodies: typeof HEALTH_BODIES
    areas: typeof COUNCIL_AREAS
    wards: typeof WARDS
    authorities: typeof AUTHORITY_AREAS
    authorityOf: typeof AUTHORITY_OF
    health: string
    social: string
  }
  HEALTH_BODIES = its.bodies
  COUNCIL_AREAS = its.areas
  WARDS = its.wards
  AUTHORITY_AREAS = its.authorities
  AUTHORITY_OF = its.authorityOf
  POSTCODES = its.health
  AUTHORITY_POSTCODES = its.social
  AREA_PICKS = COUNCIL_AREAS.map(([code, name, county]) => ({
    value: code,
    label: county ? `${name}, ${county}` : name,
  }))
  AUTHORITY_PICKS = AUTHORITY_AREAS.map((name) => ({
    value: name,
    label: boroughOf(name) ?? name.replace(/^the /, ''),
  }))
}
