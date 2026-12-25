import { termDays } from './sso'
import type { Term } from './sentence'

/** What is done about the licence for one endorsable offence. */
export type LicenceAction = 'points' | 'disqualify' | 'none'

export interface DrivingAnswers {
  /** For each endorsable matter, by its key. */
  matters: Record<string, { action: LicenceAction | null; points: number | null; term: Term | null }>
  /** Points already on the licence that are to be taken into account. */
  existingPoints: number
  /** Where the points reach twelve: disqualify, or the court is satisfied there are
   * grounds for mitigating the normal consequences. */
  totting: 'disqualify' | 'mitigated' | null
  tottingMonths: number | null
  /** Disqualified until a driving test is passed as well — s.36. */
  untilTest: boolean
  /** A drink-drive rehabilitation course is offered — s.34A. */
  course: boolean
}

export const NO_DRIVING: DrivingAnswers = {
  matters: {},
  existingPoints: 0,
  totting: null,
  tottingMonths: null,
  untilTest: false,
  course: false,
}

/** The range of points a guideline's endorsement statement gives: "3 – 6 points"
 * is [3, 6], "6 points" is [6, 6]. Null where it states none. */
export function pointsRange(text: string): [number, number] | null {
  const m = /(\d+)(?:\s*[–—-]\s*(\d+))?\s*points?\b/i.exec(text)
  if (!m) return null
  const low = parseInt(m[1], 10)
  return [low, m[2] ? parseInt(m[2], 10) : low]
}

/** Whether the guideline says the court must disqualify — obligatory
 * disqualification, as against the discretionary kind every endorsable offence
 * carries. */
export function mustDisqualify(text: string): boolean {
  return /^\s*disqualify\b|must disqualify|obligatory disqualification/i.test(text)
}

/** The points that count on this occasion. Convicted of several offences at once,
 * only the highest number is taken into account unless the court orders otherwise
 * (Road Traffic Offenders Act 1988, s.28(4)) — so they are not added together. */
export function pointsToday(answers: DrivingAnswers, keys: string[]): number {
  return Math.max(
    0,
    ...keys.map((k) => (answers.matters[k]?.action === 'points' ? (answers.matters[k]?.points ?? 0) : 0)),
  )
}

/** How much a disqualification of this many months is reduced on completing a
 * drink-drive rehabilitation course, in days — worked as the Sentencing Council's
 * drink-driving calculator works it: nothing under 12 months, 3 months for 12, and
 * otherwise a week for each month. Which keeps within s.34A(7): not less than 3
 * months, not more than a quarter. */
export function courseReduction(months: number): { text: string; days: number } | null {
  if (months < 12) return null
  if (months === 12) return { text: '3 months', days: 91 }
  return { text: `${months} weeks`, days: months * 7 }
}

/** The extension added to a disqualification where immediate custody is imposed for
 * the same offence, in days — s.35A: one-third of the custodial term, rounded up to
 * whole days, for an order made on or after 1 October 2026. (One half for the
 * "excluded offences" of SI 2026/953, none of which is a summary motoring offence;
 * the tool says so rather than working it.) */
export function custodyExtensionDays(custodyDays: number): number {
  return Math.ceil(custodyDays / 3)
}

/** A disqualification's length in months, for the course's reduction. */
export function termMonths(term: Term): number {
  return Math.round(termDays(term) / 30.4375)
}
