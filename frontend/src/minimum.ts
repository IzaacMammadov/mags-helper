// The offences with a minimum sentence, which for all but one of them turns on what the Defendant had been
// convicted of before. Sections 311 to 315 of the Sentencing Act 2020.
//
// Two are sentenced here: a threat with a weapon, and a second offence with one. The rest have a minimum of
// years, and the circumstances which bring it make the offence triable only on indictment, so that it is sent
// for trial and nothing here turns on how long the minimum is.

import type { Category } from './category'
import type { ChargeEntry } from './committal'
import { termDays } from './sso'
import { type Pick, pleaFraction, reducedDays, reduceTerm, FULL_CREDIT } from './sentence'
import { LAW, monthsToDays } from './sentencingLaw'
import type { Classification, Offence } from './types'

/** What is asked of the record, or of the offence. */
export type RecordQuestion = 'weapon' | 'firearm' | 'burglaries' | 'trafficking' | 'after' | 'classA' | 'adult'

/** What has a minimum here. */
export type Minimum = 'threat' | 'second'

const INDICTABLE: Classification = { kind: 'indictable', label: 'Indictable only', detail: 'Indictable Only Offence' }

/** Whether the weapon can be a prohibited firearm, once the offence is categorised: only the first type in the
 * guideline can. With no guideline there is nothing to say. */
const maybeProhibited = (offence: Offence, categories: Category[]): boolean =>
  !offence.guidelineUrl || categories.some((c) => /type of weapon/i.test(c.title) && /\b1\b/.test(c.label))

/** What settles it for this offence, in the order it is asked. */
function questionsFor({ offence, record }: ChargeEntry, under21: boolean, categories: Category[]): RecordQuestion[] {
  const { limits } = offence
  // They must have been 18 when it was committed, which only a Defendant still under 21 may not have been.
  const adult: RecordQuestion[] = under21 ? ['adult'] : []
  switch (limits?.least) {
    case 'second':
      return ['weapon']
    case 'burglary':
      return ['burglaries', 'after', ...adult]
    case 'trafficking':
      return ['trafficking', 'after', ...(limits.class ? (['classA'] as const) : []), ...adult]
    case 'firearm':
      // Once it is found to be one the offence is not categorised, so what was said of it stands.
      return record?.firearm || maybeProhibited(offence, categories) ? ['firearm'] : []
    default:
      return []
  }
}

/** The questions reached, which stop at the first No, and what they come to: null while the last is waiting. */
export function recordOf(
  entry: ChargeEntry,
  under21: boolean,
  categories: Category[],
): { asked: RecordQuestion[]; found: boolean | null } {
  const asked: RecordQuestion[] = []
  for (const question of questionsFor(entry, under21, categories)) {
    asked.push(question)
    const answer = entry.record?.[question] ?? null
    if (!answer) return { asked, found: answer }
  }
  return { asked, found: asked.length > 0 }
}

/** The charge as what is said of the record leaves it: with a minimum sentence, triable only on indictment, or
 * waiting on an answer. */
export function withRecord(
  entry: ChargeEntry,
  { under21, categories, during }: {
    under21: boolean
    /** What was picked in categorising it, once that is complete. */
    categories: Category[]
    /** The offences the only charge there is was committed during a suspended sentence for: it was then committed
     * after the conviction for them. */
    during: Offence[]
  },
): ChargeEntry {
  const least = entry.offence.limits?.least
  if (!least) return entry
  if (least === 'threat') return { ...entry, minimum: 'threat' }
  if (least === 'second' && during.some((o) => o.limits?.least === 'threat' || o.limits?.least === 'second'))
    return { ...entry, minimum: 'second' }
  const { asked, found } = recordOf(entry, under21, categories)
  const waiting = found === null ? asked[asked.length - 1] : undefined
  if (least === 'second') return { ...entry, asked, waiting, minimum: found ? 'second' : undefined }
  return {
    ...entry,
    asked,
    waiting,
    offence: found ? { ...entry.offence, classification: INDICTABLE } : entry.offence,
  }
}

/** Whether what was asked of the record shows an earlier conviction. */
export const convictedOf = ({ asked, record }: ChargeEntry): boolean =>
  (['weapon', 'burglaries', 'trafficking'] as const).some((q) => asked?.includes(q) && record?.[q] === true)

/** Each question, and the same as something still to be said. */
export const RECORD_QUESTIONS: Record<RecordQuestion, { ask: string; todo: string }> = {
  weapon: {
    ask: 'When this offence was committed, had the Defendant already been convicted of carrying or threatening with a knife, offensive weapon or corrosive substance?',
    todo: 'say whether the Defendant had already been convicted of carrying or threatening with a knife, offensive weapon or corrosive substance.',
  },
  firearm: {
    ask: 'Was the weapon a prohibited firearm, such as a handgun, an automatic weapon or a firearm disguised as another object?',
    todo: 'say whether the weapon was a prohibited firearm.',
  },
  burglaries: {
    ask: 'When this offence was committed, did the Defendant already have two or more convictions for burglary of a dwelling?',
    todo: 'say whether the Defendant already had two or more convictions for burglary of a dwelling.',
  },
  trafficking: {
    ask: 'When this offence was committed, did the Defendant already have two or more convictions for Class A drug trafficking?',
    todo: 'say whether the Defendant already had two or more convictions for Class A drug trafficking.',
  },
  after: {
    ask: 'Was one of those earlier offences committed after the conviction for another?',
    todo: 'say whether one of the earlier offences was committed after the conviction for another.',
  },
  classA: {
    ask: 'Was the drug in this offence a Class A drug?',
    todo: 'say whether the drug was a Class A drug.',
  },
  adult: {
    ask: 'Was the Defendant aged 18 or over when this offence was committed?',
    todo: 'say whether the Defendant was aged 18 or over when the offence was committed.',
  },
}

/** Why one of them can be tried only in the Crown Court. */
export const ONLY_THERE = {
  burglary: { law: LAW.s314_4, why: 'the Defendant already had two convictions for domestic burglary' },
  trafficking: { law: LAW.s313_4, why: 'the Defendant already had two convictions for Class A drug trafficking' },
  firearm: { law: LAW.firearms6, why: 'the weapon was a prohibited firearm' },
}

// ---- The minimum here ----------------------------------------------------------

/** Six months, for either of them. */
export const LEAST: Pick = { disposal: 'custody', term: { value: 6, unit: 'months' } }
export const LEAST_DAYS = monthsToDays(6)

/** The sentence falls short of the minimum. */
export const isShort = (pick: Pick): boolean =>
  pick.disposal !== 'custody' || (pick.over !== true && termDays(pick.term) < LEAST_DAYS - 0.5)

/** The most that can come off for a guilty plea, as the whole percentage that leaves four-fifths of the minimum
 * (section 73(3)). */
export function creditOver(pick: Pick | null): number {
  if (pick?.disposal !== 'custody' || pick.over) return FULL_CREDIT
  const leaves = (percent: number) => reducedDays(reduceTerm(pick.term, pleaFraction({ percent })))
  let percent = FULL_CREDIT
  while (percent > 0 && leaves(percent) < LEAST_DAYS * 0.8 - 0.5) percent -= 1
  return percent
}
