import type { Category } from '../category'
import { guardianAuthority, guardianNamed } from '../guardian'
import { healthBody, inSentence } from '../healthBody'
import { EXAMINATION_LAW } from '../bailConditions'
import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import AdjournReport, {
  ADJOURN_REPORT_ID,
  ADJOURN_REPORT_QUESTION,
  ADJOURN_REPORT_TODAY,
  REPORT_SHORTCUT_ID,
} from './AdjournReport'
import AncillarySection from './AncillarySection'
import BailDetermination from './BailDetermination'
import CommittalReport, { COMMITTAL_REPORT_ID } from './CommittalReport'
import CustodySection, { ActivatedCustody, EXEMPTION_TODO, exemptionId } from './CustodySection'
import Dangerousness, { DANGER_EARLIER, DANGER_ID, DANGER_RISK } from './Dangerousness'
import DrivingSection from './DrivingSection'
import HospitalCommittal, { detainedAction, safetyActions, heldWords, untilAdmitted } from './HospitalCommittal'
import InterimDisqualification from './InterimDisqualification'
import Law from './Law'
import MatterSentenceCard, { SettledCard } from './MatterSentenceCard'
import MedicalReport, { MEDICAL_REPORT_ID, MEDICAL_REPORT_QUESTION } from './MedicalReport'
import MentalHealthSection from './MentalHealthSection'
import { useMissingMarks } from './MissingMarks'
import type { AtStake } from './Prospect'
import MoneySection from './MoneySection'
import OrderSection from './OrderSection'
import { CO_LEFT_CHOICE } from './NoSeparatePenalty'
import SsoSentenceCard from './SsoSentenceCard'
import { breachesOrder, orderBroken } from '../breachOfOrder'
import { isDomestic } from '../domestic'
import { breachOf, clashOf, freshOf, turnsOnWhich, type FreshCharge } from '../ssoFresh'
import PronouncementSection from './PronouncementSection'
import RequirementList from './RequirementList'
import ResultBox, { type ResultAction } from './ResultBox'
import Section from './Section'
import ShopTheft, { TOGETHER_ID, WORTH_ID, type WorthQuestions } from './ShopTheft'
import { StepTodo } from './Step'
import TermsSection, { TERMS_ID, TERMS_QUESTION } from './TermsSection'
import { ancillaryContext, ancillaryGaps, ancillaryResult, dogExpenses, NO_ANCILLARY, type AncillaryAnswers } from '../ancillary'
import { getGuideline, guidelineKey } from '../api'
import type { BailCharge } from '../bailLaw'
import type { CdEntry } from '../breaches'
import { type DangerAnswers, dangerOf, kindsOf, NO_DANGER, showsEarlier, specifiedOf } from '../dangerous'
import type { Minimum } from '../minimum'
import { ofPrior } from '../shopTheft'
import {
  activates,
  assessCase,
  beyondAlone,
  type CustodyAnswers,
  type DefendantAnswers,
  fineGone,
  forCommittal,
  bearsOnPowers,
  isEitherWay,
  finedOnlyHere,
  firstTime,
  isImprisonable,
  lawful,
  finesPayable,
  longestOf,
  type MatterResult,
  type MoneyAnswers,
  newAtOnce,
  NO_CUSTODY,
  NO_MONEY,
  NO_ORDER,
  NO_PRIOR,
  type OrderAnswers,
  orderGaps,
  powersOf,
  type PriorAnswers,
  type SentenceMatter,
  ssoAction,
  ssoExtensions,
  ssoGap,
  ssoImposed,
  type TermItem,
  type Today,
  totalOf,
} from '../caseSentence'
import { IMPOSITION } from '../guidance'
import type { Shortcut } from '../powersShortcut'
import type { ReportShortcut } from '../reportShortcut'
import PowersFound from './PowersFound'
import PowersShortcut from './PowersShortcut'
import {
  type CommittalHeading,
  committalHeading,
  type CommittalName,
  crownOrdersUp,
  dischargesKept,
  lastHeading,
  headed,
  listed,
  orderKept,
  type PartialCommittal,
  type SentName,
  tallied,
} from '../committal'
import { CO_LABEL, type CoEntry } from '../community'
import { assessLicence, guidelineSays, NO_DRIVING, type DrivingAnswers, type LicenceMatter } from '../driving'
import { drivingActions } from '../drivingActions'
import { drivingRule } from '../drivingRules'
import { compensationGap, compensationSettled } from '../compensation'
import { dutyUnder } from '../excise'
import { fineQuestions } from '../fineQuestions'
import { pounds } from '../fines'
import { useInTurn } from '../inTurn'
import { reducible, sumOf } from '../means'
import type { HospitalRoute } from '../hospitalRoute'
import { orderOpen, placePicked } from '../hospitalRoute'
import { commit, leave, noPenalty, send } from '../committalActions'
import type { Missing } from '../missing'
import { notification, type Convicted, type Disposal } from '../notification'
import { factKey, ordinal, pronounce, type BailDecision, type Details } from '../pronouncement'
import { filled, imposed, keptTo, onlyFor, withoutPunishment, type Span } from '../requirements'
import { useSaved } from '../saved'
import {
  BANDS,
  beforePlea,
  CO_LEVELS,
  type CoLevel,
  custodyFor,
  daysBefore,
  formatMonths,
  isPastLine,
  type MatterSentence,
  NO_SENTENCE,
  sayPick,
} from '../sentence'
import { LAW, LIMIT_MONTHS, MIN_SUSPENDED_DAYS, monthsToDays } from '../sentencingLaw'
import { bySeriousness, type OutcomeFields } from '../seriousness'
import { formatTerm, ssoRuns, ssoTotal, SSO_LABEL, termDays, type SsoEntry } from '../sso'
import type { GuidelineFactors, Offence } from '../types'

/** In the order they are sentenced in, which is the order No separate penalty lists them in. */
const mostSeriousFirst = <T extends { matter: SentenceMatter }>(list: T[]) =>
  [...list].sort(bySeriousness((r) => r.matter.outcome))

/** Every guideline the matters rest on, by offence and which applies to it: the guideline once it has
 * arrived, null where there is none or it could not be had, and absent while it is
 * still on its way. */
function useGuidelines(offences: Offence[]): Record<string, GuidelineFactors | null> {
  const [held, setHeld] = useState<Record<string, GuidelineFactors | null>>({})
  const wanted = new Map(offences.filter((o) => o.guidelineUrl).map((o) => [guidelineKey(o), o]))
  const key = [...wanted.keys()].sort().join(',')
  const latest = useRef(wanted)
  useEffect(() => {
    latest.current = wanted
  })
  useEffect(() => {
    let cancelled = false
    for (const [at, offence] of latest.current) {
      getGuideline(offence)
        .then((g) => {
          if (!cancelled) setHeld((prev) => (at in prev ? prev : { ...prev, [at]: g }))
        })
        .catch(() => {
          if (!cancelled) setHeld((prev) => (at in prev ? prev : { ...prev, [at]: null }))
        })
    }
    return () => {
      cancelled = true
    }
  }, [key])
  return held
}

/** What a committal sends up, and under which power. */
interface CommittalPlan {
  /** Committed because an extended sentence would be available, the Defendant being dangerous. */
  s15: { label: string; title: string }[]
  /** Committed in their own right, a Magistrates' Court's powers being insufficient. */
  s14: { label: string; title: string }[]
  /** Of those, the ones related to an offence sent for trial, which go under section 18 where the
   * powers are sufficient. */
  s18: { label: string; title: string }[]
  /** Committed alongside, to be dealt with within those powers. */
  s20: { label: string; title: string }[]
  /** Given no separate penalty, marked so or there being no power to commit them. */
  passed: CommittalName[]
  /** The power the second go under as things stand, and the one that would be used were the
   * powers sufficient. */
  alongside: { text: string; href: string }
  ifSufficient: { text: string; href: string }[]
}

/** The step that holds each offence's own card. */
const OFFENCES_ID = 'sentence-offences'

const TARGET = {
  mental: 'sentence-mental',
  custody: 'sentence-custody',
  order: 'sentence-order',
  money: 'sentence-money',
  driving: 'sentence-driving',
  ancillary: 'sentence-ancillary',
  bail: 'sentence-bail',
}

const SHORTCUT_ID = 'sentence-shortcut'
const INTERIM_ID = 'sentence-interim'
/** The step bail is decided in, which stands in the target for it. */
const BAIL_ID = 'bail'

/** Cleared whenever an answer above them changes what they were given for. */
const NO_ADMISSION = {
  requestInformation: null,
  informationFrom: null,
  reportImpracticable: null,
  reportSuspicion: null,
  reportWithin: null,
  hospitalName: null,
  admitToday: null,
  safety: null,
  safetyName: null,
}

/** What hangs on each answer of the Mental Health questions, cleared when it changes. */
const AFTER_EVIDENCE = {
  withoutEvidence: null,
  restriction: null,
  hospitalUntil: null,
  withoutHospital: null,
  hospitalWithin: null,
  guardianWilling: null,
  guardianKind: null,
  guardianName: null,
  requestGuardian: null,
  guardianFrom: null,
  ...NO_ADMISSION,
}
const AFTER_DOCTORS = { hospitalEvidence: null, ...AFTER_EVIDENCE }
const AFTER_METHOD = { hospitalDoctors: null, medicalReport: null, ...AFTER_DOCTORS }
const AFTER_ACT = { hospitalSuitable: null, guardianshipSuitable: null, ...AFTER_METHOD }
const AFTER_MENTAL = { mentalAct: null, ...AFTER_ACT }

/** The sentence, worked through from the offences as categorised above to the words
 * said in court.
 *
 * Everything above this on the page settles what is before the court and where each
 * guideline starts. This takes it from there in the order a sentencing exercise
 * runs: what is done about the orders the offences were committed during; each
 * offence's own sentence, by its guideline's steps; whether the court passes
 * sentence at this hearing, adjourns for a report or commits to the Crown Court;
 * then the parts of the sentence that belong to the case as a whole — how custodial
 * terms run and whether they are suspended, the order of requirements, what is to be
 * paid, the licence, the ancillary orders — and last the result and the
 * pronouncement.
 *
 * Its answers are saved with the case. What it works out from them — totals,
 * limits, what is missing — is worked out afresh each time, here, so every section
 * reads from the one assessment and none can disagree with another. */
export default function SentencingDetermination({
  penaltyStep,
  charges,
  finable,
  spared,
  bailCharges,
  sent,
  hereCharges,
  hospital,
  defendant,
  setDefendant,
  powers: held,
  setPowers,
  shortcut,
  declined,
  onDecline,
  early,
  categories,
  adjournPsr,
  setAdjournPsr,
  prior: priorGiven,
  setPrior,
  ssos,
  cos,
  cds,
  duringSso,
  coInForce,
  partial,
  passed,
  revoking,
  stake,
  convictedBefore,
  duringSchedule14,
  under15,
  onDangerous,
  onSpared,
  onBeyond,
  worth,
}: {
  /** The step that settles which offences take no separate penalty, where there is
   * more than one matter to choose between. Placed just before the sentence for each
   * offence. */
  penaltyStep?: React.ReactNode
  /** The charges this court is to consider, each with what its categorisation
   * resolved to. Those marked no separate penalty are left out by the caller. */
  charges: { id: number; label: string; offence: Offence; outcome: OutcomeFields; minimum?: Minimum }[]
  /** Those not punishable with imprisonment, whether or not they are among these. */
  finable: { id: number; label: string; offence: Offence; outcome: OutcomeFields }[]
  /** The charges taking no separate penalty here, for which the licence is dealt with all the same. */
  spared: { id: number; label: string; offence: Offence; outcome: OutcomeFields }[]
  /** Every charge before the court, whether or not it is sentenced here, for the
   * bail decision. */
  bailCharges: { id: number; offence: Offence }[]
  /** The charges sent for trial, whatever becomes of the rest. */
  sent: SentName[]
  /** The offences charged that this court deals with, whether or not they take a
   * separate penalty. */
  hereCharges: Offence[]
  /** Where each offence goes once the case is going up for a restriction order. Null
   * where it is not. Its charges for this court are already among `charges`. */
  hospital: HospitalRoute | null
  /** The answers about the Defendant, and whether this court's powers are sufficient:
   * held by the page, since they settle which charges are sentenced here at all. */
  defendant: DefendantAnswers
  setDefendant: Dispatch<SetStateAction<DefendantAnswers>>
  powers: 'sufficient' | 'insufficient' | null
  setPowers: Dispatch<SetStateAction<'sufficient' | 'insufficient' | null>>
  /** What the sentencing ranges say of those powers, which `powers` then already holds unless
   * the bench has declined it. */
  shortcut: Shortcut | null
  declined: boolean
  onDecline: (declined: boolean) => void
  /** What makes a community order or more very likely from the start, where something does: whether to
   * adjourn for a pre-sentence report is then asked first, and not again. */
  early: ReportShortcut | null
  /** What was picked in categorising each offence, by the key of its matter. */
  categories: Record<string, Category[]>
  /** Whether sentencing is adjourned for a pre-sentence report, wherever it is asked. */
  adjournPsr: boolean | null
  setAdjournPsr: (adjourn: boolean) => void
  /** What is done about the suspended sentence order, held by the page, which clears it with the order. */
  prior: PriorAnswers
  setPrior: Dispatch<SetStateAction<PriorAnswers>>
  /** The suspended sentence order, where this court made it and deals with it:
   * the offences it was made for. Empty where there is none to deal with. */
  ssos: SsoEntry[]
  /** The community order, where this court made it and it is before the court. */
  cos: { entry: CoEntry; outcome: OutcomeFields }[]
  /** The conditional discharges this court can re-sentence. */
  /** The offences conditional discharges were imposed for, where they are dealt with here, each
   * with how its discharge is named. */
  cds: { entry: CdEntry; label: string; outcome: OutcomeFields }[]
  /** The offences were committed while a suspended sentence order was in force, whichever court made it. */
  duringSso: boolean
  /** A community order is in force, so the Defendant has been convicted before. */
  coInForce: boolean
  /** The whole case is going to the Crown Court with an order that court made, and
   * what is left to decide is the power the new offences are committed under. */
  partial: PartialCommittal | null
  /** What takes no separate penalty: marked so, or there being no power to commit it with the rest. */
  passed: CommittalName[]
  /** The orders this court brings to an end, by the offences each was imposed for: not one given no
   * separate penalty, which is left as it is. */
  revoking: { co: string[]; cds: string[][] }
  /** Everything the Defendant is facing, for the bail decision. */
  stake: AtStake
  /** What was asked of the record shows an earlier conviction. */
  convictedBefore: boolean
  /** The offences were committed during a suspended sentence for one listed in Schedule 14 of the Sentencing Act 2020. */
  duringSchedule14: boolean
  /** The charges that go up under section 15 because the Defendant is dangerous, which take everything else with them;
   * and told which they are. */
  under15: string[]
  onDangerous: (keys: string[]) => void
  /** Told which charges have been found to have exceptional circumstances for less than their minimum sentence, and so
   * need not be given one. */
  onSpared: (keys: string[]) => void
  /** Whether the sentences take the case up by themselves, being beyond a Magistrates’ Court’s powers. */
  onBeyond: (beyond: boolean) => void
  /** What can be asked of the thefts from a shop. */
  worth: WorthQuestions
}) {
  const [setOut, setSentences] = useSaved<Record<string, MatterSentence>>('sentence.matters', {})
  const [custody, setCustody] = useSaved<CustodyAnswers>('sentence.custody', NO_CUSTODY)
  const [orderGiven, setOrder] = useSaved<OrderAnswers>('sentence.order', NO_ORDER)
  const [money, setMoney] = useSaved<MoneyAnswers>('sentence.money', NO_MONEY)
  const [driving, setDriving] = useSaved<DrivingAnswers>('sentence.driving', NO_DRIVING)
  const [ancillary, setAncillary] = useSaved<AncillaryAnswers>('sentence.ancillary', NO_ANCILLARY)
  const [psrToday, setPsrToday] = useSaved<boolean | null>('sentence.psrToday', null)
  const [committalPsr, setCommittalPsr] = useSaved<boolean | null>('sentence.committalPsr', null)
  const [interim, setInterim] = useSaved('sentence.interim', false)
  const [details, setDetails] = useSaved<Details>('sentence.details', {})
  const [danger, setDanger] = useSaved<DangerAnswers>('sentence.dangerous', NO_DANGER)
  // Reported by the bail decision below; not saved, since bail saves its own answers
  // and reports afresh from them.
  const [bail, setBail] = useState<BailDecision | null>(null)
  const reportBail = useCallback((decision: BailDecision | null) => setBail(decision), [])

  const committalOnly = partial !== null
  const dangerous = under15.length > 0
  // Nothing past that first question is reached until it is answered, nor where sentencing is adjourned.
  const atReport = early !== null && adjournPsr !== false
  // This court's own orders are dealt with by the Crown Court wherever the case is
  // going there, so nothing is asked about them here.
  const ordersAway = committalOnly || (hospital !== null && hospital.phase !== 'order')
  // This court makes the hospital or guardianship order, which takes the place of any sentence.
  const ordering = hospital?.phase === 'order'
  // With a hospital or guardianship order made here, what the community order was imposed for goes into it, and so does what each
  // discharge was, where it is punishable with imprisonment. The rest of the discharges are left, and the suspended
  // sentence is adjourned without a date.
  const adjournSso = ordering && ssos.length > 0
  const cdsLeft = ordering
    ? dischargesKept(
        cds.map((cd) => cd.entry),
        cds.filter((cd) => !isImprisonable(cd.entry.offence)).map((cd) => `cd-${cd.entry.id}`),
      )
    : []
  // Under section 43, the charges handed here are only those that stay.
  const detaining = hospital?.phase === 'detain'
  // Or nothing is sentenced or committed today, while a hospital is found.
  const awaitingHospital = hospital?.phase === 'adjourn'
  // With a request for information about which hospitals could take the Defendant.
  // Section 39 is for a court minded to make a hospital order, which is so on each of
  // these — but not where a report is wanted with guardianship in mind.
  const mayRequest =
    hospital?.awaiting === 'place' ||
    hospital?.awaiting === 'crownPlace' ||
    (hospital?.awaiting === 'reportPlace' && hospital.order === 'hospital')
  // Hospital detention under section 35 is sought without the one doctor's evidence it
  // needs, so the adjournment is for that one report. Every other is for the two which a
  // hospital or guardianship order needs, but for the one on the Defendant's condition where neither is in view.
  const forDetention = defendant.reportImpracticable === true && defendant.reportSuspicion === false
  const requesting = mayRequest && defendant.requestInformation === true
  const informant = healthBody(defendant.informationFrom)
  // Or about who could be guardian.
  const askingAuthority = hospital?.awaiting === 'guardian' && defendant.requestGuardian === true
  const authority = guardianAuthority(defendant.guardianFrom)
  // The Defendant goes to a hospital, on an order made here or a committal under section
  // 43 — which stays open until this court's powers are found insufficient.
  const admitting =
    hospital !== null &&
    hospital.place === 'hospital' &&
    ((hospital.phase === 'order' && hospital.order === 'hospital') || hospital.phase === 'detain' || hospital.phase === 'decide' || hospital.remand)
  // Nothing is concluded from those questions until the last of them is answered.
  const admissionSettled =
    !admitting ||
    ((defendant.hospitalName ?? '').trim() !== '' &&
      (defendant.admitToday === true ||
        (defendant.admitToday === false &&
          placePicked(defendant.safety) &&
          (defendant.safetyName ?? '').trim() !== '')))
  // Whether this court's powers are sufficient settles the section wherever there is an
  // either-way offence to commit.
  const powersAsked =
    !awaitingHospital && !ordering && (committalOnly || (hospital !== null && hospital.weighed))
  // The ranges answer it, so neither it nor the sentence it would turn on is asked.
  const skipping = powersAsked && shortcut !== null && !declined

  // ---- What there is to sentence ----
  const ssoTerm = useMemo(() => {
    if (ssos.length === 0) return null
    const total = ssoTotal(ssos)
    if (!total) return null
    return {
      days: total.parts.reduce((sum, p) => sum + termDays(p), 0),
      unit: total.sum?.unit ?? null,
      text: total.sum ? formatTerm(total.sum) : listed(total.parts.map(formatTerm)),
      runs: ssoRuns(ssos).map((run) =>
        run.map((s) => ({ key: `sso-${s.id}`, title: s.offence.title, text: s.custodialTerm ? formatTerm(s.custodialTerm) : '' })),
      ),
      longest: Math.max(...ssos.map((s) => (s.custodialTerm ? termDays(s.custodialTerm) : 0))),
    }
  }, [ssos])

  // What the community order and each conditional discharge were imposed for, as they are named.
  const discharges = [...new Set(cds.map((cd) => cd.entry.discharge))].map((id) => {
    const its = cds.filter((cd) => cd.entry.discharge === id)
    return {
      id,
      label: its[0].label,
      title: listed(tallied(its.map((cd) => cd.entry.offence.title))),
      several: its.length > 1,
      offences: its.map((cd) => cd.entry.offence.title),
    }
  })
  // This court's own orders, as they are named where the case goes up without one of the Crown Court's.
  const ownOrders: CommittalName[] = [
    ...(ssos.length > 0
      ? [
          {
            key: `sso-${ssos[0].id}`,
            label: SSO_LABEL,
            title: listed(tallied(ssos.map((s) => s.offence.title))),
            offences: ssos.map((s) => s.offence.title),
          },
        ]
      : []),
    // The community order by everything it was imposed for: it goes as one, whichever of them is marked.
    ...(cos.length > 0
      ? [{ key: `co-${cos[0].entry.id}`, label: CO_LABEL, title: listed(tallied(revoking.co)), offences: revoking.co }]
      : []),
    ...discharges.map((d) => ({ key: `cd-${d.id}`, label: d.label, title: d.title, offences: d.offences })),
  ]

  const severalThefts = [...cos, ...cds].filter((o) => o.entry.offence.limits?.shopTheft).length > 1
  const matters: SentenceMatter[] = [
    ...charges.map((c) => ({
      key: `charge-${c.id}`,
      kind: 'charge' as const,
      label: c.label,
      offence: firstTime(c.offence, setOut[`charge-${c.id}`]),
      outcome: c.outcome,
      categories: categories[`charge-${c.id}`],
      // Nothing turns on it where all that is settled is what the case is committed under.
      minimum: powersAsked ? undefined : c.minimum,
    })),
    // The community order is revoked, and what it and each discharge were imposed for sentenced with
    // the rest.
    ...(!ordersAway
      ? cos.map((co) => ({
          key: `co-${co.entry.id}`,
          kind: 'co' as const,
          label: CO_LABEL,
          offence: ofPrior(co.entry.offence, categories[`co-${co.entry.id}`], severalThefts),
          outcome: co.outcome,
          categories: categories[`co-${co.entry.id}`],
        }))
      : []),
    ...(ordersAway
      ? []
      : cds.filter((cd) => !ordering || isImprisonable(cd.entry.offence)).map((cd) => ({
          key: `cd-${cd.entry.id}`,
          kind: 'cd' as const,
          label: cd.label,
          offence: ofPrior(cd.entry.offence, categories[`cd-${cd.entry.id}`], severalThefts),
          outcome: cd.outcome,
          categories: categories[`cd-${cd.entry.id}`],
        }))),
  ]

  // The offences committed under section 43, and alongside them. Their sentence is still worked through
  // where the powers question turned on it, so that answer can be seen and changed.
  const committed: SentenceMatter[] = detaining
    ? [...hospital.going, ...hospital.here.filter((c) => finedOnlyHere(c.offence))].map((c) => ({
        key: `charge-${c.id}`,
        kind: 'charge' as const,
        label: c.label,
        offence: c.offence,
        outcome: c.outcome,
        categories: categories[`charge-${c.id}`],
      }))
    : []

  const byCode = useGuidelines([...committed, ...matters].map((m) => m.offence))
  const guidelines = Object.fromEntries([...committed, ...matters].map((m) => [m.key, byCode[guidelineKey(m.offence)] ?? null]))
  const loading = (m: SentenceMatter) => Boolean(m.offence.guidelineUrl) && !(guidelineKey(m.offence) in byCode)

  const sentences = Object.fromEntries([
    ...Object.entries(setOut),
    ...matters.flatMap((m) =>
      setOut[m.key] ? [[m.key, lawful(m.offence, setOut[m.key], m.kind === 'charge' && finedOnlyHere(m.offence))]] : [],
    ),
  ]) as Record<string, MatterSentence>
  const excepted = Object.keys(setOut).filter((key) => setOut[key].exceptional === true).join()
  useEffect(() => onSpared(excepted.split(',').filter(Boolean)), [onSpared, excepted])

  // What is done about a suspended sentence turns on how serious the new offences are, on which their own
  // sentences bear. One taking no separate penalty does not say whether it requires custody.
  const newCharges: FreshCharge[] = [
    ...matters
      .filter((m) => m.kind === 'charge')
      .map((m) => ({
        key: m.key,
        label: m.label,
        disposal: beforePlea(sentences[m.key] ?? NO_SENTENCE)?.disposal ?? null,
        passed: false,
      })),
    ...passed.filter((p) => p.key.startsWith('charge-')).map((p) => ({ key: p.key, label: p.label, disposal: null, passed: true })),
  ].sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true }))
  // Only those committed during the order bear on it. Which they are is asked where it matters.
  const whichAsked = turnsOnWhich(newCharges)
  const during = whichAsked ? newCharges.filter((c) => priorGiven.ssoDuring.includes(c.key)) : newCharges
  const fresh = freshOf(during)
  // As the card shows it, and as it counts: nothing follows from an answer that cannot stand beside the
  // sentences of those charges.
  const priorShown: PriorAnswers = {
    ...priorGiven,
    ssoBreach: during.length === 0 ? null : breachOf(priorGiven.ssoBreach, fresh),
  }
  const ssoClash = clashOf(priorShown.ssoBreach, fresh)
  // Where an activated sentence was put among the others goes with the answers which activated it.
  const forgotten = priorGiven.ssoBreach === null && priorGiven.ssoPenalty === null && custody.placed.sso !== undefined
  useEffect(() => {
    if (forgotten) setCustody((c) => ({ ...c, placed: Object.fromEntries(Object.entries(c.placed).filter(([key]) => key !== 'sso')) }))
  }, [forgotten, setCustody])
  const prior = ssoClash ? NO_PRIOR : priorShown

  // The hospital powers need an offence punishable with imprisonment among those dealt
  // with here. One answer for the whole page, so the question about a hospital order
  // and the outcomes that make one cannot disagree. An order that then waits, or goes up, is among them still, or
  // the answers that sent it there would take their own questions away.
  const behind = committalOnly
    ? []
    : [...cos.map((co) => ({ key: `co-${co.entry.id}`, label: CO_LABEL, offence: co.entry.offence })), ...cds.map((cd) => ({ key: `cd-${cd.entry.id}`, label: cd.label, offence: cd.entry.offence }))]
  const offencesHere = [...hereCharges, ...behind.map((b) => b.offence)]
  const imprisonableHere = offencesHere.some(isImprisonable)
  // Whether an order is made in place of a sentence is still to be settled, so none is asked for.
  const orderAwaited = imprisonableHere && orderOpen(defendant)
  // Nor while it is not known where the Defendant is to be held on a committal for a restriction order.
  const halfAnswered = orderAwaited || (powersAsked && !admissionSettled)
  // Whether the Defendant is remanded to hospital for a report is asked wherever there is
  // no evidence from two doctors, or sentencing is adjourned for more of it. Read from the
  // answers, so the questions stay to be changed if sentencing then carries on.
  const reporting =
    !committalOnly &&
    imprisonableHere &&
    defendant.mental === true &&
    defendant.mentalAct === true &&
    (defendant.hospitalSuitable === true || defendant.guardianshipSuitable === true) &&
    (defendant.hospitalDoctors === false ||
      (defendant.hospitalDoctors === true &&
        defendant.hospitalEvidence === false &&
        defendant.withoutEvidence === 'adjourn'))

  const activating = activates(prior)
  const doneAboutSso = ssoTerm ? ssoAction(prior, ssoTerm) : null
  const activated: TermItem | null =
    ssoTerm && !ordersAway && !adjournSso && activating
      ? doneAboutSso === 'reduced'
        ? prior.ssoReducedTerm
          ? {
              key: 'sso',
              label: SSO_LABEL,
              title: 'Suspended sentence activated with a lesser term',
              days: termDays(prior.ssoReducedTerm),
              text: formatTerm(prior.ssoReducedTerm),
            }
          : null
        : { key: 'sso', label: SSO_LABEL, title: 'Suspended sentence activated in full', days: ssoTerm.days, text: ssoTerm.text }
      : null

  // A community order is held to the requirements which the guideline for what it is made for allows.
  const only = onlyFor(matters.filter((m) => beforePlea(sentences[m.key] ?? NO_SENTENCE)?.disposal === 'community').map((m) => m.offence))
  const orderHeld: OrderAnswers = { ...orderGiven, requirements: keptTo(orderGiven.requirements, only) }

  // What takes the sentence out of the presumption to suspend, so far as the case says. An offence taking no
  // separate penalty is dealt with beside the rest, and counts as they do.
  const breaching = [
    ...matters.map((m) => ({ key: m.key, label: m.label, title: m.offence.title })),
    ...passed.filter((p) => orderKept(p.key) === null),
  ].find((m) => breachesOrder(m.title))
  const known = {
    duringSso,
    resentencingCo: !ordersAway && revoking.co.length > 0,
    breach: breaching !== undefined,
  }

  // An offence given no separate penalty is still one the Defendant is convicted of, and compensation can be ordered for
  // it (Sentencing Act 2020, s.134(2)).
  const passedCharges = passed.flatMap((p) => {
    const charge = bailCharges.find((c) => `charge-${c.id}` === p.key)
    return charge ? [{ key: p.key, label: p.label, title: charge.offence.title, offence: charge.offence }] : []
  })
  // Unpaid duty is ordered whatever the sentence.
  const duties = dutyUnder(hereCharges)
  const withDuty = duties.length > 0
  // What is to be paid for a dog that is destroyed is among the costs.
  const expenses = dogExpenses([...matters, ...passedCharges].map(({ key, offence }) => ({ offence, again: !key.startsWith('charge-') })), ancillary)
  const assessment = assessCase({
    matters,
    passed: passedCharges.map((p) => p.key),
    withDuty,
    sentences,
    guidelines,
    defendant,
    custody,
    money: money.costs === null ? money : { ...money, costs: money.costs + expenses },
    activated,
    known,
    orderFine:
      withoutPunishment(orderHeld.requirements) && orderGiven.fine
        ? { band: orderGiven.fine, percent: orderGiven.finePercent ?? BANDS[orderGiven.fine].start }
        : null,
    breachFine: ssoTerm && !ordersAway && !adjournSso && doneAboutSso === 'fine' ? (prior.ssoFine ?? 0) : 0,
    empty: NO_SENTENCE,
    ordering,
  })
  const { results } = assessment
  // What its requirements are to be held to: the length of a community order, or the supervision period.
  const span: Span = assessment.suspended
    ? { kind: 'suspended', months: custody.supervisionMonths, today: new Date() }
    : { kind: 'community', months: orderGiven.months, today: new Date() }
  const order: OrderAnswers = { ...orderGiven, requirements: filled(orderHeld.requirements, span) }
  // Weighed apart from what is passed here, so that nothing the Crown Court will
  // sentence is counted in this court's sentence, fines or surcharge.
  const weighed = assessCase({
    matters: committed,
    sentences,
    guidelines,
    defendant,
    custody,
    money,
    activated: null,
    known: { ...known, resentencingCo: false },
    empty: NO_SENTENCE,
  })
  // Whether a Magistrates' Court's powers are sufficient is never asked: the sentences set say.
  const judged = powersAsked ? forCommittal(detaining ? weighed : assessment) : detaining ? weighed : assessment
  const found = powersOf(judged)
  const powers = powersAsked && !skipping ? found : held
  // Handed back to the page, which settles by it which charges are sentenced here at all.
  useEffect(() => {
    if (powersAsked && !skipping && powers !== held) setPowers(powers)
  }, [powersAsked, skipping, powers, held, setPowers])
  // With nothing else taking the case up, a sentence beyond those powers does.
  const beyondUs = !atReport && !orderAwaited && !powersAsked && hospital === null && assessment.canCommit && found === 'insufficient'
  // Which one does so by itself, and nothing then turns on the sentences for the others.
  const settledBy = powersAsked || beyondUs ? (mostSeriousFirst(beyondAlone(judged))[0] ?? null) : null
  // The orders then go with it, and nothing is asked about them here.
  const goneBeyond = ordersAway || beyondUs
  // And with a dangerous offender's.
  const ordersGone = goneBeyond || dangerous
  // A community order then goes whole, so nothing it was imposed for is left here without a penalty.
  const stays = ordersGone ? passed.filter((p) => !p.key.startsWith('offence-co-')) : passed
  // Handed back to the page, which shows what is marked accordingly.
  useEffect(() => {
    onBeyond(beyondUs)
    return () => onBeyond(false)
  }, [onBeyond, beyondUs])
  const cards = mostSeriousFirst(
    awaitingHospital || ordering || skipping || atReport
      ? []
      : powersAsked
        ? // Only what bears on the powers: the rest is sentenced there, or goes without a penalty.
          [...weighed.results, ...results].filter(bearsOnPowers)
        : dangerous
          ? results.filter((r) => r.matter.kind === 'charge')
          : beyondUs
            ? // With any behind an order that the powers turned on, so that its sentence can be seen and changed.
              results.filter((r) => r.matter.kind === 'charge' || r === settledBy || (settledBy === null && r.custody !== null))
            : results,
  )

  // Beside them, the charges whose sentences have no bearing on the powers.
  const beside: SentenceMatter[] =
    powersAsked && cards.length > 0
      ? finable
          .map((c) => ({ key: `charge-${c.id}`, kind: 'charge' as const, label: c.label, offence: c.offence, outcome: c.outcome }))
          .filter((m) => !cards.some((r) => r.matter.key === m.key))
      : []
  const inOrder = mostSeriousFirst<{ matter: SentenceMatter; result: MatterResult | null }>([
    ...cards.map((result) => ({ matter: result.matter, result })),
    ...beside.map((matter) => ({ matter, result: null })),
  ])

  // The suspended sentence is dealt with among them, and ranked by its term as they are by theirs.
  const ssoShown = !ordersGone && !atReport && !orderAwaited && !adjournSso && ssoTerm !== null
  const ssoTitle = listed(tallied(ssos.map((s) => s.offence.title)))
  const ssoWaiting = !ssoShown
    ? null
    : during.length === 0
      ? { at: 'sent-sso-during', todo: 'say which charges were committed during the Suspended Sentence Order.' }
      : ssoClash
        ? { at: 'sent-sso-breach', todo: ssoClash.todo }
        : ssoGap(prior, fresh.several)
  const dealtWith: { key: string; outcome: OutcomeFields; matter: SentenceMatter | null; result: MatterResult | null }[] = [
    ...inOrder.map(({ matter, result }) => ({ key: matter.key, outcome: matter.outcome, matter, result })),
    ...(ssoShown
      ? [{ key: 'sso', outcome: [['Custodial term', ssoTerm.text]] as OutcomeFields, matter: null, result: null }]
      : []),
  ].sort(bySeriousness((c) => c.outcome))
  // Every sentence has been set. The suspended one can be all there is, the rest taking no separate
  // penalty.
  const settled = (results.length > 0 ? assessment.settled : ssoShown) && ssoWaiting === null

  const patchSentence = (key: string, patch: Partial<MatterSentence>) =>
    setSentences((prev) => ({ ...prev, [key]: { ...NO_SENTENCE, ...prev[key], ...patch } }))

  // The new terms made long enough to be passed, or to be suspended, and all of them concurrent.
  const lengthen = () => {
    const { evenly, terms: all, placed } = assessment
    const short = tooShort ? assessment.tooShort : assessment.unsuspendable
    const least = tooShort ? assessment.leastDays : MIN_SUSPENDED_DAYS
    const custodial = results.filter((r) => r.custody)
    const changed = custodial.flatMap((r, i): [string, MatterSentence][] =>
      evenly !== null
        ? [[r.matter.key, custodyFor(r.sentence, evenly.before[i])]]
        : short.some((t) => t.key === r.matter.key)
          ? [[r.matter.key, custodyFor(r.sentence, daysBefore(least, r.reduction))]]
          : [],
    )
    setSentences((prev) => ({ ...prev, ...Object.fromEntries(changed) }))
    setCustody((c) => ({ ...c, placed: newAtOnce(all, placed) }))
  }

  // ---- Committal ----
  const chargeMatters = [...committed, ...matters].filter((m) => m.kind === 'charge')
  const named = (m: SentenceMatter) => ({ label: m.label, title: m.offence.title })
  // Beside an order the Crown Court made for a summary offence, what goes up with an
  // either-way offence this court's powers are enough for goes under section 20(4). What
  // cannot is already out of the charges here, and until the question is answered it is not
  // said of any of them how they go.
  const narrow = partial?.narrow === true && hospital === null
  const undecided = narrow && powers === null
  // Of those listed, how many are sure to go: what section 20(4) does not reach goes only with an
  // either-way offence committed under section 14. Nor does what section 43 does not, for a restriction order.
  const sure =
    inOrder.length -
    (hospital && powers !== 'insufficient' ? hospital.here.filter((c) => finedOnlyHere(c.offence)).length : 0) -
    (narrow && powers !== 'insufficient' && !dangerous
      ? beside.filter((m) => partial!.charges.some((c) => c.key === m.key && c.reach === null)).length
      : 0)
  const isRelated = (m: { key: string }) => partial?.charges.some((c) => c.key === m.key && c.related) === true
  const either = chargeMatters.filter((m) => isEitherWay(m.offence))
  const isDangerous = (m: SentenceMatter) => under15.includes(m.key)
  const plan: CommittalPlan = {
    s15: either.filter(isDangerous).map(named),
    s14: either.map(named),
    s18: either.filter((m) => isRelated(m) && !isDangerous(m)).map(named),
    s20: undecided ? [] : chargeMatters.filter((m) => !isEitherWay(m.offence)).map(named),
    passed: stays,
    alongside: narrow && powers === 'sufficient' && !dangerous ? LAW.s20of4 : LAW.s20of2,
    ifSufficient: [
      ...(either.some(isRelated) ? [LAW.s18] : []),
      ...(either.every(isRelated) ? [] : [narrow ? LAW.s20of4 : LAW.s20of2]),
    ],
  }
  // What a prior order was imposed for can be all that takes the case beyond the powers, or part of it.
  const combined =
    beyondUs && settledBy?.matter.kind !== 'charge' && results.some((r) => r.matter.kind !== 'charge' && r.pick?.disposal === 'custody')
  // What the offences go under, once the sentences have settled whether the powers are
  // sufficient: under one provision, or those it turns on under one and the rest another.
  const goesUnder =
    (!powersAsked && !beyondUs) || found === null || dangerous
      ? null
      : found === 'insufficient'
        ? {
            first: { count: plan.s14.length, name: combined ? 'new either-way' : 'either-way', law: LAW.s14 },
            rest: { count: plan.s20.length + (combined ? revoking.co.length + results.filter((r) => r.matter.kind === 'cd').length : 0), law: plan.alongside },
          }
        : hospital
          ? {
              first: { count: hospital.up.length, name: 'imprisonable', law: LAW.mha43 },
              rest: { count: hospital.along.length, law: LAW.s20of2 },
            }
          : plan.s18.length > 0
          ? {
              first: { count: plan.s18.length, name: 'related', law: LAW.s18 },
              rest: { count: plan.s14.length - plan.s18.length + plan.s20.length, law: LAW.s20of2 },
            }
          : {
              first: { count: plan.s14.length + plan.s20.length, name: '', law: plan.alongside },
              rest: { count: 0, law: plan.alongside },
            }
  // This court's own orders beside one of the Crown Court's: those that are committed, and
  // those section 20(4) does not name, which are left to a power the Crown Court has.
  const ownLeft = narrow && powers === 'sufficient' && !dangerous ? (partial?.ownOrders ?? []) : []
  const ownUp = partial ? [...partial.ownMatters, ...(ownLeft.length > 0 ? [] : partial.ownOrders)] : []
  // Which the Crown Court deals with at the same time, however each comes before it.
  const ordersUp = partial ? [...ownUp, ...ownLeft] : ownOrders
  // Whether to adjourn for a pre-sentence report is asked once a community order or custody
  // is in view, which is when Section 30 bites, and not where the case is to go up: whether
  // the Crown Court is to have one is asked after that.
  // Nor until it is known that it is not to: a term may yet be brought within the powers by the
  // credit for a plea, or several be over them by how they are served.
  const unsettled = !atReport && !orderAwaited && !powersAsked && found === null && (judged.beyond.length > 0 || judged.turnsOnTerms)
  // A community order cannot stand beside custody, a suspended sentence being activated among it. Nothing
  // that follows from the sentences is reached until one of them is changed. It is not said where the case
  // goes up, or may yet by a term which the credit for a plea has still to bring within the powers.
  const ordered = results.filter((r) => r.pick?.disposal === 'community')
  const conflict =
    !atReport &&
    !orderAwaited &&
    !powersAsked &&
    !goneBeyond &&
    !detaining &&
    !awaitingHospital &&
    !ordering &&
    !(found === null && judged.beyond.length > 0) &&
    ordered.length > 0 &&
    (assessment.has.custody || (ssoTerm !== null && activating))
  // Nor before it is known whether a community order or custody can be passed at all, or anything less than the
  // minimum.
  const asking = results.some((r) => r.gaps.some((g) => g.part === 'again' || g.part === 'exceptional'))
  const reportsAsked = !atReport && !orderAwaited && !conflict && !goneBeyond && !ordering && !unsettled && !asking
  const reportStep = !early && reportsAsked && (assessment.has.community || assessment.has.custody)
  const adjourning = reportStep || early ? adjournPsr : null
  // Beside it, where the Defendant has a mental disorder and neither order is the way to deal with it, a medical
  // report before custody. Not where the medical evidence has been weighed already and sentencing carries on.
  const medicalStep =
    reportsAsked &&
    assessment.has.custody &&
    defendant.mental === true &&
    defendant.mentalAct === true &&
    defendant.hospitalSuitable === false &&
    defendant.guardianshipSuitable === false
  const medicalReport = medicalStep ? (defendant.medicalReport ?? null) : false
  // That report is from one doctor, as is one to detain the Defendant in hospital for the rest.
  const oneDoctor = forDetention || medicalReport === true
  const wanted = oneDoctor ? 'a report from a registered medical practitioner' : 'reports from two registered medical practitioners'
  // Whether the Defendant is dangerous is asked where the offences are within the powers, since beyond them a specified
  // one goes up with the Crown Court's full powers over it already; and after any report, on which the finding is to
  // be made.
  const specified = specifiedOf(chargeMatters)
  const dangerStep =
    specified.length > 0 &&
    hospital === null &&
    !atReport &&
    !orderAwaited &&
    !conflict &&
    !unsettled &&
    (skipping ? held : found) === 'sufficient' &&
    (duringSso || coInForce || skipping || convictedBefore || showsEarlier(specified, sentences)) &&
    !((reportStep || early) && adjourning !== false) &&
    medicalReport === false
  const isFound = dangerStep ? dangerOf(danger, duringSchedule14) : false
  const goingUp15 = isFound ? specified.map((m) => m.key).join() : ''
  // Handed back to the page, as the powers are, since the rest of the case then goes with them.
  useEffect(() => onDangerous(goingUp15.split(',').filter(Boolean)), [onDangerous, goingUp15])
  const dangerOpen = isFound !== dangerous
  // How the hearing ends is never asked either. It follows from what has been entered.
  const effectiveToday: Today | null = atReport
    ? adjourning
      ? 'psr'
      : null
    : orderAwaited
    ? null
    : ordering
    ? hospital.order === 'guardianship'
      ? 'guardianship'
      : 'hospital'
    : awaitingHospital
    ? hospital.remand
      ? 'remandHospital'
      : hospital.awaiting === 'reports'
      ? 'medical'
      : 'hospitalEvidence'
    : detaining
    ? 'detain'
    : powersAsked
    ? powers && !dangerOpen
      ? 'commit'
      : null
    : beyondUs
    ? 'commit'
    : conflict || medicalReport === null
    ? null
    : medicalReport && !(reportStep && adjourning === null)
    ? 'medical'
    : adjourning === true
    ? 'psr'
    : unsettled || (reportStep && adjourning === null) || dangerOpen
    ? null
    : dangerous
    ? 'commit'
    : 'sentence'
  const sufficient = dangerous || (committalOnly && powers === 'sufficient')

  const sentencing = effectiveToday === 'sentence'
  const leaving =
    effectiveToday === 'commit' ||
    effectiveToday === 'medical' ||
    effectiveToday === 'hospitalEvidence' ||
    (effectiveToday === 'psr' && psrToday === false) ||
    // How the Defendant is held until the trial, though the rest is dealt with today.
    (sent.length > 0 && effectiveToday !== null)

  // Bail is only for what is sent for trial, the rest being dealt with today or the Defendant held for it.
  const trialOnly =
    sent.length > 0 &&
    (sentencing || ordering || detaining || effectiveToday === 'remandHospital' || (effectiveToday === 'psr' && psrToday === true))

  // How the terms are served is part of any sentence passed here. Otherwise it is asked only
  // where it settles whether the case goes up, and what it goes up under follows from it.
  const termsShown =
    !atReport &&
    !conflict &&
    !skipping &&
    judged.terms.length > 1 &&
    !awaitingHospital &&
    !halfAnswered &&
    !ordering &&
    judged.results.every((r) => r.matter.kind !== 'charge' || !bearsOnPowers(r) || r.gaps.length === 0) &&
    ((sentencing && ssoWaiting === null) || judged.turnsOnTerms)
  const powersFound = goesUnder && found !== null && !dangerOpen && (
    <PowersFound
      powers={found}
      sent={sent.map((c) => c.label)}
      fresh={!combined && ((partial !== null && partial.matters.length + partial.ownMatters.length + partial.ownOrders.length > 0) || ssoTerm !== null || cos.length > 0 || cds.length > 0)}
      {...goesUnder}
      passed={passed.some((p) => p.key.startsWith('charge-'))}
    />
  )

  // Whether the goods in a theft from a shop were worth more than £200 is asked only where it matters whether it is a
  // summary offence: for a term, or terms one after another, that would then be too long, or a committal under a section
  // which is only for one triable either way. It stays to be seen and changed once it has been.
  const sixMonths = monthsToDays(LIMIT_MONTHS.summary) + 0.5
  const theftResult = (key: string) => judged.results.find((r) => r.matter.key === key)
  const thefts = [...worth.each.map((w) => w.key), ...(worth.together?.keys ?? [])]
  const inAll =
    judged.newRuns.length > 1 &&
    judged.newDays > sixMonths &&
    !judged.results.some((r) => r.custody && isEitherWay(r.matter.offence) && !thefts.includes(r.matter.key))
  const goesUp = beyondUs || (powersAsked && powers === 'insufficient')
  const worthMatters = (key: string): boolean => {
    const r = theftResult(key)
    return (
      (r?.custody != null && (r.custody.days > sixMonths || inAll)) ||
      ((goesUp || isPastLine(r?.pick ?? null)) && charges.some((c) => `charge-${c.id}` === key)) ||
      (sufficient && partial?.charges.some((c) => c.key === key && c.related) === true)
    )
  }
  const worthAsked = worth.each
    .filter((w) => theftResult(w.key) !== undefined && (w.value !== null || worthMatters(w.key) || worth.together?.keys.some(worthMatters)))
    .map((w) => ({ ...w, title: theftResult(w.key)!.matter.offence.title }))
  // Which of them it is asked of turns on what each was worth, so that comes first.
  const togetherAsked =
    worth.together && worthAsked.every((w) => w.value !== null) && worth.together.keys.every((key) => theftResult(key)) && (worth.together.value !== null || worth.together.keys.some(worthMatters))
      ? worth.together
      : null
  /** What is asked in the card of one of them, or of all of them where there are no cards. */
  const worthOf = (key: string | null) => {
    const each = worthAsked.filter((w) => key === null || w.key === key)
    const first = dealtWith.find((d) => togetherAsked?.keys.includes(d.key))?.key
    const both = key === null || key === first ? togetherAsked : null
    return each.length > 0 || both ? <ShopTheft {...worth} each={each} together={both} /> : undefined
  }

  // ---- What the sections need to know of one another ----
  // Immediate custody, once it is settled that none of it is suspended.
  const served =
    sentencing &&
    assessment.has.custody &&
    !assessment.suspended &&
    (assessment.mustServe || !assessment.suspendable || assessment.suspend === 'immediate')
  // A custodial sentence starts today, an earlier one activated among them.
  const imprisoned = sentencing && (served || activated !== null)
  // The Defendant is held from today, in prison or in hospital, for what is not sent for trial, so bail is said to be
  // for what is.
  const heldToday = imprisoned || detaining || effectiveToday === 'remandHospital' || effectiveToday === 'hospital'
  // The licence is dealt with today for every offence that is, those taking no separate penalty among them, but not
  // again for what an earlier order was made for.
  const licensable: LicenceMatter[] = [
    ...(sentencing || ordering ? results.filter((r) => r.matter.kind === 'charge') : []).map((r) => ({
      ...r.matter,
      custody: served && r.custody ? { days: r.custody.days, text: r.custody.text } : null,
    })),
    ...(sentencing || ordering || effectiveToday === 'commit' || detaining ? spared : []).map((c) => ({
      key: `charge-${c.id}`,
      label: c.label,
      offence: c.offence,
      outcome: c.outcome,
      custody: null,
    })),
  ].sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true }))
  const licence = assessLicence(driving, licensable)
  // The offences that wait, or go up, for which the Defendant can be disqualified meanwhile.
  const waiting = [
    ...(detaining ? weighed.results : results).filter((r) => r.matter.kind === 'charge').map((r) => r.matter),
    ...(adjourning === true || medicalReport === true || awaitingHospital ? spared : []),
  ].filter((m) => drivingRule(m.offence))
  const level: CoLevel | null = results.reduce<CoLevel | null>((best, r) => {
    const l = r.pick?.disposal === 'community' ? r.pick.level : null
    return l && (!best || CO_LEVELS.indexOf(l) > CO_LEVELS.indexOf(best)) ? l : best
  }, null)
  const interimToday =
    interim &&
    waiting.length > 0 &&
    (detaining || adjourning === true || medicalReport === true || awaitingHospital || effectiveToday === 'commit')
  const requirements = imposed(order.requirements)
  const tooShort = assessment.tooShort.length > 0
  const domestic = results.some((r) => isDomestic(r.matter.offence, r.sentence))
  const context = ancillaryContext(
    [...matters, ...passedCharges].map(({ key, offence }) => {
      const r = results.find((r) => r.matter.key === key)
      return {
        offence,
        sexual: guidelines[key]?.steps.some((s) => /automatic orders/i.test(s.title)) ?? false,
        immediate: served ? (r?.custody?.days ?? null) : null,
        absolute: r?.pick?.disposal === 'discharge' && r.pick.kind === 'absolute',
        again: !key.startsWith('charge-'),
        ban: guidelineSays(matters.find((m) => m.key === key)?.outcome ?? [], null)?.period,
      }
    }),
    domestic,
    licence.results.length > 0,
  )

  // The one of the two orders in view; the Crown Court's to make, where it is dealing
  // with everything, in the case of guardianship.
  const guardianship = defendant.hospitalSuitable !== true && defendant.guardianshipSuitable === true
  const inView =
    defendant.mental === true &&
    defendant.mentalAct === true &&
    imprisonableHere &&
    (defendant.hospitalSuitable === true || (guardianship && !committalOnly))
  const orderName = guardianship ? 'guardianship' : 'hospital'

  // ---- What is still to be answered ----
  const missing: Missing[] = []
  // The step the report is asked about in, and its heading.
  const [reportId, reportTitle] = early ? [REPORT_SHORTCUT_ID, 'Shortcut'] : [ADJOURN_REPORT_ID, 'Pre-sentence report']
  // `at` is the question's own id where the target is the section that holds it.
  const need = (key: string, label: string, todo: string, target: string, title?: string, at?: string, error?: boolean) =>
    missing.push({ key, label, todo, target, title, at: at ? [at] : undefined, error })
  const needTerms = () =>
    need('terms', 'Concurrent and consecutive terms', 'say how the sentences are to be served.', TERMS_ID, undefined, TERMS_QUESTION)

    if (defendant.mental === null) need('mental', 'Mental Health', 'answer Yes or No.', TARGET.mental, undefined, 'mental')
    if (defendant.mental === true && imprisonableHere && (defendant.mentalAct ?? null) === null)
    need('mental-act', 'Mental Health', 'say whether there is reason to suspect the Defendant has a mental disorder within the meaning of the Mental Health Act 1983.', TARGET.mental, undefined, 'mental-act')
  if (
    defendant.mental === true &&
    defendant.mentalAct === true &&
    (defendant.hospitalSuitable ?? null) === null &&
    imprisonableHere
  )
    need('mental-hospital', 'Mental Health', 'say whether admission to and detention in hospital is the most suitable method of disposing of the case.', TARGET.mental, undefined, 'mental-hospital')
  if (
    defendant.mental === true &&
    defendant.mentalAct === true &&
    defendant.hospitalSuitable !== true &&
    (defendant.guardianshipSuitable ?? null) === null &&
    imprisonableHere
  )
    need('mental-guardianship', 'Mental Health', 'say whether guardianship is the most suitable method of disposing of the case.', TARGET.mental, undefined, 'mental-guardianship')
  if (
    inView &&
    (defendant.hospitalDoctors ?? null) === null &&
    imprisonableHere
  )
    need('mental-doctors', 'Mental Health', 'say whether there is evidence from two registered medical practitioners.', TARGET.mental, undefined, 'mental-doctors')
  if (
    inView &&
    defendant.hospitalDoctors === true &&
    (defendant.hospitalEvidence ?? null) === null &&
    imprisonableHere
  )
    need('mental-evidence', 'Mental Health', `say whether you are satisfied of the medical evidence for a ${orderName} order.`, TARGET.mental, undefined, 'mental-evidence')
  if (
    inView &&
    defendant.hospitalDoctors === true &&
    defendant.hospitalEvidence === false &&
    (defendant.withoutEvidence ?? null) === null &&
    !committalOnly &&
    imprisonableHere
  )
    need('mental-without-evidence', 'Mental Health', `say whether sentencing is adjourned or continues without a ${orderName} order.`, TARGET.mental, undefined, 'mental-without-evidence')
  if (
    defendant.mental === true &&
    defendant.mentalAct === true &&
    defendant.hospitalSuitable === true &&
    defendant.hospitalDoctors === true &&
    defendant.hospitalEvidence === true &&
    (defendant.restriction ?? null) === null &&
    imprisonableHere
  )
    need('mental-restriction', 'Mental Health', 'say whether a Restriction Order should be made.', TARGET.mental, undefined, 'mental-restriction')
  if (
    defendant.mental === true &&
    defendant.mentalAct === true &&
    defendant.hospitalSuitable === true &&
    defendant.hospitalDoctors === true &&
    defendant.hospitalEvidence === true &&
    defendant.restriction === true &&
    (defendant.hospitalUntil ?? null) === null &&
    imprisonableHere
  )
    need('mental-until', 'Mental Health', 'say whether there are arrangements to admit the Defendant to a hospital until the Crown Court disposes of the case.', TARGET.mental, undefined, 'mental-until')
  if (
    defendant.mental === true &&
    defendant.mentalAct === true &&
    defendant.hospitalSuitable === true &&
    defendant.hospitalDoctors === true &&
    defendant.hospitalEvidence === true &&
    defendant.restriction === true &&
    defendant.hospitalUntil === false &&
    (defendant.withoutHospital ?? null) === null &&
    imprisonableHere
  )
    need('mental-without', 'Mental Health', 'say whether sentencing is adjourned or the Defendant is remanded in custody.', TARGET.mental, undefined, 'mental-without')
  if (mayRequest && hospital?.awaiting !== 'place' && (defendant.requestInformation ?? null) === null)
    need('mental-information', 'Mental Health', 'say whether information about hospital admission availability is requested from the relevant integrated care board.', TARGET.mental, undefined, 'mental-information')
  if (
    defendant.mental === true &&
    defendant.mentalAct === true &&
    defendant.hospitalSuitable === true &&
    defendant.hospitalDoctors === true &&
    defendant.hospitalEvidence === true &&
    defendant.restriction === false &&
    (defendant.hospitalWithin ?? null) === null &&
    !committalOnly &&
    imprisonableHere
  )
    need('mental-within', 'Mental Health', 'say whether there are arrangements to admit the Defendant to a hospital within 28 days.', TARGET.mental, undefined, 'mental-within')
  if (
    defendant.mental === true &&
    defendant.mentalAct === true &&
    defendant.hospitalSuitable === true &&
    defendant.hospitalDoctors === true &&
    defendant.hospitalEvidence === true &&
    defendant.restriction === false &&
    defendant.hospitalWithin === false &&
    (defendant.requestInformation ?? null) === null &&
    !committalOnly &&
    imprisonableHere
  )
    need('mental-information', 'Mental Health', 'say whether information about hospital admission availability is requested from the relevant integrated care board.', TARGET.mental, undefined, 'mental-information')
  if (requesting && informant.ask === 'postcode')
    need('mental-postcode', 'Mental Health', 'give the postcode where the Defendant resides or last resided.', TARGET.mental, undefined, 'mental-postcode')
  if (requesting && informant.ask === 'area')
    need('mental-area', 'Mental Health', 'say in which council area the Defendant resides or last resided.', TARGET.mental, undefined, 'mental-area')
  if (requesting && informant.ask === 'ward')
    need('mental-ward', 'Mental Health', 'say in which ward of that council area.', TARGET.mental, undefined, 'mental-ward')
  if (requesting && informant.ask === 'body')
    need('mental-body', 'Mental Health', 'say which health body is asked for the information.', TARGET.mental, undefined, 'mental-body')
  if (guardianship && inView && defendant.hospitalDoctors === true && defendant.hospitalEvidence === true) {
    const willing = defendant.guardianWilling ?? null
    if (willing === null)
      need('mental-willing', 'Mental Health', 'say whether an authority or a person is willing to receive the Defendant into guardianship.', TARGET.mental, undefined, 'mental-willing')
    else if (willing && (defendant.guardianKind ?? null) === null)
      need('mental-guardian', 'Mental Health', 'say who is to be the guardian.', TARGET.mental, undefined, 'mental-guardian')
    else if (willing && !guardianNamed(defendant.guardianKind, defendant.guardianName))
      need('mental-guardian-name', 'Mental Health', defendant.guardianKind === 'authority' ? 'give the name of the local social services authority.' : 'give the name of the person who is to be the guardian.', TARGET.mental, undefined, 'mental-guardian-name')
    else if (!willing && (defendant.requestGuardian ?? null) === null)
      need('mental-request-guardian', 'Mental Health', 'say whether information about guardianship is requested.', TARGET.mental, undefined, 'mental-request-guardian')
    else if (askingAuthority && authority.ask === 'postcode')
      need('mental-guardian-postcode', 'Mental Health', 'give the postcode where the Defendant resides or last resided.', TARGET.mental, undefined, 'mental-guardian-postcode')
    else if (askingAuthority && authority.ask === 'area')
      need('mental-guardian-area', 'Mental Health', 'say in which council area the Defendant resides or last resided.', TARGET.mental, undefined, 'mental-guardian-area')
    else if (askingAuthority && authority.ask === 'chosen')
      need('mental-guardian-authority', 'Mental Health', 'say which local social services authority is asked.', TARGET.mental, undefined, 'mental-guardian-authority')
  }
  if (reporting) {
    if ((defendant.reportImpracticable ?? null) === null)
      need('mental-impracticable', 'Mental Health', 'say whether hospital detention is sought for the purposes of producing the reports.', TARGET.mental, undefined, 'mental-impracticable')
    else if (defendant.reportImpracticable && (defendant.reportSuspicion ?? null) === null)
      need('mental-suspicion', 'Mental Health', 'say whether there is medical evidence of reason to suspect a mental disorder.', TARGET.mental, undefined, 'mental-suspicion')
    else if (defendant.reportImpracticable && defendant.reportSuspicion && (defendant.reportWithin ?? null) === null)
      need('mental-report-within', 'Mental Health', 'say whether there are arrangements to admit the Defendant to a hospital within 7 days.', TARGET.mental, undefined, 'mental-report-within')
  }
  if (admitting) {
    if (!(defendant.hospitalName ?? '').trim())
      need('mental-hospital-name', 'Mental Health', 'give the name of the hospital.', TARGET.mental, undefined, 'mental-hospital-name')
    if ((defendant.admitToday ?? null) === null)
      need('mental-today', 'Mental Health', 'say whether the Defendant can be admitted today.', TARGET.mental, undefined, 'mental-today')
    else if (defendant.admitToday === false && !placePicked(defendant.safety))
      need('mental-safety', 'Mental Health', 'say which place of safety the Defendant should be held in.', TARGET.mental, undefined, 'mental-safety')
    else if (defendant.admitToday === false && !(defendant.safetyName ?? '').trim())
      need('mental-safety-name', 'Mental Health', 'give the name of the place of safety.', TARGET.mental, undefined, 'mental-safety-name')
  }


  // Nothing is sentenced today where there is to be a report.
  const coOpen = effectiveToday === 'psr' || effectiveToday === 'medical' || halfAnswered ? undefined : passed.find((p) => orderKept(p.key) === 'co' && p.co == null)
  if (coOpen) need(CO_LEFT_CHOICE, coOpen.label, 'say whether the Community Order is revoked or left running.', 'nsp', coOpen.title, CO_LEFT_CHOICE)

  if (detaining || awaitingHospital || ordering || halfAnswered) {
    // Everything that decides it has been answered.
  } else if (conflict) {
    // Nothing further on is asked yet.
  } else if (powersAsked || unsettled) {
    if (unsettled || powers === null) {
      for (const r of mostSeriousFirst(judged.results)) {
        if (!bearsOnPowers(r)) continue
        for (const [i, gap] of r.gaps.entries())
          need(`${r.matter.key}-${i}`, r.matter.label, gap.todo, `sent-${r.matter.key}`, r.matter.offence.title, `sent-${r.matter.key}-${gap.part}`)
      }
      if (termsShown && judged.served === null) needTerms()
    }
  } else if ((reportStep || atReport) && adjourning === null) {
    need('psr-adjourn', reportTitle, 'say whether sentencing is adjourned for a pre-sentence report.', reportId, undefined, ADJOURN_REPORT_QUESTION)
  } else if (adjourning === true && medicalReport !== true && psrToday === null) {
    need('psr-today', reportTitle, 'say whether the report can be prepared today.', reportId, undefined, ADJOURN_REPORT_TODAY)
  }
  if (medicalReport === null)
    need('medical-report', 'Medical report', 'say whether sentencing is adjourned for a medical report.', MEDICAL_REPORT_ID, undefined, MEDICAL_REPORT_QUESTION)
  if (isFound === null) {
    if (danger.risk === null) need('danger-risk', 'Dangerousness', 'say whether there is a significant risk of serious harm to members of the public.', DANGER_ID, undefined, DANGER_RISK)
    else need('danger-earlier', 'Dangerousness', 'say whether the Defendant had already been convicted of an offence listed in Schedule 14 of the Sentencing Act 2020.', DANGER_ID, undefined, DANGER_EARLIER)
  }
  for (const w of worthAsked) if (w.value === null) need(`worth-${w.key}`, w.label, 'say whether the goods were worth more than £200.', skipping ? SHORTCUT_ID : `sent-${w.key}`, w.title, WORTH_ID(w.key))
  if (togetherAsked && togetherAsked.value === null)
    need('worth-together', listed(togetherAsked.labels), 'say whether they were before the Magistrates’ Court together at plea, with goods worth more than £200 in total.', skipping ? SHORTCUT_ID : `sent-${togetherAsked.keys[0]}`, undefined, TOGETHER_ID)

  // In the order they are set out, and before anything that is asked of the sentences together.
  const unfinished = effectiveToday === null && !atReport && !halfAnswered && !powersAsked && !unsettled
  if (sentencing || ordering || conflict || unfinished) {
    for (const { result: r } of dealtWith) {
      if (r === null) {
        if (ssoWaiting) need('sso', SSO_LABEL, ssoWaiting.todo, 'sent-sso', ssoTitle, ssoWaiting.at)
        continue
      }
      for (const [i, gap] of r.gaps.entries())
        need(`${r.matter.key}-${i}`, r.matter.label, gap.todo, `sent-${r.matter.key}`, r.matter.offence.title, `sent-${r.matter.key}-${gap.part}`)
    }
  }
  if (conflict)
    need(
      'conflict',
      'Sentence',
      assessment.has.custody
        ? 'a community order cannot be made alongside custody: change one, or mark the lesser offence as no separate penalty.'
        : 'a community order cannot be made alongside custody: change it, or do not activate the suspended sentence.',
      `sent-${ordered[0].matter.key}`,
    )
  // With a hospital or guardianship order, only what is paid and the other orders are left to say.
  if (sentencing || ordering) {
    if (settled) {
      if (assessment.served === null) needTerms()
      for (const r of assessment.beyond)
        need(`beyond-${r.matter.key}`, r.matter.label, 'reduce the term to what a Magistrates’ Court can impose.', TARGET.custody, r.matter.offence.title)
      if (assessment.overAggregate) need('aggregate', 'Concurrent and consecutive terms', 'bring the total within what a Magistrates’ Court can impose.', TERMS_ID)
      if (assessment.has.custody) {
        if (defendant.adult21 === null) need('age', 'Custody', 'say whether the Defendant was 21 or over when convicted.', TARGET.custody, undefined, 'custody-age')
      }
      for (const t of assessment.tooShort)
        need(`short-${t.key}`, t.label, `set a term of at least ${assessment.leastDays} days, or another sentence.`, `sent-${t.key}`, t.title, `sent-${t.key}-sentence`)
    }
    // Nothing further on is reached with a term that cannot be passed.
    if (settled && !tooShort) {
      if (assessment.has.custody && (assessment.suspendable || assessment.partly) && !assessment.mustServe) {
        const { presumption, asked, partly } = assessment
        if (presumption === 'open') need('exempt', 'Custody', EXEMPTION_TODO[asked[asked.length - 1]], TARGET.custody, undefined, exemptionId(asked[asked.length - 1]))
        else if (partly && (presumption === 'exempt' || assessment.suspend === 'immediate')) {
          // It is served as it stands.
        } else if (partly && assessment.suspend === 'suspended')
          need('lengthen', 'Custody', 'make the sentences long enough to be suspended.', TARGET.custody, undefined, 'custody-lengthen')
        else if (assessment.suspend === null) need('suspend', 'Custody', 'say whether the sentence is suspended.', TARGET.custody, undefined, 'custody-suspend')
        if (assessment.suspended) {
          if (custody.operationalMonths === null) need('operational', 'Custody', 'set the operational period.', TARGET.custody, undefined, 'custody-operational')
          if (requirements.length > 0 && custody.supervisionMonths === null) need('supervision', 'Custody', 'set the supervision period.', TARGET.custody, undefined, 'custody-supervision')
        }
      }
      if (assessment.asksServing) {
        if ((custody.serving ?? null) === null) need('serving', 'Custody', 'say whether the Defendant is serving a custodial sentence.', TARGET.custody, undefined, 'custody-serving')
        else if (custody.serving && assessment.withServing === null)
          need('with-serving', 'Custody', `say whether ${assessment.terms.length > 1 ? 'these sentences are' : 'this sentence is'} served concurrently with or consecutively to the one the Defendant is already serving.`, TARGET.custody, undefined, 'custody-with-serving')
      }
      if (assessment.order || assessment.suspended) {
        for (const [i, gap] of orderGaps(order, span, assessment.has.fine, fineGone(assessment)).entries())
          need(`order-${i}`, assessment.order ? 'Community order' : 'Suspended sentence order', gap.todo, TARGET.order, undefined, gap.at, gap.error)
      }
      if (assessment.has.fine && money.income === null) need('income', 'Financial orders', 'enter the Defendant’s income.', TARGET.money, undefined, 'money-income')
      for (const { about, key, title, prior: earlier, larger } of fineQuestions(results, money)) {
        if (about === 'larger' && money.vehicle?.[key] === undefined)
          need(
            `vehicle-${key}`,
            'Financial orders',
            larger === 'previous'
              ? earlier
                ? 'say whether the Defendant had been convicted of loitering or soliciting before that offence.'
                : 'say whether the Defendant has been convicted of loitering or soliciting before.'
              : `say whether the vehicle was ${larger === 'goods' ? 'a goods vehicle, or ' : ''}adapted to carry more than eight passengers.`,
            TARGET.money,
            title,
            `money-vehicle-${key}`,
          )
        if (about === 'most' && !money.most?.[key])
          need(`most-${key}`, 'Financial orders', 'say what the maximum fine is.', TARGET.money, title, `money-most-${key}`)
      }
      const paid = [...matters.map((m) => ({ key: m.key, label: m.label, title: m.offence.title })), ...passedCharges]
      for (const { key, label, title } of paid) {
        const gap = compensationGap(money, key)
        if (gap) need(`comp-${key}`, label, gap.todo, TARGET.money, title, gap.at)
      }
      if (withDuty && money.duty == null) need('duty', 'Financial orders', 'say what unpaid duty is ordered, or that there is none.', TARGET.money, undefined, 'money-duty')
      if (money.costs === null) need('costs', 'Financial orders', 'say what prosecution costs are ordered, or that there are none.', TARGET.money, undefined, 'money-costs')
      // Asked from the start, though what can be reduced, and to what, is not known until everything else is.
      const all = money.costs !== null && paid.every(({ key }) => compensationSettled(money, key)) && !(withDuty && money.duty == null) && !(assessment.has.fine && money.income === null)
      if (!all || assessment.full.total > 0) {
        const cuttable = !all || reducible(assessment.full)
        if ((money.limited ?? null) === null) need('limited', 'Financial orders', 'say whether the total amount is reduced due to limited means.', TARGET.money, undefined, 'money-limited')
        else if (cuttable && money.limited && money.able == null) need('able', 'Financial orders', 'enter the total amount the Defendant is able to pay.', TARGET.money, undefined, 'money-able')
        else if (all && cuttable && money.limited && money.able! >= assessment.full.total) need('able', 'Financial orders', `enter an amount which is less than the total of ${pounds(assessment.full.total)}.`, TARGET.money, undefined, 'money-able')
        if (assessment.payment === null && !(all && assessment.due.total === 0)) need('payment', 'Financial orders', 'say whether a deduction from benefits order or an attachment of earnings order is made.', TARGET.money, undefined, 'money-payment')
      }
      for (const gap of ancillaryGaps(context, ancillary)) need(gap.key, gap.name, gap.todo, TARGET.ancillary, undefined, gap.key)
    }
  }
  // The licence is dealt with whatever the sentence, and with a hospital order too.
  const licensing = licence.results.length > 0 && ((sentencing && settled && !tooShort) || (effectiveToday !== null && !sentencing))
  if (licensing) for (const gap of licence.gaps) need(gap.key, 'Driving', gap.todo, TARGET.driving, gap.title, gap.at)
  // Asked under the result, as bail is, so neither holds the result back.
  if (effectiveToday === 'commit' && committalPsr === null)
    need('committal-psr', 'Pre-sentence report', 'say whether a pre-sentence report should be produced.', COMMITTAL_REPORT_ID, undefined, 'committal-psr-question')
  if (leaving && !bail) need('bail', 'Bail', 'complete the bail decision.', TARGET.bail)

  // ---- Bail ----
  // Every charge before the court, not only those sentenced here: whether bail is
  // barred or restricted turns on what the Defendant is charged with, so a charge
  // this court cannot sentence still has to be put to the bail decision.
  const bailMatters: BailCharge[] = bailCharges
    // Numbered before any is left out, so each keeps the name its card carries.
    .map((c, i) => ({ ...c, label: `Charge ${i + 1}`, forTrial: sent.some((s) => s.key === `charge-${c.id}`) }))
    .filter((c) => c.forTrial || !trialOnly)
    .map(({ id, label, offence, forTrial }) => ({
      id,
      label,
      offence,
      convicted: !forTrial,
      next: forTrial ? 'sent' : effectiveToday === 'commit' ? 'committed' : 'reports',
      onBail: results.some(
        (r) => r.matter.key === `charge-${id}` && r.sentence.aggravating.some((f) => /\bon bail\b/i.test(f)),
      ),
    }))

  // ---- What follows from a sexual offence ----
  // Every offence the Defendant is convicted of, by what is done with it today; and none where the case is only put
  // back until later the same day.
  const disposalOf = (key: string): Disposal => {
    const r = results.find((r) => r.matter.key === key)
    const pick = r?.pick
    if (!r || !pick) return { kind: 'passed' }
    if (pick.disposal === 'custody')
      return { kind: 'custody', days: r.custody?.days ?? 0, run: assessment.runs.findIndex((run) => run.some((t) => t.key === key)) }
    if (pick.disposal === 'community') return { kind: 'community', months: order.months ?? 0 }
    if (pick.disposal === 'fine') return { kind: 'fine' }
    return pick.kind === 'conditional' ? { kind: 'conditional', months: pick.months } : { kind: 'absolute' }
  }
  const convictedOf = (key: string, label: string, offence: Offence, disposal: Disposal): Convicted => {
    // The factor says as much of a victim under 18.
    const child = sentences[key]?.aggravating.some((f) => /victim or intended victim was under the age of 18/i.test(f)) ?? false
    return { key, name: `${label} (${offence.title})`, offence, disposal, known: child ? { victim: true, intended: true } : undefined }
  }
  const convicted: Convicted[] =
    sentencing || ordering
      ? [
          ...matters.map((m) =>
            convictedOf(
              m.key,
              m.kind === 'charge' ? m.label : 'the original offence',
              m.offence,
              !ordering ? disposalOf(m.key) : { kind: !isImprisonable(m.offence) ? 'passed' : guardianship ? 'guardianship' : 'hospital' },
            ),
          ),
          ...passedCharges.map((p) => convictedOf(p.key, p.label, p.offence, { kind: 'passed' })),
        ]
      : effectiveToday === 'psr' && psrToday
        ? []
        : bailMatters.filter((c) => c.convicted).map((c) => convictedOf(`charge-${c.id}`, c.label ?? '', c.offence, { kind: 'pending' }))

  const notifiable = {
    convicted,
    activated: activated && {
      offences: ssos.map((s) => s.offence),
      days: activated.days,
      run: assessment.runs.findIndex((run) => run.some((t) => t.key === activated.key)),
    },
    under21: defendant.adult21 === false,
  }
  // Apart from any order made today, whose own length would normally be the same.
  const notified = notification(notifiable, 0, (of, fact) => {
    const answer = details[factKey(of, fact)]
    return answer === 'yes' ? true : answer === 'no' ? false : undefined
  })

  // ---- What has been reached ----
  // The steps as they come down the page. How several terms are served is asked before a report where it settles
  // whether the case goes up, and otherwise as part of the sentence.
  const steps = [
    ...(partial ? [SHORTCUT_ID] : []),
    REPORT_SHORTCUT_ID,
    TARGET.mental,
    ...(partial ? [] : [SHORTCUT_ID]),
    'nsp',
    OFFENCES_ID,
    ...(judged.turnsOnTerms ? [TERMS_ID] : []),
    ADJOURN_REPORT_ID,
    MEDICAL_REPORT_ID,
    DANGER_ID,
    INTERIM_ID,
    ...(judged.turnsOnTerms ? [] : [TERMS_ID]),
    TARGET.custody,
    TARGET.order,
    TARGET.money,
    TARGET.driving,
    TARGET.ancillary,
    COMMITTAL_REPORT_ID,
    BAIL_ID,
  ]
  const stepOf = ({ key, target }: Missing): string =>
    // A term too short to be passed is explained, and put right, under Custody.
    key.startsWith('short-') ? TARGET.custody : target.startsWith('sent-') ? OFFENCES_ID : target === TARGET.bail ? BAIL_ID : target
  const reached = useInTurn(steps, missing, stepOf)

  // ---- The pronouncement ----
  const beforeBail = missing.filter((m) => m.key !== 'bail' && m.key !== 'committal-psr')
  // Handed to the page's one list: only what is asked in a step that has been reached.
  useMissingMarks('sentence', (beforeBail.length > 0 ? beforeBail : missing).filter((m) => reached(stepOf(m))))
  // Either-way offences that go up only alongside another, where the powers are sufficient.
  const alongsideOnly = plan.s14.filter((c) => ![...plan.s15, ...plan.s18].some((r) => r.label === c.label))
  const pronouncement = pronounce(
    {
      sent,
      today: effectiveToday ?? 'sentence',
      date: new Date(),
      assessment,
      defendant,
      custody,
      order,
      money,
      driving,
      licence,
      ancillary,
      ancillaryContext: context,
      notification: notifiable,
      prior: ordersAway || adjournSso ? NO_PRIOR : prior,
      nsp: stays,
      sso: ordersAway || adjournSso || !ssoTerm ? null : { ...ssoTerm, fresh: during.length },
      ssoAdjourned: adjournSso,
      cdsLeft,
      co: ordersAway ? [] : revoking.co,
      cdsResentenced: ordersAway
        ? []
        : ordering
          ? discharges
              .map((d) => matters.filter((m) => cds.some((cd) => `cd-${cd.entry.id}` === m.key && cd.entry.discharge === d.id)).map((m) => m.offence.title))
              .filter((offences) => offences.length > 0)
          : revoking.cds,
      brokenOrder: breaching ? orderBroken(breaching.title) : null,
      committal:
        effectiveToday === 'commit'
          ? {
              dangerous: dangerous
                ? { offences: plan.s15.map((c) => c.title), kinds: kindsOf(specified.map((m) => m.offence)) }
                : null,
              s14: sufficient ? [] : plan.s14.map((c) => c.title),
              s18: sufficient ? plan.s18.map((c) => c.title) : [],
              s20: [...(sufficient ? alongsideOnly : []), ...plan.s20].map((c) => c.title),
              orders: ordersUp,
              combined,
              crownOrders: partial ? crownOrdersUp(partial.matters) : [],
              noSeparate: plan.passed,
              notSent: passed.filter((p) => p.key.startsWith('charge-')).map((p) => p.title),
              alongside: plan.alongside.text,
            }
          : null,
      interim: interimToday && !detaining ? waiting.map((m) => m.offence.title) : [],
      psrToday: psrToday === true,
      committalPsr: effectiveToday === 'commit' && committalPsr === true,
      heldToday,
      detained: detaining
        ? {
            place: hospital.place,
            offences: hospital.up.map((c) => c.offence.title),
            along: hospital.along.map((c) => c.offence.title),
            orders: ordersUp,
            crownOrders: partial ? crownOrdersUp(partial.matters) : [],
            noSeparate: hospital.here.map((c) => c.offence.title),
            admission: hospital.admission,
            interim: interimToday ? waiting.map((m) => m.offence.title) : [],
          }
        : null,
      awaiting: hospital?.awaiting ?? null,
      doctors: oneDoctor ? 'one' : 'two',
      withPsr: adjourning === true,
      restriction: hospital?.restriction === true,
      informant: requesting ? informant.body : null,
      remandAdmission: hospital?.remand ? hospital.admission : null,
      sought: orderName,
      authority: askingAuthority ? authority.area : null,
      guardianship:
        ordering && hospital.order === 'guardianship'
          ? {
              name: guardianNamed(defendant.guardianKind, defendant.guardianName),
              offences: matters.filter((m) => isImprisonable(m.offence)).map((m) => m.offence.title),
              noSeparate: matters.filter((m) => !isImprisonable(m.offence)).map((m) => m.offence.title),
            }
          : null,
      hospitalOrder: ordering && hospital.order === 'hospital'
        ? {
            offences: matters.filter((m) => isImprisonable(m.offence)).map((m) => m.offence.title),
            noSeparate: matters.filter((m) => !isImprisonable(m.offence)).map((m) => m.offence.title),
            admission: hospital.admission,
          }
        : null,
      bail: leaving ? bail : null,
    },
    details,
  )

  // ---- The result ----
  const result = beforeBail.length === 0 && effectiveToday ? withSent(withInterim(resultOf())) : null
  const resultWithBail = result && leaving && bail ? withSent(withInterim(resultOf(bail))) : result

  /** With the licence taken meanwhile, where the case is unfinished. */
  function withInterim<T extends { actions: ResultAction[] }>(r: T): T {
    if (!interimToday) return r
    return {
      ...r,
      actions: [
        ...r.actions,
        { key: 'interim', action: <>Under <Law href={LAW.rtoa26.href}>{LAW.rtoa26.text}</Law>, impose an interim disqualification from driving.</> },
      ],
    }
  }

  /** With what is sent for trial, which stands first whatever is done with the rest. A committal's
   * heading names it already. Where the rest is finished with today, bail is only until the trial, and so it is said
   * with that. */
  function withSent<T extends CommittalHeading & { actions: ResultAction[] }>(r: T): T {
    if (sent.length === 0) return r
    const trial = `Send ${listed(sent.map((c) => c.label))} to the Crown Court for trial`
    return {
      ...r,
      // Bail is said after the title, so it follows what it is for.
      ...(trialOnly
        ? { title: trial, after: headed(r) }
        : { title: effectiveToday === 'commit' ? r.title : `${trial}. ${r.title}` }),
      actions: [...sent.map(send), ...r.actions],
    }
  }

  function detainedActions(): ResultAction[] {
    if (!hospital) return []
    // What goes up alongside a committal under section 43, by what is committed under it.
    const by43 = hospital.eitherWay.length > 0 ? LAW.s20of2 : LAW.s20of4
    return [
      ...(partial ? partial.matters.map((m) => commit(m.key, m.label, m.title, m.provision)) : []),
      ...hospital.up.map((c) => detainedAction(c, hospital)),
      ...hospital.along.map((c) => commit(`along-${c.id}`, c.label, c.offence.title, by43)),
      ...ownUp.map((m) => commit(m.key, m.label, m.title, by43)),
      // Section 20 reaches a community order and a discharge where an either-way offence is going up. Where
      // every offence is summary it does not name them, and the Crown Court has a power of its own once the
      // Defendant is before it.
      ...ownOrders.map((m) =>
        hospital.eitherWay.length > 0 || orderKept(m.key) === null ? commit(m.key, m.label, m.title, by43) : leave(m),
      ),
      ...hospital.here.map((c) => ({
        key: `nsp-${c.id}`,
        action: <><strong>{c.label}</strong> ({c.offence.title}) — no separate penalty.</>,
      })),
      ...drivingActions(licence),
      ...safetyActions(hospital),
    ]
  }

  /** The offence, by which it is where one order was imposed for several alike. */
  function titleOf(key: string, title: string): string {
    const own = matters.find((m) => m.key === key)
    const alike = matters.filter((m) => m.kind !== 'charge' && m.label === own?.label && m.offence.title === title)
    return own && alike.length > 1 ? `${title}, ${ordinal(alike.indexOf(own))} offence` : title
  }

  /** A sum as it is to be paid, and what it was before limited means took anything off it. */
  function sum(now: number, was: number): string {
    return now < was ? `${pounds(now)} (reduced from ${pounds(was)} due to means)` : pounds(was)
  }
  /** A sentence as it ends up, and what reduced it: "£102 (reduced from £180 to £120 due to guilty plea, then due to
   * means)". */
  function reductions(first: string, ...steps: [to: string, why: string][]): string {
    const cuts = steps.filter(([to], i) => to !== (i === 0 ? first : steps[i - 1][0]))
    if (cuts.length === 0) return first
    const why = cuts.map(([to, why], i) => `${i < cuts.length - 1 ? `to ${to} ` : ''}due to ${why}`)
    return `${cuts[cuts.length - 1][0]} (reduced from ${first} ${why.join(', then ')})`
  }
  /** What else the offence carries, in the same line as its sentence. */
  function withCompensation(key: string): string {
    const was = assessment.full.compensation[key]
    if (!was) return ''
    const now = assessment.due.compensation[key] ?? 0
    const to = (money.compensationFor[key] ?? '').trim().replace(/[.;,]+$/, '')
    return `, with compensation of ${sum(now, was)}${to && ` to ${to}`}`
  }

  /** The total, where there is anything to pay, as a heading ends. */
  function payable(): string | null {
    return assessment.full.total > 0 ? `Total to pay: ${pounds(assessment.due.total)}` : null
  }

  function resultOf(decided: BailDecision | null = null): CommittalHeading & { actions: ResultAction[]; why?: React.ReactNode } {
    const actions: ResultAction[] = []
    const add = (key: string, action: React.ReactNode) => actions.push({ key, action })
    /** How long the case can be adjourned for, which turns on bail until that is decided. */
    const adjournedFor = decided
      ? `a maximum of ${decided.granted ? 4 : 3} weeks`
      : 'a maximum of 4 weeks if on bail, or 3 weeks if in custody'
    const addPrior = () => {
      if (adjournSso) {
        add('sso', <><strong>{SSO_LABEL}</strong> ({ssoTitle}) — adjourn sine die.</>)
      } else if (ssoTerm && doneAboutSso) {
        const imposedMore = ssoImposed(prior)
        const what =
          doneAboutSso === 'full'
            ? `activate in full (${ssoTerm.text})`
            : doneAboutSso === 'reduced'
              ? `activate with a lesser term of ${prior.ssoReducedTerm ? formatTerm(prior.ssoReducedTerm) : ''}`
              : doneAboutSso === 'fine'
                ? `do not activate; fine ${sum(assessment.breachFine, prior.ssoFine ?? 0)}`
                : `do not activate; ${listed([...ssoExtensions(prior), ...(imposedMore.length > 0 ? [`impose the following ${imposedMore.length === 1 ? 'requirement' : 'requirements'}`] : [])])}`
        add('sso', <><strong>{SSO_LABEL}</strong> ({ssoTitle}) — {what}, under <Law href={LAW.sch16para13.href}>{LAW.sch16para13.text}</Law>{imposedMore.length > 0 ? <>:<RequirementList made={imposedMore} /></> : '.'}</>)
      }
    }
    // The order is revoked the once, whatever it was imposed for.
    const revokedBy = matters.find((m) => m.kind === 'co')?.key
    const addDriving = () => actions.push(...drivingActions(licence))

    const addMoney = () => {
      const { due, full, payment } = assessment
      if (full.total > 0) {
        const parts = [
          ...(ordering ? [] : finesPayable(assessment).map(({ label, now, was }) => `${label.toLowerCase()} ${sum(now, was)}`)),
          ...(!ordering && full.breach > 0 ? [`breach of suspended sentence order ${sum(due.breach, full.breach)}`] : []),
          `compensation ${sum(sumOf(due.compensation), sumOf(full.compensation))}`,
          ...(ordering ? [] : [`surcharge ${sum(due.surcharge.amount, full.surcharge.amount)}`]),
          ...(withDuty ? [`unpaid duty ${pounds(full.duty)}`] : []),
          `costs ${sum(due.costs, full.costs)}`,
        ]
        add('money', <>Total to pay {sum(due.total, full.total)} — {parts.join(', ')}.</>)
      }
      if (due.total > 0 && payment && payment !== 'none') {
        const law = sumOf(due.compensation) > 0 ? LAW.ca7A : LAW.caPart3
        add('payment', <>Under <Law href={law.href}>{law.text}</Law>, make {payment === 'benefits' ? 'a deduction from benefits order' : 'an attachment of earnings order'}.</>)
      }
    }
    const addAncillary = () => {
      for (const { key, text, cites } of ancillaryResult(context, ancillary))
        add(key, <><strong>{text}</strong>, under {cites.map((cite, i) => <span key={cite.href}>{i > 0 && ' and '}<Law href={cite.href}>{cite.text}</Law></span>)}.</>)
    }

    // What the two reports have to settle, which section 37(2)(a) puts differently for
    // each of the two orders.
    const settle = guardianship
      ? [
          'whether the Defendant is suffering from a mental disorder, and',
          'whether the nature or degree of the mental disorder warrants the Defendant’s reception into guardianship.',
        ]
      : [
          'whether the Defendant is suffering from a mental disorder,',
          'whether the nature or degree of the mental disorder makes it appropriate for a hospital order to be made such that a hospital order is appropriate, and',
          'whether appropriate medical treatment is available for the Defendant.',
        ]
    const determine = <>to determine:<ol className="mh-letters">{settle.map((x) => <li key={x}>{x}</li>)}</ol></>
    // And what the one report for a detention under section 35 has to, by section 35(3)(a).
    const purpose = forDetention
      ? <>, to determine whether there is reason to suspect the Defendant is suffering from a mental disorder.</>
      : <>, {determine}</>

    // What either order needs on the medical side, wherever a hearing is set for it.
    const twoReports = <>There must be a total of two oral or written reports at the next hearing from registered medical practitioners, at least one of whom must be approved under <Law href={LAW.mha12.href}>{LAW.mha12.text}</Law>.</>
    const oneReport = <>There must be at least one oral or written report at the next hearing from a registered medical practitioner, who must be approved under <Law href={LAW.mha12.href}>{LAW.mha12.text}</Law>.</>

    switch (effectiveToday!) {
      case 'detain':
        return {
          title: !hospital
            ? ''
            : headed(
                lastHeading(
                  committalHeading(
                    [...(ssoTerm ? [SSO_LABEL] : []), ...[...hospital.up, ...hospital.along].map((c) => c.label)],
                    hospital.here.map((c) => c.label),
                  ),
                ),
                heldWords(hospital),
              ),
          actions: detainedActions(),
        }
      case 'remandHospital': {
        const at = hospital?.admission?.hospital
        const remanded = (hospital?.up ?? []).map((c) => ({ key: `remand-${c.id}`, label: c.label, offence: c.offence }))
        for (const c of remanded.length > 0 ? remanded : behind.filter((b) => isImprisonable(b.offence)))
          add(c.key, <><strong>{c.label}</strong> ({c.offence.title}) — admit and detain at {at} under <Law href={LAW.mha35.href}>{LAW.mha35.text}</Law> for medical examination and reports from two registered medical practitioners to be produced {determine}</>)
        add('reports', twoReports)
        if (hospital) actions.push(...safetyActions(hospital))
        // Four weeks being the 28 days a remand to hospital may last. The three weeks are for
        // a remand in custody, which this is not.
        add('adjourn', <>Under <Law href={LAW.mca10.href}>{LAW.mca10.text}</Law>, adjourn sentencing for a maximum of 4 weeks.</>)
        return {
          title: `Admit and detain the Defendant at ${at} for medical examination and reports from two registered medical practitioners to be produced${untilAdmitted(hospital)}`,
          actions,
        }
      }
      case 'hospitalEvidence':
        add('adjourn', <>Under <Law href={LAW.mca10.href}>{LAW.mca10.text}</Law>, adjourn sentencing for {hospital?.awaiting === 'medical' ? `further medical evidence from ${forDetention ? 'a registered medical practitioner' : 'two registered medical practitioners'} regarding the Defendant` : hospital?.awaiting === 'guardian' ? 'evidence of whether a local social services authority, or another person approved by one, is willing to receive the Defendant into guardianship' : <>evidence of arrangements to admit the Defendant to a hospital {hospital?.awaiting === 'crownPlace' ? 'until the Crown Court disposes of the case' : hospital?.awaiting === 'reportPlace' ? <>within 7 days for reports from two registered medical practitioners under <Law href={LAW.mha35.href}>{LAW.mha35.text}</Law></> : 'within 28 days'}</>}, for {adjournedFor}{hospital?.awaiting === 'medical' ? purpose : '.'}</>)
        // What has to be brought to that hearing, as the question asked for it.
        if (hospital?.awaiting === 'place' || hospital?.awaiting === 'crownPlace' || hospital?.awaiting === 'reportPlace')
          add('evidence', <>At the next hearing, there must be at least one oral or written report from:<ul className="mh-sublist"><li>an approved clinician who would {hospital.awaiting === 'reportPlace' ? 'be responsible for making the reports' : 'have overall responsibility for the Defendant’s case'}</li><li>or a person representing the managers at a hospital,</li></ul>that there are arrangements to admit the Defendant to a hospital {hospital.awaiting === 'crownPlace' ? 'until the Crown Court disposes of the case' : hospital.awaiting === 'reportPlace' ? 'within 7 days' : 'within 28 days'}.</>)
        if (hospital?.awaiting === 'medical') add('reports', forDetention ? oneReport : twoReports)
        if (hospital?.awaiting === 'guardian')
          add('evidence', <>At the next hearing, there must be oral or written evidence that a local social services authority, or another person approved by one, is willing to receive the Defendant into guardianship.</>)
        if (requesting)
          add('information', <>Under <Law href={LAW.mha39.href}>{LAW.mha39.text}</Law>, request information from {inSentence(informant.body)} about hospitals which could admit the Defendant.</>)
        if (askingAuthority)
          add('information', <>Under <Law href={LAW.mha39A.href}>{LAW.mha39A.text}</Law>, request the local social services authority for {authority.area} to say whether it, or any other person approved by it, is willing to receive the Defendant into guardianship and, if so, how the guardian’s powers could be expected to be exercised.</>)
        return {
          title:
            hospital?.awaiting === 'medical'
              ? `Adjourn sentencing for further medical evidence from ${forDetention ? 'a registered medical practitioner' : 'two registered medical practitioners'}`
              : hospital?.awaiting === 'guardian'
                ? 'Adjourn sentencing for evidence of a willing guardian'
                : 'Adjourn sentencing for evidence of hospital admission arrangements',
          actions,
        }
      case 'commit': {
        const s14 = sufficient ? [] : plan.s14
        const s18 = sufficient ? plan.s18 : []
        const s20 = [...(sufficient ? alongsideOnly : []), ...plan.s20]
        // The Crown Court's order first, which is what takes the case up, and this court's own.
        if (partial) {
          actions.push(...partial.matters.map((m) => commit(m.key, m.label, m.title, m.provision)))
          actions.push(...ownUp.map((m) => commit(m.key, m.label, m.title, plan.alongside)))
          actions.push(...ownLeft.map(leave))
        } else {
          actions.push(...ownOrders.map((m) => commit(m.key, m.label, m.title, LAW.s20of2)))
        }
        // The charges in the order they were added, whatever each goes under.
        const going = [
          ...plan.s15.map((c) => ({ ...c, law: LAW.s15 })),
          ...s14.map((c) => ({ ...c, law: LAW.s14 })),
          ...s18.map((c) => ({ ...c, law: LAW.s18 })),
          ...s20.map((c) => ({ ...c, law: plan.alongside })),
        ].sort((x, y) => x.label.localeCompare(y.label, 'en', { numeric: true }))
        actions.push(...going.map((c) => commit(`charge-${c.label}`, c.label, c.title, c.law)))
        actions.push(...plan.passed.map(noPenalty))
        addDriving()
        if (committalPsr) add('psr', <>Request a <strong>Pre-Sentence Report</strong> for the Crown Court.</>)
        return {
          ...committalHeading(
            [
              ...(partial ? [...partial.matters, ...ownUp] : ownOrders),
              ...[...plan.s14, ...plan.s20].sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true })),
            ].map((x) => x.label),
            plan.passed.map((c) => c.label),
            sent.map((c) => c.label),
          ),
          actions,
          why: (plan.s15.length > 0 || s14.length > 0) && (
            <p>
              Under <Law href={LAW.s21.href}>{LAW.s21.text}</Law>, the Crown Court has its full
              powers in dealing with an offence committed under{' '}
              {plan.s15.length > 0 ? (
                <Law href={LAW.s15.href}>{LAW.s15.text}</Law>
              ) : (
                <Law href={LAW.s14.href}>{LAW.s14.text}</Law>
              )}
              .
            </p>
          ),
        }
      }
      case 'psr':
        add('adjourn', <>{psrToday ? 'Put the case back for an oral report today.' : <>Adjourn for a <strong>Pre-Sentence Report</strong>.</>}</>)
        return { title: psrToday ? 'Put the case back for an oral report today' : 'Adjourn for a pre-sentence report', actions }
      case 'medical':
        add('adjourn', <>Under <Law href={LAW.pccsa11.href}>{LAW.pccsa11.text}</Law>, adjourn for a medical examination and {wanted}, for {adjournedFor}{hospital?.awaiting === 'reports' ? purpose : '.'}</>)
        add('reports', oneDoctor ? oneReport : twoReports)
        add('bail', <>If bail is granted, a condition of bail must be to undergo the medical examination, attend where directed and comply with all directions for the medical examination and medical {oneDoctor ? 'report' : 'reports'}, under <Law href={EXAMINATION_LAW.href}>{EXAMINATION_LAW.text}</Law>.</>)
        if (adjourning === true) add('pre-sentence', <>Adjourn for a <strong>Pre-Sentence Report</strong>.</>)
        return {
          title: `Adjourn for ${adjourning === true ? 'a pre-sentence report, and for ' : ''}medical examination and ${wanted}`,
          actions,
        }
      case 'guardianship':
      case 'hospital':
        if (ordering) {
          // What the order does, said in the heading and of each offence it is made for.
          const terms = guardianship
            ? `placing the Defendant under the guardianship of ${guardianNamed(defendant.guardianKind, defendant.guardianName)}`
            : `admitting and detaining the Defendant at ${hospital.admission?.hospital}`
          // Every matter this court deals with: the order where it is punishable with
          // imprisonment, and no separate penalty where it is not.
          for (const m of matters) {
            const law = m.kind === 'co' ? LAW.sch10para23 : LAW.sch2para5
            const by = m.kind !== 'charge' && <>under <Law href={law.href}>{law.text}</Law>, {m.key === revokedBy && 'revoke the order and '}</>
            add(m.key, isImprisonable(m.offence)
              ? <><strong>{m.label}</strong> ({m.offence.title}) — {by ? <>{by}re-sentence to</> : 'make'} a {orderName} order under <Law href={LAW.mha37.href}>{LAW.mha37.text}</Law>, {terms}{withCompensation(m.key)}.</>
              : <><strong>{m.label}</strong> ({m.offence.title}) — {by && m.key === revokedBy ? <>{by}impose no separate penalty</> : 'no separate penalty'}{withCompensation(m.key)}.</>)
          }
          for (const d of cdsLeft) add(d.key, <><strong>{d.label}</strong> ({d.title}) — leave the discharge in force.</>)
          addPrior()
          if (!guardianship) actions.push(...safetyActions(hospital))
          addDriving()
          addMoney()
          addAncillary()
          return {
            title: [`Make a ${orderName} order, ${terms}${guardianship ? '' : untilAdmitted(hospital)}`, payable()].filter(Boolean).join('. '),
            actions,
          }
        }
        add('order', <>Under <Law href={LAW.mha37.href}>{LAW.mha37.text}</Law>, make a hospital order, on the evidence of two registered medical practitioners, at least one of them approved under <Law href={LAW.mha12.href}>{LAW.mha12.text}</Law>, that the disorder makes detention in hospital for treatment appropriate, that appropriate treatment is available, and that the order is the most suitable way of dealing with the case.</>)
        return { title: 'Make a hospital order', actions }
      case 'interimHospital':
        add('order', <>Under <Law href={LAW.mha38.href}>{LAW.mha38.text}</Law>, make an interim hospital order for a maximum of 12 weeks, on the evidence of two registered medical practitioners, at least one of them approved under <Law href={LAW.mha12.href}>{LAW.mha12.text}</Law> and at least one of them employed at the hospital.</>)
        return { title: 'Make an interim hospital order', actions }
      case 'sentence': {
        addPrior()
        for (const r of results) {
          const set = r.custody
            ? `custody of ${reductions(r.custody.before, [r.custody.text, 'guilty plea'])}`
            : r.fine
              ? `${assessment.excise.includes(r.matter.key) ? `${r.matter.kind === 'charge' ? '' : 'an '}excise penalty` : `${r.matter.kind === 'charge' ? '' : 'a '}fine`} of ${reductions(pounds(r.fine.beforePlea), [pounds(r.fine.afterPlea), 'guilty plea'], [pounds(assessment.due.fines[r.matter.key] ?? 0), 'means'])}`
              : r.pick
                ? sayPick(r.pick) + (r.withOrder?.fine ? ` and a fine of ${reductions(pounds(r.withOrder.fine.beforePlea), [pounds(r.withOrder.fine.afterPlea), 'guilty plea'], [pounds(assessment.due.fines[r.matter.key] ?? 0), 'means'])}` : '')
                : ''
          const byType = 'guilty plea taken into account by changing type of sentence'
          const what = !r.sentence.plea?.byType ? set : set.endsWith(')') ? set.replace(/\)$/, `; ${byType})`) : `${set} (${byType})`
          const law = r.matter.kind === 'co' ? LAW.sch10para23 : LAW.sch2para5
          add(r.matter.key, <><strong>{r.matter.label}</strong> ({titleOf(r.matter.key, r.matter.offence.title)}) — {r.matter.kind === 'charge' ? what : <>{r.matter.key === revokedBy && 'revoke the order and '}re-sentence to {what}, under <Law href={law.href}>{law.text}</Law></>}{withCompensation(r.matter.key)}.</>)
        }
        // How they are served, in one place: what runs with what, and what follows what.
        const { runs } = assessment
        const all = runs.flat()
        // One order can have been imposed for several offences, each under the order's name.
        const nameOf = (t: TermItem) => (all.filter((o) => o.label === t.label).length > 1 ? `${t.label} (${titleOf(t.key, t.title)})` : t.label)
        const together = (run: TermItem[]) =>
          `${listed(run.map((t) => `${t.label} (${nameOf(t) === t.label ? '' : `${titleOf(t.key, t.title)}, `}${t.text})`))}, ${run.length === 2 ? 'concurrent with each other' : 'all concurrent with one another'}`
        // And, for all of them, against a sentence the Defendant is already serving.
        const serving = assessment.withServing && `, ${assessment.withServing === 'concurrent' ? 'concurrent with' : 'consecutive to'} the sentence the Defendant is already serving`
        const total = <>{totalOf(runs)}{all.length > 1 && ' in total'}{serving}</>
        if (all.length === 1 && serving)
          add('terms', <><strong>Concurrent and consecutive terms</strong> — {total}.</>)
        if (runs.length === 1 && all.length > 1)
          add('terms', <><strong>Concurrent and consecutive terms</strong> — {total}: {together(all)}.</>)
        if (runs.length > 1)
          add('terms', <><strong>Concurrent and consecutive terms</strong> — {total}:<ol className="mh-letters">{runs.map((run, i) => <li key={run[0].key}><strong>{longestOf(run).text}</strong>: {run.length > 1 ? together(run) : nameOf(run[0])}{i > 0 && `${run.length > 1 ? ' and' : ','} consecutive to (${'abcdefghijklmnopqrstuvwxyz'[i - 1]})`}{i < runs.length - 1 ? ';' : '.'}</li>)}</ol></>)
        if (assessment.curfew.credit > 0)
          add('curfew', <><strong>Tagged bail curfew</strong> — {assessment.curfew.credit} {assessment.curfew.credit === 1 ? 'day counts' : 'days count'} towards the sentence, under <Law href={LAW.s325.href}>{LAW.s325.text}</Law>.</>)
        actions.push(...passed.map((p) => noPenalty({ ...p, also: withCompensation(p.key) })))
        // What the order is and what it requires, in the one place.
        const following = requirements.length > 0 && (
          <>
            {' '}the following {requirements.length === 1 ? 'requirement' : 'requirements'}:
            <RequirementList made={requirements} />
          </>
        )
        if (assessment.suspended)
          add('suspended', <>Under <Law href={LAW.s288.href}>{LAW.s288.text}</Law>, suspend the sentence for {formatMonths(custody.operationalMonths ?? 0)}{following ? <>, with a supervision period of {formatMonths(custody.supervisionMonths ?? 0)} and{following}</> : '.'}</>)
        if (assessment.order)
          add('order', <>The community order lasts {formatMonths(order.months ?? 0)}{following ? <> with{following}</> : '.'}</>)
        addDriving()
        addMoney()
        addAncillary()
        const newTitle = assessment.has.custody
          ? assessment.suspended
            ? `Suspended sentence order: ${totalOf(assessment.newRuns)}, suspended for ${formatMonths(custody.operationalMonths ?? 0)}`
            : `Immediate custody: ${totalOf(assessment.runs)}`
          : assessment.has.community
            ? `Community order for ${formatMonths(order.months ?? 0)}`
            : assessment.has.fine
              ? null
              : assessment.has.conditional
                ? 'Conditional discharge'
                : 'Absolute discharge'
        // An activated sentence is counted in immediate custody. Otherwise it is said for itself, ahead of
        // what is passed for the rest where there is any.
        const activatedTitle =
          activated && !assessment.has.custody
            ? `Suspended sentence activated: ${activated.text}`
            : ssoShown && results.length === 0
              ? 'Suspended sentence not activated'
              : null
        const sentenceTitle = results.length > 0 ? newTitle : null
        return {
          // With what is to be paid in all, whatever else is imposed, and where nothing else is there to say.
          title: [
            activatedTitle,
            sentenceTitle,
            payable() ?? (!activatedTitle && !sentenceTitle ? `Total to pay: ${pounds(assessment.due.total)}` : null),
          ]
            .filter(Boolean)
            .join('. '),
          actions,
        }
      }
    }
  }

  // What each step is still waiting on, counted from the one list: an answer belongs
  // to the step it is given in, and an offence's own card to the step that holds them.
  const todoOf = (step: string) =>
    missing.filter(
      (m) => m.target === step || (step === OFFENCES_ID && m.target.startsWith('sent-')),
    ).length

  // Straight after the result that leaves the question open.
  const shortcutStep = powersAsked && shortcut !== null && (
    <PowersShortcut
      shortcut={shortcut}
      charges={plan.s14.map((c) => c.label)}
      laws={shortcut.powers === 'insufficient' ? [LAW.s14] : hospital ? [LAW.mha43] : dangerous ? [LAW.s15, ...(alongsideOnly.length > 0 ? [LAW.s20of2] : [])] : plan.ifSufficient}
      taken={!declined}
      onTake={(taken) => onDecline(!taken)}
    >
      {skipping && worthOf(null)}
    </PowersShortcut>
  )

  const drivingStep = licence.results.length > 0 && reached(TARGET.driving) && (
    <DrivingSection
      licence={licence}
      value={driving}
      onChange={(patch) => setDriving((d) => ({ ...d, ...patch }))}
      custodyBeside={imprisoned}
    />
  )

  const termsStep = termsShown && reached(TERMS_ID) && (
    <TermsSection assessment={judged} onChange={(patch) => setCustody((c) => ({ ...c, ...patch }))}>
      {powersFound}
    </TermsSection>
  )

  const report = (
    <AdjournReport shortcut={early} value={adjourning} onChange={setAdjournPsr} askToday={medicalReport !== true} today={psrToday} onToday={setPsrToday}>
      {waiting.length > 0 && <InterimDisqualification value={interim} onChange={setInterim} />}
    </AdjournReport>
  )

  return (
    <StepTodo of={todoOf}>
      {partial && shortcutStep}
      {early && report}
      {/* Not where the shortcut has taken the case straight to its committal, or to a report. */}
      {!(partial && skipping) && !atReport && (
      <MentalHealthSection
        value={defendant.mental}
        // Each question hangs on a yes to the one before it, so any answer but that
        // retires the answers to all that then go unasked.
        onChange={(mental) => setDefendant((d) => (d.mental === mental ? d : { ...d, ...AFTER_MENTAL, mental }))}
        act={defendant.mentalAct ?? null}
        onAct={(mentalAct) =>
          setDefendant((d) => (d.mentalAct === mentalAct ? d : { ...d, ...AFTER_ACT, mentalAct }))
        }
        hospital={defendant.hospitalSuitable ?? null}
        // Only one method can be the most suitable, so a Yes to either answers the other.
        onHospital={(hospitalSuitable) =>
          setDefendant((d) =>
            d.hospitalSuitable === hospitalSuitable
              ? d
              : hospitalSuitable
                ? { ...d, ...AFTER_METHOD, hospitalSuitable, guardianshipSuitable: false }
                : { ...d, ...(d.hospitalSuitable ? AFTER_METHOD : {}), hospitalSuitable },
          )
        }
        guardianship={defendant.hospitalSuitable === true ? false : (defendant.guardianshipSuitable ?? null)}
        onGuardianship={(guardianshipSuitable) =>
          setDefendant((d) =>
            d.guardianshipSuitable === guardianshipSuitable
              ? d
              : guardianshipSuitable
                ? { ...d, ...AFTER_METHOD, guardianshipSuitable, hospitalSuitable: false }
                : { ...d, ...(d.guardianshipSuitable ? AFTER_METHOD : {}), guardianshipSuitable },
          )
        }
        willing={defendant.guardianWilling ?? null}
        onWilling={(guardianWilling) =>
          setDefendant((d) =>
            d.guardianWilling === guardianWilling
              ? d
              : { ...d, guardianWilling, guardianKind: null, guardianName: null, requestGuardian: null, guardianFrom: null },
          )
        }
        guardianKind={defendant.guardianKind ?? null}
        onGuardianKind={(guardianKind) =>
          setDefendant((d) => (d.guardianKind === guardianKind ? d : { ...d, guardianKind, guardianName: null }))
        }
        guardianName={defendant.guardianName ?? ''}
        onGuardianName={(guardianName) => setDefendant((d) => ({ ...d, guardianName }))}
        requestGuardian={defendant.requestGuardian ?? null}
        onRequestGuardian={(requestGuardian) =>
          setDefendant((d) => ({ ...d, requestGuardian, ...(requestGuardian ? {} : { guardianFrom: null }) }))
        }
        guardianFrom={defendant.guardianFrom ?? null}
        onGuardianFrom={(guardianFrom) => setDefendant((d) => ({ ...d, guardianFrom }))}
        doctors={defendant.hospitalDoctors ?? null}
        onDoctors={(hospitalDoctors) =>
          setDefendant((d) =>
            d.hospitalDoctors === hospitalDoctors ? d : { ...d, ...AFTER_DOCTORS, hospitalDoctors },
          )
        }
        evidence={defendant.hospitalEvidence ?? null}
        onEvidence={(hospitalEvidence) =>
          setDefendant((d) =>
            d.hospitalEvidence === hospitalEvidence
              ? d
              : { ...d, ...AFTER_EVIDENCE, hospitalEvidence },
          )
        }
        withoutEvidence={defendant.withoutEvidence ?? null}
        onWithoutEvidence={(withoutEvidence) =>
          setDefendant((d) => (d.withoutEvidence === withoutEvidence ? d : { ...d, withoutEvidence, ...NO_ADMISSION }))
        }
        restriction={defendant.restriction ?? null}
        onRestriction={(restriction) =>
          setDefendant((d) => ({
            ...d,
            restriction,
            ...NO_ADMISSION,
            ...(restriction ? { hospitalWithin: null, requestInformation: null, informationFrom: null } : { hospitalUntil: null, withoutHospital: null, requestInformation: null, informationFrom: null }),
          }))
        }
        until={defendant.hospitalUntil ?? null}
        onUntil={(hospitalUntil) =>
          setDefendant((d) => ({ ...d, hospitalUntil, ...(hospitalUntil ? { withoutHospital: null, requestInformation: null, informationFrom: null } : NO_ADMISSION) }))
        }
        without={defendant.withoutHospital ?? null}
        onWithout={(withoutHospital) =>
          setDefendant((d) => ({ ...d, withoutHospital, ...(withoutHospital === 'adjourn' ? {} : { requestInformation: null, informationFrom: null }) }))
        }
        within={defendant.hospitalWithin ?? null}
        onWithin={(hospitalWithin) =>
          setDefendant((d) => ({ ...d, hospitalWithin, ...(hospitalWithin ? { requestInformation: null, informationFrom: null } : NO_ADMISSION) }))
        }
        information={defendant.requestInformation ?? null}
        onInformation={(requestInformation) =>
          setDefendant((d) => ({ ...d, requestInformation, ...(requestInformation ? {} : { informationFrom: null }) }))
        }
        informationFrom={defendant.informationFrom ?? null}
        onInformationFrom={(informationFrom) => setDefendant((d) => ({ ...d, informationFrom }))}
        reporting={reporting}
        impracticable={defendant.reportImpracticable ?? null}
        onImpracticable={(reportImpracticable) =>
          setDefendant((d) => ({ ...d, ...(reportImpracticable ? {} : NO_ADMISSION), reportImpracticable }))
        }
        suspicion={defendant.reportSuspicion ?? null}
        onSuspicion={(reportSuspicion) =>
          setDefendant((d) => ({
            ...d,
            reportSuspicion,
            ...(reportSuspicion ? {} : { requestInformation: null, informationFrom: null, reportWithin: null, hospitalName: null, admitToday: null, safety: null, safetyName: null }),
          }))
        }
        reportWithin={defendant.reportWithin ?? null}
        onReportWithin={(reportWithin) =>
          setDefendant((d) => ({
            ...d,
            reportWithin,
            ...(reportWithin ? { requestInformation: null, informationFrom: null } : { hospitalName: null, admitToday: null, safety: null, safetyName: null }),
          }))
        }
        admission={admitting}
        hospitalName={defendant.hospitalName ?? ''}
        onHospitalName={(hospitalName) => setDefendant((d) => ({ ...d, hospitalName }))}
        today={defendant.admitToday ?? null}
        onToday={(admitToday) =>
          setDefendant((d) => ({ ...d, admitToday, ...(admitToday ? { safety: null, safetyName: null } : {}) }))
        }
        safety={defendant.safety ?? null}
        onSafety={(safety) => setDefendant((d) => (d.safety === safety ? d : { ...d, safety, safetyName: null }))}
        safetyName={defendant.safetyName ?? ''}
        onSafetyName={(safetyName) => setDefendant((d) => ({ ...d, safetyName }))}
        offences={offencesHere.length}
        eitherWay={hereCharges.some(isEitherWay)}
        restrictable={hereCharges.some(isImprisonable)}
        imprisonable={imprisonableHere}
        crownOrder={committalOnly}
      />
      )}

      {/* What that leaves to be done here, where it leaves anything. */}
      {hospital && admissionSettled && reached(SHORTCUT_ID) && <HospitalCommittal route={hospital} />}
      {!partial && admissionSettled && reached(SHORTCUT_ID) && shortcutStep}

      {reached('nsp') && penaltyStep}

      {dealtWith.length > 0 && reached(OFFENCES_ID) && (
        <Section
          id={OFFENCES_ID}
          title="Sentence for each offence"
          // It is about community orders and custody, which only these can take.
          guideline={
            cards.some(bearsOnPowers)
              ? { label: 'View overarching guideline', href: IMPOSITION }
              : undefined
          }
        >
          {/* What is worked out is only by which power they go up. */}
          {powersAsked && (
            <div className="mh-notice mh-sec__notice" role="status">
              <p className="mh-notice__title">
                <span aria-hidden="true">⚠</span>
                <span>
                  {inOrder.length === 1
                    ? 'This offence is'
                    : sure === inOrder.length
                      ? 'All of these offences are'
                      : sure === 1
                        ? 'One of these offences is'
                        : 'Some of these offences are'}{' '}
                  going to be committed to the Crown Court.
                </span>
              </p>
              <p>
                To determine under which section of the Sentencing Act 2020
                {/* A restriction order can take it up under section 43 of the other. */}
                {hospital && ' or the Mental Health Act 1983'} {sure === 1 ? 'it' : 'they'} will be
                committed, proceed to sentence{' '}
                {sure === 1 ? 'it as if it were' : 'them as if they were'} being sentenced in
                the Magistrates’ Court.
              </p>
            </div>
          )}
          <div className="mh-sec__cards">
            {dealtWith.map(({ matter, result: r }) =>
              matter === null ? (
                <SsoSentenceCard
                  key="sso"
                  offences={ssos.map((s) => s.offence)}
                  term={ssoTerm!}
                  value={priorShown}
                  onChange={(patch) => setPrior((p) => ({ ...p, ...patch }))}
                  charges={whichAsked ? newCharges.map((c) => ({ value: c.key, label: c.label })) : null}
                  several={fresh.several}
                  clash={ssoClash?.why ?? null}
                  gap={ssoWaiting}
                />
              ) : r === null ? (
                <SettledCard key={matter.key} matter={matter}>
                  This charge is not imprisonable, and so is within Magistrates’ Court powers regardless of
                  the sentence.
                </SettledCard>
              ) : settledBy && settledBy.matter.key !== matter.key ? (
                <SettledCard key={matter.key} matter={matter} worth={worthOf(matter.key)}>
                  {matter.label} does not need to be considered, because the sentence for{' '}
                  {settledBy.matter.kind === 'charge'
                    ? settledBy.matter.label
                    : `the original offence of ${settledBy.matter.offence.title}`}{' '}
                  is already beyond Magistrates’ Court powers.
                </SettledCard>
              ) : (
                <MatterSentenceCard
                  key={matter.key}
                  result={r}
                  guideline={guidelines[matter.key]}
                  loading={loading(matter)}
                  under21={defendant.adult21 === false}
                  disorder={defendant.mental === true}
                  committing={powersAsked}
                  regardless={powersAsked && judged.regardless.includes(matter.key)}
                  worth={worthOf(matter.key)}
                  goingUp={powersAsked || beyondUs}
                  passing={!powersAsked && !beyondUs && adjourning !== true}
                  onChange={(patch) => patchSentence(matter.key, patch)}
                />
              ),
            )}
          </div>
          {!termsShown && powersFound}
        </Section>
      )}

      {/* Straight after the sentences it is about, and the last thing there is until it is put right. */}
      {conflict && (
        <div className="mh-notice mh-cd__stop mh-sec__notice" role="alert">
          <p className="mh-notice__title">
            <span aria-hidden="true">⚠</span>
            <span>A community order cannot be made alongside custody.</span>
          </p>
          {assessment.has.custody ? (
            <p>
              A community order should not run with a custodial sentence, and cannot be made on the same
              occasion as a suspended sentence order. Impose one custodial sentence which reflects the lesser
              offence, or mark the lesser offence as no separate penalty.
            </p>
          ) : (
            <p>
              A community order should not run with a custodial sentence, and the suspended sentence is being
              activated. Change the sentence for {listed(ordered.map((r) => r.matter.label))} or mark{' '}
              {ordered.length > 1 ? 'them' : 'it'} as no separate penalty, or do not activate the suspended
              sentence.
            </p>
          )}
        </div>
      )}

      {/* Where terms one after another would come to more than can be. */}
      {judged.turnsOnTerms && termsStep}

      {reportStep && reached(ADJOURN_REPORT_ID) && report}

      {medicalStep && reached(MEDICAL_REPORT_ID) && (
        <MedicalReport
          value={medicalReport}
          onChange={(medicalReport) => setDefendant((d) => ({ ...d, medicalReport }))}
        >
          {/* Already asked under the other report where that is wanted too. */}
          {waiting.length > 0 && adjourning !== true && <InterimDisqualification value={interim} onChange={setInterim} />}
        </MedicalReport>
      )}

      {dangerStep && reached(DANGER_ID) && (
        <Dangerousness charges={specified.map((m) => m.label)} value={danger} known={duringSchedule14} onChange={setDanger} />
      )}

      {/* Wherever the case goes up, or waits on a hospital, with the licence not yet dealt with. */}
      {waiting.length > 0 && (detaining || awaitingHospital || effectiveToday === 'commit') && reached(INTERIM_ID) && (
        <Section id={INTERIM_ID} title="Interim disqualification">
          <InterimDisqualification value={interim} onChange={setInterim} />
        </Section>
      )}

      {/* Where it is part of the sentence to be passed here. */}
      {!judged.turnsOnTerms && termsStep}

      {/* The parts of the sentence that belong to the case as a whole, once each
          offence has its own. */}
      {(sentencing || ordering) && settled && (
        <>
          {assessment.has.custody && reached(TARGET.custody) && (
            <CustodySection
              assessment={assessment}
              value={custody}
              onChange={(patch) => setCustody((c) => ({ ...c, ...patch }))}
              defendant={defendant}
              onDefendant={(patch) => setDefendant((d) => ({ ...d, ...patch }))}
              hasRequirements={requirements.length > 0}
              onLengthen={lengthen}
              offences={{
                several: results.length + passed.filter((p) => orderKept(p.key) === null).length > 1,
                duringSso,
                breach: breaching && (breaching.key.startsWith('charge-') ? breaching.label : null),
              }}
            />
          )}
          {!assessment.has.custody && assessment.toServe && reached(TARGET.custody) && (
            <ActivatedCustody
              assessment={assessment}
              onChange={(patch) => setCustody((c) => ({ ...c, ...patch }))}
              several={ssos.length > 1}
            />
          )}
          {!tooShort && (
            <>
              {(assessment.order || assessment.suspended) && reached(TARGET.order) && (
                <OrderSection
                  kind={assessment.order ? 'community' : 'suspended'}
                  value={orderHeld}
                  onChange={(patch) => setOrder((o) => ({ ...o, ...patch, requirements: { ...o.requirements, ...patch.requirements } }))}
                  level={level}
                  fined={results.some((r) => r.pick?.disposal === 'fine')}
                  fineGone={fineGone(assessment)}
                  offences={ordered}
                  only={only}
                  span={span}
                />
              )}
              {reached(TARGET.money) && (
                <MoneySection
                  assessment={assessment}
                  ordering={ordering}
                  passed={passedCharges}
                  duties={duties}
                  value={money}
                  onChange={(patch) => setMoney((m) => ({ ...m, ...patch }))}
                />
              )}
              {drivingStep}
              {reached(TARGET.ancillary) && (
                <AncillarySection context={{ ...context, notified: notified.ask ? null : notified.months }} value={ancillary} onChange={setAncillary} />
              )}
            </>
          )}
        </>
      )}

      {!(sentencing || (ordering && settled && !tooShort)) && licensing && drivingStep}

      <hr className="mh-sep" />

      {/* Nothing stands here until there is a result: what it waits on is in the list
          at the foot of the page. */}
      {beforeBail.length === 0 &&
        result && (
          <ResultBox
            id="sentence-result"
            /* Where bail is still to be decided, that decision is the result and this
               is a step towards it. */
            variant={leaving ? 'partial' : 'result'}
            title={headed(result)}
            // Whether the Crown Court is to have a report is asked under this, so it is not said until
            // the result that follows that, even where it was answered earlier in the case.
            actions={result.actions.filter((a) => a.key !== 'psr')}
            explanation={result.why}
          />
        )}

      {effectiveToday === 'commit' && beforeBail.length === 0 && (
        <CommittalReport value={committalPsr} onChange={setCommittalPsr} />
      )}

      {leaving && beforeBail.length === 0 && reached(BAIL_ID) && (
        <div id={TARGET.bail}>
          <BailDetermination
            matters={bailMatters}
            stake={stake}
            only={heldToday ? listed(sent.map((c) => c.label)) : null}
            onDecision={reportBail}
            examination={effectiveToday === 'medical' ? (oneDoctor ? 'one' : 'two') : null}
            serving={imprisoned}
            // The condition is stated as imposed once bail is decided, so what bail
            // would have to carry is not said again.
            lead={
              resultWithBail
                ? {
                    title: resultWithBail.title,
                    after: resultWithBail.after,
                    final: resultWithBail.final,
                    actions: effectiveToday === 'medical' ? resultWithBail.actions.filter((a) => a.key !== 'bail') : resultWithBail.actions,
                  }
                : undefined
            }
          />
        </div>
      )}

      {/* Only once everything above is answered — the result stands, and bail and the
          report where they arise are decided. Until then the wording is not settled,
          so there is nothing for this section to ask or to say. */}
      {effectiveToday && missing.length === 0 && (
        <PronouncementSection
          pronouncement={pronouncement}
          details={details}
          onDetails={setDetails}
        />
      )}
    </StepTodo>
  )
}
