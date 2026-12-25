import type { WithoutCompensation } from './compensation'
import { type Payable, reducible, sumOf, withinMeans } from './means'
import { borrowed } from './analogous'
import type { Category } from './category'
import { creditOver, isShort, type Minimum } from './minimum'
import { isExcisePenalty } from './excise'
import { asLongAs, termDays, type Length } from './sso'
import { turnsOnCompliance, type SsoBreach, type SsoCompliance, type SsoPenalty, type SsoUnjust } from './ssoBreach'
import type { GuardianFrom } from './guardian'
import type { InformationFrom } from './healthBody'
import {
  asksBenefit,
  fineCap,
  type SaidFine,
  mostAsked,
  fineFor,
  vehicleAsked,
  surchargeFor,
  weeklyIncome,
  type IncomePeriod,
  type SurchargeBasis,
} from './fines'
import { outsideRange } from './offenceRange'
import { imposed, requirementGaps, type OrderGap, type Requirements, type Span } from './requirements'
import { onerous, onerousGaps } from './ssoRequirements'
import {
  type Band,
  beforePlea,
  CO_LEVELS,
  type CustodyScale,
  daysBefore,
  finalCustody,
  FULL_CREDIT,
  formatMonths,
  formatReduced,
  isPastLine,
  LINE_MONTHS,
  type MatterSentence,
  PAST_LINE,
  type Pick,
  reducedDays,
  reduceTerm,
  reductionOf,
  type Scale,
  scaleOf,
  type Term,
  termFromDays,
} from './sentence'
import {
  AGGREGATE_MONTHS,
  LIMIT_MONTHS,
  MIN_CUSTODY_DAYS,
  MIN_SUSPENDED_DAYS,
  monthsToDays,
  PRESUMPTION,
} from './sentencingLaw'
import type { OutcomeFields } from './seriousness'
import type { GuidelineFactors, Limits, Offence, Uplift } from './types'

/** One thing this court is passing sentence for: a charge, or the offence an
 * earlier order was made for where that order is being re-sentenced. */
export interface SentenceMatter {
  /** Unique across kinds, and the key its answers are saved under: "charge-3". */
  key: string
  kind: 'charge' | 'cd' | 'co'
  /** How it is named everywhere else: "Charge 2", "Conviction during CD". */
  label: string
  offence: Offence
  /** The starting point and range its categorisation resolved to. */
  outcome: OutcomeFields
  /** What was picked in categorising it. */
  categories?: Category[]
  /** The minimum sentence there is for it, where it is to be sentenced here. */
  minimum?: Minimum
}

/** A scheduled offence of small value: criminal damage, or aggravated vehicle-taking where only
 * damage is alleged, of not more than £5,000. The CJS data classes it as either-way, but it cannot be
 * committed for sentence under section 14 or 18 (Magistrates' Courts Act 1980, ss.17D and 22). The
 * charge's own title says which side of the line it is on. */
export function isSmallValue(offence: Offence): boolean {
  return (
    /damage/i.test(offence.title) && /under £\s*5,?000|not exceeding £\s*5,?000/i.test(offence.title)
  )
}

/** Triable either way for the purposes of this court's powers on sentence — which a
 * small-value scheduled offence is not. */
export function isEitherWay(offence: Offence): boolean {
  return offence.classification?.kind === 'either_way' && !isSmallValue(offence)
}

/** Whether the offence can be punished with imprisonment by this court — the
 * condition for both custody (s.230) and a community order (s.202(1)(b)). Some triable
 * either way can be only in the Crown Court, and some in neither. */
export function isImprisonable(offence: Offence): boolean {
  if (offence.limits?.months === 0) return false
  const kind = offence.classification?.kind
  return kind === 'summary_imprisonable' || kind === 'either_way' || kind === 'indictable'
}

/** Whether an offence triable either way is one for which a Magistrates' Court can only fine and the Crown Court can
 * imprison. A community order or custody is then for the Crown Court alone, and one so serious that it calls for either
 * is committed there. */
export const finedOnlyHere = ({ limits, ...offence }: Offence): boolean =>
  isEitherWay(offence) &&
  limits?.months === 0 &&
  (limits.indictment === undefined ? !limits.unknown?.includes('indictment') : limits.indictment !== 0)

/** The offence as it stands once it is said that the Defendant has not been convicted of it before, where that is what
 * would make it imprisonable. */
export const firstTime = (offence: Offence, s: MatterSentence | undefined): Offence =>
  offence.limits?.again && s?.again === false ? { ...offence, limits: { ...offence.limits, months: 0 } } : offence

/** Whether the charge is of a form sentenced by uplift, on top of the range for the basic
 * offence. */
export function isUplifted(offence: Offence): boolean {
  return /emergency worker|racial|religious/i.test(offence.title)
}

/** The aggravated form of the offence that was charged, where the guideline
 * sentences one by uplift. The aggravated offences are offences of their own with
 * their own codes, so the charge's title says which it is and the bench is not asked. */
export function chargedUplift(offence: Offence, uplifts: Uplift[]): Uplift | null {
  const title = offence.title.toLowerCase()
  const kind = /emergency worker/.test(title)
    ? 'emergency'
    : /racial|religious/.test(title)
      ? 'hostility'
      : null
  return kind ? (uplifts.find((u) => u.kind === kind) ?? null) : null
}

/** The level of an uplift which goes by the category of the basic offence ("Category A2 or B1"), as the
 * categorisation has settled it. Null where it goes by anything else, and so has to be asked. */
export function upliftSettled(uplift: Uplift, categories: Category[]): number | null {
  const labelled = (title: RegExp) => categories.find((c) => title.test(c.title))?.label ?? ''
  const letter = /^([A-D])\b/.exec(labelled(/culpab/i))?.[1]
  const harm = /(\d)$/.exec(labelled(/^harm/i))?.[1]
  if (!letter || !harm) return null
  const fits = uplift.levels.flatMap((l, i) =>
    /^category/i.test(l.label) && [...l.label.matchAll(/\b[A-D]\d\b/g)].some(([c]) => c === letter + harm) ? [i] : [],
  )
  return fits.length === 1 ? fits[0] : null
}

// ---- What this court can pass -------------------------------------------------

export interface CustodyLimits {
  /** The shortest term. */
  minDays: number
  /** The most this court can pass for the offence: the statutory maximum where it
   * is less than the court's general limit. */
  limitDays: number
  /** What custody's line on the ladder runs to, which is as much as can be typed, and whether
   * the offence can carry more. */
  scale: CustodyScale
}

/** The general limit for an offence tried as this one is, or its own maximum where that is less. For one triable
 * either way the line goes on past it, since a sentence is set there before any reduction for a guilty plea, and the
 * Crown Court could pass more. */
export function custodyLimits(offence: Offence, under21: boolean): CustodyLimits {
  const eitherWay = isEitherWay(offence)
  const { months = eitherWay ? LIMIT_MONTHS.eitherWay : LIMIT_MONTHS.summary, line } = offence.limits ?? {}
  return {
    minDays: under21 ? MIN_CUSTODY_DAYS.youngAdult : MIN_CUSTODY_DAYS.adult,
    limitDays: monthsToDays(months),
    scale: {
      days: monthsToDays(line ?? (eitherWay ? LINE_MONTHS : months)),
      capped: eitherWay && line === undefined,
    },
  }
}

/** A sentence for the offence with nothing in it that cannot be passed for it, which there can be where the offence
 * is not what it was when the sentence was set: goods found to be worth £200 or less, or a case saved before its
 * maximum was known. `further` is that what cannot be passed here can still be set, for the Crown Court. */
export function lawful(offence: Offence, s: MatterSentence, further = false): MatterSentence {
  const { scale } = custodyLimits(offence, false)
  const imprisonable = further || isImprisonable(offence)
  const can = (pick: Pick | null): boolean => {
    if (pick?.disposal === 'community') return imprisonable
    if (pick?.disposal === 'custody')
      return imprisonable && (scale.capped || (!pick.over && termDays(pick.term) <= scale.days + 0.5))
    if (pick?.disposal === 'discharge') return pick.kind === 'absolute' || !offence.limits?.notConditional
    return true
  }
  return can(s.basic) && can(s.uplifted)
    ? s
    : { ...s, basic: can(s.basic) ? s.basic : null, uplifted: can(s.uplifted) ? s.uplifted : null }
}

// ---- Terms run together -------------------------------------------------------

/** A custodial term to be placed against the others: one offence's, or the
 * suspended sentence being activated. */
export interface TermItem {
  key: string
  label: string
  /** The offence, or what the term is. */
  title: string
  days: number
  /** The term as it is said. */
  text: string
}

/** The terms as they are served: each inner list a run of concurrent terms, the
 * runs following one another. A term with no place yet is concurrent with the
 * first. */
export function runsOf(items: TermItem[], placed: Record<string, number>): TermItem[][] {
  const at = (item: TermItem) => placed[item.key] ?? 0
  const runs = [...new Set(items.map(at))].sort((a, b) => a - b)
  return runs.map((run) => items.filter((item) => at(item) === run))
}

/** Move one term into a run that is there, or into one of its own after the rest,
 * renumbering the runs as they then stand. */
export function moveTerm(
  items: TermItem[],
  placed: Record<string, number>,
  key: string,
  to: number | 'own',
): Record<string, number> {
  const runs = runsOf(items, placed).map((run) => run.map((item) => item.key))
  const from = runs.findIndex((run) => run.includes(key))
  if (from === -1 || to === from) return placed
  if (to === 'own' && from === runs.length - 1 && runs[from].length === 1) return placed
  runs[from] = runs[from].filter((other) => other !== key)
  if (to === 'own') runs.push([key])
  else runs[to]?.push(key)
  const kept = runs.filter((run) => run.length > 0)
  return Object.fromEntries(
    items.map((item) => [item.key, kept.findIndex((run) => run.includes(item.key))]),
  )
}

/** How several terms are served: all at once, each after the last, or some of each. */
export type Served = 'concurrent' | 'consecutive' | 'mixed'

/** Those terms all placed one way. */
export function placeAll(items: TermItem[], served: 'concurrent' | 'consecutive'): Record<string, number> {
  return Object.fromEntries(items.map((item, i) => [item.key, served === 'consecutive' ? i : 0]))
}

/** The new terms all served at the same time. An activated suspended sentence stays before or after them, as it
 * was, unless it was already being served with one. */
export function newAtOnce(items: TermItem[], placed: Record<string, number>): Record<string, number> {
  const runs = runsOf(items, placed)
  const old = runs.findIndex((run) => run.length === 1 && run[0].key === 'sso')
  const first = runs.findIndex((_, i) => i !== old)
  const before = old !== -1 && old < first
  return Object.fromEntries(
    items.map((t) => [t.key, t.key !== 'sso' ? (before ? 1 : 0) : old === -1 || before ? 0 : 1]),
  )
}

/** Sentences for several offences, some of them too short to be passed or to be suspended, made long enough. */
export interface Evened {
  /** What they come to together, and so what the longest of them is made. */
  days: number
  /** Each is this before its own reduction for a guilty plea, or what leaves it the least it can be. */
  before: number[]
  /** The reductions leave them all the one length. */
  alike: boolean
}

/** The same sentence for each before any reduction for a guilty plea, so that the credit given on each still
 * tells, and the longest of them is what they came to one after another. Those it would leave under the least
 * that would do are made that. Null where the total is under it too, or is more than one of the offences
 * can carry. */
function evened(days: number, results: MatterResult[], limit: number, least: number): Evened | null {
  if (days < least) return null
  const given = results.filter((r) => r.custody).map((r) => r.reduction)
  const same = daysBefore(days, Math.min(...given))
  const left = (before: number, reduction: number) =>
    reducedDays(reduceTerm({ value: before, unit: 'days' }, reduction))
  const before = given.map((reduction) => (left(same, reduction) < least ? daysBefore(least, reduction) : same))
  if (Math.max(...before) > limit + 0.5) return null
  return { days, before, alike: given.every((reduction, i) => left(before[i], reduction) === days) }
}

/** The term a run of concurrent terms comes to, which is its longest. */
export const longestOf = (run: TermItem[]): TermItem => run.reduce((most, t) => (t.days > most.days ? t : most))

/** What the runs come to, in the words the terms were passed in. One run is its longest term. Several add up,
 * weeks with days and months apart from both, since a month is no fixed number of either: "31 weeks and 1 day",
 * "6 months and 12 weeks". */
export function totalOf(runs: TermItem[][]): string {
  if (runs.length === 1) return longestOf(runs[0]).text
  const text = runs.map((run) => longestOf(run).text).join(' ')
  const of = (unit: string) => [...text.matchAll(new RegExp(`(\\d+) ${unit}`, 'g'))].reduce((sum, m) => sum + Number(m[1]), 0)
  const days = of('week') * 7 + of('day')
  const weeks = /week/.test(text) ? Math.floor(days / 7) : 0
  const parts = [[of('year') * 12 + of('month'), 'month'], [weeks, 'week'], [days - weeks * 7, 'day']] as const
  const said = parts.filter(([n]) => n > 0).map(([n, unit]) => `${n} ${unit}${n === 1 ? '' : 's'}`)
  return said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said[said.length - 1]}` : (said[0] ?? '')
}

/** What the runs come to: each counts for its longest term, and they add up. */
export function totalDays(runs: TermItem[][]): number {
  return runs.reduce((sum, run) => sum + Math.max(...run.map((item) => item.days)), 0)
}

/** A length in days as it would be said, in the largest unit that states it
 * whole: 182 days is "26 weeks", 190 is "27 weeks and 1 day". What terms come to is said as
 * they are, so where those are in months it is in months and days. */
export function formatDays(days: number, terms: TermItem[] = []): string {
  const whole = Math.round(days)
  if (terms.length > 0 && terms.every((t) => /^\d+ days?$/.test(t.text))) return `${whole} ${whole === 1 ? 'day' : 'days'}`
  if (terms.some((t) => /month/.test(t.text)) && !terms.some((t) => /week/.test(t.text))) {
    const full = Math.floor(days / 30.4375 + 1e-6)
    const over = Math.round(days - full * 30.4375)
    if (full >= 1) {
      const m = `${full} ${full === 1 ? 'month' : 'months'}`
      return over === 0 ? m : `${m} and ${over} ${over === 1 ? 'day' : 'days'}`
    }
  }
  const months = whole / 30.4375
  // A length passed in weeks is never said in months, near as it may come to some.
  if (terms.some((t) => /month/.test(t.text)) && Math.abs(months - Math.round(months)) < 0.02 && months >= 1) {
    const m = Math.round(months)
    return `${m} ${m === 1 ? 'month' : 'months'}`
  }
  const weeks = Math.floor(whole / 7)
  const rest = whole - weeks * 7
  if (weeks === 0) return `${whole} ${whole === 1 ? 'day' : 'days'}`
  const w = `${weeks} ${weeks === 1 ? 'week' : 'weeks'}`
  return rest === 0 ? w : `${w} and ${rest} ${rest === 1 ? 'day' : 'days'}`
}

// ---- The answers given for the case as a whole --------------------------------

/** What is done about the suspended sentence order — Sch 16 para 13(1). Without community requirements, all
 * that can be amended is the operational period. */
export type SsoAction = SsoPenalty | 'full' | 'extend'

/** What is done about the suspended sentence order. The offences a community order or a conditional discharge
 * was imposed for are sentenced as the charges are. */
export interface PriorAnswers {
  /** How serious the new offence is, and how far the order was complied with, which between them settle
   * the penalty; or which penalty, where they leave a choice. */
  ssoBreach: SsoBreach | null
  /** By key, the charges committed during the order, where it matters which. */
  ssoDuring: string[]
  /** Whether it would be unjust to activate the sentence though the new offence requires custody, and what
   * makes it so. */
  ssoUnjust: boolean | null
  ssoUnjustWhy: SsoUnjust[]
  ssoCompliance: SsoCompliance | null
  ssoPenalty: SsoPenalty | null
  /** Whether the order imposes community requirements, which decides how it can be amended, and whether there
   * is anything to have complied with. */
  ssoRequirements: boolean | null
  /** The lesser term substituted, where the sentence takes effect reduced. */
  ssoReducedTerm: Term | null
  ssoFine: number | null
  /** How far each period is extended, in months; 0 leaves it as it is. */
  ssoExtendOperational: number
  ssoExtendSupervision: number
  /** The more onerous requirements imposed. */
  ssoMore: Requirements
}

export const NO_PRIOR: PriorAnswers = {
  ssoBreach: null,
  ssoDuring: [],
  ssoUnjust: null,
  ssoUnjustWhy: [],
  ssoCompliance: null,
  ssoPenalty: null,
  ssoRequirements: null,
  ssoReducedTerm: null,
  ssoFine: null,
  ssoExtendOperational: 0,
  ssoExtendSupervision: 0,
  ssoMore: {},
}

/** The penalty the answers come to. Where the sentence would be unjust to activate, a lesser term is no more open
 * than the whole of it. An order without requirements leaves nothing to reduce it for. */
function penaltyOf(p: PriorAnswers): SsoPenalty | 'full' | null {
  if (p.ssoBreach === null) return null
  if (p.ssoBreach === 'noCustody') return p.ssoPenalty ?? null
  if (p.ssoUnjust === null) return null
  if (p.ssoUnjust) return p.ssoUnjustWhy.length === 0 || p.ssoPenalty === 'reduced' ? null : (p.ssoPenalty ?? null)
  if (!turnsOnCompliance(p.ssoBreach) || p.ssoRequirements === false) return 'full'
  return p.ssoCompliance ? ({ low: 'full', high: 'reduced' } as const)[p.ssoCompliance] : null
}

/** What is done about the order, null until that is settled. Given its whole term, a sentence activated with
 * nothing taken off it is activated in full. */
export function ssoAction(p: PriorAnswers, whole?: Length): SsoAction | null {
  const penalty = penaltyOf(p)
  if (penalty === 'amend' && p.ssoRequirements === false) return 'extend'
  if (penalty === 'reduced' && whole && p.ssoReducedTerm && asLongAs(p.ssoReducedTerm, whole)) return 'full'
  return penalty
}

/** The suspended sentence takes effect, in full or with a lesser term. */
export const activates = (p: PriorAnswers): boolean => ['full', 'reduced'].includes(ssoAction(p) ?? '')

/** The more onerous requirements imposed, where the order is amended by any. */
export const ssoImposed = (p: PriorAnswers) => (ssoAction(p) === 'amend' ? onerous(p.ssoMore) : [])

/** How long its periods are extended where the sentence is not activated, each as an instruction. */
export function ssoExtensions(p: PriorAnswers): string[] {
  const action = ssoAction(p)
  const amend = action === 'amend'
  return [
    ...(amend && p.ssoExtendSupervision > 0
      ? [`extend the supervision period by ${formatMonths(p.ssoExtendSupervision)}`]
      : []),
    ...((amend || action === 'extend') && p.ssoExtendOperational > 0
      ? [`extend the operational period by ${formatMonths(p.ssoExtendOperational)}`]
      : []),
  ]
}

/** What the suspended sentence is waiting on, by where it is asked. */
export interface SsoGap {
  at: string
  todo: string
}

/** The question about the suspended sentence which is waiting to be answered, with several new offences or
 * one. They are asked in turn, so there is only ever one; null once it is settled. */
export function ssoGap(p: PriorAnswers, several: boolean): SsoGap | null {
  switch (ssoAction(p)) {
    case null:
      if (p.ssoBreach === null)
        return { at: 'sent-sso-breach', todo: `say how serious the new ${several ? 'offences are' : 'offence is'}.` }
      if (p.ssoBreach !== 'noCustody') {
        if (p.ssoUnjust === null)
          return { at: 'sent-sso-unjust', todo: 'say whether it would be unjust to activate the suspended sentence.' }
        if (p.ssoUnjust && p.ssoUnjustWhy.length === 0)
          return { at: 'sent-sso-unjust-why', todo: 'say what the new and exceptional circumstances are.' }
        if (!p.ssoUnjust) return { at: 'sent-sso-compliance', todo: 'say what the level of compliance with the order was.' }
      }
      return { at: 'sent-sso-action', todo: 'say how the suspended sentence is dealt with.' }
    case 'full':
      return null
    case 'reduced':
      return p.ssoReducedTerm ? null : { at: 'sent-sso-term', todo: 'set the lesser term.' }
    case 'fine':
      return !p.ssoFine ? { at: 'sent-sso-fine', todo: 'set the fine.' } : null
    default:
      if (p.ssoRequirements === null)
        return { at: 'sent-sso-requirements', todo: 'say whether the order imposes community requirements.' }
      if (p.ssoRequirements) {
        const [gap] = onerousGaps(p.ssoMore)
        if (gap) return gap
      }
      if (ssoExtensions(p).length + ssoImposed(p).length > 0) return null
      return p.ssoRequirements
        ? { at: 'sent-sso-onerous', todo: 'impose a more onerous requirement, or extend a period.' }
        : { at: 'sent-sso-operational', todo: 'say by how long the operational period is extended.' }
  }
}

/** What takes a sentence out of the presumption to suspend, each by its limb of s.277A(3) and s.264A(3). Service
 * custody, limb (b), and detention in hospital, limb (c), are asked about with the rest of custody. Sentences which come to more than 12 months, limb
 * (d), are worked out, and so is being re-sentenced for what a community order was made for, limb (e). */
export type Exemption = 'a' | 'd' | 'e' | 'f' | 'g' | 'h'

/** Those there is a question for. */
export type AskedExemption = Exclude<Exemption, 'd' | 'e'>

/** What the case already says of the exemptions. */
export interface KnownExemptions {
  /** A suspended sentence order was in force when an offence was committed. */
  duringSso: boolean
  /** An offence a community order was made for is being re-sentenced. */
  resentencingCo: boolean
  /** An offence being dealt with is itself the breach of a court order. */
  breach: boolean
}

export const NOTHING_KNOWN: KnownExemptions = { duringSso: false, resentencingCo: false, breach: false }

/** Whether the presumption to suspend applies. What the case already says is not asked; the rest is asked in
 * turn, and no further than the first answer which takes the sentence out of it. */
export function presumptionOf(
  known: KnownExemptions,
  answers: Partial<Record<AskedExemption, boolean>>,
  /** The sentences come to no more than the presumption reaches. */
  within: boolean,
): { presumption: 'applies' | 'exempt' | 'open'; exemption: Exemption | null; asked: AskedExemption[] } {
  const found: Exemption | null = known.duringSso
    ? 'f'
    : known.resentencingCo
      ? 'e'
      : !within
        ? 'd'
        : known.breach
          ? 'g'
          : null
  if (found) return { presumption: 'exempt', exemption: found, asked: [] }
  const asked: AskedExemption[] = []
  for (const key of ['a', 'f', 'g', 'h'] as const) {
    asked.push(key)
    if (answers[key] === undefined) return { presumption: 'open', exemption: null, asked }
    if (answers[key]) return { presumption: 'exempt', exemption: key, asked }
  }
  return { presumption: 'applies', exemption: null, asked }
}

export interface CustodyAnswers {
  /** How the terms run: which run each is in, by its key. */
  placed: Record<string, number>
  suspend: 'suspended' | 'immediate' | null
  /** Whether each exemption from the presumption to suspend was found, as far as they were asked about. */
  exempt?: Partial<Record<AskedExemption, boolean>>
  /** How the presumption to suspend stood when immediate custody was chosen, which is not a choice of
   * exceptional circumstances where there was none to displace. */
  chosenUnder?: 'applies' | 'exempt' | null
  /** Exceptional circumstances justify not suspending — s.277A(2). */
  exceptional: boolean
  operationalMonths: number | null
  supervisionMonths: number | null
  /** Days spent on bail under a qualifying curfew — s.325 — and those of them on which it was broken. */
  taggedDays: number | null
  brokenDays?: number | null
  /** The same for the offence a suspended sentence was imposed for, where that is all there is to serve. */
  ssoTaggedDays?: number | null
  ssoBrokenDays?: number | null
  /** Whether the Defendant is serving a custodial sentence they have not been released from, and how this one is to be
   * served with it: section 133(1) of the Magistrates' Courts Act 1980 and section 225 of the Sentencing Act 2020. */
  serving?: boolean | null
  withServing?: 'concurrent' | 'consecutive' | null
}

/** What a qualifying curfew counts for (s.325(3)): half the days on which it was kept, rounded up. */
export function curfewCredit(days: number, broken: number): { days: number; broken: number; credit: number } {
  const lost = Math.min(broken, days)
  return { days, broken: lost, credit: Math.ceil((days - lost) / 2) }
}

export const NO_CUSTODY: CustodyAnswers = {
  placed: {},
  suspend: null,
  exceptional: false,
  operationalMonths: null,
  supervisionMonths: null,
  taggedDays: null,
}

export interface OrderAnswers {
  /** The community order's length in months. */
  months: number | null
  requirements: Requirements
  /** Exceptional circumstances make it unjust to impose either a requirement for
   * punishment or a fine — s.208(11)(b). */
  noPunishment: boolean
  /** The band of the fine imposed with an order which has no requirement for punishment. */
  fine?: Band | null
  /** Where in the band, where it has been moved from the starting point. */
  finePercent?: number | null
}

export const NO_ORDER: OrderAnswers = { months: null, requirements: {}, noPunishment: false }

/** Payment taken from the Defendant's benefits or earnings (Courts Act 2003, Sch 5, Part 3). */
export type PaymentOrder = 'benefits' | 'earnings'

export interface MoneyAnswers {
  income: number | null
  period: IncomePeriod
  /** Prosecution costs; null until the bench says, 0 for none. */
  costs: number | null
  /** Compensation for each matter, by its key. */
  compensation: Record<string, number>
  /** Who each is paid to, and for what. */
  compensationFor: Record<string, string>
  /** What is said of each for which there is none, by its key. */
  withoutCompensation?: Record<string, WithoutCompensation>
  /** For an offence whose maximum fine is higher for a larger vehicle, or after an earlier conviction for it: whether
   * that is so, by the matter's key, or for a conviction by `largerKey`. */
  vehicle?: Record<string, boolean>
  /** For one whose maximum fine is not known: what the bench said it is, by the code of the offence. */
  most?: Record<string, SaidFine>
  /** Whether the total is reduced for the Defendant's limited means, and to what they can pay. */
  limited?: boolean | null
  able?: number | null
  /** The economic benefit added to the fine for an offence, by the matter's key, where its guideline asks for that. */
  benefit?: Record<string, number>
  /** The order by which it is collected, or that there is none. */
  payment?: PaymentOrder | 'none' | null
  /** The vehicle excise duty left unpaid; null until the bench says, 0 for none. */
  duty?: number | null
}

/** Whether it has been said if the total is reduced, and to what where any of it can be. */
export const meansSettled = ({ limited, able }: MoneyAnswers, full: Payable<SurchargeBasis>): boolean =>
  limited === false || (limited === true && (!reducible(full) || (able != null && able < full.total)))

export const NO_MONEY: MoneyAnswers = {
  income: null,
  period: 'weekly',
  costs: null,
  compensation: {},
  compensationFor: {},
}

/** The Defendant, so far as the sentence turns on them. */
export interface DefendantAnswers {
  /** Aged 21 or over when convicted — prison, rather than a young offender
   * institution (s.227). */
  adult21: boolean | null
    /** There is reason to think the Defendant has a mental disorder. */
  mental: boolean | null
    /** Whether it is a "mental disorder" within the meaning of the Mental Health Act
   * 1983, which is the term the statutory powers turn on. Asked only where the
   * answer above is yes; absent from a case saved before this was asked. */
    mentalAct?: boolean | null
  /** Whether a hospital order under section 37 is the most suitable method of
   * disposing of the case. Asked only where the answer above is yes and an offence
   * punishable with imprisonment is before the court, without which there is no power
   * to make one; absent from a case saved before this was asked. */
      hospitalSuitable?: boolean | null
  /** Whether a guardianship order under section 37 is instead. Asked beside the question
   * above, and never yes with it: only one method can be the most suitable. */
  guardianshipSuitable?: boolean | null
  /** Whether an authority or a person is willing to be guardian, without which section
   * 37(6) forbids the order. */
  guardianWilling?: boolean | null
  /** Which of the two it is. */
  guardianKind?: 'authority' | 'person' | null
  /** The authority, by the area it is for, or the person's name. */
  guardianName?: string | null
  /** Where none is, sentencing is adjourned; and whether the court asks the local social
   * services authority about it under section 39A. */
  requestGuardian?: boolean | null
  guardianFrom?: GuardianFrom | null
  /** Whether the court has evidence from two doctors about the Defendant. Asked only
   * where the answer above is yes; absent from a case saved before this was asked. */
  hospitalDoctors?: boolean | null
  /** Whether the court is satisfied, on that evidence, of what section 37(2)(a)
   * requires. Asked only where the answer above is yes; absent from a case
   * saved before this was asked. */
    hospitalEvidence?: boolean | null
  /** What is done where it is not: sentencing adjourned for further medical evidence, or
   * carried on without a hospital order. */
  withoutEvidence?: 'adjourn' | 'continue' | null
  /** Whether a restriction order should be made with the hospital order. Asked only
   * where the answer above is yes; absent from a case saved before this was asked. */
    restriction?: boolean | null
  /** Whether a hospital has arranged to take the Defendant until the Crown Court
   * disposes of the case, on the evidence section 44(2) requires. Asked only where the
   * answer above is yes; absent from a case saved before this was asked. */
  hospitalUntil?: boolean | null
  /** What is done where no hospital has: sentencing adjourned for the evidence, or the
   * Defendant committed in custody. Asked only where the answer above is no. */
  withoutHospital?: 'adjourn' | 'custody' | null
  /** Whether a hospital has arranged to admit the Defendant within 28 days, without
   * which section 37(4) forbids a hospital order. Asked only where this court would
   * make the order, no restriction order being called for. */
  hospitalWithin?: boolean | null
  /** Where neither order is the most suitable, whether sentencing is adjourned for a medical report.
   * Asked only once custody is in view. */
  medicalReport?: boolean | null
  /** Where none has, sentencing is adjourned for the evidence; and whether the court asks
   * the health bodies in section 39 which hospitals could. Asked too where sentencing is
   * adjourned for a hospital to take the Defendant until the Crown Court sentences. */
  requestInformation?: boolean | null
  /** Where that request goes: worked out from where the Defendant lives. */
  informationFrom?: InformationFrom | null
  /** What section 35 of the Mental Health Act 1983 requires for a remand to hospital for a
   * report, asked wherever sentencing is adjourned for medical evidence: that a report
   * would be impracticable on bail (s.35(3)(b)), */
  reportImpracticable?: boolean | null
  /** a doctor's evidence of reason to suspect mental disorder (s.35(3)(a)), */
  reportSuspicion?: boolean | null
  /** and a hospital that will admit the Defendant within seven days (s.35(4)). */
  reportWithin?: boolean | null
  /** The hospital the Defendant is to go to, under section 35, section 37 or section 44. */
  hospitalName?: string | null
  /** Whether the hospital can admit the Defendant today. Asked wherever the Defendant
   * is to go to one, under section 35, section 37 or section 44. */
  admitToday?: boolean | null
  /** Where it cannot, the place of safety the court directs until it can. */
  safety?: SafePlace | null
  /** The name of that police station, prison, remand centre or hospital. */
  safetyName?: string | null
}

/** What section 55(1) of the Mental Health Act 1983 counts as a place of safety for an
 * adult, but for the remand centre it also names, there being none now. */
export type SafePlace = 'police' | 'prison' | 'hospital'

export const NO_DEFENDANT: DefendantAnswers = {
  adult21: null,
  mental: null,
    mentalAct: null,
      hospitalSuitable: null,
  hospitalDoctors: null,

    hospitalEvidence: null,
  withoutEvidence: null,
    restriction: null,
  hospitalUntil: null,
  withoutHospital: null,
  hospitalWithin: null,
  medicalReport: null,
  requestInformation: null,
  guardianshipSuitable: null,
  guardianWilling: null,
  guardianKind: null,
  guardianName: null,
  requestGuardian: null,
  guardianFrom: null,
  informationFrom: null,
  reportImpracticable: null,
  reportSuspicion: null,
  reportWithin: null,
  hospitalName: null,
  admitToday: null,
  safety: null,
  safetyName: null,
}

/** What the court does today. */
export type Today =
  | 'sentence'
  | 'psr'
  | 'medical'
  | 'commit'
  | 'hospital'
  | 'interimHospital'
  /** Everything committed for a restriction order, the Defendant detained in hospital or
   * in custody until then. Never picked: it follows from the Mental Health questions. */
  | 'detain'
  /** Adjourned for evidence that a hospital will take the Defendant. Never picked. */
  | 'hospitalEvidence'
  /** Remanded to hospital for a report, under section 35. Never picked. */
  | 'remandHospital'
  /** A guardianship order, made here. Never picked. */
  | 'guardianship'

// ---- What each matter comes to -------------------------------------------------

/** A fine worked out, before and after the reduction for a plea. */
export type Fined = ReturnType<typeof fineFor>

export interface MatterResult {
  matter: SentenceMatter
  sentence: MatterSentence
  scale: Scale
  /** The sentence before any reduction for a plea. */
  pick: Pick | null
  /** The share taken off for the plea. */
  reduction: number
  /** The custodial term as passed, where it is custody. */
  custody: { text: string; days: number; before: string } | null
  /** The fine, where it is one and an income has been entered. */
  fine: Fined | null
  /** What the basic offence would have been fined, where it is charged in an aggravated form. */
  basicFine: Fined | null
  /** The fine imposed with the community order for it, in place of a requirement for punishment. */
  withOrder?: { band: Band; percent: number; fine: Fined | null }
  /** The fine is over the ordinary maximum, and would not be for a vehicle of this kind or after an earlier
   * conviction, which is asked about. */
  vehicle: Limits['ask'] | null
  /** The maximum fine is not known, and the fine is over the least it could be. */
  asksMost: boolean
  /** A Magistrates' Court can only fine for it, and its guideline goes further. */
  finedOnly: boolean
  /** And that is what has been set, so that it is for the Crown Court whatever the credit for a guilty plea. */
  crownOnly: boolean
  /** Where the offence has a minimum sentence: whether the sentence falls short of it, and the most that can come
   * off for a guilty plea. */
  least: { short: boolean; credit: number } | null
  /** The sentence set is outside the whole of the guideline's range for the offence. */
  outside: boolean
  /** What is still to be settled, each an instruction, with the part of the offence's
   * card it is settled in. */
  gaps: { todo: string; part: SentencePart }[]
}

/** The parts of an offence's card that can be waited on. */
export type SentencePart = 'sentence' | 'uplift' | 'plea' | 'exceptional' | 'again'

/** Whether the sentence for it can be beyond a Magistrates' Court's powers. */
export const bearsOnPowers = (r: MatterResult): boolean => isImprisonable(r.matter.offence) || r.finedOnly

const levelOf = (r: MatterResult): number => (r.pick?.disposal === 'community' ? CO_LEVELS.indexOf(r.pick.level) : -1)

/** Under what it is kept whether the Defendant had been convicted before the charges, which is one thing for all of them. */
export const PREVIOUS = 'previous'

/** Under what it is kept whether the larger of two limits to a fine applies: a vehicle is that of one charge, and an
 * earlier conviction is the Defendant's, though what an order was made for goes by what came before that. */
export const largerKey = ({ key, kind, label, offence }: SentenceMatter): string =>
  offence.limits?.ask !== 'previous' ? key : kind === 'charge' ? PREVIOUS : `${PREVIOUS}-${label}`

const fineCapOf = (matter: SentenceMatter, money: MoneyAnswers) => {
  const { ask } = matter.offence.limits ?? {}
  const never = ask === 'previous' && money.vehicle?.[PREVIOUS] === false
  return fineCap(matter.offence.limits, !never && money.vehicle?.[largerKey(matter)] === true, money.most?.[matter.offence.code])
}

const benefitOf = (matter: SentenceMatter, money: MoneyAnswers): number =>
  asksBenefit(matter.offence) ? (money.benefit?.[matter.key] ?? 0) : 0

export function matterResult(
  matter: SentenceMatter,
  sentence: MatterSentence,
  guideline: GuidelineFactors | null,
  money: MoneyAnswers,
): MatterResult {
  const scale = scaleOf(matter.outcome)
  const uplift = guideline ? chargedUplift(matter.offence, guideline.uplifts) : null
  // The form charged is settled by the charge, so it is read here rather than kept.
  const s: MatterSentence = { ...sentence, form: uplift ? uplift.kind : 'basic' }
  if (uplift) s.upliftLevel = upliftSettled(uplift, matter.categories ?? []) ?? s.upliftLevel
  // Where even the bottom of the range is past the line there is only the one place to put it,
  // and an uplift only takes it further.
  const lowest = borrowed(matter.offence) ? undefined : scale.range?.low
  if (isEitherWay(matter.offence) && lowest?.disposal === 'custody') {
    const longest: Pick = { disposal: 'custody', term: termFromDays(lowest.days!, 'months') }
    if (isPastLine(longest)) s.basic ??= { disposal: 'custody', term: PAST_LINE, over: true }
  }
  if (uplift && isPastLine(s.basic)) s.uplifted ??= s.basic
  const pick = beforePlea(s)
  // What an earlier order was made for is sentenced here, and only a charge can be committed.
  const finedOnly = matter.kind === 'charge' && finedOnlyHere(matter.offence)
  const crownOnly = finedOnly && (pick?.disposal === 'community' || pick?.disposal === 'custody')
  // Short of a minimum sentence there have to be exceptional circumstances, and with them there is no minimum. A
  // guilty plea takes no more off than leaves four-fifths of it.
  const minimum = matter.minimum !== undefined
  const short = minimum && pick !== null && isShort(pick)
  const credit = minimum && !short ? creditOver(pick) : FULL_CREDIT
  if (minimum && !short && s.plea) {
    if (s.plea.byType) s.plea = null
    else if (s.plea.percent > credit) s.plea = { percent: credit }
  }
  const reduction = reductionOf(s)
  const gaps: MatterResult['gaps'] = []
  const gap = (part: SentencePart, todo: string) => gaps.push({ todo, part })
  if (!s.basic) gap('sentence', uplift ? 'set the sentence for the basic offence.' : 'set the sentence.')
  const past = isPastLine(pick)
  if (past && !crownOnly) gap(uplift && !isPastLine(s.basic) ? 'uplift' : 'sentence', 'reduce the term to what a Magistrates’ Court can impose.')
  if (uplift) {
    if (s.upliftLevel === null) gap('uplift', 'say what level of aggravation the offence involved.')
    if (s.basic && !s.uplifted) gap('uplift', 'set the sentence after the uplift.')
  }
  if (matter.offence.limits?.again && (s.again ?? null) === null && (pick?.disposal === 'community' || pick?.disposal === 'custody'))
    gap('again', 'say whether the Defendant has been convicted of this offence before.')
  if (short && !s.exceptional)
    gap('exceptional', 'say whether there are exceptional circumstances which justify less than 6 months’ custody.')
  // No credit for a plea could bring it within a Magistrates' Court's powers.
  if (!s.plea && !past && !crownOnly) gap('plea', 'set the reduction for a guilty plea, or 0% if there is none.')

  const reduced = finalCustody(s)
  const weekly = money.income !== null ? weeklyIncome(money.income, money.period) : null
  const fined = (of: Pick | null): Fined | null =>
    of?.disposal === 'fine' && weekly !== null ? fineFor(weekly, of.percent, fineCapOf(matter, money), reduction, benefitOf(matter, money)) : null
  return {
    matter,
    sentence: s,
    scale,
    pick,
    reduction,
    custody:
      pick?.disposal === 'custody' && !past && !crownOnly && reduced
        ? {
            text: formatReduced(reduced),
            days: reducedDays(reduced),
            before: formatReduced({ term: pick.term, extraDays: 0 }),
          }
        : null,
    fine: fined(pick),
    basicFine: uplift ? fined(s.basic) : null,
    vehicle:
      pick?.disposal === 'fine' && weekly !== null ? vehicleAsked(matter.offence.limits, weekly, pick.percent) : null,
    asksMost: pick?.disposal === 'fine' && weekly !== null && mostAsked(matter.offence.limits, weekly, pick.percent),
    finedOnly,
    crownOnly,
    least: minimum ? { short, credit } : null,
    outside: outsideRange(s, guideline, matter.outcome),
    gaps,
  }
}

// ---- The case as a whole -------------------------------------------------------

export interface CaseAssessment {
  results: MatterResult[]
  /** Every matter has a sentence and a plea. */
  settled: boolean
  /** The kinds of sentence among the matters. */
  has: { discharge: boolean; conditional: boolean; fine: boolean; community: boolean; custody: boolean }
  /** The custodial terms to be arranged, the activated suspended sentence among
   * them. */
  terms: TermItem[]
  runs: TermItem[][]
  /** The same without a suspended sentence being activated. */
  newRuns: TermItem[][]
  /** What the new sentences come to, as arranged — the activated suspended
   * sentence left out, since the limits on this court's powers are on what it
   * imposes. */
  newDays: number
  /** And with it. */
  totalDays: number
  /** The most the new sentences can come to in all (MCA 1980 s.133). */
  aggregateDays: number
  /** Which run each term is in, by its key, as they are arranged. */
  placed: Record<string, number>
  /** How the terms are served, an activated suspended sentence among them, or null where there are several
   * new ones and it has not been said. */
  served: Served | null
  /** No one term is beyond the powers, but served one after another they would be, so it turns
   * on how they are served. */
  turnsOnTerms: boolean
  /** The charges, by key, whose sentences are within a Magistrates' Court's powers whatever is
   * taken off for a plea. */
  regardless: string[]
  /** A matter whose term is more than this court can pass for it. */
  beyond: MatterResult[]
  /** The terms as arranged come to more than this court can impose in all. */
  overAggregate: boolean
  /** Committal for sentence is open: an either-way offence among the charges. */
  canCommit: boolean
  /** Whether the presumption to suspend applies to the custody passed: open while a question that decides it
   * is, and null where there is no sentence it could apply to. */
  presumption: 'applies' | 'exempt' | 'open' | null
  /** What takes the sentence out of it, where something does. */
  exemption: Exemption | null
  /** The questions reached in deciding that. Where it is open, the last of them is waiting. */
  asked: AskedExemption[]
  /** Whether a suspended sentence order can be made at all, which the Defendant's age has first to say. */
  suspendable: boolean
  /** A suspended sentence is being activated, and no other can then be suspended beside it. */
  mustServe: boolean
  /** Whether it is suspended, as chosen, so far as that still stands. */
  suspend: CustodyAnswers['suspend']
  /** Those of the new terms which are too short to be passed at all: for a Defendant under 21, the least is
   * 21 days (s.263(2)). */
  tooShort: TermItem[]
  /** The least that can be passed, by the Defendant's age. */
  leastDays: number
  /** Where there are several, how they can be made long enough, all concurrent, and come to the same. */
  evenly: Evened | null
  /** Those too short to be suspended, so that none of it is: for one of 21 or over, the least is 14 days. */
  unsuspendable: TermItem[]
  /** Some are, beside one long enough, to which the presumption to suspend still applies: it is of each sentence. */
  partly: boolean
  /** There is custody to be served, whether or not any of it is new, and nothing is left to decide of that. */
  toServe: boolean
  /** The Defendant is in custody for something else, so that whether they are serving a sentence is asked. */
  asksServing: boolean
  /** How the sentence is served with the one they are serving, where they are. */
  withServing: 'concurrent' | 'consecutive' | null
  /** What counts for a tagged curfew on bail, towards custody to be served. */
  curfew: ReturnType<typeof curfewCredit>
  suspended: boolean
  /** A community order is being made. */
  order: boolean
  /** The surcharge, and what it is charged on. */
  surcharge: { amount: number; basis: SurchargeBasis }
  /** The fines it is charged on, by their keys: not one passed again for an offence an earlier order was made for, nor
   * an excise penalty. */
  surcharged: string[]
  /** Those of the fines which are excise penalties, by their keys. */
  excise: string[]
  /** The order by which the total is collected, or that there is none. Null until said. */
  payment: NonNullable<MoneyAnswers['payment']> | null
  totalFine: number
  /** The fine for the breach of a suspended sentence order, on which no surcharge is payable. */
  breachFine: number
  totalCompensation: number
  totalToPay: number
  /** Each part of that, by what it is for, and as it was before any reduction for limited means. */
  due: Payable<SurchargeBasis>
  full: Payable<SurchargeBasis>
  /** It has been reduced for them. */
  reduced: boolean
}

export function assessCase(input: {
  matters: SentenceMatter[]
  sentences: Record<string, MatterSentence>
  guidelines: Record<string, GuidelineFactors | null>
  defendant: DefendantAnswers
  custody: CustodyAnswers
  money: MoneyAnswers
  /** The suspended sentence being activated, as a term to be served. */
  activated: TermItem | null
  /** What the case already says of the exemptions from the presumption to suspend. */
  known: KnownExemptions
  breachFine?: number
  /** The charges given no separate penalty, by key, for which compensation can be ordered all the same. */
  passed?: string[]
  /** An offence dealt with here carries unpaid vehicle excise duty. */
  withDuty?: boolean
  empty: MatterSentence
  /** A fine imposed with the community order. */
  orderFine?: { band: Band; percent: number } | null
  /** A hospital or guardianship order is made in place of any sentence, so none set before counts. */
  ordering?: boolean
}): CaseAssessment {
  const { matters, sentences, guidelines, defendant, custody, money, breachFine = 0 } = input
  const set = matters
    .map((m) => matterResult(m, sentences[m.key] ?? input.empty, guidelines[m.key] ?? null, money))
    .map((r) => (input.ordering ? { ...r, pick: null, custody: null, fine: null, motorway: false, gaps: [] } : r))
  // A fine in place of a requirement for punishment goes with the most serious of the offences the order is for, and
  // is not wanted where another offence is fined, or custody takes the order's place.
  const heaviest = set
    .filter((r) => r.pick?.disposal === 'community')
    .reduce<MatterResult | null>((best, r) => (best && levelOf(best) >= levelOf(r) ? best : r), null)
  const withIt = input.ordering || set.some((r) => r.pick?.disposal === 'fine' || r.pick?.disposal === 'custody') ? null : (input.orderFine ?? null)
  const results = set.map((r) => {
    if (!withIt || r !== heaviest) return r
    const { band, percent } = withIt
    if (money.income === null) return { ...r, withOrder: { band, percent, fine: null } }
    const weekly = weeklyIncome(money.income, money.period)
    return {
      ...r,
      vehicle: vehicleAsked(r.matter.offence.limits, weekly, percent),
      asksMost: mostAsked(r.matter.offence.limits, weekly, percent),
      withOrder: { band, percent, fine: fineFor(weekly, percent, fineCapOf(r.matter, money), r.reduction, benefitOf(r.matter, money)) },
    }
  })
  const settled = results.length > 0 && results.every((r) => r.gaps.length === 0)
  const kinds = results.map((r) => r.pick)
  const has = {
    discharge: kinds.some((p) => p?.disposal === 'discharge'),
    conditional: kinds.some((p) => p?.disposal === 'discharge' && p.kind === 'conditional'),
    fine: kinds.some((p) => p?.disposal === 'fine') || results.some((r) => r.withOrder),
    community: kinds.some((p) => p?.disposal === 'community'),
    custody: kinds.some((p) => p?.disposal === 'custody'),
  }

  const own: TermItem[] = results.flatMap((r) =>
    r.custody
      ? [{ key: r.matter.key, label: r.matter.label, title: r.matter.offence.title, days: r.custody.days, text: r.custody.text }]
      : [],
  )
  const terms = [...own, ...(input.activated ? [input.activated] : [])]
  // The activated sentence begins after the new ones unless the bench moves it:
  // placed in a run of its own until it has a place.
  // Until it has been said how each of the new ones is served, none of them has a place.
  const said = own.length < 2 || own.every((t) => custody.placed[t.key] !== undefined)
  const placed: Record<string, number> = {
    ...(said ? custody.placed : {}),
    ...(input.activated ? { [input.activated.key]: custody.placed[input.activated.key] ?? 99 } : {}),
  }
  const runs = runsOf(terms, placed)
  const newRuns = runs
    .map((run) => run.filter((t) => t.key !== input.activated?.key))
    .filter((run) => run.length > 0)
  const newDays = newRuns.length > 0 ? totalDays(newRuns) : 0

  const eitherWayTerms = results.filter((r) => r.custody && isEitherWay(r.matter.offence)).length
  // s.133: the aggregate may reach 12 months only with two or more either-way
  // offences; otherwise it is held to the longest term open for any one of them.
  const longest = Math.max(
    0,
    ...results
      .filter((r) => r.custody)
      .map((r) => custodyLimits(r.matter.offence, false).limitDays),
  )
  const shortestLimit = Math.min(
    ...results
      .filter((r) => r.custody)
      .map((r) => custodyLimits(r.matter.offence, true).limitDays),
  )
  const aggregateDays =
    eitherWayTerms >= 2 ? monthsToDays(AGGREGATE_MONTHS.eitherWay) : longest
  const beyond = results.filter(
    (r) =>
      r.crownOnly ||
      isPastLine(r.pick) ||
      (r.custody !== null &&
        r.custody.days >
          custodyLimits(r.matter.offence, false).limitDays + 0.5),
  )
  const overAggregate = newRuns.length > 1 && newDays > aggregateDays + 0.5
  const served: Served | null =
    !said
      ? null
      : runs.length < 2
        ? 'concurrent'
        : runs.length === terms.length
          ? 'consecutive'
          : 'mixed'
  const turnsOnTerms =
    own.length > 1 && beyond.length === 0 && own.reduce((sum, t) => sum + t.days, 0) > aggregateDays + 0.5
  // Anything short of custody is. Custody is where the terms, before any reduction, could all be
  // served one after another and still come within what can be passed in all, which cannot be
  // said until each is set.
  const charges = results.filter((r) => r.matter.kind === 'charge' && bearsOnPowers(r))
  const inFull = charges.map((r) => (r.pick?.disposal === 'custody' && !isPastLine(r.pick) ? termDays(r.pick.term) : 0))
  const custodyWithin =
    charges.every((r) => r.pick !== null && !isPastLine(r.pick)) &&
    inFull.reduce((sum, days) => sum + days, 0) <= aggregateDays + 0.5 &&
    charges.every(
      (r, i) =>
        inFull[i] <= custodyLimits(r.matter.offence, false).limitDays + 0.5,
    )
  const regardless = charges
    .filter((r) => r.pick && !r.crownOnly && (r.pick.disposal !== 'custody' || custodyWithin))
    .map((r) => r.matter.key)

  // ---- Suspension ----
  // Each is held to its own length and not to what they come to together.
  const under = (days: number) => own.filter((t) => t.days < days - 0.5)
  const leastDays = defendant.adult21 === false ? MIN_CUSTODY_DAYS.youngAdult : MIN_CUSTODY_DAYS.adult
  const tooShort = defendant.adult21 === null ? [] : under(leastDays)
  const mustServe = has.custody && input.activated !== null
  const unsuspendable = defendant.adult21 === true && !mustServe ? under(MIN_SUSPENDED_DAYS) : []
  const evenly =
    tooShort.length + unsuspendable.length > 0 && own.length > 1
      ? evened(
          Math.round(newDays),
          results,
          shortestLimit,
          tooShort.length > 0 ? leastDays : MIN_SUSPENDED_DAYS,
        )
      : null
  const suspendable =
    own.length > 0 && defendant.adult21 !== null && tooShort.length === 0 && unsuspendable.length === 0
  const partly = tooShort.length === 0 && unsuspendable.length > 0 && unsuspendable.length < own.length
  const { presumption, exemption, asked }: Omit<ReturnType<typeof presumptionOf>, 'presumption'> & { presumption: CaseAssessment['presumption'] } =
    has.custody && (suspendable || partly)
      ? presumptionOf(
          input.known,
          custody.exempt ?? {},
          newDays <= monthsToDays(PRESUMPTION.months) + 0.5,
        )
      : { presumption: null, exemption: null, asked: [] }
  const suspended = has.custody && suspendable && !mustServe && presumption !== 'open' && custody.suspend === 'suspended'
  const suspend =
    custody.suspend === 'immediate' && custody.chosenUnder === 'exempt' && presumption === 'applies' ? null : custody.suspend
  const toServe = has.custody
    ? own.length > 0 &&
      defendant.adult21 !== null &&
      tooShort.length === 0 &&
      (mustServe ||
        // None of them can be suspended, or the longer ones need not be.
        (unsuspendable.length > 0 && (!partly || presumption === 'exempt')) ||
        (presumption !== null && presumption !== 'open' && suspend === 'immediate'))
    : input.activated !== null
  const asksServing = has.custody && toServe && exemption === 'a'
  const withServing = asksServing && custody.serving ? (custody.withServing ?? null) : null
  const curfew = !toServe
    ? curfewCredit(0, 0)
    : has.custody
      ? curfewCredit(custody.taggedDays ?? 0, custody.brokenDays ?? 0)
      : curfewCredit(custody.ssoTaggedDays ?? 0, custody.ssoBrokenDays ?? 0)

  // ---- Money ----
  // The surcharge is charged on what is passed for the new offences only, an offence sentenced again having had its
  // own when it was first sentenced (R v Abbott [2020] EWCA Crim 516 at 82). With more than one kind of sentence it is
  // the highest of them (Surcharge Order 2012, art 4(2)).
  const sixMonths = monthsToDays(6) + 0.5
  const isNew = (r: MatterResult) => r.matter.kind === 'charge'
  const fresh = results.filter(isNew)
  const freshRuns = newRuns
    .map((run) => run.filter((t) => fresh.some((r) => r.matter.key === t.key)))
    .filter((run) => run.length > 0)
  const isFined = (r: MatterResult) => r.pick?.disposal === 'fine' || r.withOrder !== undefined
  const excise = results.filter((r) => isFined(r) && isExcisePenalty(r.matter.offence)).map((r) => r.matter.key)
  const surcharged = fresh.filter((r) => isFined(r) && !excise.includes(r.matter.key)).map((r) => r.matter.key)
  const bases: SurchargeBasis[] = [
    ...(freshRuns.length > 0 ? [(totalDays(freshRuns) > sixMonths ? 'custodyLong' : 'custodyShort') as SurchargeBasis] : []),
    ...(fresh.some((r) => r.pick?.disposal === 'community') ? (['community'] as const) : []),
    ...(surcharged.length > 0 ? (['fine'] as const) : []),
    ...(fresh.some((r) => r.pick?.disposal === 'discharge' && r.pick.kind === 'conditional') ? (['conditionalDischarge'] as const) : []),
  ]
  const fines = Object.fromEntries(results.flatMap((r) => { const fine = r.fine ?? r.withOrder?.fine; return fine ? [[r.matter.key, fine.afterPlea]] : [] }))
  const compensation = Object.fromEntries(
    [...matters.map((m) => m.key), ...(input.passed ?? [])].flatMap((key) => ((money.compensation[key] ?? 0) > 0 ? [[key, money.compensation[key]]] : [])),
  )
  const costs = money.costs ?? 0
  const duty = input.withDuty ? (money.duty ?? 0) : 0
  const surcharge = bases
    .map((basis) => ({ basis, amount: surchargeFor(basis, surcharged.reduce((sum, key) => sum + (fines[key] ?? 0), 0)) }))
    .reduce<{ amount: number; basis: SurchargeBasis }>(
      (best, next) => (next.amount > best.amount ? next : best),
      { amount: 0, basis: 'none' },
    )
  const full: CaseAssessment['full'] = {
    compensation,
    surcharge,
    fines,
    breach: breachFine,
    costs,
    duty,
    total: sumOf(compensation) + surcharge.amount + sumOf(fines) + breachFine + costs + duty,
  }
  const due = money.limited && money.able != null ? withinMeans(full, money.able) : full

  return {
    results,
    settled,
    has,
    terms,
    runs,
    newRuns,
    newDays,
    totalDays: runs.length > 0 ? totalDays(runs) : 0,
    aggregateDays,
    placed,
    served,
    turnsOnTerms,
    regardless,
    beyond,
    overAggregate,
    canCommit: matters.some((m) => m.kind === 'charge' && isEitherWay(m.offence)),
    presumption,
    exemption,
    asked,
    suspendable,
    mustServe,
    suspend,
    tooShort,
    leastDays,
    evenly,
    unsuspendable,
    partly,
    toServe,
    asksServing,
    withServing,
    curfew,
    suspended,
    order: has.community && !has.custody,
    surcharge: due.surcharge,
    surcharged,
    excise,
    payment: money.payment ?? null,
    totalFine: sumOf(due.fines),
    breachFine: due.breach,
    totalCompensation: sumOf(due.compensation),
    totalToPay: due.total,
    due,
    full,
    reduced: due.total < full.total,
  }
}

/** What is fined, now and before any reduction for limited means, as fines and as excise penalties, each only where it
 * is wanted: none of either is no fines. */
export function finesPayable({ due, full, excise }: CaseAssessment): { label: string; now: number; was: number }[] {
  const of = (parts: Record<string, number>, penalty: boolean) =>
    Object.entries(parts).reduce((sum, [key, n]) => (excise.includes(key) === penalty ? sum + n : sum), 0)
  const fined = excise.length === 0 || Object.keys(full.fines).some((key) => !excise.includes(key))
  return [
    ...(fined ? [{ label: 'Fines', now: of(due.fines, false), was: of(full.fines, false) }] : []),
    ...(excise.length > 0
      ? [{ label: excise.length > 1 ? 'Excise penalties' : 'Excise penalty', now: of(due.fines, true), was: of(full.fines, true) }]
      : []),
  ]
}

/** The same where the sentences only show what the case is committed under, and none of them is to
 * be passed here: the plea is not wanted for a sentence within the powers without it. */
export function forCommittal(a: CaseAssessment): CaseAssessment {
  const results = a.results.map((r) =>
    a.regardless.includes(r.matter.key) ? { ...r, gaps: r.gaps.filter((g) => g.part !== 'plea') } : r,
  )
  return { ...a, results, beyond: results.filter((r) => a.beyond.some((b) => b.matter.key === r.matter.key)) }
}

/** The offences whose sentences are each by themselves beyond a Magistrates' Court's powers. One is
 * enough to settle it, whatever is to be said of the rest. The offence a prior order was imposed for is one of
 * them where there is an either-way charge: it is associated with that charge, whose committal under section 14
 * turns on the combination of the two (s.14(1)(b)(ii)). */
export const beyondAlone = (a: CaseAssessment): MatterResult[] =>
  a.results.filter(
    (r) =>
      (r.matter.kind === 'charge' || a.canCommit) &&
      bearsOnPowers(r) &&
      (isPastLine(r.pick) || (r.gaps.length === 0 && a.beyond.includes(r))),
  )

/** Whether a Magistrates' Court's powers are sufficient, by the sentences set: a term longer than
 * can be passed for the offence, or terms which as arranged come to more than can be passed in
 * all. Null until enough of them are set to say. An offence for which only a fine can be passed, there
 * or here, has no bearing on it. */
export function powersOf(a: CaseAssessment): 'sufficient' | 'insufficient' | null {
  const charges = a.results.filter((r) => r.matter.kind === 'charge' && bearsOnPowers(r))
  if (beyondAlone(a).length > 0) return 'insufficient'
  if (charges.some((r) => r.gaps.length > 0)) return null
  // The credit for a plea may yet bring the offence behind a prior order within them.
  if (a.canCommit && a.beyond.length > 0) return null
  if (a.turnsOnTerms && a.served === null) return null
  return a.overAggregate ? 'insufficient' : 'sufficient'
}

/** Whether there was a fine and nothing is left of it, what the Defendant can pay having gone on what comes first. It
 * then punishes no more than none would. */
export const fineGone = ({ has, full, due }: CaseAssessment): boolean =>
  has.fine && sumOf(full.fines) > 0 && sumOf(due.fines) === 0

/** What an order of requirements still needs before it can be made. `fined` is whether there is a fine as well, and `gone`
 * that nothing is left of it. */
export function orderGaps(order: OrderAnswers, span: Span, fined: boolean, gone: boolean): OrderGap[] {
  const made = imposed(order.requirements)
  const gaps = requirementGaps(order.requirements, span)
  // Paragraph 26(1) of Schedule 9.
  if (made.some((r) => r.def.id === 'alcoholTreatment') && made.some((r) => r.def.id === 'alcoholAbstinence'))
    gaps.push({
      at: 'order-alcohol',
      todo: 'remove the alcohol treatment requirement or the alcohol abstinence and monitoring requirement.',
      error: true,
    })
  if (span.kind === 'community') {
    if (made.length === 0) gaps.unshift({ at: 'order-requirements', todo: 'choose at least one requirement for the community order.' })
    else if (!made.some((r) => r.def.punitive) && (!fined || gone) && !order.noPunishment) {
      gaps.push({
        at: 'order-punishment',
        todo: gone
          ? 'impose a requirement for the purpose of punishment, or record that exceptional circumstances make it unjust.'
          : 'impose a requirement for the purpose of punishment, impose a fine, or record that exceptional circumstances make either unjust.',
      })
    }
    if (order.months === null) gaps.unshift({ at: 'order-months', todo: 'set the length of the community order.' })
  }
  return gaps
}
