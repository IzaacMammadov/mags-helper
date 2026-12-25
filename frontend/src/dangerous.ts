// Dangerous offenders. A Magistrates' Court must commit under section 15 of the Sentencing Act 2020 where an extended
// sentence would be available for a specified offence: where there is a significant risk of serious harm from the
// commission of further ones, and either the term would be 4 years or more or there was already a conviction for an
// offence in Schedule 14. The first is always beyond these powers, and so under section 14. It is asked only of the
// second, where the offences are within the powers and the case shows an earlier conviction.

import type { SentenceMatter } from './caseSentence'
import { isEitherWay } from './caseSentence'
import type { MatterSentence } from './sentence'
import type { Limits, Offence } from './types'

export interface DangerAnswers {
  /** There is a significant risk of serious harm. */
  risk: boolean | null
  /** The Defendant had already been convicted of an offence in Schedule 14. */
  earlier: boolean | null
}

export const NO_DANGER: DangerAnswers = { risk: null, earlier: null }

/** Those it can be asked of. */
export const specifiedOf = (charges: SentenceMatter[]): SentenceMatter[] =>
  charges.filter((m) => m.offence.limits?.specified && isEitherWay(m.offence))

/** Whether anything in the case shows an earlier conviction, without which there is nothing to ask. */
export const showsEarlier = (specified: SentenceMatter[], sentences: Record<string, MatterSentence>): boolean =>
  specified.some((m) => sentences[m.key]?.aggravating.some((f) => /^previous convictions/i.test(f)))

/** Whether the suspended sentence the offences were committed during was itself for an offence in Schedule 14. */
export const inSchedule14 = (offences: Offence[]): boolean => offences.some((o) => o.limits?.schedule14)

/** What the answers come to: null while one is waiting. */
export function dangerOf({ risk, earlier }: DangerAnswers, known: boolean): boolean | null {
  if (!risk) return risk
  return known ? true : earlier
}

/** The kinds of offence, as "violent or sexual". */
export function kindsOf(offences: Offence[]): string {
  const kinds = (['violent', 'sexual', 'terrorism'] as NonNullable<Limits['specified']>[]).filter((k) =>
    offences.some((o) => o.limits?.specified === k),
  )
  return kinds.length > 1 ? `${kinds.slice(0, -1).join(', ')} or ${kinds[kinds.length - 1]}` : (kinds[0] ?? '')
}
