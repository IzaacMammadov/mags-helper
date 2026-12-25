import { useCallback, useState } from 'react'
import BailDetermination from './BailDetermination'
import InterimDisqualification from './InterimDisqualification'
import Law from './Law'
import { CO_LEFT_CHOICE, CoLeftChoice } from './NoSeparatePenalty'
import Section from './Section'
import type { CoLeft } from '../community'
import CommittalReport, { COMMITTAL_REPORT_ID } from './CommittalReport'
import { useMissingMarks } from './MissingMarks'
import type { AtStake } from './Prospect'
import PronouncementSection from './PronouncementSection'
import { NO_ANCILLARY, NO_CONTEXT } from '../ancillary'
import type { BailCharge } from '../bailLaw'
import {
  assessCase,
  NO_CUSTODY,
  NO_DEFENDANT,
  NO_MONEY,
  NO_ORDER,
  NO_PRIOR,
  NOTHING_KNOWN,
} from '../caseSentence'
import {
  type CommittalAdvice,
  committalHeading,
  crownOrdersUp,
  notCommitted,
  orderKept,
} from '../committal'
import { committalActions } from '../committalActions'
import { assessLicence, NO_DRIVING } from '../driving'
import { drivingRule } from '../drivingRules'
import type { Missing } from '../missing'
import { pronounce, type BailDecision, type Details } from '../pronouncement'
import { useSaved } from '../saved'
import { NO_SENTENCE } from '../sentence'
import { LAW } from '../sentencingLaw'

/** What follows a committal of the whole case: the bail decision, and then the
 * pronouncement of both — the committal and the bail or remand.
 *
 * Nothing is sentenced here, so there is no sentence to assess: the pronouncement
 * needs only what is going up, the bail decision, and the details it asks for. */
export default function CommittalPronouncement({
  advice,
  matters,
  stake,
  custodial,
  coAsked,
  onCoLeft,
}: {
  /** Everything the Defendant is facing, for the bail decision. */
  stake: AtStake
  advice: CommittalAdvice
  matters: BailCharge[]
  /** An offence going up is punishable with imprisonment. */
  custodial: boolean
  /** What becomes of this court's own community order is asked above, where it was marked as taking no
   * separate penalty, and so not here again. */
  coAsked: boolean
  /** What becomes of this court's own community order, where it takes no separate penalty. */
  onCoLeft: (value: CoLeft) => void
}) {
  const [details, setDetails] = useSaved<Details>('sentence.details', {})
  const [report, setReport] = useSaved<boolean | null>('sentence.committalPsr', null)
  const [interim, setInterim] = useSaved('sentence.interim', false)
  const [bail, setBail] = useState<BailDecision | null>(null)
  const reportBail = useCallback((decision: BailDecision | null) => setBail(decision), [])

  // This court's own orders that travel with the case, however this committal
  // names them.
  const own =
    advice.kind === 'restricted'
      ? [...advice.ownSso, ...advice.left]
      : advice.kind === 'full'
        ? [...advice.ownMatters, ...advice.left]
        : advice.ownMatters
  const passed = notCommitted(advice)
  // What goes up that the Defendant can be disqualified for, who can be meanwhile.
  const licensable = matters.filter(
    (m) => m.next === 'committed' && drivingRule(m.offence) && !passed.some((p) => p.key === `charge-${m.id}`),
  )
  const disqualifying = interim && licensable.length > 0
  const heading = committalHeading(
    [
      ...advice.matters,
      ...(advice.kind === 'restricted' ? advice.ownSso : advice.ownMatters),
      ...advice.charges.filter((c) => !passed.some((p) => p.key === c.key)),
    ].map((x) => x.label),
    passed.map((p) => p.label),
    advice.sent.map((c) => c.label),
  )
  const pronouncement = pronounce(
    {
      today: 'commit',
      date: new Date(),
      assessment: assessCase({
        matters: [],
        sentences: {},
        guidelines: {},
        defendant: NO_DEFENDANT,
        custody: NO_CUSTODY,
        money: NO_MONEY,
        activated: null,
        known: NOTHING_KNOWN,
        empty: NO_SENTENCE,
      }),
      defendant: NO_DEFENDANT,
      custody: NO_CUSTODY,
      order: NO_ORDER,
      money: NO_MONEY,
      driving: NO_DRIVING,
      licence: assessLicence(NO_DRIVING, []),
      ancillary: NO_ANCILLARY,
      ancillaryContext: NO_CONTEXT,
      notification: {
        convicted: matters
          .filter((c) => c.convicted)
          .map((c) => ({ key: `charge-${c.id}`, name: `${c.label} (${c.offence.title})`, offence: c.offence, disposal: { kind: 'pending' } })),
        activated: null,
        under21: false,
      },
      prior: NO_PRIOR,
      nsp: [],
      sso: null,
      ssoAdjourned: false,
      cdsLeft: [],
      co: [],
      cdsResentenced: [],
      sent: advice.sent,
      heldToday: false,
      brokenOrder: null,
      committal: {
        s14: [],
        s20: advice.charges.filter((c) => !passed.some((p) => p.key === c.key)).map((c) => c.title),
        s18: [],
        noSeparate: passed,
        notSent: passed.filter((p) => p.key.startsWith('charge-')).map((p) => p.title),
        orders: own,
        combined: false,
        custodial,
        crownOrders: crownOrdersUp(advice.matters),
        alongside:
          advice.kind === 'restricted'
            ? 'Section 20(4) of the Sentencing Act 2020'
            : 'Section 20(2) of the Sentencing Act 2020',
      },
      interim: disqualifying ? licensable.map((m) => m.offence.title) : [],
      psrToday: false,
      committalPsr: report === true,
      detained: null,
      hospitalOrder: null,
      guardianship: null,
      sought: 'hospital',
      authority: null,
      awaiting: null,
      informant: null,
      doctors: 'two',
      remandAdmission: null,
      bail,
    },
    details,
  )
  const co = passed.find((p) => orderKept(p.key) === 'co')
  const coOpen = co !== undefined && co.co == null
  const missing: Missing[] = [
    ...(co && coOpen
      ? [
          {
            key: CO_LEFT_CHOICE,
            label: co.label,
            title: co.title,
            todo: 'say whether the Community Order is revoked or left running.',
            target: coAsked ? 'nsp' : 'committal-co',
            at: [CO_LEFT_CHOICE],
          },
        ]
      : []),
    ...(report === null && !coOpen
      ? [
          {
            key: 'committal-psr',
            label: 'Pre-sentence report',
            todo: 'say whether a pre-sentence report should be produced.',
            target: COMMITTAL_REPORT_ID,
            at: ['committal-psr-question'],
          },
        ]
      : []),
    ...(bail || report === null || coOpen
      ? []
      : [{ key: 'bail', label: 'Bail', todo: 'complete the bail decision.', target: 'committal-bail' }]),
  ]
  useMissingMarks('committal', missing)
  const actions = [
    ...committalActions(advice),
    ...(disqualifying
      ? [
          {
            key: 'interim',
            action: (
              <>
                Under <Law href={LAW.rtoa26.href}>{LAW.rtoa26.text}</Law>, impose an interim disqualification from driving.
              </>
            ),
          },
        ]
      : []),
    ...(report
      ? [{ key: 'psr', action: <>Request a <strong>Pre-Sentence Report</strong> for the Crown Court.</> }]
      : []),
  ]

  return (
    <>
      {co && !coAsked && (
        <Section id="committal-co" title="No separate penalty" phase="bail" todo={co.co == null ? 1 : 0}>
          <CoLeftChoice value={co.co ?? null} onChange={onCoLeft} />
        </Section>
      )}
      {/* Each once what is above it has been answered. */}
      {!coOpen && licensable.length > 0 && (
        <Section id="sentence-interim" title="Interim disqualification">
          <InterimDisqualification value={interim} onChange={setInterim} />
        </Section>
      )}
      {!coOpen && <CommittalReport value={report} onChange={setReport} />}
      {!coOpen && report !== null && (
        <div id="committal-bail">
          <BailDetermination matters={matters} stake={stake} onDecision={reportBail} lead={{ ...heading, actions }} />
        </div>
      )}
      {/* Only once the report and bail are decided: until then the wording is not
          settled. */}
      {missing.length === 0 && (
        <PronouncementSection
          pronouncement={pronouncement}
          details={details}
          onDetails={setDetails}
        />
      )}
    </>
  )
}
