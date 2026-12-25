import { dischargesOf, type CdEntry, type Discharge } from './breaches'
import { CO_LABEL, type CoEntry, type CoLeft } from './community'
import {
  committalRoute,
  onlyFined,
  routeOf,
  summaryReach,
  SCH_2_PARA_5_4,
  SCH_10_PARA_24_2,
  SCH_16_PARA_11_2,
  type OrderCourt,
  type SummaryReach,
} from './orders'
import { drivingRule } from './drivingRules'
import { SSO_LABEL, type SsoEntry } from './sso'
import { isSmallValue } from './caseSentence'
import type { Minimum, RecordQuestion } from './minimum'
import type { Offence } from './types'

/** One Crown Court prior matter that has to travel to the Crown Court, and the
 * provision that sends it there. */
export interface CommittalMatter {
  /** Unique across kinds, e.g. "sso-1" — the list key. */
  key: string
  /** How the matter is named everywhere else, e.g. "Conviction during SSO". */
  label: string
  /** The order itself, singular and plural, e.g. ["Conditional Discharge",
   * "Conditional Discharges"].
   *
   * Prose needs the order, and the label does not name it: "Conviction during CO"
   * names what happened, and nothing can "deal with a Conviction during CO". So the
   * explanation names the order, and only the bullets use the label.
   *
   * Only a conditional discharge can be one of several. */
  noun: [string, string]
  /** The order in short, as the explanation cites it: "SSO" / "CO" / "CD". */
  short: string
  /** What the order was made for, as the result names it in brackets: the offence,
   * or every offence where it was made for several. */
  title: string
  /** Those offences, each by its title. */
  offences: string[]
  /** The order was made for more than one offence, which the explanation's number has to follow. */
  several: boolean
  /** The route its offences give it: on indictment where any of them is either-way
   * or indictable, summary where every one is summary, and null where the
   * classification leaves it open. */
  route: 'indictment' | 'summary' | null
  provision: { text: string; href: string }
  /** Made for an either-way or indictable offence — which is what lets summary new
   * offences travel up with it under s.20. */
  carries: boolean
}

/** Anything else named in the result — a new offence, or one of this court's own
 * orders. Label and title are kept apart so everything is named the same way. */
export interface CommittalName {
  key: string
  /** e.g. "Charge 1" / "Conviction during CD". */
  label: string
  title: string
  /** Of a community order given no separate penalty, what becomes of it. Null until the bench says. */
  co?: CoLeft | null
  /** Of a prior order, every offence it stands for here, by key. */
  its?: string[]
  /** And each of them by its title, for the words read to the Defendant. */
  offences?: string[]
  /** Of a discharge left running, that another offence it was imposed with is dealt with. */
  apart?: boolean
  /** What is ordered for it all the same, to follow in the same line: ", with compensation of £50 to Tesco". */
  also?: string
}

/** A charge sent for trial under s.51 of the Crime and Disorder Act 1998. */
export interface SentName extends CommittalName {
  /** Not indictable only, but sent with one that is because it is related to it. */
  related: boolean
}

/** What of a charge settles where it goes. */
export interface ChargeEntry {
  id: number
  offence: Offence
  /** Whether it is related to one sent for trial: null until the bench says, where it is asked. */
  related?: boolean | null
  /** And if so, whether the Defendant pleaded guilty to it at an earlier hearing, so that there is
   * nothing left to try. */
  pleaded?: boolean | null
  /** What is said of the Defendant's record, or of the offence, where a minimum sentence turns on it. */
  record?: Partial<Record<RecordQuestion, boolean | null>>
  /** Whether the goods taken from a shop were worth more than £200. */
  worthMore?: boolean | null
  /** Worked out from the record each time: what has been asked of it, which of that is waiting, and the minimum
   * sentence it leaves here. */
  asked?: RecordQuestion[]
  waiting?: RecordQuestion
  minimum?: Minimum
}

/** Whether the charge is triable only on indictment waits on an answer. */
const undecided = ({ offence, waiting }: ChargeEntry): boolean =>
  waiting !== undefined && offence.limits?.least !== 'second'

/** A new offence in a partial result, which has to carry its own route: the ones
 * that could be committed in their own right are what the section 14 question is
 * about, and the rest simply travel. */
export interface PartialCharge extends CommittalName {
  /** An either-way or indictable offence, so this court could commit it on its own
   * account rather than only alongside something else. */
  ownRight: boolean
  /** What lets it follow a Crown Court order made for a summary offence under s.20(4)(a), or
   * null where nothing does. It then goes up only where another offence goes up under s.14. */
  reach: SummaryReach | null
  /** Triable either way, related to an offence sent for trial, and already pleaded guilty to, so
   * that s.18 lets it be committed though this court's powers are sufficient. */
  related: boolean
}

/** A new summary offence where the Crown Court order going up was made for a summary
 * offence too, which has to say whether it can follow it and why: the limb of
 * s.20(4)(a) that lets it travel, or null where neither does and it takes no separate
 * penalty. */
export interface RestrictedCharge extends CommittalName {
  reach: SummaryReach | null
}

/** One of this court's own orders that cannot be committed, but which the Crown
 * Court can deal with under a power of its own once the offender is before it. */
export interface LeftMatter extends CommittalName {
  /** The order itself, singular and plural — as CommittalMatter names it. */
  noun: [string, string]
  /** The order in short, which is also what tells the kinds apart. */
  short: string
}

/** What every committal result names, whichever kind it turns out to be. */
interface CommittalBase {
  /** Every Crown Court prior matter, each with its own committal provision. */
  matters: CommittalMatter[]
  /** What the bench has marked as taking no separate penalty, and so does not send up. The
   * new offences and this court's orders named below are without them. */
  passed: CommittalName[]
  /** The charges among those which cannot be committed whatever the bench says, as their classification gives
   * them no route. */
  barred: CommittalName[]
  /** The charges sent for trial and not committed: the indictable-only ones, and those related to
   * them. Nothing else goes up with them of itself, but a related offence there is already a
   * conviction for can be committed because of them. */
  sent: SentName[]
}

/** What the two results resting on s.20(2) name besides: a Crown Court order made
 * for an either-way or indictable offence, and everything it takes up with it. */
interface CarriedCommittal extends CommittalBase {
  /** The orders made for an either-way or indictable offence — what carries
   * everything else up under s.20(2). Never empty in these two kinds of result:
   * that there is one is what makes the result one of these. */
  carriers: CommittalMatter[]
  /** This court's own orders. Nothing compels them up, but once the case is going
   * they travel under s.20 too, so the Crown Court deals with it all at once
   * rather than some of it being sentenced here. */
  ownMatters: CommittalName[]
}

/** The single instruction the whole case resolves to, where every new offence is
 * summary, or carries only a fine in either court, but a Crown Court order still has to go up. Nothing is left to decide:
 * this court's powers would have been enough for everything else, so the question
 * of committing for sentence cannot arise. */
export interface FullCommittal extends CarriedCommittal {
  kind: 'full'
  /** The new offences, labelled as the charges are. */
  charges: CommittalName[]
  /** How they are described: some triable either way carry only a fine in either court. */
  described: string
  /** Where every charge is sent for trial: the prior orders, whichever court made them, which the
   * Crown Court can deal with once it convicts. Empty otherwise. */
  left: LeftMatter[]
}

/** The same committal, but with a question left open. At least one new offence is
 * either-way or indictable, so it could be committed in its own right — and whether
 * it should be, under s.14, turns on whether this court's powers are sufficient.
 * That is a judgement for the bench, so the tool can take the case only this far. */
export interface PartialCommittal extends CarriedCommittal {
  kind: 'partial'
  /** Every Crown Court order was made for a summary offence, so there are no carriers. What
   * goes up with it then turns on the powers too: where they are insufficient an either-way
   * offence goes up under s.14 and takes everything with it under s.20(2), and where they are
   * sufficient only what s.20(4) names can go. */
  narrow: boolean
  /** On that footing, this court's own community order and conditional discharges, which
   * s.20(4) does not name. Empty otherwise, when they are among ownMatters. */
  ownOrders: LeftMatter[]
  /** The new offences in charge order, each knowing its own route. At least one is
   * committable in its own right — that is what makes the result partial. */
  charges: PartialCharge[]
}

/** The committal on the narrower footing s.20(4) gives it. Every Crown Court order
 * was made for a summary offence, so nothing carries the whole case up as of right:
 * only a new offence that is imprisonable, or one the court could disqualify for,
 * can follow it under s.20(4)(a).
 *
 * Where some are not, they take no separate penalty, so that the case still leaves this
 * court whole and nothing is sentenced here. Which they are can be read off the charges, so
 * it is not recorded separately.
 *
 * This court's own orders differ too. Section 20(4)(b) names a suspended sentence
 * and nothing else, so a Magistrates' Court community order or conditional discharge
 * cannot be committed on this footing. It does not need to be where a new offence is
 * going up: the Crown Court has its own power over each once the offender is before
 * it having been committed for sentence (Sch 10 para 25, Sch 2 para 7), so they are
 * left to it. Where no new offence can go, that power never arises, and they take no
 * separate penalty with the rest. */
export interface RestrictedCommittal extends CommittalBase {
  kind: 'restricted'
  /** The new offences in charge order, each knowing whether it travels. All summary. */
  charges: RestrictedCharge[]
  /** This court's own suspended sentence order, committed under s.20(4)(b). Zero or
   * one, and only ever one where the Crown Court order going up is of another kind. */
  ownSso: CommittalName[]
  /** This court's own community order and conditional discharges, where a new
   * offence is going up: not committed, but not dealt with here either. */
  left: LeftMatter[]
  /** The same orders where no new offence can go up, so the Crown Court has no power
   * over them: no separate penalty. Never filled alongside `left` — it is one or the
   * other for all of them. */
  kept: LeftMatter[]
}

export type CommittalAdvice = FullCommittal | PartialCommittal | RestrictedCommittal

// The orders by name, singular and plural. Only conditional discharges can be several.
const SSO_NOUN: [string, string] = ['Suspended Sentence Order', 'Suspended Sentence Orders']
const CO_NOUN: [string, string] = ['Community Order', 'Community Orders']
const CD_NOUN: [string, string] = ['Conditional Discharge', 'Conditional Discharges']

/** What the Crown Court can do with an order that is left to it, and under what. */
const LEAVE_CO = {
  noun: CO_NOUN,
  short: 'CO',
}
const LEAVE_CD = {
  noun: CD_NOUN,
  short: 'CD',
}

/** What a matter says about the offences its order was made for. */
type MadeFor = 'title' | 'offences' | 'several' | 'route' | 'carries'

/** "a, b and c". */
export function listed(items: string[]): string {
  if (items.length < 2) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/** Titles with the repeats counted rather than repeated: an order made for two
 * offences of common assault is for "2x Common assault", not for "Common assault and
 * Common assault". Each title keeps the place it first appears in. */
export function tallied(titles: string[]): string[] {
  const counts = new Map<string, number>()
  for (const title of titles) counts.set(title, (counts.get(title) ?? 0) + 1)
  return [...counts].map(([title, n]) => (n > 1 ? `${n}x ${title}` : title))
}

/** The offences an order was made for, read as the result needs them. One
 * either-way or indictable offence among them is enough to carry the rest of the
 * case up, because the order is committed in respect of each of them; the summary
 * footing needs every one of them to be summary. */
function madeFor(offences: Offence[]): Pick<CommittalMatter, MadeFor> {
  const route = routeOf(offences)
  return {
    title: listed(tallied(offences.map((o) => o.title))),
    offences: offences.map((o) => o.title),
    several: offences.length > 1,
    route,
    carries: route === 'indictment',
  }
}

/** A suspended sentence order, community order or conditional discharge, which is one order however
 * many offences it was made for: each offence is an entry of its own, and every entry carries the order's one
 * court. So it is named once, for all of them. */
function oneOrder(entries: { id: number; court: OrderCourt | null; offence: Offence }[]): {
  court: OrderCourt | null
  id: number
  offences: Offence[]
} | null {
  if (entries.length === 0) return null
  return { court: entries[0].court, id: entries[0].id, offences: entries.map((e) => e.offence) }
}

/** The route a new offence gives. Small-value criminal damage is classed as either-way but
 * dealt with as summary, and cannot be committed under s.14 (Magistrates' Courts Act 1980,
 * ss.22 and 33). */
export const chargeRoute = (offence: Offence) => (isSmallValue(offence) ? 'summary' : committalRoute(offence))

/** Triable only on indictment, so that this court can only send it for trial. */
export const isIndictableOnly = (offence: Offence): boolean => offence.classification?.kind === 'indictable'

/** The charges this one has to be sent for trial with, under s.51(3) of the Crime and Disorder Act
 * 1998, if it is related to them. None where it could not be: there is nothing being sent, or it is
 * a summary offence punishable with neither imprisonment nor disqualification (s.51(11)). An
 * either-way offence is judged against the indictable-only ones, and a summary one against the
 * either-way offences going with them as well. */
export function couldGoWith(entry: ChargeEntry, all: ChargeEntry[]): CommittalName[] {
  if (undecided(entry)) return []
  const summary = summaryReach(entry.offence) !== null
  if (!summary && entry.offence.classification?.kind !== 'either_way') return []
  return named(all).filter(
    (c) =>
      c.id !== entry.id &&
      (isIndictableOnly(c.offence) ||
        (summary && c.offence.classification?.kind === 'either_way' && destination(c, all) === 'trial')),
  )
}

/** Where a charge goes: sent for trial, or dealt with as a conviction, whether that is here or on a
 * committal for sentence. Null until what settles it is answered. */
export function destination(entry: ChargeEntry, all: ChargeEntry[]): 'trial' | 'sentence' | null {
  if (undecided(entry)) return null
  if (isIndictableOnly(entry.offence)) return 'trial'
  if (couldGoWith(entry, all).length === 0 || entry.related === false) return 'sentence'
  if (entry.related == null || entry.pleaded == null) return null
  return entry.pleaded ? 'sentence' : 'trial'
}

/** The charges as changed, with whether one is related to others asked again wherever what was said no longer
 * answers it: a Yes, where one of those it was said of has gone, and a No, where there is now another. An
 * answer can itself bring a charge in among those another is asked about, or take it out, so this goes on until
 * nothing more changes. */
export function stillRelated(before: ChargeEntry[], after: ChargeEntry[]): ChargeEntry[] {
  const askedOf = (id: number, all: ChargeEntry[]): number[] => {
    const entry = all.find((c) => c.id === id)
    return entry ? couldGoWith(entry, all).map((c) => Number(c.key.replace('charge-', ''))) : []
  }
  for (let now = after; ; ) {
    const next = now.map((entry) => {
      if (entry.related == null) return entry
      const was = askedOf(entry.id, before)
      const is = askedOf(entry.id, now)
      const holds = entry.related
        ? was.length > 0 && was.every((id) => is.includes(id))
        : is.every((id) => was.includes(id))
      return holds ? entry : { ...entry, related: null, pleaded: null }
    })
    if (next.every((entry, i) => entry === now[i])) return now
    now = next
  }
}

/** Each charge with the name its card carries, numbered before any is left out. */
const named = <T extends ChargeEntry>(all: T[]): (T & CommittalName)[] =>
  all.map((c, i) => ({ ...c, key: `charge-${c.id}`, label: `Charge ${i + 1}`, title: c.offence.title }))

/** The charges sent for trial. */
export const sentForTrial = (all: ChargeEntry[]): SentName[] =>
  named(all)
    .filter((c) => destination(c, all) === 'trial')
    .map(({ key, label, title, offence }) => ({ key, label, title, related: !isIndictableOnly(offence) }))

/** What lets a new offence follow an order made for a summary offence under s.20(4)(a). Some
 * either-way offences are punishable with imprisonment in neither court. */
export function chargeReach(offence: Offence): SummaryReach | null {
  if (onlyFined(offence)) return drivingRule(offence) ? 'disqualification' : null
  return offence.classification?.kind === 'either_way' ? 'imprisonment' : summaryReach(offence)
}

/** Whether an offence raises the question of committing under s.14. One which carries only a fine in either
 * court does not, though it is triable either way: a Magistrates' Court can fine as much. */
export const raisesPowers = (offence: Offence): boolean => chargeRoute(offence) === 'indictment' && !onlyFined(offence)

/** What to do where a Crown Court order has to be committed to the Crown Court.
 *
 * Each prior-matter card already warns that its own Crown Court order is beyond
 * this court's powers. This collects those warnings into the instruction they add
 * up to, of which there are three kinds.
 *
 * Two rest on a Crown Court order made for an either-way or indictable offence,
 * which carries the rest of the case up under s.20(2). Where every new offence is
 * summary the instruction is complete: nothing could be committed in its own right,
 * so the whole case travels and this court's powers never come into it. Where one
 * is either-way or indictable it is not, because whether to commit that offence
 * under s.14 turns on a judgement only the bench can make.
 *
 * The third arises where every Crown Court order was made for a summary offence and
 * every new offence is summary too. Then s.20(4) lets only some offences follow it, and
 * the rest take no separate penalty. With an either-way new offence it is the second kind
 * again, on that narrower footing.
 *
 * An offence related to one sent for trial, and already pleaded guilty to, compels the case up as
 * well. It is the second kind again, s.18 taking the place of s.20(2) for that offence and carrying the rest under it.
 *
 * A charge the classification does not settle, being civil proceedings or enforcement, cannot go up with
 * the order, and takes no separate penalty as whatever else cannot. The order goes up all the same.
 *
 * Null where none arises: no charges, or nothing to send up. */
export function committalAdvice(
  all: ChargeEntry[],
  ssos: SsoEntry[],
  cos: CoEntry[],
  cds: CdEntry[],
  /** The charges and orders marked as taking no separate penalty, by key. */
  ticked: Set<string> = new Set(),
  /** What becomes of this court's own community order where it takes none. */
  coLeft: CoLeft | null = null,
): CommittalAdvice | null {
  const sent = sentForTrial(all)
  // Those the Defendant stands convicted of. With none, no order has been breached.
  const charges = named(all).filter((c) => destination(c, all) !== 'trial')
  // Everything is sent for trial. With no conviction there is no order to commit either: the Crown
  // Court has its own power over each once it convicts.
  if (charges.length === 0) {
    if (sent.length === 0) return null
    const order = (key: string, label: string, offences: Offence[]) => ({
      key,
      label,
      title: madeFor(offences).title,
      offences: offences.map((o) => o.title),
    })
    const left: LeftMatter[] = [
      ...(ssos.length > 0
        ? [
            {
              ...order(`sso-${ssos[0].id}`, SSO_LABEL, ssos.map((e) => e.offence)),
              noun: SSO_NOUN,
              short: 'SSO',
            },
          ]
        : []),
      ...(cos.length > 0 ? [{ ...order(`co-${cos[0].id}`, CO_LABEL, cos.map((e) => e.offence)), ...LEAVE_CO }] : []),
      ...dischargesOf(cds).map((d) => ({ ...order(`cd-${d.id}`, d.label, d.entries.map((e) => e.offence)), ...LEAVE_CD })),
    ]
    return { kind: 'full', matters: [], passed: [], barred: [], sent, carriers: [], ownMatters: [], charges: [], described: '', left }
  }
  const barred: CommittalName[] = charges
    .filter((c) => chargeRoute(c.offence) === null)
    .map((c) => ({ key: `charge-${c.id}`, label: c.label, title: c.offence.title }))
  const marked = new Set([...ticked, ...barred.map((c) => c.key)])
  const isRelated = (c: ChargeEntry) =>
    sent.length > 0 && c.related === true && c.pleaded === true && chargeRoute(c.offence) === 'indictment'

  const sso = oneOrder(ssos)
  const co = oneOrder(cos)
  // Of these there can be several, each for offences of its own.
  const discharges = dischargesOf(cds).map((d) => ({ ...oneOrder(d.entries)!, label: d.label, entry: d.entries[0] }))
  const matters: CommittalMatter[] = [
    ...(sso && sso.court === 'crown'
      ? [
          {
            key: `sso-${sso.id}`,
            label: SSO_LABEL,
            noun: SSO_NOUN,
            short: 'SSO',
            provision: {
              text: 'Paragraph 11(2) of Schedule 16 of the Sentencing Act 2020',
              href: SCH_16_PARA_11_2,
            },
            ...madeFor(sso.offences),
          },
        ]
      : []),
    ...(co && co.court === 'crown'
      ? [
          {
            key: `co-${co.id}`,
            label: CO_LABEL,
            noun: CO_NOUN,
            short: 'CO',
            provision: {
              text: 'Paragraph 24(2) of Schedule 10 of the Sentencing Act 2020',
              href: SCH_10_PARA_24_2,
            },
            ...madeFor(co.offences),
          },
        ]
      : []),
    ...discharges
      .filter((d) => d.court === 'crown')
      .map((d) => ({
        key: `cd-${d.id}`,
        label: d.label,
        noun: CD_NOUN,
        short: 'CD',
        provision: {
          text: 'Paragraph 5(4) of Schedule 2 of the Sentencing Act 2020',
          href: SCH_2_PARA_5_4,
        },
        ...madeFor(d.offences),
      })),
  ]

  // Nothing here compels the case up: no card raised the warning this collects.
  const eighteen = charges.some((c) => isRelated(c) && !marked.has(`charge-${c.id}`))
  if (matters.length === 0 && !eighteen) return null

  // This court's own orders, which would otherwise be sentenced here while the rest
  // of the case went up. Kept apart by kind, because what can be done with each
  // depends on which footing the committal turns out to rest on.
  const ownSso: CommittalName[] =
    sso && sso.court === 'magistrates'
      ? [{ key: `sso-${sso.id}`, label: SSO_LABEL, title: madeFor(sso.offences).title, offences: madeFor(sso.offences).offences }]
      : []
  const ownCo: CommittalName[] =
    co && co.court === 'magistrates'
      ? [{ key: `co-${co.id}`, label: CO_LABEL, title: madeFor(co.offences).title, offences: madeFor(co.offences).offences, co: coLeft, its: cos.map((e) => `co-${e.id}`) }]
      : []
  // An order for conditional discharge is for one offence (s.80(1)), so of those imposed together some
  // can be left running and the rest go.
  const ownCds: CommittalName[] = dischargesOf(cds)
    .filter((d) => d.entries[0].court === 'magistrates')
    .flatMap((d) => dividedBy(marked, d))
  const up = (n: { key: string }) => !marked.has(n.key)
  const passed: CommittalName[] = [
    ...charges.map((c) => ({ key: `charge-${c.id}`, label: c.label, title: c.offence.title })),
    ...ownSso,
    ...ownCo,
    ...ownCds,
  ].filter((n) => !up(n))

  // An order made for an either-way or indictable offence lets the whole of the rest
  // of the case travel up alongside it under s.20(2), as an offence committed under s.18 does. Without one the committal rests
  // on s.20(4) instead, which is a different and narrower instruction.
  const carriers = matters.filter((m) => m.carries)
  if (carriers.length === 0 && !eighteen) {
    // Section 20(4) applies where the order's offence is summary. An order whose offence the
    // classification leaves unsettled goes up on this footing too, being the narrower of the two.

    // Only an offence punishable with imprisonment or driving disqualification can
    // follow such an order. One that is not takes no separate penalty.
    const going = charges
      .map((c) => ({
        key: `charge-${c.id}`,
        label: c.label,
        title: c.offence.title,
        ownRight: chargeRoute(c.offence) === 'indictment',
        raises: raisesPowers(c.offence),
        reach: chargeReach(c.offence),
        related: false,
      }))
      .filter(up)

    // This court's own community order and conditional discharges, which s.20(4)
    // does not name. The Crown Court has a power of its own over each, but only once
    // the offender is before it having been committed for sentence — so only where
    // at least one new offence is going up. A committal of the Crown Court's order
    // alone is not that, and then they are this court's to deal with after all.
    const ownOrders: LeftMatter[] = [
      ...ownCo.filter(up).map((n) => ({ ...n, ...LEAVE_CO })),
      ...ownCds.filter(up).map((n) => ({ ...n, ...LEAVE_CD })),
    ]

    // An either-way offence raises the s.14 question, which settles what goes up with it as
    // well as the power it goes under.
    if (going.some((c) => c.raises)) {
      return { kind: 'partial', narrow: true, matters, passed, barred, sent, carriers, ownMatters: ownSso.filter(up), ownOrders, charges: going }
    }

    const committedForSentence = going.some((c) => c.reach !== null)

    return {
      kind: 'restricted',
      matters,
      passed,
      barred,
      sent,
      charges: going,
      // The one order of this court's that s.20(4) does name.
      ownSso: ownSso.filter(up),
      left: committedForSentence ? ownOrders : [],
      kept: committedForSentence ? [] : ownOrders,
    }
  }

  // Once something is being committed under s.20(2), this court's own orders can go
  // under it as well, so it is all dealt with together.
  const own = [...ownSso, ...ownCo, ...ownCds].filter(up)

  // The new offences, each with the route its classification allows.
  const going = charges.map((c) => ({
    key: `charge-${c.id}`,
    label: c.label,
    title: c.offence.title,
    route: chargeRoute(c.offence),
    raises: raisesPowers(c.offence),
    reach: chargeReach(c.offence),
    related: isRelated(c),
  })).filter(up)

  // An either-way or indictable new offence could be committed in its own right, so
  // the bench must decide whether this court's powers are sufficient for it — and
  // that decides which power the new offences travel under, and so what the Crown
  // Court can do with them. Not a judgement the tool can make, so it stops here and
  // says why.
  if (going.some((c) => c.raises || c.related)) {
    return {
      kind: 'partial',
      narrow: false,
      matters,
      passed,
      barred,
      sent,
      carriers,
      ownMatters: own,
      ownOrders: [],
      charges: going.map((c) => ({
        key: c.key,
        label: c.label,
        title: c.title,
        ownRight: c.route === 'indictment',
        reach: c.reach,
        related: c.related,
      })),
    }
  }

  return {
    kind: 'full',
    matters,
    passed,
    barred,
    sent,
    carriers,
    ownMatters: own,
    charges: going.map((c) => ({ key: c.key, label: c.label, title: c.title })),
    described: [
      ...(going.some((c) => c.route === 'summary') ? ['summary'] : []),
      ...(going.some((c) => c.route === 'indictment') ? ['non-imprisonable'] : []),
    ].join(' or '),
    left: [],
  }
}

/** Whether a committal result sends the whole of the sentencing to the Crown Court,
 * leaving nothing to sentence here and nothing for the bench still to decide. That
 * is the point at which the only thing left for this court is bail. */
export function committalIsWhole(advice: CommittalAdvice): boolean {
  return advice.kind !== 'partial'
}

/** How every committal is headed, wherever it is stated: everything goes, or what goes is named
 * with what takes no separate penalty. How the Defendant is held belongs to the first half. */
export interface CommittalHeading {
  title: string
  /** Said after everything else, as a sentence of its own. */
  after?: string
  /** What stands in place of both in the last result of all, which leaves it to its bullets to say what goes and what
   * takes no separate penalty. */
  final?: string
}

export function committalHeading(going: string[], passed: string[], sent: string[] = []): CommittalHeading {
  // Once each: every offence of a suspended sentence order carries the one label.
  const named = (labels: string[]) => listed([...new Set(labels)])
  if (going.length + passed.length === 0 && sent.length > 0)
    return { title: `Send ${named(sent)} to the Crown Court for trial` }
  const what = passed.length > 0 ? named(going) : sent.length > 0 ? 'all other sentencing' : 'all sentencing'
  const does = sent.length > 0 ? `Send ${named(sent)} for trial and commit` : 'Commit'
  const final = `${does} ${passed.length === 0 ? what : sent.length > 0 ? 'other sentencing' : 'sentencing'} to the Crown Court`
  // One discharge can be left running for some of its offences and go up for the rest, under one label, which then
  // cannot say which is which.
  if (passed.some((label) => going.includes(label))) return { title: final }
  return {
    title: `${does} ${what} to the Crown Court`,
    final,
    ...(passed.length > 0 ? { after: `No separate penalty for ${named(passed)}` } : {}),
  }
}

/** The heading as the last result has it. */
export const lastHeading = (heading: CommittalHeading): CommittalHeading =>
  heading.final === undefined ? heading : { title: heading.final }

/** The heading in one, with how the Defendant is held where that is known. */
export const headed = ({ title, after }: CommittalHeading, held = ''): string =>
  `${title}${held ? `, ${held}` : ''}${after ? `. ${after}` : ''}`

/** Which prior order something given no separate penalty is, by its key. A discharge then stays in
 * force, and a community order is revoked or stays in force as the bench says. Never a suspended
 * sentence order, which has to be dealt with in one of the ways the Act gives (Sch 16 para 13(1)). Null
 * for an offence. */
export const orderKept = (key: string): 'co' | 'cd' | null =>
  (/^(co|cd)-/.exec(key)?.[1] as 'co' | 'cd' | undefined) ?? null

/** The offences a discharge was imposed for, as those left running and those that are not. */
function dividedBy(marked: Set<string>, { label, entries }: Discharge): CommittalName[] {
  const kept = entries.filter((e) => marked.has(`cd-${e.id}`))
  const rest = entries.filter((e) => !kept.includes(e))
  const named = (its: CdEntry[]): CommittalName => ({
    key: `cd-${its[0].id}`,
    label,
    title: madeFor(its.map((e) => e.offence)).title,
    offences: its.map((e) => e.offence.title),
    its: its.map((e) => `cd-${e.id}`),
  })
  return [
    ...(kept.length > 0 ? [{ ...named(kept), apart: rest.length > 0 }] : []),
    ...(rest.length > 0 ? [named(rest)] : []),
  ]
}

/** The discharges left running, of those dealt with here: the offences marked as taking no separate penalty. */
export const dischargesKept = (cds: CdEntry[], marked: string[]): CommittalName[] =>
  dischargesOf(cds)
    .flatMap((d) => dividedBy(new Set(marked), d))
    .filter((n) => marked.includes(n.key))

/** What does not go up with the rest of a committal, and so takes no separate penalty: what the
 * bench has marked so, and what cannot go.
 * Where the powers question is still open, `alone` says it has been answered so that the
 * new offences go up only alongside the Crown Court's order, and under s.20(4). */
export function notCommitted(advice: CommittalAdvice, alone = false): CommittalName[] {
  const cannot: CommittalName[] =
    advice.kind === 'partial'
      ? alone && advice.narrow
        ? advice.charges.filter((c) => c.reach === null)
        : []
      : advice.kind === 'restricted'
        ? [...advice.charges.filter((c) => c.reach === null), ...advice.kept]
        : []
  // Together in the order they are named: the charges first, by number.
  const all = [...advice.passed, ...cannot]
  const charge = (n: CommittalName) => n.key.startsWith('charge-')
  return [
    ...all.filter(charge).sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true })),
    ...all.filter((n) => !charge(n)),
  ]
}

/** The orders the Crown Court made, as the pronouncement of a committal needs
 * them: which kind each is, what it was made for, and the provision it goes up
 * under. */
export function crownOrdersUp(matters: CommittalMatter[]): CrownOrderUp[] {
  return matters.map((m) => ({
    short: m.short,
    offences: m.offences,
    several: m.several,
    provision: m.provision.text,
  }))
}

export interface CrownOrderUp {
  /** "SSO" / "CO" / "CD". */
  short: string
  /** The offences the order was made for. */
  offences: string[]
  /** Made for more than one offence. */
  several: boolean
  /** The provision the order is committed under, as it is said. */
  provision: string
}
