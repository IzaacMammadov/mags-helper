import type { MoneyAnswers } from './caseSentence'

/** Why compensation which could be ordered is not, which has to be said (Sentencing Act 2020, s.55). */
export interface NotOrdered {
  why: string[]
  /** The bench's own, where that is one of them. */
  other?: string
}

/** What is said of an offence for which there is none: that none could be ordered, or why none is. */
export type WithoutCompensation = 'inapplicable' | NotOrdered

export const WHY_NOT: { value: string; label: string; said?: string }[] = [
  { value: 'means', label: 'The Defendant does not have the means to pay it', said: 'you do not have the means to pay it' },
  { value: 'repaid', label: 'The loss has already been made good', said: 'the loss has already been made good' },
  { value: 'unwanted', label: 'The victim does not want it', said: 'the victim does not want it' },
  { value: 'unclear', label: 'The amount of the loss is not clear', said: 'the amount of the loss is not clear' },
  { value: 'other', label: 'Other' },
]

/** Whether it has been said what there is for an offence, by the matter's key. */
export const compensationSettled = (money: MoneyAnswers, key: string): boolean =>
  (money.compensation[key] ?? 0) > 0 || money.withoutCompensation?.[key] !== undefined

/** What is still to be said of it, and where. */
export function compensationGap(money: MoneyAnswers, key: string): { at: string; todo: string } | null {
  const at = `money-comp-${key}`
  if ((money.compensation[key] ?? 0) > 0)
    return money.compensationFor[key]?.trim() ? null : { at: `${at}-for`, todo: 'say to whom the compensation is paid and for what.' }
  const without = money.withoutCompensation?.[key]
  if (without === undefined) return { at, todo: 'enter the compensation ordered, or say that it is not applicable or not ordered.' }
  if (without === 'inapplicable') return null
  if (without.why.length === 0) return { at: `${at}-why`, todo: 'give the reasons for not ordering compensation.' }
  return without.why.includes('other') && !without.other?.trim() ? { at: `${at}-other`, todo: 'specify the other reason for not ordering compensation.' } : null
}
