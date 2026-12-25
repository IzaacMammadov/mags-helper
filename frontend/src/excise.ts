import type { Cite } from './sentencingLaw'
import type { Offence } from './types'

// Offences under Part III of the Vehicle Excise and Registration Act 1994, known by the provision each charge
// names. Read on legislation.gov.uk on 25 December 2026.

const under = (offence: Offence, sections: string): boolean =>
  new RegExp(`section (${sections})\\b[^.]*Vehicle Excise and Registration Act 1994`, 'i').test(offence.legislation)

/** The penalty is an excise penalty and not a fine, so no surcharge is payable on it: sections 29(3) and (3A), 31C(1),
 * 34(2) and 37(2), and the penalty under section 35A, which the Sentencing Council treats as one. It is set by the
 * bands as a fine is. The one place the page asks this. */
export const isExcisePenalty = (offence: Offence): boolean => under(offence, '29|31A|34|35A|37')

/** The section the unpaid duty is ordered under, by the one the offence is under. */
const DUTY_UNDER = [
  ['29', '30'],
  ['35A', '36'],
  ['37', '38'],
]

/** Where the unpaid duty is ordered to be paid as well, whatever the sentence and whatever the means: sections 30(1),
 * 36(1) and 38(1). It falls on the keeper of the vehicle, which one who aids or abets is not charged as. */
export const dutyUnder = (offences: Offence[]): Cite[] =>
  DUTY_UNDER.filter(([section]) =>
    offences.some((o) => under(o, section) && !/section 44 of the Magistrates/i.test(o.legislation)),
  ).map(([, section]) => ({
    text: `Section ${section} of the Vehicle Excise and Registration Act 1994`,
    href: `https://www.legislation.gov.uk/ukpga/1994/22/section/${section}`,
  }))
