import { rangeEnds, restatePoint, restateRange } from './sentence'
import type { OutcomeFields } from './seriousness'

// The only labels a resolved outcome is ever shown under. Sentence case here; the
// outcome box uppercases them.
const STARTING_POINT = 'Starting point'
const SENTENCING_RANGE = 'Sentencing range'
const ENDORSEMENT = 'Points/disqualification'

/** Fold a guideline's own wording into those three rows, so every outcome box
 * reads the same whatever shape the guideline stated it in — a culpability/harm
 * grid gives a starting point and a "category range", a motoring selector gives a
 * single band, a plain guideline gives a "range".
 *
 * Where only one of the two is stated it serves as both: a Band B fine is the
 * whole of the outcome, not one end of a spread. A spread is not where a sentence
 * starts, though, so a range which is one is never given as a starting point. */
export function canonicalOutcome(fields: OutcomeFields): OutcomeFields {
  let start = ''
  let range = ''
  const endorsements: [string, string][] = []
  for (const [key, value] of fields) {
    const v = value.trim()
    if (!v) continue
    const k = key.toLowerCase()
    // "points" plural — "starting point" must not be read as an endorsement.
    if (/disqual|points/.test(k)) endorsements.push([key.trim(), v])
    else if (/starting/.test(k)) start ||= v
    // Anything else states the outcome itself: "category range", "range",
    // "sentencing range", or a bare band from a lookup table.
    else range ||= v
  }

  // A guideline can state more than one endorsement — drink driving gives both a
  // first-offence and a second-offence disqualification, and the repeat minimum is
  // far longer. Both belong in the one row, each keeping its label so the figures
  // cannot be confused for one another.
  const endorsement =
    endorsements.length === 1
      ? endorsements[0][1]
      : endorsements.map(([k, v]) => `${k}: ${v}`).join('; ')

  // An endorsement on its own — motoring offences whose sentence is unresolved.
  // Naming a starting point we do not have would be worse than leaving it out.
  if (!start && !range) return endorsement ? [[ENDORSEMENT, endorsement]] : []

  // And whatever the guideline's wording, each is stated in the one vocabulary.
  start = start && restatePoint(start)
  range = range && restateRange(range)

  const out: OutcomeFields = [[SENTENCING_RANGE, range || start]]
  if (start || rangeEnds(range).length === 1) out.unshift([STARTING_POINT, start || range])
  if (endorsement) out.push([ENDORSEMENT, endorsement])
  return out
}
