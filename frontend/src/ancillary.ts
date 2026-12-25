import { STATION_BOX } from './places'
import type { Cite } from './sentencingLaw'
import { SA_2020 } from './orders'
import type { Offence } from './types'

/** What the case is, so far as it decides which orders are worth raising. */
export interface AncillaryContext {
  /** Every offence being sentenced, in words: title, legislation and guideline. */
  text: string
  /** A sexual offences guideline is among them — one with automatic orders. */
  sexual: boolean
  /** The bench has found a domestic abuse context. */
  domestic: boolean
}

export type AncillaryId =
  | 'restraining'
  | 'dapo'
  | 'cbo'
  | 'deprivation'
  | 'drugs'
  | 'football'
  | 'premises'
  | 'shpo'
  | 'notification'
  | 'animal'
  | 'dog'

export interface AncillaryDef {
  id: AncillaryId
  name: string
  /** When the order can be made, in a line. */
  test: string
  /** How long it lasts, where the Act says. */
  duration?: string
  cite: Cite
  /** Whether this case is one that raises it. */
  relevant: (ctx: AncillaryContext) => boolean
  /** What the order has to say, asked once it is ticked. */
  fields: { key: string; label: string; placeholder: string }[]
}

const LEGISLATION = 'https://www.legislation.gov.uk'
const cite = (text: string, href: string): Cite => ({ text, href })

/** The ancillary orders a magistrates' court can make on conviction, each with the
 * kind of case that raises it. Compensation, the surcharge, costs and the licence
 * are not here: they are asked of every case, in sections of their own. */
export const ANCILLARY: AncillaryDef[] = [
  {
    id: 'restraining',
    name: 'Restraining order',
    test: 'To protect the victim, or any other person named, from conduct which amounts to harassment or will cause a fear of violence.',
    duration: 'For a specified period or until further order.',
    cite: cite('Section 360 of the Sentencing Act 2020', `${SA_2020}/section/360`),
    relevant: (c) =>
      c.domestic || /harass|stalk|assault|batter|threat|coercive|malicious|criminal damage|non-molestation|restraining|public order|affray|violence/.test(c.text),
    fields: [
      { key: 'who', label: 'Whom does it protect?', placeholder: 'e.g. Jane Smith' },
      { key: 'period', label: 'For how long?', placeholder: 'e.g. 2 years, or until further order' },
      { key: 'terms', label: 'What must the Defendant not do?', placeholder: 'e.g. contact Jane Smith directly or indirectly; go to Acacia Avenue, Wood Green' },
    ],
  },
  {
    id: 'dapo',
    name: 'Domestic abuse protection order',
    test: 'The Defendant has been abusive towards a person aged 16 or over to whom they are personally connected, and the order is necessary and proportionate to protect that person.',
    duration: 'For a specified period, until a specified event, or until further order.',
    cite: cite('Section 31 of the Domestic Abuse Act 2021', `${LEGISLATION}/ukpga/2021/17/section/31#section-31-3`),
    relevant: (c) => c.domestic || /coercive|domestic|non-molestation/.test(c.text),
    fields: [
      { key: 'who', label: 'Whom does it protect?', placeholder: 'e.g. Jane Smith' },
      { key: 'period', label: 'For how long?', placeholder: 'e.g. 2 years, or until further order' },
      { key: 'terms', label: 'What must the Defendant not do, or do?', placeholder: 'e.g. must not contact Jane Smith; must attend a behaviour change programme' },
    ],
  },
  {
    id: 'cbo',
    name: 'Criminal behaviour order',
    test: 'On the prosecution’s application only: the offender has engaged in behaviour that caused or was likely to cause harassment, alarm or distress, and the order will help in preventing it.',
    duration: 'For an adult, a fixed period of not less than 2 years, or indefinitely.',
    cite: cite('Section 331 of the Sentencing Act 2020', `${SA_2020}/section/331`),
    relevant: (c) => /disorderly|public order|harass|drunk|theft from a shop|shoplift|criminal damage|begging|anti-social|threatening/.test(c.text),
    fields: [
      { key: 'period', label: 'For how long?', placeholder: 'e.g. 2 years' },
      { key: 'terms', label: 'What is prohibited or required?', placeholder: 'e.g. must not enter Wood Green town centre' },
      { key: 'why', label: 'Why do you believe so?', placeholder: 'e.g. this is the fourth such offence in the same shop' },
    ],
  },
  {
    id: 'deprivation',
    name: 'Deprivation order',
    test: 'Property lawfully seized from the offender, or in their possession or control when apprehended, which was used or intended for committing or facilitating any offence. Regard must be had to its value and the financial effect of the order.',
    cite: cite('Section 153 of the Sentencing Act 2020', `${SA_2020}/section/153`),
    relevant: (c) => /weapon|bladed|knife|going equipped|vehicle|driv|theft|burglar|fraud|article|firearm|graffiti|criminal damage/.test(c.text),
    fields: [{ key: 'what', label: 'What property?', placeholder: 'e.g. the lock knife' }],
  },
  {
    id: 'drugs',
    name: 'Forfeiture — drugs',
    test: 'Anything shown to your satisfaction to relate to the offence. An owner who applies must be heard.',
    cite: cite('Section 27 of the Misuse of Drugs Act 1971', `${LEGISLATION}/ukpga/1971/38/section/27`),
    relevant: (c) => /misuse of drugs|controlled drug|cannabis|class [abc]|psychoactive/.test(c.text),
    fields: [{ key: 'what', label: 'What is forfeited?', placeholder: 'e.g. the drugs and the scales' }],
  },
  {
    id: 'football',
    name: 'Football banning order',
    test: 'On conviction of a relevant offence you must make one, unless there are particular circumstances which would make it unjust — and must say why if you do not.',
    duration: 'With immediate imprisonment, 6 to 10 years; otherwise 3 to 5 years.',
    cite: cite('Section 14A of the Football Spectators Act 1989', `${LEGISLATION}/ukpga/1989/37/section/14A`),
    relevant: (c) => /football/.test(c.text),
    fields: [
      { key: 'period', label: 'For how long?', placeholder: 'e.g. 3 years' },
      { key: 'station', ...STATION_BOX },
    ],
  },
  {
    id: 'premises',
    name: 'Exclusion from licensed premises',
    test: 'The offence was committed on licensed premises and the offender resorted to, offered or threatened violence.',
    duration: 'Not less than three months or more than two years.',
    cite: cite(
      'Section 1 of the Licensed Premises (Exclusion of Certain Persons) Act 1980',
      `${LEGISLATION}/ukpga/1980/32/section/1`,
    ),
    relevant: (c) => /assault|batter|affray|threat|violence|drunk|disorderly|wounding|bodily harm/.test(c.text),
    fields: [
      { key: 'where', label: 'Which premises?', placeholder: 'e.g. The Red Lion, High Road, Wood Green' },
      { key: 'months', label: 'For how many months?', placeholder: 'e.g. 12' },
    ],
  },
  {
    id: 'shpo',
    name: 'Sexual harm prevention order',
    test: 'On conviction of a listed sexual or violent offence, where necessary to protect the public from sexual harm.',
    duration: 'A fixed period of not less than 5 years, or indefinitely.',
    cite: cite('Section 345 of the Sentencing Act 2020', `${SA_2020}/section/345`),
    relevant: (c) => c.sexual || /sexual|indecent|exposure|voyeur/.test(c.text),
    fields: [
      { key: 'period', label: 'For how long?', placeholder: 'e.g. 5 years' },
      { key: 'terms', label: 'What is prohibited or required?', placeholder: 'e.g. must not have unsupervised contact with any child under 16' },
    ],
  },
  {
    id: 'notification',
    name: 'Sexual offences notification requirements',
    test: 'Not an order: they follow automatically from conviction of a listed sexual offence, and you tell the Defendant of them.',
    cite: cite('Part 2 of the Sexual Offences Act 2003', `${LEGISLATION}/ukpga/2003/42/part/2`),
    relevant: (c) => c.sexual || /sexual|indecent|exposure|voyeur/.test(c.text),
    fields: [{ key: 'years', label: 'For how many years?', placeholder: 'e.g. 5' }],
  },
  {
    id: 'animal',
    name: 'Disqualification from keeping animals',
    test: 'On conviction of an animal welfare offence, instead of or as well as any other sentence. If you do not make it, you must give your reasons in open court.',
    duration: 'For such period as you think fit.',
    cite: cite('Section 34 of the Animal Welfare Act 2006', `${LEGISLATION}/ukpga/2006/45/section/34`),
    relevant: (c) => /animal welfare|unnecessary suffering|animal/.test(c.text),
    fields: [
      { key: 'animals', label: 'Which animals?', placeholder: 'e.g. all animals, or dogs' },
      { key: 'period', label: 'For how long?', placeholder: 'e.g. 5 years' },
    ],
  },
  {
    id: 'dog',
    name: 'Destruction or control of a dog',
    test: 'On conviction of a dangerous dog offence: destruction, a contingent destruction order, or disqualification from having custody of a dog.',
    cite: cite('Section 4 of the Dangerous Dogs Act 1991', `${LEGISLATION}/ukpga/1991/65/section/4`),
    relevant: (c) => /dangerous dog|dog dangerously|dog/.test(c.text),
    fields: [{ key: 'order', label: 'What is ordered?', placeholder: 'e.g. the dog is to be destroyed unless kept muzzled and on a lead in public' }],
  },
]

export interface AncillaryAnswers {
  /** The orders made, each with what it says. */
  made: Partial<Record<AncillaryId, Record<string, string>>>
}

export const NO_ANCILLARY: AncillaryAnswers = { made: {} }

export function ancillaryContext(
  offences: { offence: Offence }[],
  sexual: boolean,
  domestic: boolean,
): AncillaryContext {
  return {
    text: offences
      .map(({ offence }) => `${offence.title} ${offence.legislation} ${offence.guidelineName}`)
      .join(' ')
      .toLowerCase(),
    sexual,
    domestic,
  }
}

