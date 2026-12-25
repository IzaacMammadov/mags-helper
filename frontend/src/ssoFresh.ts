// The new offences a suspended sentence order was breached by, whose own sentences bear on how serious they
// are said to be.

import { listed } from './committal'
import type { SsoBreach } from './ssoBreach'

/** The new offences, by what their own sentences say. */
export interface Fresh {
  /** There is more than one. */
  several: boolean
  /** By label, those given custody. */
  custody: string[]
  /** By label, all of them, where every one has a sentence and none of those is custody. */
  spared: string[]
}

/** A new offence, with what its own sentence says so far: null until it has one, or where it takes no separate
 * penalty. */
export interface FreshCharge {
  key: string
  label: string
  disposal: string | null
  passed: boolean
}

/** Whether it matters which of the charges were committed during the order: some have custody and some do not,
 * so the answers differ with which are meant. */
export const turnsOnWhich = (charges: FreshCharge[]): boolean =>
  charges.some((c) => c.disposal === 'custody') &&
  charges.some((c) => c.passed || (c.disposal !== null && c.disposal !== 'custody'))

/** What the sentences of those charges say. One taking no separate penalty does not say whether it requires
 * custody. */
export function freshOf(charges: FreshCharge[]): Fresh {
  const custody = charges.filter((c) => c.disposal === 'custody').map((c) => c.label)
  return {
    several: charges.length > 1,
    custody,
    spared:
      custody.length === 0 && charges.every((c) => !c.passed && c.disposal !== null) ? charges.map((c) => c.label) : [],
  }
}

/** How serious the new offence is: the answer given, or, before there is one, what a sentence other than
 * custody for the only one of them has said. */
export function breachOf(given: SsoBreach | null | undefined, fresh: Fresh): SsoBreach | null {
  // A case begun when that was two answers keeps what they have become.
  if (['similar', 'lesser'].includes(given as string)) return 'notGraver'
  return given ?? (fresh.spared.length > 0 && !fresh.several ? 'noCustody' : null)
}

/** Where the answer cannot stand beside the sentences the new offences have been given: what stands in its way
 * and what can be done, and the same as an instruction. */
export function clashOf(breach: SsoBreach | null, { several, custody, spared }: Fresh): { why: string; todo: string } | null {
  if (breach === 'noCustody' && custody.length > 0) {
    const many = custody.length > 1
    return {
      why: `${listed(custody)} ${many ? 'have custodial sentences' : 'has a custodial sentence'}. To choose this, change ${many ? 'those sentences' : 'that sentence'}.`,
      todo: `change your answer, or the ${many ? 'sentences' : 'sentence'} for ${listed(custody)}.`,
    }
  }
  // Several new offences are enough of themselves, whatever the sentences for them.
  if (((breach === 'graver' && !several) || breach === 'notGraver') && spared.length > 0) {
    return several
      ? {
          why: 'None of the new offences has a custodial sentence. To choose this, change one of those sentences.',
          todo: 'change your answer, or the sentence for one of the new offences.',
        }
      : {
          why: `${spared[0]} does not have a custodial sentence. To choose this, change that sentence.`,
          todo: `change your answer, or the sentence for ${spared[0]}.`,
        }
  }
  return null
}
