import type { Limits, MostFine, Offence } from './types'

// The Sentencing Council's fine calculator, as its own page works it
// (sentencingcouncil.org.uk/fine-calculator). Every figure and every rounding here
// is the calculator's, so a total reached in this tool is the total the bench would
// reach there.

import type { Figures } from './figures'

/** How often the income entered is received. */
export type IncomePeriod = 'weekly' | 'fortnightly' | 'monthly' | 'yearly'

export const INCOME_PERIODS: { value: IncomePeriod; label: string }[] = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'fortnightly', label: 'Fortnightly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
]

/** How many weeks each period stands for, to the calculator's own figures. */
const WEEKS_IN: Record<IncomePeriod, number> = {
  weekly: 1,
  fortnightly: 2,
  monthly: 4.332755633,
  yearly: 52.08333333,
}

/** The two weekly incomes the Council's guidance supplies where the court has no better
 * figure: £120 where the offender's only income is state benefit or their take-home
 * pay is £120 or less, and £440 where it has no reliable information at all. */
const assumed = (low: number, unknown: number): { value: number; label: string }[] => [
  { value: low, label: `${pounds(low)} — on benefits or low income` },
  { value: unknown, label: `${pounds(unknown)} — no reliable information` },
]
export let ASSUMED_INCOMES = assumed(120, 440)

/** Relevant weekly income from what was entered. It is never taken to be less than the lower of them: "£120 per week or
 * less - the relevant weekly income is deemed to be £120" (Approach to fines, 3). */
export function weeklyIncome(amount: number, period: IncomePeriod): number {
  return Math.max(ASSUMED_INCOMES[0].value, amount / WEEKS_IN[period])
}

/** What a Defendant is likely to be able to pay in all, as a rule of thumb: 25/12 of their relevant weekly income, to the pound
 * below. */
export const likelyAble = (weekly: number): number => Math.floor((weekly * 25) / 12 + 1e-6)

/** The most a fine can be for an offence, in pounds, or null where there is no limit to it. */
export type FineCap = number | null

/** The levels of the standard scale, but for level 5, which has no limit. */
export const FINE_LEVELS: Record<string, number> = { 1: 200, 2: 500, 3: 1000, 4: 2500 }

/** The most a fine can be, in pounds: what its level comes to now, or the sum its Act gives. */
const inPounds = (most: MostFine | null = null): FineCap =>
  most === null || typeof most === 'number' ? most : FINE_LEVELS[most.level]

/** What a maximum fine is said to be, where it is not known. */
export type SaidFine = '1' | '2' | '3' | '4' | 'unlimited'

/** What there is to say. */
export const saidFines = (): { value: SaidFine; label: string }[] => [
  ...(['1', '2', '3', '4'] as const).map((n) => ({ value: n, label: `Level ${n} (${pounds(FINE_LEVELS[n])})` })),
  { value: 'unlimited', label: 'Unlimited' },
]

/** The most the offence can be fined. For some it is more where the vehicle was a goods vehicle or could carry more
 * than eight passengers (Schedule 2 to the Road Traffic Offenders Act 1988), or after an earlier conviction. */
export function fineCap(limits: Limits | undefined, largerVehicle = false, said?: SaidFine): FineCap {
  if (limits?.unknown?.includes('fine')) return said && said !== 'unlimited' ? FINE_LEVELS[said] : null
  // Nothing entered says what the goods were worth, or what the VAT came to, so it is not held to the figure that gives
  // way to them. Five times the duty on a vehicle seldom comes to more.
  if (limits?.orIfGreater === 'goods' || limits?.orIfGreater === 'vat') return null
  if (largerVehicle && limits?.larger !== undefined) return inPounds(limits.larger)
  return inPounds(limits?.fine)
}

/** Whether the maximum fine is asked: where it is not known, and the fine is over the least it could be. */
export const mostAsked = (limits: Limits | undefined, weekly: number, percent: number): boolean =>
  limits?.unknown?.includes('fine') === true && (weekly * percent) / 100 > FINE_LEVELS[1]

/** Which vehicle it is more for, where the fine would be over the ordinary limit: under it, the answer would change
 * nothing. */
export function vehicleAsked(limits: Limits | undefined, weekly: number, percent: number): Limits['ask'] | null {
  const most = fineCap(limits)
  return limits?.ask && most !== null && (weekly * percent) / 100 > most ? limits.ask : null
}

/** Whether the guideline for an offence has the economic benefit derived from it added to the fine: those for individuals
 * on waste, food hygiene, and health and safety. */
export const asksBenefit = (offence: Offence): boolean =>
  /\/individuals-(?:unauthorised-or-harmful-deposit|breach-of-food-safety|breach-of-duty-of-employer)/.test(offence.guidelineUrl)

/** One fine, before and after the reduction for a guilty plea.
 *
 * The share of weekly income, with any economic benefit added, held to the offence's maximum, then reduced — and
 * each figure rounded down to the pound, as the calculator rounds it. */
export function fineFor(
  weekly: number,
  percent: number,
  cap: FineCap,
  reduction: number,
  benefit = 0,
): { beforePlea: number; afterPlea: number; capped: boolean } {
  const raw = (weekly * percent) / 100 + benefit
  const held = cap === null ? raw : Math.min(raw, cap)
  return {
    beforePlea: Math.floor(held),
    afterPlea: Math.floor(held - held * reduction),
    capped: cap !== null && raw > cap,
  }
}

// ---- Surcharge ----------------------------------------------------------------

/** What the surcharge is charged on: the kind of sentence passed. */
export type SurchargeBasis =
  | 'none'
  | 'conditionalDischarge'
  | 'fine'
  | 'community'
  | 'custodyShort'
  | 'custodyLong'

/** The fixed surcharges for an adult, and the share of a fine with the most it can come to. For offences
 * committed on or after 16 June 2022, which every offence is taken to be. */
export const SURCHARGE = {
  conditionalDischarge: 26,
  community: 114,
  custodyShort: 154,
  custodyLong: 187,
  finePercent: 40,
  fineMost: 2000,
}

/** Takes the figures as they are now, in place of those built in. */
export function takeFineFigures({ fineLevels, incomes, surcharge }: Figures): void {
  Object.assign(FINE_LEVELS, fineLevels)
  Object.assign(SURCHARGE, surcharge)
  ASSUMED_INCOMES = assumed(incomes.low, incomes.unknown)
}

/** The surcharge for a sentence of one kind. For a fine it is a share of the total
 * of the fines — after any reduction for a guilty plea — rounded to the pound. */
export function surchargeFor(basis: SurchargeBasis, totalFine: number): number {
  switch (basis) {
    case 'none':
      return 0
    case 'fine':
      return Math.min(Math.round((totalFine * SURCHARGE.finePercent) / 100), SURCHARGE.fineMost)
    default:
      return SURCHARGE[basis]
  }
}

/** How each basis reads beside its figure. */
export const SURCHARGE_BASIS_LABEL: Record<SurchargeBasis, string> = {
  none: 'No surcharge',
  conditionalDischarge: 'Conditional discharge',
  fine: 'Fine',
  community: 'Community order',
  custodyShort: 'Custody or suspended sentence of 6 months or less',
  custodyLong: 'Custody or suspended sentence of more than 6 months',
}

/** The amounts of prosecution costs the calculator offers as common ones. */
export const COMMON_COSTS = [85, 400, 650]

/** "£1,250.00" — every sum of money the tool states. */
export function pounds(amount: number): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount || 0)
}
