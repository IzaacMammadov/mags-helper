import { useCallback, useState } from 'react'
import BailDetermination from './BailDetermination'
import { CO_LEFT_CHOICE, CoLeftChoice } from './NoSeparatePenalty'
import Section from './Section'
import type { CoLeft } from '../community'
import CommittalReport, { COMMITTAL_REPORT_ID } from './CommittalReport'
import { useMissingMarks } from './MissingMarks'
import type { AtStake } from './Prospect'
import PronouncementSection from './PronouncementSection'
import { NO_ANCILLARY } from '../ancillary'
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
import { NO_DRIVING } from '../driving'
import type { Missing } from '../missing'
import { pronounce, type BailDecision, type Details } from '../pronouncement'
import { useSaved } from '../saved'
import { NO_SENTENCE } from '../sentence'

/** What follows a committal of the whole case: the bail decision, and then the
 * pronouncement of both — the committal and the bail or remand.
 *
 * Nothing is sentenced here, so there is no sentence to assess: the pronouncement
 * needs only what is going up, the bail decision, and the details it asks for. */
export default function CommittalPronouncement({
  advice,
  matters,
  stake,
  onCoLeft,
}: {
  /** Everything the Defendant is facing, for the bail decision. */
  stake: AtStake
  advice: CommittalAdvice
  matters: BailCharge[]
  /** What becomes of this court's own community order, where it takes no separate penalty. */
  onCoLeft: (value: CoLeft) => void
}) {
  const [details, setDetails] = useSaved<Details>('sentence.details', {})
  const [report, setReport] = useSaved<boolean | null>('sentence.committalPsr', null)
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
      ancillary: NO_ANCILLARY,
      prior: NO_PRIOR,
      nsp: [],
      sso: null,
      ssoAdjourned: false,
      cdsLeft: [],
      co: [],
      cdsResentenced: [],
      sent: advice.sent,
      endorsable: [],
      committal: {
        s14: [],
        s20: advice.charges.filter((c) => !passed.some((p) => p.key === c.key)).map((c) => c.title),
        s18: [],
        noSeparate: passed,
        notSent: passed.filter((p) => p.key.startsWith('charge-')).map((p) => p.title),
        orders: own.map((m) => `${m.label} (${m.title})`),
        crownOrders: crownOrdersUp(advice.matters),
        alongside:
          advice.kind === 'restricted'
            ? 'Section 20(4) of the Sentencing Act 2020'
            : 'Section 20(2) of the Sentencing Act 2020',
      },
      interim: false,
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
  const missing: Missing[] = [
    ...(co && co.co == null
      ? [
          {
            key: CO_LEFT_CHOICE,
            label: co.label,
            title: co.title,
            todo: 'say whether the Community Order is revoked or left running.',
            target: 'committal-co',
            at: [CO_LEFT_CHOICE],
          },
        ]
      : []),
    ...(report === null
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
    ...(bail
      ? []
      : [{ key: 'bail', label: 'Bail', todo: 'complete the bail decision.', target: 'committal-bail' }]),
  ]
  useMissingMarks('committal', missing)
  const actions = [
    ...committalActions(advice),
    ...(report
      ? [{ key: 'psr', action: <>Request a <strong>Pre-Sentence Report</strong> for the Crown Court.</> }]
      : []),
  ]

  return (
    <>
      {co && (
        <Section id="committal-co" title="No separate penalty" phase="bail" todo={co.co == null ? 1 : 0}>
          <CoLeftChoice value={co.co ?? null} onChange={onCoLeft} />
        </Section>
      )}
      <CommittalReport value={report} onChange={setReport} />
      <div id="committal-bail">
        <BailDetermination
          matters={matters}
          stake={stake}
          onDecision={reportBail}
          lead={{ ...heading, actions }}
          waiting={report === null || (co !== undefined && co.co == null)}
        />
      </div>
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
