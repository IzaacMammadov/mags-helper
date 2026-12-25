import { takeFineFigures } from './fines'
import { BANDS, takeLine, type Band } from './sentence'
import { takeLimits } from './sentencingLaw'

/** The figures the law and the Sentencing Council fix which a program can safely read: taken from
 * their own words each night by backend/figures.py, which checks them. Each is built into the page
 * too, beside what it is for, and that is what is used where the file cannot be had. */
export interface Figures {
  fineLevels: Record<'1' | '2' | '3' | '4', number>
  /** Shares of relevant weekly income. */
  bands: Record<Band, { start: number; min: number; max: number }>
  incomes: { low: number; unknown: number }
  surcharge: {
    conditionalDischarge: number
    community: number
    custodyShort: number
    custodyLong: number
    finePercent: number
    fineMost: number
  }
  limitMonths: { summary: number; eitherWay: number }
  aggregateMonths: number
  leastDays: { adult: number; youngAdult: number; suspended: number }
  breachFine: number
}

/** Whether every figure is there and is a figure: the same shape all the way down as what is built in. */
function like(sent: unknown, shape: unknown): boolean {
  if (typeof shape === 'number') return typeof sent === 'number' && Number.isFinite(sent) && sent > 0
  if (typeof sent !== 'object' || sent === null) return false
  return Object.entries(shape as object).every(([key, its]) => like((sent as Record<string, unknown>)[key], its))
}

const band = { start: 1, min: 1, max: 1 }
const SHAPE: Figures = {
  fineLevels: { 1: 1, 2: 1, 3: 1, 4: 1 },
  bands: { A: band, B: band, C: band, D: band, E: band, F: band },
  incomes: { low: 1, unknown: 1 },
  surcharge: { conditionalDischarge: 1, community: 1, custodyShort: 1, custodyLong: 1, finePercent: 1, fineMost: 1 },
  limitMonths: { summary: 1, eitherWay: 1 },
  aggregateMonths: 1,
  leastDays: { adult: 1, youngAdult: 1, suspended: 1 },
  breachFine: 1,
}

export function takeFigures(sent: unknown): void {
  if (!like(sent, SHAPE)) return
  const figures = sent as Figures
  takeFineFigures(figures)
  takeLimits(figures)
  takeLine(figures.limitMonths.eitherWay)
  for (const letter of Object.keys(BANDS) as Band[]) Object.assign(BANDS[letter], figures.bands[letter])
}
