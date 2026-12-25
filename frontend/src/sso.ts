import { madeByCrown, ORDER_COURTS, type OrderCourt } from './orders'
import type { Offence } from './types'

/** Which court imposed the suspended sentence order — it decides whether this
 * court may deal with the breach itself. */
export type SsoCourt = OrderCourt

export const SSO_COURTS = ORDER_COURTS

/** The Sentencing Council guideline for the breach itself, as distinct from the
 * guideline for the offence the order was imposed for. */
export const SSO_BREACH_GUIDELINE =
  'https://sentencingcouncil.org.uk/guidelines/breach-of-a-suspended-sentence-order/?source=7510'

/** The unit a custodial term is stated in. Courts pass terms in days as well as in
 * weeks and months, so the bench can transcribe an order in whichever unit it is
 * written in rather than converting it first. */
export type TermUnit = 'days' | 'weeks' | 'months'

export const TERM_UNITS: { value: TermUnit; label: string }[] = [
  { value: 'days', label: 'Days' },
  { value: 'weeks', label: 'Weeks' },
  { value: 'months', label: 'Months' },
]

/** A custodial term as the order states it: a whole number of weeks or months. */
export interface SsoTerm {
  value: number
  unit: TermUnit
}

/** The range the suspended term for one offence can fall in.
 *
 * A suspended sentence order is only available where the term is at least 14 days — 2 weeks:
 * s.277 of the Sentencing Act 2020 (imprisonment, 21 and over) and s.264 (detention in a young
 * offender institution). The term is asked only of an order a Magistrates' Court made, which can
 * impose no more than 12 months for an offence (s.224(1A)).
 *
 * Each unit carries that same range expressed in its own whole units, as a court would say it. */
export const TERM_BOUNDS: Record<TermUnit, { min: number; max: number }> = {
  days: { min: 14, max: 365 },
  weeks: { min: 2, max: 52 },
  months: { min: 1, max: 12 },
}

/** Days in one of each unit — the month being the mean calendar month, so a term
 * converts the way a court's "6 months ≈ 26 weeks" does. */
const DAYS_PER_UNIT: Record<TermUnit, number> = {
  days: 1,
  weeks: 7,
  months: 30.4375,
}

/** A whole number of units, held inside the statutory range. */
export function clampTerm(value: number, unit: TermUnit): number {
  const { min, max } = TERM_BOUNDS[unit]
  return Math.min(max, Math.max(min, Math.round(value)))
}

export function termDays(term: SsoTerm): number {
  return term.value * DAYS_PER_UNIT[term.unit]
}

/** A term by how long it is, and the unit it was passed in: null where it is made up of several passed in
 * different ones. */
export interface Length {
  days: number
  unit: TermUnit | null
}

/** Whether a term is as long as another. Months come to no whole number of days or weeks, so one said in
 * months and the other not are taken to be the same within a couple of days: 52 weeks is 12 months. */
export function asLongAs(term: SsoTerm, whole: Length): boolean {
  const alike = whole.unit !== null && (term.unit === 'months') === (whole.unit === 'months')
  return termDays(term) >= whole.days - (alike ? 0 : 2)
}

/** A term once another unit is pressed. A figure which was typed is kept, since the number comes before the
 * unit when a term is read off an order: 6, then Months, is 6 months. One found on the slider, or which the
 * new unit has no room for, is a length, and is said in the new unit instead. `kept` is the figure while it is
 * still the one typed. */
export function inUnit(
  term: SsoTerm,
  unit: TermUnit,
  typed: number | null,
  range: (unit: TermUnit) => { min: number; max: number },
): { term: SsoTerm; kept: number | null } {
  if (term.unit === unit) return { term, kept: typed }
  const held = (n: number, u: TermUnit) => Math.min(range(u).max, Math.max(range(u).min, Math.round(n)))
  // It is still the figure typed only if nothing has moved the term since.
  if (typed !== null && held(typed, term.unit) === term.value && held(typed, unit) === Math.round(typed))
    return { term: { value: Math.round(typed), unit }, kept: typed }
  return { term: { value: held(termDays(term) / DAYS_PER_UNIT[unit], unit), unit }, kept: null }
}

/** The term as it would be said in court. */
export function formatTerm(term: SsoTerm): string {
  const noun = term.value === 1 ? term.unit.slice(0, -1) : term.unit
  return `${term.value} ${noun}`
}

/** One offence a suspended sentence order was imposed for, with the suspended term
 * passed for it. Committing a further offence during the order's operational period
 * breaches the order.
 *
 * There is at most one order before the court, but it can have been made for
 * several offences, each given its own suspended sentence to run concurrently with
 * the rest. So the tool holds a list of these — one per offence — and they are all
 * the one order: they share its court, and what is done with the order is done with
 * all of them. */
export interface SsoEntry {
  /** Tells this offence's card and DOM ids apart from every other's. */
  id: number
  /** The offence the suspended sentence was imposed for. */
  offence: Offence
  /** The court that imposed the order: null until the user says. The order's and
   * not the offence's, so every entry carries the same one. */
  court: SsoCourt | null
  /** The suspended custodial term passed for this offence: null until the user
   * sets one, so an untouched slider does not read as an answer. Only ever asked
   * of a Magistrates' Court order — see ssoTermAsked. */
  custodialTerm: SsoTerm | null
  /** Which run of the order this sentence is served in. Sentences in the same run
   * are concurrent — served at the same time — and the runs follow one another, so
   * sentences in different runs are consecutive. Left out until the bench says how they run. */
  run?: number
}

/** The DOM id of the question how they run. */
export const SSO_SERVED = 'sso-served'

/** The order's entries with what its offences settle of it: made by the Crown Court where any of them is
 * triable only on indictment, and then with no term, which is not asked. */
export const ssoAsMade = (entries: SsoEntry[]): SsoEntry[] =>
  madeByCrown(entries.map((e) => e.offence))
    ? entries.map((e) => ({ ...e, court: 'crown', custodialTerm: null }))
    : entries

/** Whether it has been said how the order's sentences run against one another, where there are several. */
export const ssoArranged = (entries: SsoEntry[]): boolean =>
  entries.length < 2 || entries.every((e) => e.run !== undefined)

/** The order's sentences as they are served: each inner list a run of concurrent
 * sentences, and the runs in the order they follow one another. All in the one until it is said. */
export function ssoRuns(entries: SsoEntry[]): SsoEntry[][] {
  if (!ssoArranged(entries)) return [entries]
  const runs = [...new Set(entries.map((e) => e.run ?? 0))].sort((a, b) => a - b)
  return runs.map((run) => entries.filter((e) => (e.run ?? 0) === run))
}

/** Move one offence's sentence: into an existing run, to be served at the same time
 * as what is in it, or into a run of its own after all the others. The runs are
 * renumbered from nought as they then stand, so an emptied one leaves no gap. */
export function moveSso(entries: SsoEntry[], id: number, to: number | 'own'): SsoEntry[] {
  const runs = ssoRuns(entries).map((run) => run.map((e) => e.id))
  const from = runs.findIndex((run) => run.includes(id))
  if (from === -1 || to === from) return entries
  // Alone in the last run already: a run of its own at the end is where it is.
  if (to === 'own' && from === runs.length - 1 && runs[from].length === 1) return entries
  runs[from] = runs[from].filter((other) => other !== id)
  if (to === 'own') runs.push([id])
  else runs[to]?.push(id)
  return numbered(entries, runs)
}

/** The entries each with the run it is in, numbered from nought. */
function numbered(entries: SsoEntry[], runs: number[][]): SsoEntry[] {
  const kept = runs.filter((run) => run.length > 0)
  return entries.map((e) => ({ ...e, run: kept.findIndex((run) => run.includes(e.id)) }))
}

/** All of the order's sentences served at once, or each after the last. */
export const placeSso = (entries: SsoEntry[], served: 'concurrent' | 'consecutive'): SsoEntry[] =>
  entries.map((e, i) => ({ ...e, run: served === 'consecutive' ? i : 0 }))

/** An offence more: how they all run is then to be said again. */
export const addSsoEntry = (entries: SsoEntry[], entry: SsoEntry): SsoEntry[] =>
  [...entries, entry].map((e) => ({ ...e, run: undefined }))

/** An offence taken out, the rest running against one another as they did. */
export function removeSsoEntry(entries: SsoEntry[], id: number): SsoEntry[] {
  const left = entries.filter((e) => e.id !== id)
  if (left.length < 2 || !ssoArranged(entries)) return left.map((e) => ({ ...e, run: undefined }))
  return numbered(left, ssoRuns(left).map((run) => run.map((e) => e.id)))
}

/** What the order's sentences come to in all.
 *
 * Concurrent sentences are served together, so a run lasts as long as its longest;
 * consecutive runs follow one another, so they add up. `parts` is what each run
 * counts for. `sum` is their total where it can be stated exactly — which is where
 * they are all in the same unit, since weeks and months do not add to a whole
 * number of either. Null until every term has been given, and how they run. */
export function ssoTotal(
  entries: SsoEntry[],
): { parts: SsoTerm[]; sum: SsoTerm | null } | null {
  if (!ssoArranged(entries)) return null
  const parts: SsoTerm[] = []
  for (const run of ssoRuns(entries)) {
    const terms = run.map((e) => e.custodialTerm)
    if (terms.some((t) => t === null)) return null
    parts.push((terms as SsoTerm[]).reduce((a, b) => (termDays(b) > termDays(a) ? b : a)))
  }
  if (parts.length === 0) return null
  const unit = parts[0].unit
  const sameUnit = parts.every((p) => p.unit === unit)
  return {
    parts,
    sum: sameUnit ? { value: parts.reduce((n, p) => n + p.value, 0), unit } : null,
  }
}

/** Whether this order's custodial term is asked at all.
 *
 * It is asked only once the court is known, and only of a Magistrates' Court
 * order. A Crown Court order is not dealt with here at all — this court must
 * commit it under Sch 16 para 11(2) — so its suspended term is never a sentence
 * this court puts at stake, and nothing it decides turns on the figure. */
export function ssoTermAsked(entry: SsoEntry): boolean {
  return entry.court === 'magistrates'
}

/** Every question this order raises has been answered — which, for a Crown Court
 * order, is the court alone. */
export function ssoAnswered(entry: SsoEntry): boolean {
  if (entry.court === null) return false
  return !ssoTermAsked(entry) || entry.custodialTerm !== null
}

/** How the conviction during a suspended sentence order is referred to across the
 * app. Named for what happened, as the other prior matters are, so they read alike
 * wherever they are listed together.
 *
 * A constant and not a function of position, because there is only ever the one
 * order before the court: its offences are told apart by their titles, not by a
 * number, since they are parts of one order rather than orders of their own. */
export const SSO_LABEL = 'Conviction during SSO'

/** The suspended term, which is the sentence at stake rather than anything the
 * guideline states — so it is the outcome this matter carries. A Crown Court order
 * carries none, its term never having been asked. */
export function ssoOutcome(entry: SsoEntry): [string, string][] {
  const term = entry.custodialTerm
  return term ? [['Custodial term', formatTerm(term)]] : []
}

/** The details it carries alongside that term. */
export function ssoFields(entry: SsoEntry): [string, string][] {
  return [['Suspended sentence for', entry.offence.title]]
}
