import { pounds } from './fines'
import { clock, dateInWords } from './hours'
import { STATION_BOX } from './places'

// The particulars of a condition that are more than one thing — how many sureties and in what
// sum, where and when an appointment is — each asked for on its own, and put together into
// the condition as the result states it.

export type Parts = Record<string, string>

export interface PartDef {
  key: string
  label: string
  /** Said above the label, where the label does not say what it is for. */
  heading?: string
  kind: 'text' | 'number' | 'money' | 'date' | 'time' | 'station' | 'choice'
  placeholder?: string
  options?: { value: string; label: string }[]
  /** Asked only in some cases. */
  when?: (parts: Parts) => boolean
  /** The condition is whole without it. */
  optional?: boolean
}

export const askedOf = (defs: PartDef[], parts: Parts): PartDef[] => defs.filter((d) => !d.when || d.when(parts))

/** The parts still to be given. A number or a sum of nothing is not one. */
export const partsMissing = (defs: PartDef[], parts: Parts): PartDef[] =>
  askedOf(defs, parts).filter((d) => {
    if (d.optional) return false
    const value = (parts[d.key] ?? '').trim()
    return !value || ((d.kind === 'number' || d.kind === 'money') && !(Number(value) > 0))
  })

const NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const said = (parts: Parts, key: string) => (parts[key] ?? '').trim()

export const SURETY_PARTS: PartDef[] = [
  { key: 'count', label: 'Number of sureties', kind: 'number' },
  { key: 'sum', label: 'Sum each is bound in', kind: 'money' },
]
export function suretyStated(p: Parts): string {
  const count = Number(p.count)
  const sum = pounds(Number(p.sum))
  return count === 1
    ? `Provide one surety in the sum of ${sum} before release`
    : `Provide ${NUMBERS[count - 1] ?? count} sureties, each in the sum of ${sum}, before release`
}

export const SECURITY_PARTS: PartDef[] = [
  {
    key: 'kind',
    label: 'Security',
    kind: 'choice',
    options: [
      { value: 'money', label: 'Money' },
      { value: 'other', label: 'Other' },
    ],
  },
  { key: 'what', label: 'Specify the security', kind: 'text', placeholder: 'e.g. a motor vehicle', when: (p) => p.kind === 'other' },
  { key: 'value', label: 'Value', kind: 'money' },
]
export const securityStated = (p: Parts): string =>
  p.kind === 'money'
    ? `Give security of ${pounds(Number(p.value))} before release`
    : `Give security before release: ${said(p, 'what')}, to the value of ${pounds(Number(p.value))}`

export const TRAVEL_PARTS: PartDef[] = [
  {
    key: 'station',
    ...STATION_BOX,
    heading: 'Where to surrender documents (if not already surrendered)',
    kind: 'station',
    optional: true,
  },
  { key: 'date', label: 'Date to surrender by (optional)', kind: 'date', optional: true },
  { key: 'time', label: 'Time to surrender by (optional)', kind: 'time', optional: true },
]
export function travelStated(p: Parts): string {
  const where = said(p, 'station') && ` at ${said(p, 'station')}`
  const when = [p.time && clock(p.time), p.date && `on ${dateInWords(p.date)}`].filter(Boolean).join(' ')
  // "by 4pm on 26 December", but "by 26 December".
  const by = when && ` by ${p.time ? when : dateInWords(p.date)}`
  return `Surrender all travel documents (e.g. passport)${where}${by}${where || by ? ',' : ''} and not apply for any travel documents`
}

export const APPOINTMENT_PARTS: PartDef[] = [
  {
    key: 'kind',
    label: 'Appointment or interview',
    kind: 'choice',
    options: [
      { value: 'legal', label: 'Legal representative' },
      { value: 'probation', label: 'Probation Service' },
      { value: 'other', label: 'Other' },
    ],
  },
  {
    key: 'what',
    label: 'Specify the appointment or interview',
    kind: 'text',
    placeholder: 'e.g. drug assessment',
    when: (p) => p.kind === 'other',
  },
  { key: 'place', label: 'Address', kind: 'text', placeholder: 'e.g. 12 High Road, Wood Green, London, N22 6BX' },
  { key: 'date', label: 'Date', kind: 'date' },
  { key: 'time', label: 'Time', kind: 'time' },
]
/** Which appointment, without where and when. */
export const appointment = (p: Parts): string =>
  p.kind === 'legal'
    ? 'Attend an interview with a legal representative'
    : p.kind === 'probation'
      ? 'Attend an appointment with the Probation Service'
      : said(p, 'what')
        ? `Attend an appointment or interview: ${said(p, 'what')}`
        : ''
export const appointmentStated = (p: Parts): string =>
  `${appointment(p)}${p.kind === 'other' ? ',' : ''} at ${said(p, 'place')}, on ${dateInWords(p.date)} at ${clock(p.time)}`
