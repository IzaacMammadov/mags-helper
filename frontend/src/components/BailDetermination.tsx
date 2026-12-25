import type { CommittalHeading } from '../committal'
import { Fragment, useEffect, useRef } from 'react'
import BailConditions, { CompulsoryConditions, CONDITIONS_TARGET } from './BailConditions'
import { Ask, AskEach, Cited, NONE, questionTarget, wording } from './BailQuestions'
import BailResult from './BailResult'
import { useMissingMarks } from './MissingMarks'
import Prospect, { type AtStake } from './Prospect'
import Step from './Step'
import type { ResultAction } from './ResultBox'
import {
  assessBail,
  failureOf,
  knownAnswers,
  TOGETHER,
  indictableForMonitoring,
  LAW,
  nextOf,
  onBailOf,
  openExceptions,
  pruneAnswers,
  type Answers,
  type BailCharge,
  type QuestionId,
  type SectionId,
} from '../bailLaw'
import {
  conditionGaps,
  compulsoryLines,
  conditionLines,
  EXAMINATION_LAW,
  meetsProbation,
  monitoredBy,
  NO_CONDITIONS,
  PURPOSES,
  type Conditions,
  type Purpose,
} from '../bailConditions'
import type { Missing } from '../missing'
import type { BailDecision } from '../pronouncement'
import { dayInWords, lastCourtDay } from '../courtDays'
import { useSaved } from '../saved'

/** What the Act makes a condition of bail, by the key its condition goes by. */
const MUST_IMPOSE: Record<string, React.ReactNode> = {
  drugs: (
    <>
      Under <Cited cite={LAW.s3_6D} />, you must impose, as a condition of bail, that the Defendant undergo
      the relevant assessment and participate in any relevant follow-up proposed.
    </>
  ),
  examination: (
    <>
      Under <Cited cite={EXAMINATION_LAW} />, you must impose, as a condition of bail, that the Defendant
      undergo medical examination.
    </>
  ),
}

// What each part of the decision is. Only "Bail" itself is shown as a heading; these
// name the parts for assistive technology.
const SECTION_TITLES: Record<SectionId, string> = {
  bars: 'Offences for which bail is restricted',
  prospect: 'Prospect of custody',
  exceptions: 'Exceptions to the right to bail',
  decision: 'Bail decision',
  conditions: 'Conditions of bail',
}

/** One section of the decision: ruled off as the sections above the result are, with
 * the questions it puts and what the answers so far amount to. */
function Section({
  title,
  children,
}: {
  /** What the section is, for assistive technology. On the page the one heading —
   * the step's — stands for all of them: they are the same decision carried on, and
   * their questions say what they are about. */
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="mh-bail" aria-label={title}>
      {children}
    </section>
  )
}

/** The bail decision that follows a result, worked through as the Bail Act 1976 sets
 * it out, under the result that raises it.
 *
 * It is given the matters the result deals with — each already known to be one the
 * Defendant has been convicted of, and where it is going — because that is what
 * decides whether there is a right to bail at all. Where there is, it puts each
 * exception the Act allows as a question; where there is not, the decision is the
 * court's. Then the conditions, if bail is granted. Each section appears once the
 * one before it is answered, and the bail result waits at the foot on whatever is
 * still open.
 *
 * Its answers are saved with the case, alongside the sentencing ones. */
export default function BailDetermination({
  matters,
  onDecision,
  lead,
  waiting = false,
  examination = null,
  only = null,
  serving = false,
  stake,
}: {
  matters: BailCharge[]
  /** What the court has already decided, for the bail result to restate so that the
   * last box on the page says everything. */
  lead?: CommittalHeading & { actions: ResultAction[] }
  /** Something asked above this is still unanswered, and the result waits for it. */
  waiting?: boolean
  /** The case is adjourned for a medical examination, which bail must be on condition
   * of the Defendant undergoing. */
  examination?: 'one' | 'two' | null
  /** The charges bail is for, by name, where the Defendant is held from today for the others. */
  only?: string | null
  /** The Defendant has been sentenced to immediate custody today for something else. */
  serving?: boolean
  /** What the Defendant is facing, on which the prospect of custody turns. */
  stake: AtStake
  /** Told the decision once it is reached — bail or not, and on what conditions —
   * and told null while it is still open. For whatever has to state it elsewhere. */
  onDecision?: (decision: BailDecision | null) => void
}) {
  const [saved, setAnswers] = useSaved<Answers>('bail.answers', {})
  // An offence committed during a suspended sentence order puts immediate custody in prospect,
  // so that is answered until the bench says otherwise. It is not saved as the bench's answer,
  // and goes if the order does.
  const { duringSso } = stake
  // Nor is anything asked that what has been entered already answers.
  const known = knownAnswers(matters, stake.orderOffences, serving)
  const answered = (given: Answers): Answers => (duringSso && given.nrp == null ? { ...given, nrp: 'no' } : given)
  const kept = (given: Answers, change: Answers = {}): Answers => {
    const pruned = pruneAnswers(matters, { ...answered(given), ...change, ...known }, known)
    if (given.nrp != null || 'nrp' in change) return pruned
    const { nrp: _presumed, ...rest } = pruned
    return rest
  }
  const answers = { ...answered(saved), ...known }
  const [conditions, setConditions] = useSaved<Conditions>('bail.conditions', NO_CONDITIONS)

  const assessment = assessBail(matters, answers, known)
  const { right, part, outcome } = assessment
  const context = { onBailOf: onBailOf(matters), failure: failureOf(matters) }

  function answer(id: QuestionId, value: string) {
    setAnswers((prev) => kept(prev, { [id]: value || undefined }))
  }
  // The matters decide which questions are asked at all, so a change to them can
  // withdraw questions just as an answer can. Compared by what the engine reads of
  // them, since the list itself is built afresh on every render.
  const mattersKey = JSON.stringify([
    matters.map((m) => [m.id, m.offence.code, m.convicted, m.next]),
    known,
  ])
  useEffect(() => {
    setAnswers((prev) => {
      const next = kept(prev)
      return Object.keys(next).length === Object.keys(prev).length ? prev : next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mattersKey stands for matters
  }, [mattersKey, duringSso, setAnswers])

  /** The questions of one section, in the order they are asked. */
  const questions = (section: SectionId) => {
    const asked = assessment.asked.filter((q) => q.section === section)
    // Asked as one question with an answer to each, where there is more than one of them.
    const together = TOGETHER.filter((id) => asked.some((q) => q.id === id))
    return asked.map(({ id }) => {
        if (together.length > 1 && together.some((t) => t === id))
          return id === together[0] ? (
            <AskEach key="believed" ids={together} answers={answers} onChange={answer} />
          ) : null
        const w = wording(id, context)
        return (
          <Fragment key={id}>
          {id === 'nrp' && <Prospect stake={stake} />}
          <Ask
            id={id}
            question={w.question}
            hint={w.hint}
            options={w.options}
            many={w.many}
            value={answers[id] ?? null}
            onChange={(value) => answer(id, value)}
          />
          </Fragment>
        )
      })
  }
  const reached = (section: SectionId) => assessment.reached.includes(section)

  // ---- Conditions ----
  // Any risk found opens the conditions; none of them is unconditional bail.
  const imposing =
    assessment.granting && answers.conditionsNeeded != null && answers.conditionsNeeded !== NONE
  const risks = (imposing ? answers.conditionsNeeded!.split(',') : []) as Purpose[]
  const yes = (...ids: QuestionId[]) => (ids.some((id) => answers[id] === 'yes') ? ('yes' as const) : undefined)
  const said = (id: QuestionId) => (answers[id] === 'no' ? ('no' as const) : yes(id))
  const monitoring = {
    // Asked above where there is the right to bail; where it was not, the monitoring section
    // asks its own. "nrp" is that there is no such prospect.
    prospect: !assessment.asked.some((q) => q.id === 'nrp') ? null : answers.nrp === 'no' ? ('yes' as const) : ('no' as const),
    duringSso,
    exceptional: assessment.exceptional,
    risks,
    right:
      right?.applies && part
        ? { found: assessment.grounds, open: openExceptions(part, answers, risks) }
        : null,
    // What is believed whatever conditions there are is believed without electronic monitoring.
    settled: {
      surrender: yes('riskSurrender', 'surrenderInView'),
      grounds: yes('riskSurrender'),
      offend: yes('riskOffend', 'riskAssociated'),
      interfere: yes('riskInterfere'),
      associated: yes('riskAssociated'),
      failed: said('failedBefore'),
      onBail: said('onBailAtOffence'),
      arrested: said('arrestedS7'),
    },
    // The offence behind a breached order counts with the charges: on a breach alone it is the
    // only one the proceedings are about.
    indictable: indictableForMonitoring([
      ...matters,
      ...stake.orderOffences.map((offence, i) => ({ id: -1 - i, offence, convicted: true, next: 'other' as const })),
    ]),
  }
  const compulsory = compulsoryLines(assessment.drugCondition, examination)
  const lines =
    assessment.granting && answers.conditionsNeeded != null
      ? conditionLines(imposing ? conditions : NO_CONDITIONS, risks, assessment.drugCondition, examination, monitoring)
      : []
  const conditionsMissing = imposing
    ? conditionGaps(conditions, risks, { drugs: assessment.drugCondition, examination: examination !== null }, monitoring)
    : []

  // ---- What is still open ----
  const missing: Missing[] = [
    ...assessment.asked
      .filter((q) => !q.optional && answers[q.id] == null)
      .map((q) => ({
        key: q.id,
        label: 'Bail',
        todo: `answer the question about ${wording(q.id, context).short}.`,
        target: questionTarget(q.id),
      })),
    ...conditionsMissing.map((gap) => ({
      key: `condition-${gap.field ?? gap.todo}`,
      label: 'Bail',
      todo: gap.todo,
      target: gap.field ?? CONDITIONS_TARGET,
    })),
  ]

  useMissingMarks('bail', missing)

  // Reported by what it says rather than by identity, so it is told once per change.
  const settled = missing.length === 0 && outcome != null
  const decisionKey = settled
    ? JSON.stringify({
        granted: outcome.kind === 'bail',
        // Electronic monitoring is said apart, as the published pronouncement has it.
        conditions:
          outcome.kind === 'bail'
            ? lines.filter((l) => l.key !== 'monitoring' && !compulsory.some((c) => c.key === l.key)).map((l) => l.text)
            : [],
        compulsory: outcome.kind === 'bail' ? compulsory.map((l) => l.text) : [],
        probation: outcome.kind === 'bail' && imposing && meetsProbation(conditions),
        risks: PURPOSES.map((p) => p.value).filter((p) => risks.includes(p)),
        monitored:
          outcome.kind === 'bail' && imposing
            ? monitoredBy(conditions, { drugs: assessment.drugCondition, examination: examination !== null }, monitoring)
            : null,
        // Bail though a drug assessment was refused, which has to be explained.
        drugsRefused: assessment.asked.some((q) => q.id === 'drugNoRisk') && answers.drugNoRisk === 'yes',
        right: right?.applies === true,
        exceptional: assessment.exceptional && outcome.kind === 'bail',
        mustRefuse: outcome.kind === 'mustRefuse',
        barred:
          outcome.kind === 'murder' || outcome.kind === 'treason' || outcome.kind === 'excluded' ? outcome.kind : null,
        // Why bail is withheld, where the Act names the reasons: the exceptions to
        // the right to bail found made out. With no right to bail there are none to
        // name — the refusal is the court's discretion.
        grounds:
          outcome.kind === 'custody'
            ? outcome.grounds.map(({ key, beliefs }) => ({ key, beliefs }))
            : outcome.kind === 'mustRefuse'
              ? [{ key: outcome.ground.key, beliefs: [] }]
              : [],
        part,
        servingToday: serving,
        several: matters.length > 1,
        withoutReasons: [
          ...(matters.some((m) => m.convicted === false) && !assessment.reports ? [] : ['evidence']),
          // Under Part 1A the belief that there would be an offence on bail goes with having been on bail.
          ...(answers.onBailAtOffence === 'no' || (part === 'IA' && assessment.grounds.some((g) => g.key === 'offend'))
            ? ['onBail']
            : []),
          ...(answers.failedBefore === 'no' ? ['failed'] : []),
        ],
      } satisfies BailDecision)
    : 'null'
  const report = useRef(onDecision)
  useEffect(() => {
    report.current = onDecision
  })
  useEffect(() => {
    report.current?.(JSON.parse(decisionKey))
  }, [decisionKey])

  // What the exceptions came to is stated even where it leaves nothing to decide —
  // none made out, or one that forbids bail outright.
  const exceptionsSettled =
    right?.applies === true &&
    reached('exceptions') &&
    (reached('conditions') || outcome?.kind === 'mustRefuse')
  /** No exception applies, which is said with what the Act then makes a condition. */
  const mustGrant = exceptionsSettled && assessment.grounds.length === 0 && outcome?.kind !== 'mustRefuse'

  return (
    <>
      {/* One heading for the whole of the bail decision. Under it, first, any bar on
          this court granting bail at all; then section 4, stated rather than asked,
          since it follows from the charges — shown once the bars are out of the way,
          or at once where there are none. */}
      <Step id="bail" title="Bail" phase="bail" todo={missing.length}>
      <Section title="Bail">
        {reached('bars') && questions('bars')}
        {/* Under section 25, once no exceptional circumstances are found. */}
        {outcome?.kind === 'excluded' && (
          <div className="mh-notice mh-bail__barred" role="status">
            <p className="mh-notice__title">
              <span aria-hidden="true">⚠</span>
              <span>Bail cannot be granted!</span>
            </p>
            <p>
              Under <Cited cite={LAW.cjpoa25} />, because of the current offence and the previous conviction, bail can be granted only if there are exceptional circumstances which justify it.
              You have found none, so you must remand the Defendant in custody.
            </p>
          </div>
        )}
        {/* Charged with murder or treason, there is nothing for this court to decide, only why. */}
        {(outcome?.kind === 'murder' || outcome?.kind === 'treason') && (
          <div className="mh-notice" role="status">
            <p className="mh-notice__title">
              <span aria-hidden="true">⚠</span>
              <span>Magistrates’ Courts cannot grant bail to a Defendant charged with {outcome.kind}!</span>
            </p>
            {outcome.kind === 'murder' ? (
              <p>
                Under <Cited cite={LAW.caja115} />, only a judge of the Crown Court can grant bail. You must
                commit the Defendant to custody to be brought before a judge of the Crown Court, who must
                decide about bail as soon as reasonably practicable and in any event by the end of{' '}
                {/* 48 hours beginning with the day after today: s.115(3) and (7). */}
                {dayInWords(lastCourtDay(2))}.
              </p>
            ) : (
              <p>
                Under <Cited cite={LAW.mca41} />, only a judge of the High Court or the Secretary of State
                can grant bail. You must therefore remand the Defendant in custody.
              </p>
            )}
          </div>
        )}
        {right && assessment.reached.some((s) => s !== 'bars') && (
          <>
            {assessment.exceptional ? (
              // Said in place of the right to bail, which section 25 displaces.
              <div className="mh-notice" role="status">
                <p className="mh-notice__title">
                  <span aria-hidden="true">⚠</span>
                  <span>
                    <Cited cite={LAW.cjpoa25} /> applies, and you have found exceptional circumstances which justify bail.
                  </span>
                </p>
              </div>
            ) : right.applies ? (
              <div className="mh-notice mh-cd__proceed" role="status">
                <p className="mh-notice__title">
                  <span aria-hidden="true">✓</span>
                  <span>The Defendant has the general right to bail.</span>
                </p>
                <p>
                  Under <Cited cite={LAW.s4} />, bail must be granted unless an exception in{' '}
                  <Cited cite={part ? LAW.part(part) : LAW.sch1} /> applies.
                </p>
              </div>
            ) : (
              <div className="mh-notice" role="status">
                <p className="mh-notice__title">
                  <span aria-hidden="true">⚠</span>
                  <span>The Defendant has no general right to bail.</span>
                </p>
                <p>
                  <Cited cite={LAW.s4} /> does not apply because the Defendant has been convicted
                  {matters.some((c) => nextOf(c) === 'committed') && ' and is being committed for sentence'}.
                  Bail is at your discretion.
                </p>
              </div>
            )}
          </>
        )}
      </Section>

      {reached('prospect') && (
        <Section title={SECTION_TITLES.prospect}>
          {questions('prospect')}
        </Section>
      )}

      {reached('exceptions') && part && (
        <Section title={SECTION_TITLES.exceptions}>
          {questions('exceptions')}
        </Section>
      )}

      {(reached('decision') || exceptionsSettled) && (
        <Section title={SECTION_TITLES.decision}>
          {right?.applies &&
            (assessment.grounds.length > 0 ? (
              <div className="mh-notice" role="status">
                <p className="mh-notice__title">
                  <span aria-hidden="true">⚠</span>
                  <span>
                    {assessment.grounds.length === 1
                      ? 'An exception applies, so the Defendant need not be granted bail.'
                      : `${assessment.grounds.length} exceptions apply, so the Defendant need not be granted bail.`}
                  </span>
                </p>
                <p>
                  That leaves the decision with you: you may withhold bail, or grant it all the same.
                </p>
                <ul className="mh-bail__grounds">
                  {assessment.grounds.map((g) => (
                    <li key={g.key}>
                      Under <Cited cite={g.cite} />, {g.text}.
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              mustGrant && (
              <div className="mh-notice mh-cd__proceed" role="status">
                <p className="mh-notice__title">
                  <span aria-hidden="true">✓</span>
                  <span>
                    Under <Cited cite={LAW.s4_1} />, no exception applies, so bail must be
                    granted.
                  </span>
                </p>
                {compulsory.map(({ key }) => (
                  <p key={key}>{MUST_IMPOSE[key]}</p>
                ))}
              </div>
              )
            ))}
          {questions('decision')}
          {/* After the questions which lead to it. */}
          {outcome?.kind === 'mustRefuse' && (
              <div className="mh-notice mh-cd__stop" role="status">
                <p className="mh-notice__title">
                  <span aria-hidden="true">⚠</span>
                  <span>The Defendant may not be granted bail.</span>
                </p>
                <p>
                  Under <Cited cite={outcome.ground.cite} />, {outcome.ground.text}.
                </p>
              </div>
          )}
        </Section>
      )}

      {reached('conditions') && (
        <Section title={SECTION_TITLES.conditions}>
          {/* Where nothing above has said so already. */}
          {!mustGrant && compulsory.length > 0 && (
            <div className="mh-notice mh-cd__proceed" role="status">
              {compulsory.map(({ key }, i) => (
                <p className="mh-notice__title" key={key}>
                  <span aria-hidden="true">{i === 0 && '✓'}</span>
                  <span>{MUST_IMPOSE[key]}</span>
                </p>
              ))}
            </div>
          )}
          {questions('conditions')}
          {/* With no risk to guard against, all there is. */}
          {answers.conditionsNeeded === NONE && compulsory.length > 0 && (
            <div className="mh-conds">
              <CompulsoryConditions lines={compulsory} />
            </div>
          )}
          {imposing && (
            <BailConditions
              conditions={conditions}
              onChange={setConditions}
              compulsory={compulsory}
              risks={risks}
              monitoring={monitoring}
              stake={stake}
            />
          )}
        </Section>
      )}
      </Step>

      <hr className="mh-sep" />
      {/* Nothing stands here until bail is decided: what the decision waits on is in
          the list at the foot of the page. */}
      {missing.length === 0 && !waiting && outcome && (
        <BailResult
          outcome={outcome}
          exceptional={assessment.exceptional}
          conditions={lines}
          only={only}
          lead={lead}
        />
      )}
    </>
  )
}
