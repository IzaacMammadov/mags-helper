import { sch9, type Cite } from './sentencingLaw'
import type { Band, CoLevel } from './sentence'
import { hoursGaps, hoursInWords, withinCurfewLimits, type Hours } from './hours'

/** What the bench is asked to set for a requirement. */
export type RequirementField =
  | {
      kind: 'number'
      key: string
      label: string
      min: number
      max: number
      step?: number
      /** Said beside the box, and after the figure: "hours". */
      unit: string
      /** One of the unit, where the figure is 1: "hour". */
      one: string
    }
  | { kind: 'text'; key: string; label: string; placeholder: string; after?: string }
  | { kind: 'hours'; key: string; label: string; after?: string }
  | { kind: 'choice'; key: string; label: string; options: { value: string; label: string }[] }

const YES_NO = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
]

/** Every requirement a community order or a suspended sentence order can carry —
 * the table in s.201 of the Sentencing Act 2020 (and its twin in s.287) as it stands,
 * in the table's own order. */
export type RequirementId =
  | 'unpaidWork'
  | 'probation'
  | 'programme'
  | 'prohibitedActivity'
  | 'drivingProhibition'
  | 'publicEvent'
  | 'drinkingEstablishment'
  | 'curfew'
  | 'exclusion'
  | 'residence'
  | 'foreignTravel'
  | 'mentalHealth'
  | 'drugRehabilitation'
  | 'drugTesting'
  | 'alcoholTreatment'
  | 'alcoholAbstinence'
  | 'whereabouts'

export interface RequirementDef {
  id: RequirementId
  name: string
  /** What it is, in a line. */
  gist: string
  /** What the Act limits it to, to be followed by where the Act says so. Left out where it sets no limit. */
  limit?: string
  cite: Cite
  /** Taken to be imposed for the purpose of punishment, of which a community order needs one (s.208(10)). Never
   * asked. */
  punitive: boolean
  fields: RequirementField[]
}

const RESIDENTIAL = [
  { value: 'non-residential', label: 'Non-residential' },
  { value: 'residential', label: 'Residential' },
]

export const REQUIREMENTS: RequirementDef[] = [
  {
    id: 'unpaidWork',
    name: 'Unpaid work',
    gist: 'Work in the community, as instructed by the responsible officer.',
    limit: '40–300 hours',
    cite: sch9('2'),
    punitive: true,
    fields: [
      { kind: 'number', key: 'hours', label: 'How many hours?', min: 40, max: 300, step: 5, unit: 'hours', one: 'hour' },
    ],
  },
  {
    id: 'probation',
    name: 'Probation',
    gist: 'Appointments and activities as the responsible officer instructs.',
    cite: sch9('4'),
    punitive: false,
    fields: [],
  },
  {
    id: 'programme',
    name: 'Programme',
    gist: 'An accredited programme, on the number of days the order specifies.',
    cite: sch9('6'),
    punitive: false,
    fields: [
      { kind: 'number', key: 'days', label: 'On how many days?', min: 1, max: 100, unit: 'days', one: 'day' },
    ],
  },
  {
    id: 'prohibitedActivity',
    name: 'Prohibited activity',
    gist: 'Refraining from an activity, on specified days or for a specified period.',
    cite: sch9('7'),
    punitive: true,
    fields: [
      { kind: 'text', key: 'activity', label: 'What must the offender not do?', placeholder: 'e.g. contact the victim directly or indirectly' },
      { kind: 'text', key: 'until', label: 'Until when?', placeholder: 'e.g. 17 June 2027' },
    ],
  },
  {
    id: 'drivingProhibition',
    name: 'Driving prohibition',
    gist: 'Not driving — at all, or at specified times, in a specified kind of vehicle or area. Available whether or not the offence involved driving, and not the same as disqualification.',
    cite: sch9('8A'),
    punitive: true,
    fields: [
      { kind: 'text', key: 'vehicle', label: 'Which vehicles?', placeholder: 'e.g. any motor vehicle' },
      { kind: 'choice', key: 'timed', label: 'At particular times?', options: YES_NO },
      { kind: 'hours', key: 'when', label: 'On which days, and between what hours?', after: 'timed' },
      { kind: 'choice', key: 'placed', label: 'In particular places?', options: YES_NO },
      { kind: 'text', key: 'places', label: 'Which places?', placeholder: 'e.g. Wood Green town centre', after: 'placed' },
      { kind: 'text', key: 'period', label: 'For how long?', placeholder: 'e.g. 3 months' },
    ],
  },
  {
    id: 'publicEvent',
    name: 'Public event attendance prohibition',
    gist: 'Not attending a particular public event, a kind of event, or any.',
    cite: sch9('8B'),
    punitive: false,
    fields: [
      { kind: 'text', key: 'events', label: 'Which events?', placeholder: 'e.g. any football match' },
      { kind: 'text', key: 'period', label: 'For how long?', placeholder: 'e.g. 6 months' },
    ],
  },
  {
    id: 'drinkingEstablishment',
    name: 'Drinking establishment entry prohibition',
    gist: 'Not entering a particular pub, bar or club, a kind of them, or any.',
    cite: sch9('8C'),
    punitive: true,
    fields: [
      { kind: 'text', key: 'premises', label: 'Which premises?', placeholder: 'e.g. any public house in Wood Green town centre' },
      { kind: 'text', key: 'period', label: 'For how long?', placeholder: 'e.g. 6 months' },
    ],
  },
  {
    id: 'curfew',
    name: 'Curfew',
    gist: 'Remaining at a place for set hours, electronically monitored.',
    limit: '2–20 hours in any day and up to 112 hours in any 7 days, for up to 2 years',
    cite: sch9('9'),
    punitive: true,
    fields: [
      { kind: 'text', key: 'address', label: 'At what address?', placeholder: 'e.g. 12 High Road, Wood Green, London, N22 6BX' },
      { kind: 'hours', key: 'when', label: 'On which days, and between what hours?' },
      { kind: 'number', key: 'weeks', label: 'For how many weeks?', min: 1, max: 104, unit: 'weeks', one: 'week' },
    ],
  },
  {
    id: 'exclusion',
    name: 'Exclusion',
    gist: 'Not entering a specified place, electronically monitored.',
    limit: 'Up to 2 years on a community order',
    cite: sch9('11'),
    punitive: true,
    fields: [
      { kind: 'text', key: 'place', label: 'Which place?', placeholder: 'e.g. Tesco, 4 High Road, Wood Green' },
      { kind: 'number', key: 'months', label: 'For how many months?', min: 1, max: 24, unit: 'months', one: 'month' },
    ],
  },
  {
    id: 'residence',
    name: 'Residence',
    gist: 'Living at a specified place.',
    cite: sch9('13'),
    punitive: false,
    fields: [
      { kind: 'text', key: 'address', label: 'At what address?', placeholder: 'e.g. 12 High Road, Wood Green, London, N22 6BX' },
      { kind: 'text', key: 'until', label: 'Until when?', placeholder: 'e.g. 17 June 2027' },
    ],
  },
  {
    id: 'foreignTravel',
    name: 'Foreign travel prohibition',
    gist: 'Not travelling outside the British Islands.',
    limit: 'Up to 12 months',
    cite: sch9('15'),
    punitive: false,
    fields: [
      { kind: 'number', key: 'months', label: 'For how many months?', min: 1, max: 12, unit: 'months', one: 'month' },
    ],
  },
  {
    id: 'mentalHealth',
    name: 'Mental health treatment',
    gist: 'Treatment under a registered medical practitioner or psychologist.',
    cite: sch9('16'),
    punitive: false,
    fields: [
      { kind: 'choice', key: 'setting', label: 'Residential or non-residential?', options: RESIDENTIAL },
      { kind: 'text', key: 'direction', label: 'Under whose direction?', placeholder: 'e.g. Dr A. Patel' },
      { kind: 'text', key: 'period', label: 'For how long?', placeholder: 'e.g. 6 months' },
    ],
  },
  {
    id: 'drugRehabilitation',
    name: 'Drug rehabilitation',
    gist: 'Treatment for drug dependency or misuse, with testing.',
    cite: sch9('19'),
    punitive: false,
    fields: [
      { kind: 'choice', key: 'setting', label: 'Residential or non-residential?', options: RESIDENTIAL },
      { kind: 'text', key: 'direction', label: 'Under whose direction?', placeholder: 'e.g. the local drug and alcohol service' },
      { kind: 'text', key: 'period', label: 'For how long?', placeholder: 'e.g. 6 months' },
      { kind: 'text', key: 'review', label: 'When is it to be reviewed?', placeholder: 'e.g. 17 March 2027' },
    ],
  },
  {
    id: 'drugTesting',
    name: 'Drug testing',
    gist: 'Providing samples to test for drugs, as instructed.',
    cite: sch9('22A'),
    punitive: false,
    fields: [],
  },
  {
    id: 'alcoholTreatment',
    name: 'Alcohol treatment',
    gist: 'Treatment for alcohol dependency.',
    cite: sch9('23'),
    punitive: false,
    fields: [
      { kind: 'choice', key: 'setting', label: 'Residential or non-residential?', options: RESIDENTIAL },
      { kind: 'text', key: 'direction', label: 'Under whose direction?', placeholder: 'e.g. Dr A. Patel' },
      { kind: 'text', key: 'period', label: 'For how long?', placeholder: 'e.g. 6 months' },
    ],
  },
  {
    id: 'alcoholAbstinence',
    name: 'Alcohol abstinence and monitoring',
    gist: 'Not drinking alcohol, monitored by a tag.',
    limit: 'Up to 120 days',
    cite: sch9('25'),
    punitive: false,
    fields: [
      { kind: 'number', key: 'days', label: 'For how many days?', min: 1, max: 120, unit: 'days', one: 'day' },
    ],
  },
  {
    id: 'whereabouts',
    name: 'Electronic whereabouts monitoring',
    gist: 'The offender’s movements monitored by GPS tag.',
    cite: sch9('30'),
    punitive: false,
    fields: [
      { kind: 'text', key: 'period', label: 'For how long?', placeholder: 'e.g. 3 months' },
    ],
  },
]

/** What the bench has set for each requirement it has turned to. */
export interface RequirementState {
  on: boolean
  values: Record<string, string | number | Hours[]>
}

export type Requirements = Partial<Record<RequirementId, RequirementState>>

/** The requirements imposed, in the table's order. */
export function imposed(requirements: Requirements): { def: RequirementDef; state: RequirementState }[] {
  return REQUIREMENTS.flatMap((def) => {
    const state = requirements[def.id]
    return state?.on ? [{ def, state }] : []
  })
}

/** One thing an order still needs, and the DOM id of where on the page it is given. */
export interface OrderGap {
  todo: string
  at: string
}

/** The DOM id a requirement's field carries. */
export const requirementTarget = (def: RequirementId, field: string) => `req-${def}-${field}`

/** What is asked of a requirement: a field that follows from a Yes, only where that is the answer. */
export const fieldsAsked = (def: RequirementDef, state: RequirementState): RequirementField[] =>
  def.fields.filter((f) => !('after' in f) || !f.after || state.values[f.after] === 'yes')

/** There are requirements, and none of them is for the purpose of punishment. */
export const withoutPunishment = (requirements: Requirements): boolean => {
  const made = imposed(requirements)
  return made.length > 0 && !made.some((r) => r.def.punitive)
}

/** What has been set for a requirement, in the order it is asked: "60 hours", "any motor vehicle, between 10pm and 6am every
 * day, 3 months". Empty for one that is only a tick. */
export const requirementDetails = (def: RequirementDef, state: RequirementState): string =>
  fieldsAsked(def, state)
    .map((f) => {
      const v = state.values[f.key]
      if (Array.isArray(v)) return hoursInWords(v)
      if (f.kind === 'number' && v !== undefined) return counted(v, f.unit, f.one)
      // A yes or no is said by what follows from it.
      if (f.kind === 'choice') return f.options === YES_NO ? '' : (f.options.find((o) => o.value === v)?.label.toLowerCase() ?? '')
      return typeof v === 'string' ? v.trim().replace(/[.;,]+$/, '') : ''
    })
    .filter(Boolean)
    .join(', ')

/** What each requirement still needs setting, as an instruction: a figure or a
 * detail the order cannot be made without. */
export function requirementGaps(requirements: Requirements): OrderGap[] {
  return imposed(requirements).flatMap(({ def, state }) =>
    fieldsAsked(def, state).flatMap((f) => {
      const v = state.values[f.key]
      const at = requirementTarget(def.id, f.key)
      if (f.kind === 'hours') {
        const gaps = hoursGaps(Array.isArray(v) ? v : undefined, at)
        if (gaps.length > 0) {
          return gaps.map((g) => ({ at: g.at, todo: `${def.name} requirement — answer “${g.what}”` }))
        }
      } else if (v === undefined || v === '') {
        return [{ at, todo: `${def.name} requirement — answer “${f.label}”` }]
      }
      return def.id === 'curfew' && Array.isArray(v) && !withinCurfewLimits(v)
        ? [{ at, todo: `${def.name} requirement — bring the hours within the limits: ${def.limit}.` }]
        : []
    }),
  )
}

/** The hours of unpaid work the Imposition guideline gives as an example for each
 * level of community order, where the requirement is imposed for punishment. */
export const UNPAID_WORK_BY_LEVEL: Record<CoLevel, [number, number]> = {
  low: [40, 80],
  medium: [80, 150],
  high: [150, 300],
}

/** And the exclusions, each "in the region of" so many months: a few, 6 and 12. */
export const EXCLUSION_BY_LEVEL: Record<CoLevel, number> = { low: 3, medium: 6, high: 12 }

/** The fine it suggests with an order that has no requirement for punishment. */
export const FINE_BY_LEVEL: Record<CoLevel, Band> = { low: 'A', medium: 'B', high: 'C' }

/** The curfews it gives as examples: the most hours in any day, and the weeks. */
export const CURFEW_BY_LEVEL: Record<CoLevel, { hours: number; weeks: [number, number] }> = {
  low: { hours: 16, weeks: [1, 4] },
  medium: { hours: 16, weeks: [4, 26] },
  high: { hours: 20, weeks: [26, 104] },
}

/** A figure with its unit, in the number it takes: "1 hour", "40 hours". */
export function counted(value: string | number | undefined, unit: string, one: string): string {
  if (value === undefined || value === '') return `............ ${unit}`
  return `${value} ${Number(value) === 1 ? one : unit}`
}
