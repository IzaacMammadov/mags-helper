import { drivingRule, type DrivingRule } from './drivingRules'
import { formatTerm, termDays, type TermUnit } from './sso'
import type { Category } from './category'
import { fractionWords, type Term } from './sentence'
import type { OutcomeFields } from './seriousness'
import type { Offence } from './types'

/** What is done about the licence for one offence: penalty points; disqualification, for a shorter period
 * than there would have to be where there are special reasons; neither; or neither because the Defendant did
 * not know of the danger or the defect. */
export type LicenceAction = 'points' | 'disqualify' | 'shorter' | 'none' | 'unknown'

/** Why the usual consequences do not follow: which of the reasons there are, and any other in words. */
export interface Because {
  why?: string[]
  other?: string
}

export interface LicenceGiven extends Because {
  action: LicenceAction | null
  points: number | null
  term: Term | null
  /** Convicted of using a vehicle in a dangerous condition in the three years before. */
  again?: boolean | null
}

/** Those of some offences which were committed on the same occasion: none of them, or two or more. */
export interface SameOccasion {
  of: string[]
  same: string[]
}

export interface DrivingAnswers {
  /** For each offence, by the key of its matter. */
  matters: Record<string, LicenceGiven>
  /** Points already on the licence that are to be taken into account. */
  existingPoints: number
  /** Where the points reach twelve: disqualify, for a shorter period, or not at all, there being grounds for
   * mitigating the normal consequences. */
  totting: 'disqualify' | 'shorter' | 'mitigated' | null
  /** Saved before a shorter period could be given, when it was always in months. */
  tottingMonths: number | null
  tottingTerm?: Term | null
  tottingBecause?: Because
  /** Disqualified until a driving test is passed as well — s.36. */
  untilTest: boolean
  /** A drink-drive rehabilitation course is offered — s.34A. */
  course: boolean
  /** Convicted of drink or drug driving in the ten years before. */
  tenYears?: boolean | null
  /** Disqualifications of 56 days or more in the three years before, 2 being two or more. */
  bans?: 0 | 1 | 2 | null
  /** Which offences given points were committed on the same occasion: an answer for each time it was asked, with
   * the offences it was asked of. */
  occasions?: SameOccasion[]
}

export const NO_DRIVING: DrivingAnswers = {
  matters: {},
  existingPoints: 0,
  totting: null,
  tottingMonths: null,
  untilTest: false,
  course: false,
}

export const NOT_GIVEN: LicenceGiven = { action: null, points: null, term: null }

/** Points at which the driver must be disqualified (s.35). */
const TOTTING = 12
/** The most points already on the licence. One spared before for exceptional hardship keeps twelve or more. */
export const MOST_POINTS = 24
/** The longest that is offered, in months. */
export const LONGEST_MONTHS = 60
const MONTH = 30.4375

/** One offence whose licence is dealt with today, whatever its sentence. */
export interface LicenceMatter {
  key: string
  label: string
  offence: Offence
  outcome: OutcomeFields
  categories?: Category[]
  /** The immediate custody passed for it, by its length and as it is said. */
  custody: { days: number; text: string } | null
}

/** Something still to be answered, and where. */
export interface LicenceGap {
  key: string
  todo: string
  title?: string
  at: string
}

/** How long a disqualification can be, and in what it is stated. */
export interface PeriodLimits {
  minDays: number
  maxDays: number
  units: TermUnit[]
  start: TermUnit
  /** The least there has to be without special reasons, in months, where that is where it starts. */
  least: number | null
}

/** A disqualification as it is ordered. */
export interface Ban {
  term: Term
  /** As it is said: "14 months". */
  text: string
  days: number
  /** What custody for the same offence adds to it, in days. */
  extension: number
}

export interface LicenceResult {
  matter: LicenceMatter
  rule: DrivingRule
  given: LicenceGiven
  obligatory: boolean
  actions: { value: LicenceAction; label: string }[]
  /** Null where it has not been said, or can no longer be done. */
  action: LicenceAction | null
  /** What the guideline says of it. */
  guideline: GuidelineSays | null
  /** Asked before anything else, and here. */
  asksAgain: boolean
  /** Asked here because it decides the least period: once in the case, of the first offence it bears on. */
  asksTenYears: boolean
  asksBans: boolean
  /** The least an obligatory disqualification can be, in months: null until that is known. */
  least: number | null
  /** Null until the least is known, or where there is no disqualification. */
  limits: PeriodLimits | null
  ban: Ban | null
  points: number | null
  /** The reasons to choose from, where reasons are to be given: none of them where they are only in words. */
  reasons: Reason[] | null
}

/** A reason for which the usual consequences do not follow, as it is picked and as it is said. */
export interface Reason {
  value: string
  label: string
  said: string
}

// ---- Reasons -------------------------------------------------------------------

const OTHER: Reason = { value: 'other', label: 'Other', said: '' }

/** The special reasons the cases have long accepted there can be, for the offences they fit. Another is given in
 * words, as any is for an offence which none of these fits. */
function specialReasons({ provision, course, tenYears, aiding }: DrivingRule, title: string): Reason[] {
  const aided = aiding === true || /\babet\b/i.test(title)
  const others = aided || /^(cause|permit) use\b/i.test(title)
  // Failing to do something, being in charge, or what is wrong with the vehicle: nothing done by driving off in
  // an emergency. Nor by those who were not driving: who aids, causes or permits it, attempts it, is carried, or has
  // charge of an animal.
  const driving =
    !others &&
    !/^(attempt to drive|promote|supervisor)\b|being carried|\banimal\b/i.test(title) &&
    !/in charge|s\.(4\(2\)|5\(1\)\(b\)|5A\(1\)\(b\)|6|7\(6\).*|7A\(6\).*|22|40A|41A|96|170\(4\)|172)$/.test(
      provision.replace(' and (2)', ''),
    )
  const named: Reason[] = [
    ...(course === 'yes' && !aided
      ? [{ value: 'laced', label: 'The Defendant’s drink was laced', said: 'you did not know that your drink had been laced' }]
      : []),
    ...(tenYears && driving
      ? [{ value: 'distance', label: 'The Defendant drove only a very short distance', said: 'you drove only a very short distance' }]
      : []),
    ...(/s\.143$/.test(provision)
      ? [
          others
            ? { value: 'insured', label: 'The Defendant was misled into believing that the driver was insured', said: 'you were misled into believing that the driver was insured' }
            : { value: 'insured', label: 'The Defendant was misled into believing that they were insured', said: 'you were misled into believing that you were insured' },
        ]
      : []),
    ...(driving
      ? [{ value: 'emergency', label: 'The Defendant drove in an emergency', said: 'you drove in an emergency' }]
      : []),
  ]
  return named.length > 0 ? [...named, OTHER] : []
}

/** Grounds for mitigating the normal consequences of reaching twelve points, hardship being one only where it is
 * exceptional (s.35(4)(b)). */
export const GROUNDS: Reason[] = [
  { value: 'work', label: 'Exceptional hardship from the loss of employment', said: 'the loss of your employment would cause exceptional hardship' },
  { value: 'others', label: 'Exceptional hardship to others who depend on the Defendant', said: 'disqualification would cause exceptional hardship to others who depend on you' },
  OTHER,
]

const typed = (given: Because): string => (given.other ?? '').trim()
/** Those picked, as they stand among what can be. */
export const picked = (given: Because, reasons: Reason[]): string[] =>
  reasons.filter((r) => given.why?.includes(r.value)).map((r) => r.value)

function reasonsGiven(given: Because, reasons: Reason[]): boolean {
  const chosen = picked(given, reasons)
  return reasons.length === 0 || chosen.includes('other') ? typed(given) !== '' : chosen.length > 0
}

/** The reasons as they follow "because": each a clause of its own. */
export function reasonsSaid(given: Because, reasons: Reason[]): string {
  const chosen = picked(given, reasons)
  const own = reasons.length === 0 || chosen.includes('other') ? typed(given).replace(/[.!?]$/, '') : ''
  const said = [...reasons.filter((r) => r.said && chosen.includes(r.value)).map((r) => r.said), ...(own ? [own] : [])]
  return said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said[said.length - 1]}` : (said[0] ?? '')
}

// ---- What the guideline says ---------------------------------------------------

export interface GuidelineSays {
  text: string
  /** Its range for a disqualification, in days, and the unit it is stated in. */
  period: { fromDays: number; toDays: number; unit: TermUnit } | null
  points: [number, number] | null
  /** What is left of an existing disqualification is to be added to the range, which is then not one for the whole. */
  adds: boolean
}

const PER: Record<TermUnit, number> = { days: 1, weeks: 7, months: MONTH }

function periodIn(text: string): GuidelineSays['period'] {
  const range = /(\d+)\s*(?:[–—-]|to)\s*(\d+)\s*(days|weeks|months)/i.exec(text)
  const upTo = /up to (\d+)\s*(days|weeks|months)/i.exec(text)
  const [from, to, unit] = range ? [Number(range[1]), Number(range[2]), range[3]] : upTo ? [0, Number(upTo[1]), upTo[2]] : [0, 0, '']
  if (!unit) return null
  const per = unit.toLowerCase() as TermUnit
  return { fromDays: Math.max(1, from * PER[per]), toDays: to * PER[per], unit: per }
}

/** The points a guideline gives: "3 – 6 points" is [3, 6], "6 points" is [6, 6]. */
function pointsIn(text: string): [number, number] | null {
  const m = /(\d+)(?:\s*[–—-]\s*(\d+))?\s*points?\b/i.exec(text)
  if (!m) return null
  const low = Number(m[1])
  return [low, m[2] ? Number(m[2]) : low]
}

/** What the guideline gives for the licence, by how the offence was categorised, without what points at
 * something else on its page. For drink and drug driving it gives one range for a first offence and another for
 * a second in ten years, and only the one that applies is kept once that is known. Null where it
 * states no figure. */
export function guidelineSays(outcome: OutcomeFields, second: boolean | null): GuidelineSays | null {
  const stated = outcome.find(([key]) => /disqual|points/i.test(key))?.[1] ?? ''
  // What a company can be given is no part of it.
  const each = stated.replace(/\s*\(\s*for limited companies[^)]*\)/i, '').split('; ').map((part) => ({
    second: /2\s*nd offence/i.test(part),
    text: part
      .replace(/^(disqualification|disqual\.[^:]*):\s*/i, '')
      .replace(/^\*\s*/, '')
      .replace(/\s*\(\s*extend if imposing immediate custody\s*\)?/i, '')
      .replace(/(\d)\s*-\s*(\d)/g, '$1 – $2')
      .trim(),
  }))
  const first = each.find((e) => !e.second && /\d/.test(e.text))
  const repeat = each.find((e) => e.second && /\d/.test(e.text))
  const used = (second === true ? repeat : null) ?? first
  if (!used) return null
  const again = 'for a second offence in 10 years'
  return {
    text: !repeat || second === false ? used.text : second ? `${repeat.text} ${again}` : `${used.text}, or ${repeat.text} ${again}`,
    period: periodIn(used.text),
    points: pointsIn(used.text),
    adds: /what is left of the existing disqualification/.test(used.text),
  }
}

// ---- Points --------------------------------------------------------------------

/** What the points for these offences come to. Those for offences committed on the same occasion count
 * once, at the highest (s.28(4)); the rest are added together. */
interface Occasions {
  total: number
  /** Each time the question is asked: the offences it is about, and the answer so far. It is asked again of those left
   * where there are at least two. */
  rounds: { left: string[]; same: string[] | null }[]
  settled: boolean
}

function occasionsOf(points: { key: string; points: number }[], answers: SameOccasion[]): Occasions {
  let left = points
  let total = 0
  const rounds: Occasions['rounds'] = []
  while (left.length > 1) {
    const keys = left.map((p) => p.key)
    const given = answers[rounds.length]
    // An answer about other offences than these is no answer.
    const same = given && given.of.join() === keys.join() ? given.same : null
    rounds.push({ left: keys, same })
    // One by itself says nothing.
    if (!same || same.length === 1) return { total: 0, rounds, settled: false }
    if (same.length === 0) break
    total += Math.max(...left.filter((p) => same.includes(p.key)).map((p) => p.points))
    left = left.filter((p) => !same.includes(p.key))
  }
  return { total: total + left.reduce((sum, p) => sum + p.points, 0), rounds, settled: true }
}

// ---- Custody and the course ----------------------------------------------------

/** What immediate custody for the same offence adds to a disqualification, in days: a third of the term, or half
 * for the offences left out of that change, rounded up to a whole day (ss.35A(4)(h) and (5)). */
export const extensionDays = (custodyDays: number, half = false): number => Math.ceil(custodyDays / (half ? 2 : 3) - 1e-9)

const extensionOf = (matter: LicenceMatter, rule: DrivingRule): number =>
  matter.custody ? extensionDays(matter.custody.days, rule.half) : 0

export const extensionFraction = (half = false): string => fractionWords(half ? 1 / 2 : 1 / 3)

export const daysSaid = (days: number): string => `${days} ${days === 1 ? 'day' : 'days'}`

/** A disqualification's length in whole months. */
const termMonths = (term: Term): number => Math.floor(termDays(term) / MONTH + 1e-9)

/** How much a disqualification of this many months is reduced on completing a drink-drive rehabilitation course,
 * worked as the Sentencing Council's drink-driving calculator works it: nothing under 12 months, 3 months for 12,
 * and otherwise a week for each month. Which keeps within s.34A(7): not less than 3 months, not more than a
 * quarter. */
export function courseReduction(months: number): { text: string; months: number; days: number } | null {
  if (months < 12) return null
  return months === 12 ? { text: '3 months', months: 3, days: 0 } : { text: `${months} weeks`, months: 0, days: months * 7 }
}

/** So many months on from a date, or back, on the same day of the month, or its last where it has no such day. */
function moved(date: Date, months: number, days = 0): Date {
  const last = new Date(date.getFullYear(), date.getMonth() + months + 1, 0).getDate()
  return new Date(date.getFullYear(), date.getMonth() + months, Math.min(date.getDate(), last) + days)
}

/** The last day of a period beginning on a day: the one before the same day of the month in which it ends. */
export function lastDay(from: Date, term: Term): Date {
  if (term.unit !== 'months') return moved(from, 0, termDays(term) - 1)
  const end = moved(from, term.value)
  return end.getDate() < from.getDate() ? end : moved(end, 0, -1)
}

/** The day by which the course has to be completed: at least two months before the disqualification, as reduced by
 * it, ends (s.34A(6)). */
export function courseBy(from: Date, ban: Ban): Date | null {
  const less = courseReduction(termMonths(ban.term))
  if (!less) return null
  const reduced = moved(moved(lastDay(from, ban.term), -less.months), 0, ban.extension - less.days)
  return moved(reduced, -2)
}

// ---- The licence as a whole ----------------------------------------------------

export interface Licence {
  results: LicenceResult[]
  /** Any of them can be endorsed, and any has to be disqualified for. */
  endorsable: boolean
  must: 'all' | 'some' | 'none'
  /** Points are given, or could have been: how many the licence already carries is asked. */
  asksExisting: boolean
  /** Asked where points were given for two or more offences. */
  occasions: Occasions['rounds']
  /** The points given today, and with those already on the licence. */
  today: number
  total: number
  /** The points come to twelve: the least there then has to be, in months, or null until that is known. */
  totting: {
    least: number | null
    asksBans: boolean
    action: DrivingAnswers['totting']
    limits: PeriodLimits | null
    ban: Ban | null
  } | null
  /** Offences disqualified for which would have brought the points to twelve, for no longer than that would have
   * required. */
  clash: { labels: string[]; total: number; atLeast: boolean; least: number | null; asksBans: boolean } | null
  /** The test there is to pass: whether it has to be, whether it is ordered, and what the order goes with. */
  test: { kind: 'extended' | 'ordinary'; must: boolean; on: boolean; keys: string[]; withTotting: boolean } | null
  /** The course that can be offered, by the offences it would shorten the disqualification for. */
  course: { on: boolean; text: string; keys: string[] } | null
  /** The longest of the disqualifications, which is what the Defendant is told: all of them begin today. */
  longest: { ban: Ban; key: string | null } | null
  /** What custody adds to a disqualification for the same offence. */
  extensions: { label: string; days: number; custody: string; half: boolean }[]
  /** Any of them ends the licence, and does not only suspend it (s.37(1A)). */
  revoked: boolean
  gaps: LicenceGap[]
}

/** A disqualification for a period, where it is one that can be passed. */
function banOf(term: Term | null | undefined, limits: PeriodLimits | null, extension: number): Ban | null {
  if (!term || !limits || !limits.units.includes(term.unit)) return null
  const days = termDays(term)
  if (days < limits.minDays - 0.01 || days > limits.maxDays + 0.01) return null
  return { term, text: formatTerm(term), days, extension }
}

const MOST_DAYS = LONGEST_MONTHS * MONTH
/** At least so long. A least that is in months is met only by a number of months: 52 weeks is not 12. */
const atLeast = (months: number): PeriodLimits => ({
  minDays: months * MONTH,
  maxDays: MOST_DAYS,
  units: ['months'],
  start: 'months',
  least: months,
})
const under = (months: number): PeriodLimits => ({
  minDays: 1,
  maxDays: months * MONTH - 1,
  units: ['days', 'weeks', 'months'],
  start: 'months',
  least: null,
})
/** Any length, opening in the unit the guideline uses. */
export const anyPeriod = (start: TermUnit = 'months'): PeriodLimits => ({
  minDays: 1,
  maxDays: MOST_DAYS,
  units: ['days', 'weeks', 'months'],
  start,
  least: null,
})

function actionsFor(rule: DrivingRule, obligatory: boolean): LicenceResult['actions'] {
  if (!rule.points)
    return [
      { value: 'disqualify', label: 'Disqualify' },
      { value: 'none', label: 'Do not disqualify' },
    ]
  const [low, high] = rule.points
  const points = low === high ? `Endorse with ${low} penalty points` : 'Endorse with penalty points'
  const unknown: LicenceResult['actions'] = rule.unknown ? [{ value: 'unknown', label: 'Neither — the Defendant did not know' }] : []
  return obligatory
    ? [
        { value: 'disqualify', label: 'Disqualify' },
        { value: 'shorter', label: 'Disqualify for a shorter period — special reasons' },
        { value: 'points', label: `${points} — special reasons` },
        { value: 'none', label: 'Neither — special reasons' },
        ...unknown,
      ]
    : [
        { value: 'points', label: points },
        { value: 'disqualify', label: 'Disqualify' },
        { value: 'none', label: 'Neither — special reasons' },
        ...unknown,
      ]
}

/** Everything that follows for the licence from what the offences are and what has been answered: one account of it,
 * which the questions, the list of what is missing, the result and the pronouncement all go by. */
export function assessLicence(answers: DrivingAnswers, matters: LicenceMatter[]): Licence {
  const gaps: LicenceGap[] = []
  const tenYears = answers.tenYears ?? null
  const bans = answers.bans ?? null
  // Each is asked once, of the first offence it bears on.
  let tenYearsAsked = false
  let bansAsked = false

  const results: LicenceResult[] = matters.flatMap((matter) => {
    const rule = drivingRule(matter.offence)
    if (!rule) return []
    const { key } = matter
    const id = `driving-${key}`
    const title = matter.offence.title
    const need = (what: string, todo: string, at = id) => gaps.push({ key: `${what}-${key}`, todo, title, at })
    const given: LicenceGiven = { ...NOT_GIVEN, ...answers.matters[key] }
    const again = rule.again ? (given.again ?? null) : false
    const obligatory = rule.disqualification === 'obligatory' || again === true
    const actions = actionsFor(rule, obligatory)
    const action = again !== null && actions.some((a) => a.value === given.action) ? given.action : null
    const banned = action === 'disqualify' || action === 'shorter'
    const guideline = guidelineSays(matter.outcome, rule.tenYears ? tenYears : null)

    // The least there has to be, one question at a time and only for as long as an answer could raise it.
    const fixed = again ? 6 : (rule.least ?? 0)
    const waitsTenYears = banned && obligatory && rule.tenYears === true && fixed < 36 && tenYears === null
    const raised = rule.tenYears && tenYears ? Math.max(36, fixed) : fixed
    const waitsBans = banned && obligatory && !waitsTenYears && raised < 24 && bans === null
    const least = !obligatory || waitsTenYears || waitsBans ? null : bans === 2 ? Math.max(24, raised) : raised
    const asksTenYears = banned && obligatory && rule.tenYears === true && fixed < 36 && !tenYearsAsked
    const asksBans = banned && obligatory && !waitsTenYears && raised < 24 && !bansAsked
    tenYearsAsked ||= asksTenYears
    bansAsked ||= asksBans

    const limits = !banned
      ? null
      : !obligatory
        ? anyPeriod(guideline?.period?.unit)
        : least === null
          ? null
          : action === 'shorter'
            ? under(least)
            : atLeast(least)
    const extension = extensionOf(matter, rule)
    const ban = banOf(given.term, limits, extension)

    const range = rule.points
    const points =
      action !== 'points' || !range
        ? null
        : range[0] === range[1]
          ? range[0]
          : given.points !== null && given.points >= range[0] && given.points <= range[1]
            ? given.points
            : null
    const reasons =
      action === 'shorter' || (action === 'points' && obligatory) || (action === 'none' && range !== null) ? specialReasons(rule, title) : null

    if (again === null) need('again', 'say whether the Defendant was convicted of using a vehicle in a dangerous condition in the 3 years before.', `${id}-again`)
    else if (action === null)
      need('drive', range ? 'say whether the licence is endorsed or the Defendant disqualified.' : 'say whether the Defendant is disqualified.')
    else if (action === 'points' && points === null) need('points', 'set the penalty points.', `${id}-points`)
    if (asksTenYears && tenYears === null) need('ten-years', 'say whether the Defendant was convicted of drink or drug driving in the 10 years before.', 'driving-ten-years')
    if (asksBans && bans === null) need('bans', 'say how many disqualifications were imposed in the 3 years before.', 'driving-bans')
    if (limits && !ban) need('disq', 'set the period of disqualification.', `${id}-term`)
    if (reasons && (!banned || limits) && !reasonsGiven(given, reasons)) need('why', 'give the special reasons.', `${id}-why`)
    return [
      { matter, rule, given, obligatory, actions, action, guideline, asksAgain: rule.again === true, asksTenYears, asksBans, least, limits, ban, points, reasons },
    ]
  })

  // What turns on all of them together is reached once each has been dealt with.
  const decided = gaps.length === 0 && results.length > 0
  const pointed = results.flatMap((r) => (r.points !== null ? [{ key: r.matter.key, points: r.points }] : []))
  const { rounds, settled, total: today } = occasionsOf(pointed, answers.occasions ?? [])
  const occasions = decided ? rounds : []
  if (decided && !settled)
    gaps.push({
      key: 'occasions',
      todo: 'say which offences were committed on the same occasion.',
      at: `driving-occasion-${rounds.length - 1}`,
    })
  const ready = decided && settled
  const discretionary = results.filter((r) => r.ban !== null && !r.obligatory && r.rule.points !== null)
  const asksExisting = ready && (pointed.length > 0 || discretionary.length > 0)
  const total = today + answers.existingPoints
  const tottingLeast = bans === null ? null : bans === 0 ? 6 : bans === 1 ? 12 : 24

  // Twelve points, some of them given today.
  let totting: Licence['totting'] = null
  if (asksExisting && today > 0 && total >= TOTTING) {
    const asksBans = !bansAsked
    if (bans === null) gaps.push({ key: 'bans', todo: 'say how many disqualifications were imposed in the 3 years before.', at: 'driving-bans' })
    const action = tottingLeast === null ? null : answers.totting
    const limits = tottingLeast === null || action === null || action === 'mitigated' ? null : action === 'shorter' ? under(tottingLeast) : atLeast(tottingLeast)
    const extension = Math.max(0, ...results.filter((r) => r.points !== null).map((r) => extensionOf(r.matter, r.rule)))
    const term = answers.tottingTerm ?? (answers.tottingMonths ? { value: answers.tottingMonths, unit: 'months' as const } : null)
    const ban = banOf(term, limits, extension)
    totting = { least: tottingLeast, asksBans, action, limits, ban }
    if (tottingLeast !== null) {
      if (action === null) gaps.push({ key: 'totting', todo: 'say whether the Defendant is disqualified for the points.', at: 'driving-totting' })
      if (limits && !ban) gaps.push({ key: 'totting-term', todo: 'set the period of disqualification.', at: 'driving-totting-term' })
      if (action && action !== 'disqualify' && !reasonsGiven(answers.tottingBecause ?? {}, GROUNDS))
        gaps.push({ key: 'totting-why', todo: 'give the grounds for mitigating.', at: 'driving-totting-why' })
    }
  }

  // Disqualified at the court's discretion where points would have come to twelve, when the Council's guideline has
  // points given instead unless the disqualification is to be longer than those would require.
  let clash: Licence['clash'] = null
  if (asksExisting && !totting) {
    const would = (r: LicenceResult) => answers.existingPoints + Math.max(today, r.rule.points![0])
    const reach = discretionary.filter((r) => would(r) >= TOTTING)
    const short = reach.filter((r) => tottingLeast === null || r.ban!.days <= tottingLeast * MONTH + 0.5)
    if (short.length > 0) {
      const asksBans = !bansAsked && tottingLeast === null
      clash = {
        labels: short.map((r) => r.matter.label),
        total: Math.max(...short.map(would)),
        atLeast: short.length > 1 || short.some((r) => r.rule.points![0] !== r.rule.points![1]),
        least: tottingLeast,
        asksBans,
      }
      if (asksBans) gaps.push({ key: 'bans', todo: 'say how many disqualifications were imposed in the 3 years before.', at: 'driving-bans' })
    }
  }

  // ---- What goes with a disqualification ----
  const banned = results.filter((r) => r.ban !== null)
  const tested = banned.filter((r) => r.rule.test)
  const compelled = tested.filter((r) => r.rule.mustTest)
  const strict = tested.filter((r) => r.obligatory || r.rule.test === 'extended')
  const bannedForPoints = totting?.ban ?? null
  let test: Licence['test'] = null
  if (tested.length > 0 || bannedForPoints) {
    const carrying = compelled.length > 0 ? compelled : strict.length > 0 ? strict.slice(0, 1) : bannedForPoints ? [] : tested.slice(0, 1)
    test = {
      kind: strict.length > 0 || bannedForPoints ? 'extended' : 'ordinary',
      must: compelled.length > 0,
      on: compelled.length > 0 || answers.untilTest,
      keys: carrying.map((r) => r.matter.key),
      withTotting: carrying.length === 0,
    }
  }
  const eligible = banned.filter((r) => r.rule.course && courseReduction(termMonths(r.ban!.term)))
  const course =
    eligible.length > 0
      ? {
          on: answers.course,
          text: courseReduction(Math.max(...eligible.map((r) => termMonths(r.ban!.term))))!.text,
          keys: eligible.map((r) => r.matter.key),
        }
      : null

  const all = [
    ...banned.map((r) => ({ ban: r.ban!, key: r.matter.key as string | null })),
    ...(bannedForPoints ? [{ ban: bannedForPoints, key: null }] : []),
  ]
  const lasts = (b: Ban) => b.days + b.extension
  return {
    results,
    endorsable: results.some((r) => r.rule.points !== null),
    must: results.every((r) => r.obligatory) ? 'all' : results.some((r) => r.obligatory) ? 'some' : 'none',
    asksExisting,
    occasions,
    today,
    total,
    totting,
    clash,
    test,
    course,
    longest: all.reduce<(typeof all)[number] | null>((best, b) => (best && lasts(best.ban) >= lasts(b.ban) ? best : b), null),
    extensions: results
      .filter((r) => r.matter.custody && (r.ban || (bannedForPoints && r.points !== null)))
      .map((r) => ({
        label: r.matter.label,
        days: extensionOf(r.matter, r.rule),
        custody: r.matter.custody!.text,
        half: r.rule.half === true,
      })),
    revoked: all.some((b) => b.ban.days >= 56) || banned.some((r) => r.rule.points === null),
    gaps,
  }
}

/** A disqualification with everything ordered with it, as the result states it after "for". */
export function banWords(licence: Licence, ban: Ban, key: string | null): string {
  const less = key !== null && licence.course?.on && licence.course.keys.includes(key) ? courseReduction(termMonths(ban.term)) : null
  const tested = licence.test?.on && (key === null ? licence.test.withTotting : licence.test.keys.includes(key))
  return [
    ban.text,
    less && `reduced by ${less.text} on completing a drink-drive rehabilitation course`,
    ban.extension > 0 && `extended by ${daysSaid(ban.extension)}`,
    tested && `and until ${testName(licence.test!.kind)} is passed`,
  ]
    .filter(Boolean)
    .join(', ')
}

export const testName = (kind: 'extended' | 'ordinary'): string => (kind === 'extended' ? 'an extended driving test' : 'a driving test')

/** Whether the Defendant is a high risk offender: settled by what the offence is and how it was categorised, or left to be
 * asked. Only of an offence disqualified for. */
export function highRisk(licence: Licence, answers: DrivingAnswers): 'yes' | 'no' | 'ask' {
  const each = licence.results
    .filter((r) => r.ban !== null && r.rule.highRisk)
    .map(({ rule, matter }) => {
      if (rule.highRisk === 'always') return 'yes'
      // An earlier disqualification for the same follows an earlier conviction, which has been asked about.
      const second = rule.tenYears && answers.tenYears === false ? 'no' : 'ask'
      if (rule.highRisk === 'second') return second
      const level = (matter.categories ?? []).map((c) => /breath[^\d]*(\d+)(?:\s*[–-]\s*(\d+))?/i.exec(c.label)).find(Boolean)
      if (!level) return 'ask'
      return Number(level[1]) >= 87.5 ? 'yes' : Number(level[2] ?? Infinity) < 87.5 ? second : 'ask'
    })
  return each.includes('yes') ? 'yes' : each.includes('ask') ? 'ask' : 'no'
}
