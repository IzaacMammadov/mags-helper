import { largerKey, PREVIOUS, type MatterResult, type MoneyAnswers } from './caseSentence'
import { listed } from './committal'

/** What still has to be known of the most an offence can be fined: whether it is the larger of two limits, or what the
 * limit is. Each is asked once for all of those it is the same for. */
export interface FineQuestion {
  about: 'larger' | 'most'
  /** The key its answer is kept under. */
  key: string
  /** Those it is asked for, as they are named: "Charges 1 and 2". */
  named: string
  title: string
  /** Of an offence an earlier order was made for. */
  prior: boolean
  /** Of the larger limit, what it is for. */
  larger: MatterResult['vehicle']
}

/** "Charge 1", "Charges 1 and 3", "Charge 1 and Conviction during CD". */
export function mattersNamed(labels: string[]): string {
  const charges = labels.filter((label) => label.startsWith('Charge ')).map((label) => label.replace(/^Charge /, ''))
  const others = [...new Set(labels.filter((label) => !label.startsWith('Charge ')))]
  const named = charges.length > 1 ? `Charges ${listed(charges)}` : charges.map((n) => `Charge ${n}`).join('')
  if (others.length === 0) return named
  return named ? `${named}${charges.length > 1 ? ',' : ''} and ${listed(others)}` : listed(others)
}

export function fineQuestions(results: MatterResult[], money: MoneyAnswers): FineQuestion[] {
  const grouped = (about: FineQuestion['about'], of: MatterResult[], keyOf: (r: MatterResult) => string): FineQuestion[] =>
    [...new Set(of.map(keyOf))].map((key) => {
      const its = of.filter((r) => keyOf(r) === key)
      return {
        about,
        key,
        named: mattersNamed(its.map((r) => r.matter.label)),
        title: listed([...new Set(its.map((r) => r.matter.offence.title))]),
        prior: its[0].matter.kind !== 'charge',
        larger: its[0].vehicle,
      }
    })
  const larger = results.filter((r) => r.vehicle)
  // With no conviction before the charges there was none before an earlier offence, so theirs is asked first and the
  // other only where there was one.
  const ofCharges = larger.some((r) => largerKey(r.matter) === PREVIOUS)
  const first = money.vehicle?.[PREVIOUS]
  return [
    ...grouped(
      'larger',
      larger.filter(
        ({ vehicle, matter }) => vehicle !== 'previous' || matter.kind === 'charge' || first === true || (!ofCharges && first === undefined),
      ),
      (r) => largerKey(r.matter),
    ),
    ...grouped(
      'most',
      results.filter((r) => r.asksMost),
      (r) => r.matter.offence.code,
    ),
  ]
}
