import listed from './notification.json'
import type { Offence } from './types'

// Sexual offences notification (Sexual Offences Act 2003, Part 2). Nobody orders it: it follows from
// conviction of an offence listed in Schedule 3, some of them only on a condition, for a period which
// section 82 fixes by the sentence. So it is worked out here, and what the page cannot know, such as
// the victim's age, is asked only where the answer changes what the Defendant is told.

/** A fact a listing can turn on which nothing on the page says. */
export type Fact = 'victim' | 'intended' | 'image' | 'goods' | 'purpose' | 'young'

type Condition = { any: Condition[] } | { all: Condition[] } | Record<string, string | number>

interface Listing {
  /** What the offence is listed on. Null where it is listed whatever the sentence. */
  when: Condition | null
  /** The same for a Defendant who was under 18 at the time, where it differs. */
  young: Condition | 'never' | null
}

/** Schedule 3 by offence code, from backend/notification.py. An offence that is not in it is not listed. */
const SCHEDULE_3 = new Map<string, Listing>(
  (listed as { when: Condition | null; young: Condition | 'never' | null; codes: string }[]).flatMap(
    ({ when, young, codes }) => codes.split(' ').map((code): [string, Listing] => [code, { when, young }]),
  ),
)

/** What was done with an offence. */
export type Disposal =
  /** Suspended or not, after credit for a plea; `run` tells which others it is served with. */
  | { kind: 'custody'; days: number; run: number }
  | { kind: 'community' | 'conditional'; months: number }
  | { kind: 'fine' | 'passed' | 'guardianship' | 'hospital' | 'absolute' }
  /** Convicted, and not yet sentenced. */
  | { kind: 'pending' }

export interface Convicted {
  key: string
  /** As a question names it: "Charge 1 (Exposure - SOA 2003)". */
  name: string
  offence: Offence
  disposal: Disposal
  /** What the factors already picked say of it. */
  known?: Partial<Record<Fact, boolean>>
}

export interface NotificationInput {
  /** Every offence the Defendant is convicted of here, listed or not. */
  convicted: Convicted[]
  /** A suspended sentence activated today: it only counts towards consecutive terms. */
  activated: { offences: Offence[]; days: number; run: number } | null
  /** The Defendant is under 21, and so may have been under 18 when the offence was committed. */
  under21: boolean
}

export const NO_NOTIFICATION: NotificationInput = { convicted: [], activated: null, under21: false }

const FACT: Record<string, Fact> = {
  victimUnder: 'victim',
  intendedVictimUnder: 'intended',
  imageUnder: 'image',
  goodsIncluded: 'goods',
  purpose: 'purpose',
}

const MONTH = 30.4375
/** 26 weeks is not more than 6 months. */
const SIX_MONTHS = 6 * MONTH + 0.5
/** 52 weeks is not 12. */
const YEAR = 365

/** Yes, no, or the fact it waits on. */
type Known = boolean | Fact

type Says = (fact: Fact) => boolean | undefined

function test(c: Condition, disposal: Disposal, says: Says): Known {
  if ('any' in c) {
    const each = (c.any as Condition[]).map((x) => test(x, disposal, says))
    return each.includes(true) || (each.find((x) => x !== false) ?? false)
  }
  if ('all' in c) {
    const each = (c.all as Condition[]).map((x) => test(x, disposal, says))
    return each.includes(false) ? false : (each.find((x) => x !== true) ?? true)
  }
  const [[key, value]] = Object.entries(c)
  switch (key) {
    case 'custody':
      return disposal.kind === 'custody'
    case 'hospital':
      return disposal.kind === 'hospital'
    case 'custodyMonths':
      return disposal.kind === 'custody' && disposal.days >= (Number(value) / 12) * YEAR
    case 'communityMonths':
      return disposal.kind === 'community' && disposal.months >= Number(value)
    default:
      return says(FACT[key]) ?? FACT[key]
  }
}

/** Whether notification follows from one offence. */
function follows({ offence, disposal }: Convicted, says: Says, under21: boolean): Known {
  const listing = SCHEDULE_3.get(offence.code)
  // An absolute discharge is no conviction for this (Sentencing Act 2020, s.82(2)); a conditional one is
  // (Sexual Offences Act 2003, s.134(1)).
  if (!listing || disposal.kind === 'absolute') return false
  const then = listing.when === null || test(listing.when, disposal, says)
  if (!under21 || listing.young === null) return then
  const young = listing.young !== 'never' && test(listing.young, disposal, says)
  const said = says('young')
  if (said !== undefined) return said ? young : then
  return then === young || then === false ? then : 'young'
}

/** How long it lasts in months, for the offences it follows from: section 82(1), and (3) and (4) for terms one
 * after another. Thirty months' custody or more is beyond a Magistrates' Court. */
function lasting(items: Convicted[], activated: NotificationInput['activated']): number {
  const runs = new Map<number, number>()
  let most = 0
  for (const { disposal: d } of items) {
    if (d.kind === 'custody') runs.set(d.run, Math.max(runs.get(d.run) ?? 0, d.days))
    else most = Math.max(most, d.kind === 'hospital' ? 84 : d.kind === 'conditional' ? d.months : 60)
  }
  if (runs.size === 0) return most
  if (activated) runs.set(activated.run, Math.max(runs.get(activated.run) ?? 0, activated.days))
  const days = [...runs.values()].reduce((sum, n) => sum + n, 0)
  return Math.max(most, days > SIX_MONTHS ? 120 : 84)
}

export interface Notification {
  /** The next fact that has to be known, if any does. */
  ask: { of: Convicted; fact: Fact } | null
  /** The offences it follows from. */
  from: Convicted[]
  /** Those it may follow from as well, where that makes no difference to the rest. */
  perhaps: Convicted[]
  /** For how long, Infinity being until further order. Nought where it does not follow at all. */
  months: number
}

/** `order` is how long a sexual harm prevention order made today lasts in months, nought where there is
 * none: the requirements last as long as it does (Sentencing Act 2020, s.352). */
export function notification(
  { convicted, activated, under21 }: NotificationInput,
  order: number,
  answer: (item: Convicted, fact: Fact) => boolean | undefined,
): Notification {
  const served =
    activated &&
    activated.offences.some(
      (offence) =>
        follows(
          { key: '', name: '', offence, disposal: { kind: 'custody', days: activated.days, run: 0 } },
          () => undefined,
          false,
        ) === true,
    )
      ? activated
      : null
  const found = convicted.map((item) => ({
    item,
    known: follows(item, (fact) => item.known?.[fact] ?? answer(item, fact), under21),
  }))
  const open = found.flatMap(({ item, known }) => (typeof known === 'string' ? [{ of: item, fact: known }] : []))
  const from = found.filter(({ known }) => known === true).map(({ item }) => item)
  const last = (yes: { of: Convicted }[]) => Math.max(order, lasting([...from, ...yes.map((o) => o.of)], served))
  const months = last([])
  // Each asked about only while it could still change that, by itself or with the rest.
  const ask =
    last(open) === months
      ? null
      : (open.find((o) => last([o]) !== months || last(open.filter((other) => other !== o)) !== last(open)) ?? open[0])
  return { ask, from, perhaps: open.map(({ of }) => of), months }
}
