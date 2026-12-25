import type { Longest, Offence, Said } from './types'

/** A guideline to sentence an analogous offence by. */
export interface Analogous {
  url: string
  /** What it is picked by, and is called when it is read out. */
  label: string
  /** The longest term of what it is for in months, or of what each of its tables is for. */
  longest: Longest | Record<string, Longest> | null
}

/** An offence the Sentencing Council has written no guideline for, which is sentenced by the General guideline. */
export const goesByGeneral = (offence: Offence): boolean =>
  !offence.guidelineUrl &&
  !offence.guidelineChoices &&
  ['summary_imprisonable', 'summary_non_imprisonable', 'either_way'].includes(offence.classification?.kind ?? '')

/** The guideline for an analogous offence which one of those is sentenced by, where the bench picked one. It is not the
 * offence's own: its range settles nothing about a Magistrates' Court's powers. */
export const borrowed = (offence: Offence): Said['guideline'] | null =>
  (goesByGeneral(offence) && offence.said?.analogous && offence.said.guideline) || null

/** What can be waited on in the card of an offence without a guideline. */
export type Unsaid = 'custody' | 'analogous' | 'which' | 'crown'

/** The DOM id of one of those questions, from the card's own. */
export const unsaidTarget = (card: string, question: Unsaid): string => `${card}-${question}`

/** Which of them is waiting to be answered. They are asked in turn, so there is only ever one. */
export function unsaidOf(offence: Offence): { question: Unsaid; todo: string } | null {
  const { limits, said = {} } = offence
  if (limits?.unknown?.includes('custody') && said.custody === undefined)
    return { question: 'custody', todo: 'say what the maximum term of custody is.' }
  if (!goesByGeneral(offence)) return null
  if (said.analogous === undefined) return { question: 'analogous', todo: 'say whether to use the guideline for an analogous offence.' }
  if (!said.analogous) return null
  if (!said.guideline) return { question: 'which', todo: 'choose the guideline for the analogous offence.' }
  if (crownAsked(offence) && said.crown === undefined)
    return { question: 'crown', todo: 'say what the maximum sentence in the Crown Court is.' }
  return null
}

/** Whether the longest term for the offence in the Crown Court is asked: only of one that can go there, where a
 * guideline with terms of custody to set against it has been picked. */
export const crownAsked = (offence: Offence): boolean =>
  offence.limits?.unknown?.includes('indictment') === true && borrowed(offence)?.custodial === true
