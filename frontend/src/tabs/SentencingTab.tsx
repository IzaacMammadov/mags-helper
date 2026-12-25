import type { Category } from '../category'
import { useCallback, useEffect, useMemo, useState } from 'react'
import OffenceSearch from '../components/OffenceSearch'
import OffenceCard from '../components/OffenceCard'
import Preamble from '../components/Preamble'
import PurposesOfSentencing from '../components/PurposesOfSentencing'
import NoSeparatePenalty, { type NspItem } from '../components/NoSeparatePenalty'
import ConditionalDischarge from '../components/ConditionalDischarge'
import CommunityOrder from '../components/CommunityOrder'
import SuspendedSentence from '../components/SuspendedSentence'
import CommittalResult from '../components/CommittalResult'
import MissingAnswers from '../components/MissingAnswers'
import { useMissingMarks } from '../components/MissingMarks'
import type { AtStake } from '../components/Prospect'
import { borrowed } from '../analogous'
import { finedOnlyHere, isImprisonable, NO_DEFENDANT, NO_PRIOR, type DefendantAnswers, type PriorAnswers } from '../caseSentence'
import {
  type ChargeEntry,
  committalAdvice,
  committalIsWhole,
  type CommittalName,
  couldGoWith,
  destination,
  dischargesKept,
  isIndictableOnly,
  listed,
  notCommitted,
  sentForTrial,
  stillRelated,
  tallied,
} from '../committal'
import { powersShortcut, type Powers } from '../powersShortcut'
import { reportShortcut } from '../reportShortcut'
import { hospitalRoute, type RouteCharge } from '../hospitalRoute'
import {
  chargesMissing,
  chargeTarget,
  cdMissing,
  cdTarget,
  coMissing,
  coTarget,
  pleadedTarget,
  recordTarget,
  relatedTarget,
  ssoMissing,
} from '../missing'
import {
  asSaved,
  canResentence,
  cdsAsMade,
  dischargesOf,
  type CdCourt,
  type CdEntry,
} from '../breaches'
import {
  canRevoke,
  coAsMade,
  CO_LABEL,
  type CoCourt,
  type CoEntry,
  type CoLeft,
} from '../community'
import {
  addSsoEntry,
  moveSso,
  placeSso,
  removeSsoEntry,
  ssoAsMade,
  ssoOutcome,
  ssoTermAsked,
  SSO_LABEL,
  type SsoCourt,
  type SsoEntry,
  type SsoTerm,
} from '../sso'
import { convictedOf, withRecord } from '../minimum'
import { inSchedule14 } from '../dangerous'
import { byWorth, saidOf, type Together } from '../shopTheft'
import { useUpToDate } from '../upToDate'
import { askedOn, asHeard, AskedOnProvider, heardOf, type Card, type Heard } from '../saidOnce'
import { impossibleTarget, routeOf, type CrownFooting } from '../orders'
import { imposedFor } from '../components/CrownOrderNotice'
import { getOffence, lookupError } from '../api'
import type { Offence } from '../types'
import type { OutcomeFields } from '../seriousness'
import { SavedScope, useMarkInUse, useSaved, useSavedCounter } from '../saved'
import CommittalPronouncement from '../components/CommittalPronouncement'
import type { BailCharge } from '../bailLaw'
import SentencingDetermination from '../components/SentencingDetermination'
import Step, { Steps } from '../components/Step'

// The sections in the order they are worked through. Interacting with one folds
// away every section above it.
const COLLAPSIBLE = ['charges', 'sso', 'co', 'breaches'] as const
const ORDER = [...COLLAPSIBLE, 'nsp'] as const

/** "2 charges", or nothing at all where there are none to count — the summary line
 * names only what is actually before the court. */
function counted(n: number, one: string, many: string): string[] {
  return n > 0 ? [`${n} ${n === 1 ? one : many}`] : []
}

/** The same entries, with one of them for the offence as it now is. */
const withOffence = <T extends { id: number; offence: Offence }>(entries: T[], id: number, offence: Offence): T[] =>
  entries.map((e) => (e.id === id ? { ...e, offence } : e))

/** The names the prior matters' cards carry, for those there are. Only conditional discharges can be
 * several, and then the count sits on them: the conviction is a single event. */
const during = (there: boolean, label: string): string[] => (there ? [label] : [])

export default function SentencingTab() {
  // What the bench has entered is saved with the case, so it survives a refresh and
  // is there again on coming back from another case. What the cards work out from it
  // — outcomes, unanswered flags — is not: they report it afresh each time.
  const [given, saveEntries] = useSaved<ChargeEntry[]>('charges', [])
  const setEntries = (change: (prev: ChargeEntry[]) => ChargeEntry[]) =>
    saveEntries((prev) => stillRelated(prev, change(prev)))
  const [error, setError] = useState<string | null>(null)
  const nextId = useSavedCounter('charges.nextId')
  // Each charge's resolved starting point / range, reported by its card.
  const [outcomes, setOutcomes] = useState<Record<number, OutcomeFields>>({})
  // Charges (by id) whose guideline still has a question waiting to be answered.
  const [pending, setPending] = useState<Record<number, boolean>>({})
  // What was picked in categorising each offence, by the key of its matter.
  const [categories, setCategories] = useState<Record<string, Category[]>>({})
  // The same, for breaches this court can re-sentence — they carry a guideline
  // outcome of their own, just as a charge does.
  const [cdOutcomes, setCdOutcomes] = useState<Record<number, OutcomeFields>>({})
  const [cdPending, setCdPending] = useState<Record<number, boolean>>({})
  // What is said of the Defendant, and what the sentences set say of a Magistrates' Court's powers: given
  // in the sentencing sections, and held here because they settle what is sentenced.
  const [defendant, setDefendant] = useSaved<DefendantAnswers>('sentence.defendant', NO_DEFENDANT)
  const [answered, setPowers] = useSaved<Powers | null>('sentence.powers', null)
  const [declined, setDeclined] = useSaved<boolean>('sentence.shortcutDeclined', false)
  const [adjournPsr, setAdjournPsr] = useSaved<boolean | null>('sentence.adjournPsr', null)
  // Matters marked "no separate penalty" (by NspItem key) — any combination,
  // but never all of them: something has to carry the sentence.
  const [nsp, setNsp] = useSaved<string[]>('nsp', [])
  const [nspError, setNspError] = useState<string | null>(null)
  // What becomes of a community order all of which is marked so.
  const [coLeft, setCoLeft] = useSaved<CoLeft | null>('nsp.co', null)
  // The conditional discharges the charges above were committed during, which breaches them: one
  // entry for each offence they were imposed for.
  const [cdActive, setCdActive] = useSaved<boolean | null>('cd.active', null)
  const [savedCds, setCds] = useSaved<CdEntry[]>('cd.entries', [])
  const cds = useMemo(() => cdsAsMade(asSaved(savedCds)), [savedCds])
  const discharges = dischargesOf(cds)
  const cdLabel = (cd: CdEntry) => discharges.find((d) => d.id === cd.discharge)!.label
  const nextCdId = useSavedCounter('cd.nextId')
  // The community order still in force when the charges were committed. A further
  // offence does not breach the order, so this is a conviction during it.
  //
  // One entry for each offence the order was imposed for.
  const [coActive, setCoActive] = useSaved<boolean | null>('co.active', null)
  const [savedCos, setCos] = useSaved<CoEntry[]>('co.entries', [])
  const cos = useMemo(() => coAsMade(savedCos), [savedCos])
  const nextCoId = useSavedCounter('co.nextId')
  const [coOutcomes, setCoOutcomes] = useState<Record<number, OutcomeFields>>({})
  const [coPending, setCoPending] = useState<Record<number, boolean>>({})
  // The suspended sentence order the charges were committed during, which breaches
  // it. Its suspended term is the sentence at stake, so it needs no assessment.
  // Single, as the community order is, and for the same reason.
  const [ssoActive, setSsoActive] = useSaved<boolean | null>('sso.active', null)
  const [savedSsos, setSsos] = useSaved<SsoEntry[]>('sso.entries', [])
  const ssos = useMemo(() => ssoAsMade(savedSsos), [savedSsos])
  // What is done about it: given with the sentences, and held here because it goes when the order does.
  const [savedPrior, setPrior] = useSaved<PriorAnswers>('sentence.prior', NO_PRIOR)
  // A case begun before some of it was asked has nothing said of that.
  const prior = useMemo(() => ({ ...NO_PRIOR, ...savedPrior }), [savedPrior])
  const nextSsoId = useSavedCounter('sso.nextId')
  useUpToDate(given, saveEntries)
  useUpToDate(savedSsos, setSsos)
  useUpToDate(cos, setCos)
  useUpToDate(savedCds, setCds)
  // Each charge as what is said of the record leaves it.
  const charged = given.map((e) =>
    withRecord(e, {
      under21: defendant.adult21 === false,
      categories: pending[e.id] ? [] : (categories[`charge-${e.id}`] ?? []),
      during: ssoActive === true && given.length === 1 ? ssos.map((s) => s.offence) : [],
    }),
  )
  // And as what the goods in a theft from a shop were worth does: whether the thefts
  // were worth more than £200 together is said once for all of them.
  const [together, setTogether] = useSaved<Together | null>('charges.together', null)
  const { entries, worth } = byWorth(charged, (e) => categories[`charge-${e.id}`] ?? [], together)
  // Whether this court has convicted the Defendant of anything. Where every charge is sent for trial
  // the prior orders are the Crown Court's to deal with once it convicts, whichever court made them,
  // so what each was for is all that is asked.
  const convicted = entries.length === 0 || entries.some((e) => destination(e, entries) !== 'trial')
  // Picking an option in a section folds away every section above it — but not
  // the one being worked on. Counters, not flags, so it fires again if a panel is
  // reopened and the bench moves on once more.
  const [collapse, setCollapse] = useState({ charges: 0, sso: 0, co: 0, breaches: 0 })
  const workingOn = (section: 'sso' | 'co' | 'breaches' | 'nsp') => {
    const at = ORDER.indexOf(section)
    setCollapse((c) => {
      const next = { ...c }
      for (const [i, s] of COLLAPSIBLE.entries()) if (i < at) next[s] = c[s] + 1
      return next
    })
  }

  const recordOutcome = useCallback(
    (id: number, fields: OutcomeFields | null, isPending: boolean, picked: Category[] = []) => {
      setCategories((prev) => ({ ...prev, [`charge-${id}`]: picked }))
      setOutcomes((prev) => {
        if (!fields) {
          if (!(id in prev)) return prev
          const { [id]: _gone, ...rest } = prev
          return rest
        }
        return { ...prev, [id]: fields }
      })
      setPending((prev) =>
        Boolean(prev[id]) === isPending ? prev : { ...prev, [id]: isPending },
      )
    },
    [],
  )

  const recordCdOutcome = useCallback(
    (id: number, fields: OutcomeFields | null, isPending: boolean, picked: Category[] = []) => {
      setCategories((prev) => ({ ...prev, [`cd-${id}`]: picked }))
      setCdOutcomes((prev) => {
        if (!fields) {
          if (!(id in prev)) return prev
          const { [id]: _gone, ...rest } = prev
          return rest
        }
        return { ...prev, [id]: fields }
      })
      setCdPending((prev) =>
        Boolean(prev[id]) === isPending ? prev : { ...prev, [id]: isPending },
      )
    },
    [],
  )

  const recordCoOutcome = useCallback(
    (id: number, fields: OutcomeFields | null, isPending: boolean, picked: Category[] = []) => {
      setCategories((prev) => ({ ...prev, [`co-${id}`]: picked }))
      setCoOutcomes((prev) => {
        if (!fields) {
          if (!(id in prev)) return prev
          const { [id]: _gone, ...rest } = prev
          return rest
        }
        return { ...prev, [id]: fields }
      })
      setCoPending((prev) =>
        Boolean(prev[id]) === isPending ? prev : { ...prev, [id]: isPending },
      )
    },
    [],
  )

  // What each part of the page is still waiting on. Nothing can be said about the
  // case as a whole until all four lists are empty — and a part counts as answered
  // exactly when its own is, so what holds the result back and what the bench is
  // told is holding it back are the same thing. What each part needs is set out with
  // the function that lists it.
  // What is sent to the Crown Court for trial. Not one of the offences the Defendant is sentenced
  // for, so it is left out of everything asked about those.
  const sent = sentForTrial(entries)
  // Each offence as it is categorised, on whichever card: what the law fixes for it is asked on the first of them, and
  // said there holds for every other entry of the same offence.
  const cards: Card[] = [
    ...entries.filter((e) => destination(e, entries) === 'sentence').map((e) => ({ id: chargeTarget(e.id), offence: e.offence })),
    ...(convicted ? cos.filter(canRevoke).map((e) => ({ id: coTarget(e.id), offence: e.offence })) : []),
    ...(convicted ? cds.filter(canResentence).map((e) => ({ id: cdTarget(e.id), offence: e.offence })) : []),
  ]
  const on = askedOn(cards)
  const heard = JSON.stringify(heardOf(cards, on, [...given, ...savedSsos, ...savedCos, ...savedCds].map((e) => e.offence)))
  useEffect(() => {
    const said = JSON.parse(heard) as Heard
    saveEntries((prev) => asHeard(prev, said))
    setSsos((prev) => asHeard(prev, said))
    setCos((prev) => asHeard(prev, said))
    setCds((prev) => asHeard(prev, said))
  }, [heard, given, savedSsos, savedCos, savedCds, saveEntries, setSsos, setCos, setCds])
  const isSent = (id: number) => sent.some((c) => c.key === `charge-${id}`)
  const chargesTodo = chargesMissing(entries, pending, on)
  const ssoTodo = ssoMissing(ssoActive, ssos, convicted)
  const coTodo = coMissing(coActive, cos, coPending, convicted, on)
  const cdTodo = cdMissing(cdActive, cds, cdPending, convicted, on)
  const missing = [...chargesTodo, ...ssoTodo, ...coTodo, ...cdTodo]
  // The charges need one thing more than having nothing outstanding: to exist.
  const chargesAnswered = entries.length > 0 && chargesTodo.length === 0
  // Until they are answered that is all that is waited on: the questions about prior
  // orders are not on the page to be answered.
  const firstCharge = { key: 'charges', label: 'Charges', todo: 'add a charge.', target: 'charges', at: ['offence-search'] }
  useMissingMarks('tab', entries.length === 0 ? [firstCharge] : chargesAnswered ? missing : chargesTodo)
  const ssoAnswered = ssoTodo.length === 0
  const coAnswered = coTodo.length === 0
  const breachesAnswered = cdTodo.length === 0

  // Every charge is a matter that can take no separate penalty; the prior matters
  // join them. A charge whose guideline is still unanswered cannot be weighed yet,
  // but that is what chargesAnswered below holds the question back for — so no
  // charge is dropped from the list here.
  const chargeItems: NspItem[] = entries.map((entry, idx) => {
    // A charge with no guideline at all resolves no outcome. It is still a matter
    // the court can pass over, and it ranks last for want of a starting point,
    // exactly as a breach this court cannot re-sentence does.
    // Nor does one sent for trial, though it was categorised before that was known.
    const outcome = (!isSent(entry.id) && outcomes[entry.id]) || ([] as OutcomeFields)
    return {
      key: `charge-${entry.id}`,
      label: `Charge ${idx + 1} — ${entry.offence.title}`,
      fields: outcome,
      outcome,
    }
  })
  const sentencedItems = chargeItems.filter((item) => !sent.some((c) => c.key === item.key))
  const breachItems: NspItem[] =
    cdActive === true
      ? cds
          .map((cd) => {
            // A breach this court re-sentences carries a real outcome and is ranked
            // on it; one it cannot has none, so it ranks last. Guarded, so an outcome
            // reached while it was re-sentenceable here is not still claimed after an
            // answer has put it beyond this court.
            const outcome = canResentence(cd)
              ? (cdOutcomes[cd.id] ?? ([] as OutcomeFields))
              : []
            return {
              key: `cd-${cd.id}`,
              label: `${cdLabel(cd)} for ${cd.offence.title}`,
              fields: outcome,
              outcome,
              order: 'cd' as const,
            }
          })
      : []
  // One for each offence the order was imposed for: the suspended term passed for
  // it is the sentence it puts at stake, which is the outcome it carries.
  const ssoItems: NspItem[] =
    ssoActive === true
      ? ssos.map((sso) => {
          const outcome: OutcomeFields = ssoOutcome(sso)
          return {
            key: `sso-${sso.id}`,
            label: `${SSO_LABEL} for ${sso.offence.title}`,
            fields: outcome,
            outcome,
          }
        })
      : []
  const coItems: NspItem[] =
    coActive === true
      ? cos.map((co) => {
          // Only while this court can revoke it — see coAnswered.
          const outcome = canRevoke(co) ? (coOutcomes[co.id] ?? ([] as OutcomeFields)) : []
          return {
            key: `co-${co.id}`,
            label: `${CO_LABEL} for ${co.offence.title}`,
            fields: outcome,
            outcome,
            order: 'co' as const,
          }
        })
      : []
  // Where a Crown Court order has to go up and the rest of the case can go with it,
  // the three sections' separate warnings add up to one instruction. Only once all
  // three are answered, since it is the whole set of prior matters that decides it.
  const answeredAll = chargesAnswered && ssoAnswered && coAnswered && breachesAnswered
  const unmarked = answeredAll ? committalAdvice(entries, ssos, cos, cds) : null
  const goingUp = unmarked !== null
  const hereCharges: RouteCharge[] = entries
    // Numbered before anything is dropped, so each keeps the name its card carries.
    .map((entry, idx) => ({ entry, idx }))
    .filter(
      ({ entry }) =>
        // One sent for trial cannot be sentenced here at all.
        !isSent(entry.id),
    )
    .map(({ entry, idx }) => ({
      id: entry.id,
      label: `Charge ${idx + 1}`,
      offence: entry.offence,
      outcome: outcomes[entry.id] ?? ([] as OutcomeFields),
      minimum: entry.minimum,
    }))
  // Assumed from the sentencing ranges where they settle it, unless the bench declines that. Of
  // every charge: it comes before any is marked as taking no separate penalty.
  const shortcut = powersShortcut(hereCharges)
  // Whether the sentences are worked through though the case is going up, which they are only to
  // settle whether a Magistrates' Court's powers are sufficient.
  const workedThrough = unmarked?.kind === 'partial' && (shortcut === null || declined)
  // What can then be given no separate penalty: every charge, and what this court's own community order
  // and discharges were imposed for, but not a suspended sentence order, which has to be dealt with. The
  // Crown Court's are that court's to deal with. Whatever is marked does not go. Where the case
  // goes straight up nothing is asked of it, and any marks made before count for nothing.
  // Nor one with a minimum sentence, unless exceptional circumstances have been found for less.
  const [spared, setSpared] = useState<string[]>([])
  const least = entries.flatMap((e) =>
    e.minimum && !isSent(e.id) && !spared.includes(`charge-${e.id}`) ? [`charge-${e.id}`] : [],
  )
  const mine = (key: string) =>
    !(cos[0]?.court === 'crown' && key.startsWith('co-')) &&
    !cds.some((cd) => cd.court === 'crown' && key === `cd-${cd.id}`)
  const upItems = workedThrough
    ? [...sentencedItems, ...coItems, ...breachItems].filter(
        // Nor is there anything to say of what cannot go up in any event.
        (item) =>
          mine(item.key) && !least.includes(item.key) && !unmarked.passed.some((p) => p.key === item.key),
      )
    : []
  const upMarks = nsp.filter((key) => upItems.some((item) => item.key === key))
  // A community order is one order, however many offences it was for: it is kept back only where every
  // one of them is marked.
  const keptWhole = (keys: string[]) =>
    keys.filter((key) => !key.startsWith('co-') || cos.every((co) => keys.includes(`co-${co.id}`)))
  const wholeMarks = keptWhole(upMarks)
  const committal = goingUp
    ? committalAdvice(entries, ssos, cos, cds, new Set(wholeMarks), coLeft)
    : null

  // Whether the case is going up for a restriction order, and so which charges are
  // sentenced here. The answers that settle it are held here rather than in the
  // sections that ask them, because they decide what those sections are given.
  const wholeCase = committal !== null && committalIsWhole(committal)
  const powers = shortcut && !declined ? shortcut.powers : answered
  // With a Crown Court order taking the case up, the shortcut goes straight to the committal:
  // the Defendant's mental health is not asked about, and nothing said of it before counts.
  // Without it, only whether there is a disorder is asked, which bears on the sentence; what the
  // Mental Health Act opens is for the Crown Court.
  const straightUp = committal?.kind === 'partial' && shortcut !== null && !declined
  // Where a community order or more is very likely, whether to adjourn for a pre-sentence report comes first.
  // Of every charge and every order to be dealt with, as they are before any is marked as taking no separate
  // penalty.
  const early =
    answeredAll && !goingUp && hereCharges.length > 0
      ? reportShortcut(
          // The range for an analogous offence says nothing of this one.
          [
            ...hereCharges.filter((c) => !borrowed(c.offence) && isImprisonable(c.offence)),
            ...(cdActive === true ? cds : [])
              .filter((cd) => canResentence(cd) && !borrowed(cd.offence))
              .map((cd) => ({ label: `the original offence of ${cd.offence.title}`, outcome: cdOutcomes[cd.id] ?? ([] as OutcomeFields) })),
          ],
          [
            ...(ssoActive === true && ssos[0]?.court === 'magistrates' ? ['a Suspended Sentence Order'] : []),
            ...(coActive === true && cos.length > 0 && canRevoke(cos[0]) ? ['a Community Order'] : []),
          ],
        )
      : null
  // Nothing beyond that is reached until it is answered, nor where sentencing is adjourned: the rest is then
  // for the next hearing, and nothing said of it before counts.
  const atReport = early !== null && adjournPsr !== false
  const health: DefendantAnswers = straightUp || atReport
    ? { ...defendant, mental: false }
    : committal?.kind === 'partial'
      ? { ...defendant, mentalAct: false }
      : hereCharges.some((c) => isImprisonable(c.offence))
        ? defendant
        : // Only a charge punishable with imprisonment can be committed for a restriction order.
          { ...defendant, restriction: false }
  const behind = hereCharges.length > 0 && [
    ...(coActive === true ? cos.filter(canRevoke) : []),
    ...(cdActive === true ? cds.filter(canResentence) : []),
  ].some((order) => isImprisonable(order.offence))
  const hospital =
    chargesAnswered && ssoAnswered && coAnswered && breachesAnswered && !wholeCase
      ? hospitalRoute(health, powers, hereCharges, committal?.kind === 'partial', behind)
      : null

  // What cannot go up with a committal takes no separate penalty, so nothing is left here.
  // Going up for a restriction order, an either-way offence takes the rest with it whatever the
  // answer about this court's powers.
  // With a dangerous offender among them, everything goes under Section 20(2) beside that.
  const [dangerous, setDangerous] = useState<string[]>([])
  const passed = committal ? notCommitted(committal, powers === 'sufficient' && hospital === null && dangerous.length === 0) : []
  // Each of those orders is named once, for all of its offences.
  const passedOver = new Set(passed.flatMap(({ key, its }) => its ?? [key]))

  // Everything the Defendant is facing, for the bail decision: wherever each is dealt with.
  const stake: AtStake = {
    duringSso: ssoItems.length > 0,
    matters: [...chargeItems, ...ssoItems, ...coItems, ...breachItems]
      .filter(({ key }) => !passedOver.has(key))
      .map(({ key, label, fields }) => ({ key, label, fields })),
    indictableOnly: entries.flatMap((e, i) => (isIndictableOnly(e.offence) ? [`Charge ${i + 1}`] : [])),
    orderOffences: [
      ...(ssoActive === true ? ssos.map((s) => s.offence) : []),
      ...(coActive === true ? cos.map((co) => co.offence) : []),
      ...(cdActive === true ? cds.map((c) => c.offence) : []),
    ],
  }

  // Whether anything that is not passed over is punishable with imprisonment.
  const custodial = [
    ...entries.map((e) => ({ key: `charge-${e.id}`, offence: e.offence })),
    ...ssos.map((e) => ({ key: `sso-${e.id}`, offence: e.offence })),
    ...cos.map((e) => ({ key: `co-${e.id}`, offence: e.offence })),
    ...cds.map((e) => ({ key: `cd-${e.id}`, offence: e.offence })),
  ].some(({ key, offence }) => !passedOver.has(key) && isImprisonable(offence))

  // What can be given no separate penalty, which is asked wherever the sentences are worked
  // through and there is more than one matter, whether or not the case then goes up. Where it
  // goes straight up, or an order under section 37 or an adjournment for one takes the place of
  // any sentence, it is not.
  const nspItems = (goingUp
    ? upItems
    : hospital || atReport
      ? []
      : [...sentencedItems, ...coItems, ...breachItems]
  ).filter((item) => !least.includes(item.key))
  // Which has to be dealt with here whatever takes no separate penalty, so all the rest can.
  const ssoHere = (committal === null && ssoActive === true && ssos[0]?.court === 'magistrates') || least.length > 0
  const canChoose = answeredAll && (nspItems.length > 1 || (nspItems.length === 1 && ssoHere))
  // Which also retires any marks already made, or made on a matter that has since
  // gone to the Crown Court, so nothing above still carries the badge once it can no
  // longer be chosen.
  const marked = canChoose ? (committal ? wholeMarks : nsp).filter((key) => nspItems.some((item) => item.key === key)) : []
  // Going up, a community order is kept back whole or not at all: so too where it is the sentences that take the
  // case up, or a dangerous offender. The marks themselves are left as they were made, since another sentence can
  // bring the case back here.
  const [beyond, setBeyond] = useState(false)
  const coGoes = committal !== null || beyond || dangerous.length > 0
  const shownMarks = coGoes ? keptWhole(marked) : marked
  // A refusal is of what was marked, and of what there was to mark, at the time.
  const choices = [committal !== null, ...nspItems.map((item) => item.key), '|', ...shownMarks].join()
  useEffect(() => setNspError(null), [choices])

  function toggleNsp(key: string) {
    workingOn('nsp')
    // So whichever of its offences is ticked, all of them are.
    const its = coGoes && key.startsWith('co-') ? cos.map((co) => `co-${co.id}`) : [key]
    if (shownMarks.includes(key)) {
      setNsp(shownMarks.filter((n) => !its.includes(n)))
      setNspError(null)
      return
    }
    // Going up, it has to be a charge that is left: the orders follow one there.
    const left = nspItems.filter((item) => !its.includes(item.key) && !shownMarks.includes(item.key))
    if (!ssoHere && !left.some((item) => committal === null || item.key.startsWith('charge-'))) {
      setNspError(
        committal
          ? 'You cannot mark every charge as no separate penalty — at least one must be committed.'
          : 'You cannot mark every matter as no separate penalty — at least one must be sentenced.',
      )
      return
    }
        // Kept to what can still be chosen, so a mark left on a matter that has gone to
    // the Crown Court does not come back with it.
    setNsp([...shownMarks, ...its])
    setNspError(null)
  }

  async function handleSelect(code: string) {
    setError(null)
    try {
      const offence = await getOffence(code)
      const id = nextId()
      setEntries((prev) => [...prev, { id, offence }])
    } catch (e) {
      setError(lookupError(e, code))
    }
  }

  function remove(id: number) {
    setEntries((prev) => prev.filter((e) => e.id !== id))
    // Drop its outcome and its unanswered flag, so a removed charge cannot hold
    // the later sections back.
    recordOutcome(id, null, false)
    setPending((prev) => {
      if (!(id in prev)) return prev
      const { [id]: _gone, ...rest } = prev
      return rest
    })
    setNsp((prev) => prev.filter((n) => n !== `charge-${id}`))
    setNspError(null)
  }

  // Another offence of the one order: it joins the list, and takes the court the
  // order already has, since the court is the order's and not the offence's.
  function addSso(offence: Offence) {
    workingOn('sso')
    const id = nextSsoId()
    setSsos((prev) => addSsoEntry(prev, { id, offence, court: prev[0]?.court ?? null, custodialTerm: null }))
    setNspError(null)
  }

  // Asked once and set on every offence of the order.
  function setSsoCourt(court: SsoCourt) {
    workingOn('sso')
    setSsos((prev) =>
      prev.map((entry) => {
        const next = { ...entry, court }
        // Answering "Crown Court" retires any term already given, as answering
        // "no" retires the order itself — a term that is no longer asked must not
        // linger where it cannot be seen or changed. Asked from the same predicate
        // the card renders on, so the two cannot drift apart.
        return ssoTermAsked(next) ? next : { ...next, custodialTerm: null }
      }),
    )
  }

  function setSsoTerm(id: number, custodialTerm: SsoTerm) {
    setSsos((prev) => prev.map((e) => (e.id === id ? { ...e, custodialTerm } : e)))
  }

  const serveSso = (served: 'concurrent' | 'consecutive') => setSsos((prev) => placeSso(prev, served))

  function moveSsoTerm(id: number, to: number | 'own') {
    setSsos((prev) => moveSso(prev, id, to))
  }

  function removeSso(id: number) {
    workingOn('sso')
    setSsos((prev) => removeSsoEntry(prev, id))
    // With the last of its offences goes the order, and what was said of it.
    if (ssos.every((e) => e.id === id)) setPrior(NO_PRIOR)
    setNsp((prev) => prev.filter((n) => n !== `sso-${id}`))
    setNspError(null)
  }

  function answerSso(value: boolean) {
    workingOn('sso')
    setNspError(null)
    setSsoActive(value)
    // Answering "no" retires anything already entered.
    if (!value) {
      setNsp((prev) => prev.filter((n) => !n.startsWith('sso-')))
      setSsos([])
      setPrior(NO_PRIOR)
    }
  }

  function addCo(offence: Offence) {
    workingOn('co')
    const id = nextCoId()
    // The court is the order's, so an offence added to it takes the one already given.
    setCos((prev) => [...prev, { id, offence, court: prev[0]?.court ?? null }])
    setNspError(null)
  }

  function setCoCourt(court: CoCourt) {
    workingOn('co')
    setCos((prev) => prev.map((c) => ({ ...c, court })))
  }

  // Removing an offence takes its assessment with it, as answering "no" does.
  function removeCo(id: number) {
    workingOn('co')
    recordCoOutcome(id, null, false)
    setCos((prev) => prev.filter((c) => c.id !== id))
    if (cos.every((c) => c.id === id)) setCoLeft(null)
    setNsp((prev) => prev.filter((n) => n !== `co-${id}`))
    setNspError(null)
  }

  function answerCo(value: boolean) {
    workingOn('co')
    setNspError(null)
    setCoActive(value)
    // Answering "no" retires anything already entered.
    if (!value) {
      setNsp((prev) => prev.filter((n) => !n.startsWith('co-')))
      setCos([])
      setCoLeft(null)
      setCoOutcomes({})
      setCoPending({})
    }
  }

  // To a discharge already there, or as the first offence of another.
  function addCd(offence: Offence, discharge?: number) {
    workingOn('breaches')
    const id = nextCdId()
    // What has been said of the discharge holds for every offence it was imposed for.
    setCds((prev) => {
      const said = asSaved(prev).find((c) => c.discharge === discharge)
      return [
        ...prev,
        {
          id,
          discharge: discharge ?? id,
          offence,
          court: said?.court ?? null,
        },
      ]
    })
    setNspError(null)
  }

  const setCd = (discharge: number, patch: Partial<CdEntry>) =>
    setCds((prev) => asSaved(prev).map((c) => (c.discharge === discharge ? { ...c, ...patch } : c)))

  function setCdCourt(discharge: number, court: CdCourt) {
    workingOn('breaches')
    setCd(discharge, { court })
  }

  function removeCd(id: number) {
    workingOn('breaches')
    recordCdOutcome(id, null, false)
    setCdPending((prev) => {
      if (!(id in prev)) return prev
      const { [id]: _gone, ...rest } = prev
      return rest
    })
    setCds((prev) => prev.filter((c) => c.id !== id))
    setNsp((prev) => prev.filter((n) => n !== `cd-${id}`))
    setNspError(null)
  }

  function answerCd(value: boolean) {
    workingOn('breaches')
    setCdActive(value)
    setNspError(null)
    // Answering "no" retires any breaches that had been entered.
    if (!value) {
      setNsp((prev) => prev.filter((n) => !n.startsWith('cd-')))
      setCds([])
      setCdOutcomes({})
      setCdPending({})
    }
  }

  // What the charges and the orders together say of a committal, for the box on each order the Crown Court
  // made: one of them made for an either-way offence carries everything, whatever the rest were for.
  const footing: CrownFooting = {
    charges: entries
      .map((entry, i) => ({ entry, label: `Charge ${i + 1}`, offence: entry.offence }))
      .filter(({ entry }) => destination(entry, entries) !== 'trial'),
    carried:
      [
        { name: 'the SSO', entries: ssos },
        { name: 'the Community Order', entries: cos },
        // Of several, the one that carries is named as it is headed.
        ...discharges.map((d, i) => ({
          name: discharges.length > 1 ? `Conditional Discharge ${i + 1}` : 'the Conditional Discharge',
          entries: d.entries,
        })),
      ]
        .filter((o) => o.entries[0]?.court === 'crown' && routeOf(o.entries.map((e) => e.offence)) === 'indictment')
        .map((o) => imposedFor(o.name, o.entries.length, 'indictment'))[0] ?? null,
  }

  // Everything before the court, counted for the summary line: the charges, then the
  // prior matters that sit alongside them. Counted by the names their cards carry, so
  // the summary and the badges below it agree. Each count drops out entirely where
  // there is none of it, and there is no line at all until there is a charge: with none
  // the prior matters are not on the page either, though they are kept with the case.
  const summary =
    entries.length === 0
      ? []
      : [
          ...counted(entries.length, 'charge', 'charges'),
          ...during(ssos.length > 0, SSO_LABEL),
          ...during(cos.length > 0, CO_LABEL),
          ...during(
            discharges.length > 0,
            discharges.length > 1 ? `Conviction during ${discharges.length} CDs` : discharges[0]?.label,
          ),
        ]

  // The case counts as in progress once anything has been entered or answered, which
  // is what the switcher marks it by.
  const inUse =
    summary.length > 0 || ssoActive !== null || coActive !== null || cdActive !== null
  useMarkInUse('sentencing', inUse)

  // What bail is decided on where the case is committed whole: every charge is one
  // the Defendant has been convicted of — this is sentencing — and every one of them
  // is going to the Crown Court for sentence.
  const bailMatters: BailCharge[] = entries.map((e, i) => ({
    id: e.id,
    label: `Charge ${i + 1}`,
    offence: e.offence,
    convicted: !isSent(e.id),
    next: isSent(e.id) ? 'sent' : 'committed',
  }))

  // ---- What goes on to be sentenced here ----
  // Once everything above is answered, the sentence itself is worked through below —
  // unless the whole of it is going to the Crown Court, when bail is all that is left.
  const sentenceHere = entries.length > 0 && missing.length === 0 && !wholeCase
    const partial = committal?.kind === 'partial' ? committal : null
  const sentenceCharges = (hospital?.phase === 'detain' ? [] : hereCharges).filter(
    (c) => !marked.includes(`charge-${c.id}`) && !passedOver.has(`charge-${c.id}`),
  )
  // This court's own orders, so far as it deals with them itself: not where they are
  // marked no separate penalty, and not where they are going to the Crown Court.
  const sentenceSsos =
    ssoActive === true &&
    ssos.length > 0 &&
    ssos[0].court === 'magistrates' &&
    committal === null
      ? ssos
      : []
  const sentenceCos =
    coActive === true && committal === null
      ? cos
          .filter((co) => canRevoke(co) && !marked.includes(`co-${co.id}`))
          .map((entry) => ({ entry, outcome: coOutcomes[entry.id] ?? ([] as OutcomeFields) }))
      : []
  const sentenceCds =
    cdActive === true
      ? cds
          .map((entry) => ({ entry, label: cdLabel(entry), outcome: cdOutcomes[entry.id] ?? ([] as OutcomeFields) }))
          .filter(
            ({ entry }) =>
              canResentence(entry) &&
              !marked.includes(`cd-${entry.id}`) &&
              committal === null,
          )
      : []
  // A community order is revoked or left running as a whole, which it can be only where every offence it
  // was imposed for is marked: with any of them sentenced again it has come to an end, and the mark is on
  // that offence alone.
  const coMarked = cos.filter((co) => marked.includes(`co-${co.id}`))
  const coPassed = coMarked.length > 0 && coMarked.length === cos.length
  const nspNames: CommittalName[] = [
    ...entries.flatMap((e, i) =>
      marked.includes(`charge-${e.id}`) ? [{ key: `charge-${e.id}`, label: `Charge ${i + 1}`, title: e.offence.title }] : [],
    ),
    ...(coPassed
      ? [{ key: `co-${cos[0].id}`, label: CO_LABEL, title: listed(tallied(cos.map((co) => co.offence.title))), offences: cos.map((co) => co.offence.title), co: coLeft }]
      : coMarked.map((co) => ({ key: `offence-co-${co.id}`, label: CO_LABEL, title: co.offence.title }))),
    ...dischargesKept(cds, marked),
  ]
  // The orders brought to an end here, by everything each was imposed for.
  const revoking = {
    co:
      coActive === true && committal === null && cos.length > 0 && canRevoke(cos[0]) && !coPassed
        ? cos.map((co) => co.offence.title)
        : [],
    cds:
      cdActive === true && committal === null
        ? discharges
            .filter((d) => canResentence(d.entries[0]))
            .map((d) => d.entries.filter((cd) => !marked.includes(`cd-${cd.id}`)).map((cd) => cd.offence.title))
            .filter((offences) => offences.length > 0)
        : [],
  }

  // Where the charges are added from. It keeps one place on the page, under the
  // charges added so far — of which there may be none — so it does not jump about as
  // the list fills and empties. Its error sits alongside it.
  const search = (
    <div className="mh-search">
      <OffenceSearch
        onSelect={handleSelect}
        label={entries.length > 0 ? 'Add another charge' : 'Add a charge'}
      />

      <div aria-live="polite">
        {error && (
          <div className="mh-error" role="alert" tabIndex={-1}>
            <h2 className="mh-error__title">There is a problem</h2>
            <p>{error}</p>
          </div>
        )}
      </div>
    </div>
  )

    // Whether the sentence is worked through below, and the step that settles which
  // offences take no separate penalty, which belongs just ahead of it.
  const sentencing =
    sentenceHere &&
    (sentenceCharges.length + sentenceSsos.length + sentenceCos.length + sentenceCds.length > 0 ||
      partial !== null ||
      hospital !== null)
  const penaltyStep = canChoose ? (
    <NoSeparatePenalty
      items={nspItems}
      committing={committal !== null}
      selected={shownMarks}
      onToggle={toggleNsp}
      onClear={() => {
        workingOn('nsp')
        setNsp([])
        setNspError(null)
      }}
      error={nspError}
      coLeft={coLeft}
      onCoLeft={(value) => {
        workingOn('nsp')
        setCoLeft(value)
      }}
    />
  ) : null

  return (
    <>
      <h1 className="mh-h1">Adults Criminal Sentencing</h1>
      <p className="mh-lead">
        For use when guilt has been pleaded, indicated or adjudicated on all outstanding charges that a Defendant faces.
      </p>

      {/* Everything before the court, counted on one line under the title. */}
      {summary.length > 0 && <p className="mh-summary">{summary.join(' + ')}</p>}

      {/* The standing reference, side by side: each opens beneath the row. */}
      <div className="mh-refs">
        <Preamble />
        <PurposesOfSentencing />
      </div>

      <AskedOnProvider value={on}>
      <Steps>
      {/* Waited on while it is empty, as well as while a charge is uncategorised:
          nothing below can begin without one. */}
      <Step
        id="charges"
        title="Charges"
        phase="case"
        todo={entries.length === 0 ? 1 : chargesTodo.length}
      >

      {entries.map((entry, idx) => {
        const others = couldGoWith(entry, entries)
        const say = (answer: Partial<ChargeEntry>) =>
          setEntries((prev) => prev.map((e) => (e.id === entry.id ? { ...e, ...answer } : e)))
        return (
        <SavedScope key={entry.id} name={`charge-${entry.id}`}>
          <OffenceCard
            id={chargeTarget(entry.id)}
            offence={entry.offence}
            chargeNumber={idx + 1}
            onRemove={() => remove(entry.id)}
            onOffence={({ guidelineUrl, guidelineName, guidelineChosen, said }) =>
              say({ offence: { ...given[idx].offence, guidelineUrl, guidelineName, guidelineChosen, said } })
            }
            onOutcome={(fields, isPending, picked) => recordOutcome(entry.id, fields, isPending, picked)}
            noSeparatePenalty={marked.includes(`charge-${entry.id}`) || passedOver.has(`charge-${entry.id}`)}
            record={
              entry.offence.limits?.least !== 'second' || destination(entry, entries) === 'sentence'
                ? entry.asked?.map((question) => ({
                    question,
                    id: recordTarget(entry.id, question),
                    value: entry.record?.[question] ?? null,
                    onChange: (value: boolean) => say({ record: { ...entry.record, [question]: value } }),
                  }))
                : undefined
            }
            related={
              others.length > 0
                ? {
                    id: relatedTarget(entry.id),
                    to: others.map((c) => `${c.label} (${c.title})`).join(' or '),
                    value: entry.related ?? null,
                    onChange: (related) => say({ related, pleaded: null }),
                    pleaded: {
                      id: pleadedTarget(entry.id),
                      value: entry.pleaded ?? null,
                      onChange: (pleaded) => say({ pleaded }),
                    },
                  }
                : undefined
            }
            // Whether the weapon is a prohibited firearm is asked of what it was categorised as.
            forSentence={destination(entry, entries) === 'sentence' || entry.waiting === 'firearm'}
            impossibleId={impossibleTarget('charge', entry.id)}
            collapseSignal={collapse.charges}
          />
        </SavedScope>
        )
      })}

      {search}

      {entries.length === 0 && (
        <p className="mh-empty">
          No offences added yet. Search above to add the offences to be sentenced.
        </p>
      )}
      </Step>

      {/* Asked once the charges are answered: the questions are about the offences above.
          The three are independent of one another, so they are all asked at once rather than
          one unlocking the next. Their answers are saved with the case, so they are
          still there when another charge has been added and answered. */}
      {chargesAnswered && (
      <Step
        id="prior"
        title="Prior orders"
        phase="case"
        todo={ssoTodo.length + coTodo.length + cdTodo.length}
        bodyClass="mh-priors"
      >
      <SuspendedSentence
        entries={ssos}
        convicted={convicted}
        active={ssoActive}
        onActive={answerSso}
        onAdd={addSso}
        onRemove={removeSso}
        onOffence={(id, offence) => setSsos((prev) => withOffence(prev, id, offence))}
        onCourt={setSsoCourt}
        onTerm={setSsoTerm}
        onMove={moveSsoTerm}
        onServed={serveSso}
        footing={footing}
        collapseSignal={collapse.sso}
      />

      <CommunityOrder
        entries={cos}
        convicted={convicted}
        active={coActive}
        onActive={answerCo}
        onAdd={addCo}
        onRemove={removeCo}
        onOffence={(id, offence) => setCos((prev) => withOffence(prev, id, offence))}
        onCourt={setCoCourt}
        onOutcome={recordCoOutcome}
        footing={footing}
        collapseSignal={collapse.co}
      />

      <ConditionalDischarge
        entries={cds}
        convicted={convicted}
        active={cdActive}
        onActive={answerCd}
        onAdd={addCd}
        onRemove={removeCd}
        onOffence={(id, offence) => setCds((prev) => withOffence(prev, id, offence))}
        onCourt={setCdCourt}
        onOutcome={recordCdOutcome}
        footing={footing}
        collapseSignal={collapse.breaches}
      />
      </Step>
      )}

      {/* The result and the panel under it are about the case as a whole, and weigh
          the charges' outcomes against the prior matters' — so unlike the sections
          above they still wait on the charges, there being nothing to weigh without
          them. With no charges the run of sections simply ends the page. */}
      {entries.length > 0 && (
        <>
          {/* Closes the three sections off from the result and the panel below,
              which are about the case as a whole rather than a prior order. */}
          <hr className="mh-sep" />

          {/* Asked just before the sentence for each offence, so it is handed to the sections below
              to place there. Where nothing is sentenced here, it stands ahead of the result it
              bears on: whatever is marked does not go up. */}
          {!sentencing && penaltyStep}

          {committal && (
            <CommittalResult
              advice={committal}
              restriction={new Set(hospital?.restriction ? hospital.up.map((c) => `charge-${c.id}`) : [])}
              dangerous={dangerous}
            />
          )}

          {/* Bail, directly under the result that raises it: once the whole of the
              sentencing is going to the Crown Court, how the Defendant is held until
              then is all that is left for this court to decide. */}
          {committal && committalIsWhole(committal) && (
            <CommittalPronouncement
              advice={committal}
              matters={bailMatters}
              stake={stake}
              custodial={custodial}
              coAsked={marked.some((key) => key.startsWith('co-'))}
              onCoLeft={setCoLeft}
            />
          )}

          {/* The sentence itself: each offence by its guideline's steps, then the case
              as a whole, the result and the pronouncement. */}
          {sentencing && (
            <SentencingDetermination
              penaltyStep={penaltyStep}
              charges={sentenceCharges}
              // Shown among them where the sentences settle how the case goes up, though nothing
              // turns on theirs, and whether or not they can go with it.
              finable={hereCharges.filter(
                (c) =>
                  !isImprisonable(c.offence) &&
                  !finedOnlyHere(c.offence) &&
                  !marked.includes(`charge-${c.id}`) &&
                  !committal?.barred.some((b) => b.key === `charge-${c.id}`),
              )}
              spared={hereCharges.filter((c) => marked.includes(`charge-${c.id}`) || passedOver.has(`charge-${c.id}`))}
              bailCharges={entries}
              sent={sent}
              // Every charge dealt with here, those taking no separate penalty
              // included: a mark made further down does not change what the court has
              // power to do about the Defendant's mental health.
              hereCharges={hereCharges.map((c) => c.offence)}
              hospital={hospital}
              defendant={health}
              setDefendant={setDefendant}
              powers={powers}
              setPowers={setPowers}
              shortcut={shortcut}
              declined={declined}
              onDecline={setDeclined}
              early={early}
              categories={categories}
              adjournPsr={adjournPsr}
              setAdjournPsr={setAdjournPsr}
              prior={prior}
              setPrior={setPrior}
              ssos={sentenceSsos}
              cos={sentenceCos}
              cds={sentenceCds}
              duringSso={ssoActive === true && ssos.length > 0}
              coInForce={coActive === true}
              partial={partial}
              passed={committal ? passed : nspNames}
              revoking={revoking}
              stake={stake}
              convictedBefore={entries.some(convictedOf)}
              duringSchedule14={ssoActive === true && inSchedule14(ssos.map((s) => s.offence))}
              under15={dangerous}
              onDangerous={setDangerous}
              onSpared={setSpared}
              onBeyond={setBeyond}
              worth={{
                each: entries.flatMap((e, i) =>
                  worth.each.includes(`charge-${e.id}`) && !isSent(e.id)
                    ? [{ key: `charge-${e.id}`, label: `Charge ${i + 1}`, value: e.worthMore ?? null }]
                    : [],
                ),
                together:
                  worth.together.length > 0
                    ? {
                        keys: worth.together,
                        labels: entries.flatMap((e, i) => (worth.together.includes(`charge-${e.id}`) ? [`Charge ${i + 1}`] : [])),
                        value: saidOf(together, worth.together),
                      }
                    : null,
                onEach: (key, worthMore) =>
                  setEntries((prev) => prev.map((e) => (`charge-${e.id}` === key ? { ...e, worthMore } : e))),
                onTogether: (of, more) => setTogether({ of, more }),
              }}
            />
          )}
        </>
      )}

      {/* The one list of what is outstanding, at the foot of the page whatever the
          page has reached. */}
      <MissingAnswers />
      </Steps>
      </AskedOnProvider>
    </>
  )
}
