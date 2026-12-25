import { CO_MAX_MONTHS, sch9, SSO_PERIOD_MONTHS, type Cite } from './sentencingLaw'
import type { Band, CoLevel } from './sentence'
import { dateInWords, hoursGaps, hoursInWords, withinCurfewLimits, type Hours } from './hours'
import { daysBetween, isoOf, lastDay, monthsOn } from './periods'
import type { Offence } from './types'

/** What has been set for a requirement, by each field's key. */
export type RequirementValues = Record<string, string | number | Hours[]>

/** What the bench is asked to set for a requirement. */
export type RequirementField = {
  key: string
  label: string
  /** It is asked only where what is set already leads to it. */
  asked?: (values: RequirementValues) => boolean
} & (
  | {
      kind: 'number'
      min: number
      max: number
      step?: number
      /** Said beside the box, and after the figure: "hours". */
      unit: string
      /** One of the unit, where the figure is 1: "hour". */
      one: string
    }
  | { kind: 'text'; placeholder: string }
  | { kind: 'hours' }
  | {
      kind: 'date'
      /** How it runs on in what the order says: "until", "reviewed on". */
      lead: string
      /** The first day it can be, where that is not today. */
      from?: (today: Date) => Date
      /** The last, where that is before the order's own. */
      to?: (values: RequirementValues, today: Date) => Date | null
    }
  | { kind: 'choice'; options: { value: string; label: string }[] }
  /** A tick, which can be left. `said` is what the order says where it is made. */
  | { kind: 'tick'; said: string }
)

export const YES_NO = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
]

/** How long a requirement lasts, in months. The length of the order it is part of is a limit of its own. */
const months = (max: number = CO_MAX_MONTHS): RequirementField => ({
  kind: 'number',
  key: 'months',
  label: 'For how many months?',
  min: 1,
  max,
  unit: 'months',
  one: 'month',
})

/** Whether what is prohibited is prohibited only at some times, and which. */
const TIMES: RequirementField[] = [
  { kind: 'choice', key: 'timed', label: 'At particular times?', options: YES_NO },
  { kind: 'hours', key: 'when', label: 'On which days, and between what hours?', asked: (v) => v.timed === 'yes' },
]

/** Paragraphs 10(3) and 12: a curfew and an exclusion are monitored unless this is so. */
const UNTAGGED: RequirementField = {
  kind: 'tick',
  key: 'untagged',
  label: 'Electronic monitoring is prevented or inappropriate',
  said: 'not electronically monitored',
}

/** Paragraph 21: drug rehabilitation must be reviewed where it is for more than 12 months, and otherwise may be, no
 * sooner than a month from now. */
const REVIEW: RequirementField[] = [
  {
    kind: 'choice',
    key: 'reviewed',
    label: 'Is the requirement to be reviewed?',
    options: YES_NO,
    asked: (v) => Number(v.months) > 1 && Number(v.months) <= 12,
  },
  {
    kind: 'date',
    key: 'review',
    label: 'When is it to be reviewed?',
    lead: 'reviewed on',
    from: (today) => monthsOn(today, 1),
    to: (v, today) => (typeof v.months === 'number' ? lastDay(today, v.months) : null),
    asked: (v) => Number(v.months) > 12 || (Number(v.months) > 1 && v.reviewed === 'yes'),
  },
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
  /** The limit is on a community order only. */
  communityLimit?: boolean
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
      { kind: 'date', key: 'until', label: 'Until when?', lead: 'until' },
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
      ...TIMES,
      { kind: 'choice', key: 'placed', label: 'In particular places?', options: YES_NO },
      { kind: 'text', key: 'places', label: 'Which places?', placeholder: 'e.g. Wood Green town centre', asked: (v) => v.placed === 'yes' },
      months(),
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
      ...TIMES,
      months(),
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
      ...TIMES,
      months(),
    ],
  },
  {
    id: 'curfew',
    name: 'Curfew',
    gist: 'Remaining at a place for set hours.',
    limit: '2–20 hours in any day and up to 112 hours in any 7 days, for up to 2 years',
    cite: sch9('9'),
    punitive: true,
    fields: [
      { kind: 'text', key: 'address', label: 'At what address?', placeholder: 'e.g. 12 High Road, Wood Green, London, N22 6BX' },
      { kind: 'hours', key: 'when', label: 'On which days, and between what hours?' },
      { kind: 'number', key: 'weeks', label: 'For how many weeks?', min: 1, max: 104, unit: 'weeks', one: 'week' },
      UNTAGGED,
    ],
  },
  {
    id: 'exclusion',
    name: 'Exclusion',
    gist: 'Not entering a specified place.',
    limit: 'Up to 2 years',
    communityLimit: true,
    cite: sch9('11'),
    punitive: true,
    fields: [
      { kind: 'text', key: 'place', label: 'Which place?', placeholder: 'e.g. Tesco, 4 High Road, Wood Green' },
      ...TIMES,
      months(24),
      UNTAGGED,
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
      { kind: 'date', key: 'until', label: 'Until when?', lead: 'until' },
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
      months(12),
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
      months(),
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
      months(),
      ...REVIEW,
    ],
  },
  {
    id: 'drugTesting',
    name: 'Drug testing',
    gist: 'Providing samples to test for drugs, as instructed.',
    cite: sch9('22A'),
    punitive: false,
    fields: [months()],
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
      months(),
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
      months(24),
    ],
  },
]

/** What the bench has set for each requirement it has turned to. */
export interface RequirementState {
  on: boolean
  values: RequirementValues
}

export type Requirements = Partial<Record<RequirementId, RequirementState>>

/** The only requirements a community order can have, by the guideline for every offence it is made for: failing to
 * surrender to bail has its orders "include a curfew and/or unpaid work requirement only". Null where there is no such
 * limit. */
export const onlyFor = (offences: Offence[]): RequirementId[] | null =>
  offences.length > 0 && offences.every((o) => /\/failure-to-surrender-to-bail\//.test(o.guidelineUrl)) ? ['unpaidWork', 'curfew'] : null

/** Those of them that count. */
export const keptTo = (requirements: Requirements, only: RequirementId[] | null): Requirements =>
  only ? Object.fromEntries(only.flatMap((id) => (requirements[id] ? [[id, requirements[id]]] : []))) : requirements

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
  /** Something chosen that cannot stand, rather than an answer still to be given. */
  error?: boolean
}

/** The DOM id a requirement's field carries. `within` tells one order's from another's on the same page. */
export const requirementTarget = (def: RequirementId, field: string, within = '') => `${within}req-${def}-${field}`

/** What is asked of a requirement, as things stand. */
export const fieldsAsked = (def: RequirementDef, state: RequirementState): RequirementField[] =>
  def.fields.filter((f) => f.asked?.(state.values) ?? true)

/** How long there is for requirements to be complied with: every one of them by the end of a community order (s.209(1)),
 * or during the supervision period of a suspended sentence order (s.286(2)). Unpaid work is not held to it: the order
 * goes on until it is done (ss.220(1)(b) and 288(5)). */
export interface Span {
  kind: 'community' | 'suspended'
  /** Null until it is set. */
  months: number | null
  /** The day the order is made. */
  today: Date
}

/** The most a figure can be within the order. */
export function mostOf(field: RequirementField & { kind: 'number' }, { kind, months, today }: Span): number {
  const days = months === null ? Infinity : daysBetween(today, lastDay(today, months))
  const fits =
    field.unit === 'months'
      ? (months ?? (kind === 'community' ? CO_MAX_MONTHS : SSO_PERIOD_MONTHS.max))
      : field.unit === 'weeks'
        ? Math.floor(days / 7)
        : field.unit === 'days'
          ? days
          : Infinity
  return Math.max(field.min, Math.min(field.max, fits))
}

/** Whether there is only one figure it can be, as the months of any requirement of a one-month order, and none that does
 * not fit has been set. It is then not asked for. */
export const onlyOne = (field: RequirementField, values: RequirementValues, span: Span): boolean =>
  field.kind === 'number' && mostOf(field, span) === field.min && Number(values[field.key] ?? field.min) === field.min

/** The requirements with each figure that is not asked for put in. */
export const filled = (requirements: Requirements, span: Span): Requirements =>
  Object.fromEntries(
    Object.entries(requirements).map(([id, state]) => {
      const fields = REQUIREMENTS.find((def) => def.id === id)?.fields ?? []
      const only = fields.flatMap((f) => (f.kind === 'number' && onlyOne(f, state.values, span) ? [[f.key, f.min]] : []))
      return [id, { ...state, values: { ...state.values, ...Object.fromEntries(only) } }]
    }),
  )

/** The first and last days a date can be within it, the last being left out until there is one. */
export function daysOf(
  field: RequirementField & { kind: 'date' },
  values: RequirementValues,
  { months, today }: Span,
): { from: string; to?: string } {
  const ends = [field.to?.(values, today) ?? null, months === null ? null : lastDay(today, months)].flatMap((d) =>
    d ? [isoOf(d)] : [],
  )
  return { from: isoOf(field.from?.(today) ?? today), to: ends.sort()[0] }
}

/** Whether what is set for a figure or a date, if anything is, comes within the order. */
export function fits(field: RequirementField, values: RequirementValues, span: Span): boolean {
  const v = values[field.key]
  if (v === undefined || v === '') return true
  if (field.kind === 'number') return Number(v) <= mostOf(field, span)
  const last = field.kind === 'date' ? daysOf(field, values, span).to : undefined
  return last === undefined || String(v) <= last
}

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
      if (f.kind === 'date') return typeof v === 'string' && v ? `${f.lead} ${dateInWords(v)}` : ''
      if (f.kind === 'tick') return v === 'yes' ? f.said : ''
      if (f.kind === 'number' && v !== undefined) return counted(v, f.unit, f.one)
      // A yes or no is said by what follows from it.
      if (f.kind === 'choice') return f.options === YES_NO ? '' : (f.options.find((o) => o.value === v)?.label.toLowerCase() ?? '')
      return typeof v === 'string' ? v.trim().replace(/[.;,]+$/, '') : ''
    })
    .filter(Boolean)
    .join(', ')

/** What each requirement still needs setting, as an instruction: a figure or a
 * detail the order cannot be made without. */
export function requirementGaps(
  requirements: Requirements,
  span: Span,
  made = imposed(requirements),
  within = '',
): OrderGap[] {
  return made.flatMap(({ def, state }) =>
    fieldsAsked(def, state).flatMap((f) => {
      const v = state.values[f.key]
      const at = requirementTarget(def.id, f.key, within)
      if (f.kind === 'tick') return []
      if (f.kind === 'hours') {
        const gaps = hoursGaps(Array.isArray(v) ? v : undefined, at)
        if (gaps.length > 0) {
          return gaps.map((g) => ({ at: g.at, todo: `${def.name} requirement — answer “${g.what}”` }))
        }
      } else if (v === undefined || v === '') {
        return [{ at, todo: `${def.name} requirement — answer “${f.label}”` }]
      }
      if (!fits(f, state.values, span))
        return [
          {
            at,
            // A day within the requirement's own period is only to be picked again.
            todo:
              f.kind === 'date' && f.to
                ? `${def.name} requirement — answer “${f.label}”`
                : `${def.name} requirement — shorten it to fit within the ${span.kind === 'community' ? 'community order' : 'supervision period'}.`,
          },
        ]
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

/** A case saved when a period or a date was typed in words, "6 months" or "17 June 2027": what it says is kept where it
 * can only be read one way, and is asked for again where it cannot. */
export function readPeriods(requirements: Requirements): void {
  for (const { values } of Object.values(requirements)) {
    if (!values) continue
    if (typeof values.period === 'string') {
      const said = /^\s*(\d{1,2})\s*(month|year)s?\s*\.?\s*$/i.exec(values.period)
      if (said) values.months = Number(said[1]) * (/year/i.test(said[2]) ? 12 : 1)
      // A review was then always ordered.
      if (values.review) values.reviewed = 'yes'
      delete values.period
    }
    for (const key of ['until', 'review']) {
      const typed = values[key]
      if (typeof typed !== 'string' || typed === '' || /^\d{4}-\d{2}-\d{2}$/.test(typed)) continue
      const said = /^\s*(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,})\s+(\d{4})\s*\.?\s*$/i.exec(typed)
      const date = said ? new Date(`${said[1]} ${said[2]} ${said[3]} 12:00`) : null
      if (date && !Number.isNaN(date.getTime()) && date.getDate() === Number(said![1])) values[key] = isoOf(date)
      else delete values[key]
    }
  }
}
