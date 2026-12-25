// The Sentencing Council's fine calculator, as its own page works it
// (sentencingcouncil.org.uk/fine-calculator). Every figure and every rounding here
// is the calculator's, so a total reached in this tool is the total the bench would
// reach there.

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

/** The two incomes the Council's guidance supplies where the court has no better
 * figure: £120 where the offender's only income is state benefit or their take-home
 * pay is £120 or less, and £440 where it has no reliable information at all. */
export const ASSUMED_INCOMES: { value: number; label: string }[] = [
  { value: 120, label: '£120 — on benefits or low income' },
  { value: 440, label: '£440 — no reliable information' },
]

/** Relevant weekly income from what was entered. */
export function weeklyIncome(amount: number, period: IncomePeriod): number {
  return amount / WEEKS_IN[period]
}

/** What a Defendant is likely to be able to pay in all, as a rule of thumb: 25/12 of their relevant weekly income, to the pound
 * below. */
export const likelyAble = (weekly: number): number => Math.floor((weekly * 25) / 12 + 1e-6)

/** The most a fine can be for an offence: the cash limit of its level on the
 * standard scale, or none where the maximum is level 5 (unlimited) or custody. */
export type FineCap = 200 | 500 | 1000 | 2500 | null

/** The cap a guideline's maximum-penalty statement gives. Read from the words the
 * offence information shows — "Level 3 fine (£1,000)" — so the two agree. */
export function fineCap(maximum: string | null, motorway = false): FineCap {
  if (!maximum) return null
  // "Level 3 fine (£1,000; Level 4 (£2,500) if motorway)": the last level named
  // before "if motorway" is the maximum there, the first level named is the maximum
  // anywhere else.
  const at = maximum.search(/if motorway/i)
  const levels = [...maximum.slice(0, at === -1 ? undefined : at).matchAll(/level\s*(\d)/gi)]
  const level = motorway && at !== -1 ? levels[levels.length - 1] : levels[0]
  if (!level) return null
  return ({ 1: 200, 2: 500, 3: 1000, 4: 2500 } as Record<string, FineCap>)[level[1]] ?? null
}

/** Whether the offence's maximum fine is higher where it was committed on a
 * motorway — speeding, in particular — so that has to be asked. */
export function motorwayMaximum(maximum: string | null): boolean {
  return Boolean(maximum && /if motorway/i.test(maximum))
}

/** One fine, before and after the reduction for a guilty plea.
 *
 * The share of weekly income, held to the offence's maximum, then reduced — and
 * each figure rounded down to the pound, as the calculator rounds it. */
export function fineFor(
  weekly: number,
  percent: number,
  cap: FineCap,
  reduction: number,
): { beforePlea: number; afterPlea: number; capped: boolean } {
  const raw = (weekly * percent) / 100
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
const SURCHARGE = {
  conditionalDischarge: 26,
  community: 114,
  custodyShort: 154,
  custodyLong: 187,
  fine: { rate: 0.4, max: 2000 },
}

/** The surcharge for a sentence of one kind. For a fine it is a share of the total
 * of the fines — after any reduction for a guilty plea — rounded to the pound. */
export function surchargeFor(basis: SurchargeBasis, totalFine: number): number {
  switch (basis) {
    case 'none':
      return 0
    case 'fine':
      return Math.min(Math.round(totalFine * SURCHARGE.fine.rate), SURCHARGE.fine.max)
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
