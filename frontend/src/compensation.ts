import type { MoneyAnswers } from './caseSentence'

/** What is said of an offence for which there is none: that none could be ordered, or why none is, for which reasons have to
 * be given (Sentencing Act 2020, s.55). */
export type WithoutCompensation = 'inapplicable' | { why: string }

/** Whether it has been said what there is for an offence, by the matter's key. */
export const compensationSettled = (money: MoneyAnswers, key: string): boolean =>
  (money.compensation[key] ?? 0) > 0 || money.withoutCompensation?.[key] !== undefined

/** The reasons given for ordering none, or null where that is not what was said. */
export function whyNone(money: MoneyAnswers, key: string): string | null {
  const without = money.withoutCompensation?.[key]
  if (without === undefined || without === 'inapplicable') return null
  // For a short while they were picked from a list.
  return typeof without.why === 'string' ? without.why : ''
}

/** What is still to be said of it, and where. */
export function compensationGap(money: MoneyAnswers, key: string): { at: string; todo: string } | null {
  const at = `money-comp-${key}`
  if ((money.compensation[key] ?? 0) > 0)
    return money.compensationFor[key]?.trim() ? null : { at: `${at}-for`, todo: 'say to whom the compensation is paid and for what.' }
  if (!compensationSettled(money, key)) return { at, todo: 'enter the compensation ordered, or say that it is not applicable or not ordered.' }
  return whyNone(money, key)?.trim() === '' ? { at: `${at}-why`, todo: 'give the reasons for not ordering compensation.' } : null
}
