import { borrowed } from './analogous'
import { BAND_LETTERS, BANDS, bandShare, parsePoint, parseRange, rangeEnds, type Band } from './sentence'
import type { Offence, TextOutcome } from './types'

/** Overloading: the guideline's starting point is for a vehicle up to 10% over its weight, and each whole 1% over
 * that adds a tenth of it. */

/** As much as a fine band runs to. */
const MOST = BANDS.F.max

/** The band a share of weekly income is in, or the nearest one where it falls between two of them. */
function nearest(percent: number): Band {
  const off = (band: Band) => Math.max(BANDS[band].min - percent, percent - BANDS[band].max, 0)
  return BAND_LETTERS.reduce((best, band) => (off(band) < off(best) ? band : best))
}

/** The first band that runs as far as a share of weekly income. */
const reaching = (percent: number): Band => BAND_LETTERS.find((band) => BANDS[band].max >= percent) ?? 'F'

/** The guideline's starting point and range for a vehicle so many percent over its weight, both going up alike. The
 * bottom of the range stays where it is. */
export function overloaded(outcome: TextOutcome, over: number): TextOutcome {
  const times = 1 + Math.max(0, Math.floor(over) - 10) / 10
  if (times === 1) return outcome
  const raised = (percent: number) => Math.min(MOST, Math.round(percent * times))
  const start = parsePoint(outcome.startingPoint)
  const high = parseRange(outcome.range)?.high
  const [low] = rangeEnds(outcome.range)
  const from = start?.band && raised(BANDS[start.band].start)
  return {
    startingPoint: from ? `Band ${nearest(from)} fine (${bandShare(from)})` : outcome.startingPoint,
    range: high?.band ? `${low} to Band ${reaching(raised(BANDS[high.band].max))} fine` : outcome.range,
  }
}

/** Whether all there is to say of an offence, to categorise it, is how far over its weight the vehicle was. */
export const goesByOverload = (offence: Offence): boolean =>
  /^Overloading\/exceeding axle weight/i.test(offence.guidelineName || borrowed(offence)?.label || '')
