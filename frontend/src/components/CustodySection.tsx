import Guide from './Guide'
import Law from './Law'
import Notice from './Notice'
import NumberSlider from './NumberSlider'
import Section, { Field, Options, YesNo } from './Section'
import {
  type AskedExemption,
  type CaseAssessment,
  type CustodyAnswers,
  type DefendantAnswers,
  curfewCredit,
  type TermItem,
  totalOf,
} from '../caseSentence'
import { listed } from '../committal'
import { IMPOSITION, IMPOSITION_CUSTODY } from '../guidance'
import { formatMonths } from '../sentence'
import { LAW, LIMIT_MONTHS, MIN_CUSTODY_DAYS, MIN_SUSPENDED_DAYS, SSO_PERIOD_MONTHS } from '../sentencingLaw'

const SUSPEND = [
  { value: 'suspended' as const, label: 'Suspend the sentence' },
  { value: 'immediate' as const, label: 'Immediate custody' },
]

/** Against the sentence the Defendant is already serving. */
const WITH_SERVING = [
  { value: 'concurrent' as const, label: 'Concurrently with that sentence' },
  { value: 'consecutive' as const, label: 'Consecutively to that sentence' },
]

/** Which terms a rule about length has caught, and what each of them is in days, as the rule is put. */
const lengths = (terms: TermItem[]): string =>
  `${listed(terms.map((t) => `${t.label} is ${Math.round(t.days)} days`))}.`

/** The DOM id of the question whether an exemption from the presumption to suspend is made out. */
export const exemptionId = (key: AskedExemption): string => `custody-exempt-${key}`

/** The supervision orders within s.277A(8), but for a suspended sentence order. Of a community order, whether there is one
 * in force is asked with the prior orders, and not whether the offence was committed during one. */
const SUPERVISION_ORDERS =
  'a Community Order, a youth rehabilitation order, a referral order or a detention and training order'

/** What each is waiting for. */
export const EXEMPTION_TODO: Record<AskedExemption, string> = {
  a: 'say whether the Defendant is in custody or detained in hospital for anything else.',
  f: 'say whether an offence was committed during a Community Order or one of the orders for young people.',
  g: 'say whether a court order was breached.',
  h: 'say whether suspending the sentence would put an individual at risk.',
}

/** What the days on bail under a tagged curfew count for, and those on which it was broken where there were any. */
function TaggedCurfew({
  label,
  days,
  broken,
  onChange,
}: {
  label: string
  days: number
  broken: number
  onChange: (days: number, broken: number) => void
}) {
  const inDays = (n: number) => (n === 0 ? 'None' : `${n} ${n === 1 ? 'day' : 'days'}`)
  return (
    <>
      <Field
        id="custody-tagged"
        label={label}
        hint={
          <>
            A curfew of 9 hours or more a day, electronically monitored. Under{' '}
            <Law href={LAW.s325.href}>{LAW.s325.text}</Law>, half the days count towards the
            sentence, rounded up, and you must state the number in open court. Leave at
            none where there were
            none.
          </>
        }
      >
        <NumberSlider
          id="custody-tagged"
          value={days}
          onChange={(n) => onChange(n, Math.min(broken, n))}
          min={0}
          max={365}
          unit="days"
          // At the end of the scale there are none broken.
          format={(n) => (n === 0 ? 'None' : `${inDays(n)} — ${curfewCredit(n, n === days ? broken : 0).credit} to count`)}
        />
      </Field>
      {days > 0 && (
        <Field id="custody-broken" label="On how many of those days was the curfew broken?">
          <NumberSlider
            id="custody-broken"
            value={broken}
            onChange={(n) => onChange(days, n)}
            min={0}
            max={days}
            unit="days"
            format={inDays}
          />
        </Field>
      )}
    </>
  )
}

/** Custody where a suspended sentence is activated and nothing else is to be served: it counts as a sentence passed today,
 * so what a tagged curfew counts for has to be settled (s.325(6)). */
export function ActivatedCustody({
  assessment,
  onChange,
  several,
}: {
  assessment: CaseAssessment
  onChange: (patch: Partial<CustodyAnswers>) => void
  /** The suspended sentence was imposed for more than one offence. */
  several: boolean
}) {
  const { days, broken } = assessment.curfew
  return (
    <Section id="sentence-custody" title="Custody" guideline={{ label: 'View overarching guideline', href: IMPOSITION }}>
      <TaggedCurfew
        label={`How many days did the Defendant spend on bail under a qualifying tagged curfew for the ${several ? 'offences' : 'offence'} the suspended sentence was imposed for?`}
        days={days}
        broken={broken}
        onChange={(ssoTaggedDays, ssoBrokenDays) => onChange({ ssoTaggedDays, ssoBrokenDays })}
      />
    </Section>
  )
}

/** Custody, for the case as a whole: whether the sentence is suspended, which is the
 * Imposition guideline's last question, and which since 22 March 2026 statute answers for
 * most short sentences. The terms are set on each offence's card, and placed against one
 * another in the step after those. */
export default function CustodySection({
  assessment,
  value,
  onChange,
  defendant,
  onDefendant,
  hasRequirements,
  onLengthen,
  offences,
}: {
  assessment: CaseAssessment
  value: CustodyAnswers
  onChange: (patch: Partial<CustodyAnswers>) => void
  defendant: DefendantAnswers
  onDefendant: (patch: Partial<DefendantAnswers>) => void
  /** The suspended sentence order has requirements, so it needs a supervision
   * period. */
  hasRequirements: boolean
  /** Make the new terms long enough, and concurrent. */
  onLengthen: () => void
  /** What is said of the offences in the questions and in what they come to. */
  offences: {
    several: boolean
    /** One was committed during a suspended sentence order. */
    duringSso: boolean
    /** One which is itself the breach of a court order: a charge by its label, or null for one behind an order.
     * Undefined where none is. */
    breach?: string | null
  }
}) {
  const { terms, presumption, exemption, asked, mustServe, tooShort, leastDays, evenly, unsuspendable, partly } = assessment
  const several = terms.length > 1
  // A least length is each sentence's own, and is not met by what several come to one after another: R v
  // Dover Youth Court, ex p K (1998), on section 1A of the Criminal Justice Act 1982, now section 263.
  const severalNew = terms.filter((t) => t.key !== 'sso').length > 1
  const operational = value.operationalMonths
  const least = defendant.adult21 === false ? LAW.s263 : LAW.mca132

  // The same presumption, under the section for the Defendant's age.
  const [presumed, exemptions] = defendant.adult21 === false ? [LAW.s264A, LAW.s264A_3] : [LAW.s277A, LAW.s277A_3]
  const source = exemption === 'd' ? presumed : exemptions
  const { several: more, duringSso, breach } = offences
  const wasCommitted = `${more ? 'at least one of the offences was' : 'the offence was'} committed while the Defendant was subject to`
  const questions: Record<AskedExemption, { label: string }> = {
    a: {
      label: `Is the Defendant in custody or detained in hospital for anything other than ${more ? 'these offences' : 'this offence'}?`,
    },
    f: {
      label: `${more ? 'Were any of the offences' : 'Was the offence'} committed while the Defendant was subject to ${SUPERVISION_ORDERS}?`,
    },
    g: {
      label: `Was ${more ? 'any of the offences' : 'the offence'} a breach of a court order, or closely connected with a breach of one?`,
    },
    h: {
      label:
        'Would suspending the sentence put a particular individual at significant risk of physical or psychological harm?',
    },
  }
  /** Why the presumption does not apply, by the first thing that takes the sentence out of it. */
  const because = (): string => {
    switch (exemption) {
      case 'a':
        return `the Defendant is in custody or detained in hospital for something other than ${more ? 'these offences' : 'this offence'}`
      case 'd':
        return several ? 'the sentences come to more than 12 months' : 'the sentence is more than 12 months'
      case 'e':
        return 'the Defendant is being re-sentenced for an offence for which they were given a Community Order'
      case 'f':
        return `${wasCommitted} ${duringSso ? 'a Suspended Sentence Order' : SUPERVISION_ORDERS}`
      case 'g':
        return breach
          ? `${breach} is a breach of a court order`
          : breach === null
            ? 'an offence being re-sentenced was a breach of a court order'
            : `${more ? 'at least one of the offences was' : 'the offence was'} a breach of a court order, or closely connected with one`
      default:
        return 'suspending the sentence would put a particular individual at significant risk of physical or psychological harm'
    }
  }
  /** What can be done about terms too short to be passed, or to be suspended, there being several of them. With different
   * reductions for a guilty plea, only the longest comes to the total. */
  const longEnough = (lead: string, least: number) => {
    if (!severalNew) return {}
    const [who, label] =
      evenly === null
        ? [`them all at least ${least} days`, `Make them all at least ${least} days and concurrent`]
        : evenly.alike
          ? [`them all the total length (${evenly.days} days)`, `Make them all ${evenly.days} days and concurrent`]
          : [
              `the longest of them the total length (${evenly.days} days)`,
              `Make the longest ${evenly.days} days and all concurrent`,
            ]
    return { more: `${lead} should make ${who} and mark them concurrent.`, action: { label, onClick: onLengthen } }
  }

  const tooShortToSuspend = unsuspendable.length > 0 && (
    <Notice
      id="custody-lengthen"
      {...longEnough('If you would like to consider suspending the sentences, you', MIN_SUSPENDED_DAYS)}
    >
      Under <Law href={LAW.s277.href}>{LAW.s277.text}</Law>, a term of less than {MIN_SUSPENDED_DAYS} days
      cannot be suspended. {lengths(unsuspendable)}
    </Notice>
  )
  // Once each: every offence an order was imposed for carries the order's one label.
  const beyond = [...new Set(assessment.beyond.map((r) => r.matter.label))]

  return (
    <Section
      id="sentence-custody"
      title="Custody"
      guideline={{ label: 'View overarching guideline', href: IMPOSITION }}
    >
      {/* What this court can impose, where the terms as set go past it. */}
      {assessment.beyond.length > 0 && (
        <div className="mh-notice mh-cd__stop" role="alert">
          <p className="mh-notice__title">
            <span aria-hidden="true">⚠</span>
            <span>
              {listed(beyond)} {beyond.length === 1 ? 'carries' : 'carry'}{' '}
              {assessment.beyond.length === 1 ? 'a term' : 'terms'} beyond Magistrates’ Court powers.
            </span>
          </p>
          <p>
            Under <Law href={LAW.s224.href}>{LAW.s224.text}</Law>, a magistrates’ court may not impose
            more than {LIMIT_MONTHS.summary} months for a summary offence or {LIMIT_MONTHS.eitherWay} months for an offence triable either
            way.
          </p>
        </div>
      )}
      <YesNo
        id="custody-age"
        label="Was the Defendant aged 21 or over when convicted?"
        hint={
          <>
            Under <Law href={LAW.s227.href}>{LAW.s227.text}</Law> and{' '}
            <Law href={LAW.s263.href}>{LAW.s263.text}</Law>, the sentence for a Defendant under 21
            is detention in a young offender institution, of at least {MIN_CUSTODY_DAYS.youngAdult} days, and not
            imprisonment.
          </>
        }
        value={defendant.adult21}
        onChange={(adult21) => onDefendant({ adult21 })}
      />

      {tooShort.length > 0 && (
        <div className="mh-sec__after">
          <Notice
            // Made concurrent they can come to no more than they do already, so where that is too short as well
            // nothing can be done but to sentence again.
            {...(severalNew && assessment.newDays >= leastDays - 0.5
              ? longEnough('You', leastDays)
              : {
                  more: severalNew
                    ? `You cannot impose these sentences. ${assessment.newRuns.length > 1 ? `Making them concurrent would not put this right, because they come to only ${totalOf(assessment.newRuns)} in total. ` : ''}You must set longer terms or impose different sentences.`
                    : 'You cannot impose this sentence. You must set a longer term or impose a different sentence.',
                })}
          >
            Under <Law href={least.href}>{least.text}</Law>, {severalNew ? 'each' : 'a'} sentence
            {defendant.adult21 === false ? ' for a Defendant under 21' : ' of imprisonment'} must be at least{' '}
            {leastDays} days{severalNew && ', even if they are consecutive'}. {lengths(tooShort)}
          </Notice>
        </div>
      )}

      {/* How long a term must be to be suspended goes by the Defendant's age, so nothing is said of it before
          that is. */}
      {assessment.has.custody && defendant.adult21 !== null && tooShort.length === 0 && (
        <>
          <h3 className="mh-sec__sub">Suspension of the sentence</h3>
          {mustServe ? (
            <Notice>
              Because you are activating a suspended sentence, the sentence must be immediate custody.
            </Notice>
          ) : tooShortToSuspend && !partly ? (
            tooShortToSuspend
          ) : (
            <>
              {asked.map((key) => (
                <YesNo
                  key={key}
                  id={exemptionId(key)}
                  {...questions[key]}
                  value={value.exempt?.[key] ?? null}
                  // Whether to suspend was answered under what it was answered to before.
                  onChange={(yes) => onChange({ exempt: { ...value.exempt, [key]: yes }, suspend: null })}
                />
              ))}

              {/* What that has come to, and what is to be done about it. */}
              {presumption === 'exempt' && (
                // There is no such decision while one of the terms is too short to be suspended.
                <Notice more={partly ? undefined : 'It is your decision whether to suspend the sentence.'}>
                  Under <Law href={source.href}>{source.text}</Law>, the presumption to suspend does not apply,
                  because {because()}.
                </Notice>
              )}
              {presumption === 'applies' && (
                <Notice
                  more={
                    <>
                      You must suspend the sentence unless exceptional circumstances relating to the offence or the
                      Defendant justify not doing so. Under{' '}
                      <Guide href={IMPOSITION_CUSTODY}>Section 8 of the Imposition guideline</Guide>, the
                      circumstances must truly be exceptional.
                    </>
                  }
                >
                  Under <Law href={presumed.href}>{presumed.text}</Law>, the presumption to suspend applies, because
                  there is no exemption from it.
                </Notice>
              )}

              {partly && presumption !== 'open' && tooShortToSuspend}

              {presumption === 'exempt' && !partly && (
                <p className="mh-hint mh-sec__after">
                  Under <Guide href={IMPOSITION_CUSTODY}>Section 8 of the Imposition guideline</Guide>, suspension
                  may be appropriate where there is a realistic prospect of rehabilitation, no high risk of
                  reoffending or harm, strong personal mitigation, or immediate custody would have a significant
                  harmful impact on others. It may not be where the offender presents a risk to any person,
                  appropriate punishment can only be achieved by immediate custody, or there is a history of poor
                  compliance with court orders and the offender is unlikely to comply in future.
                </p>
              )}

              {presumption !== 'open' && !(partly && presumption === 'exempt') && (
                <Options
                  id="custody-suspend"
                  label={
                    presumption === 'applies'
                      ? 'Is the sentence suspended, or do exceptional circumstances justify immediate custody?'
                      : 'Is the sentence suspended?'
                  }
                  options={
                    presumption === 'applies'
                      ? [
                          SUSPEND[0],
                          { value: 'immediate' as const, label: 'Immediate custody — exceptional circumstances' },
                        ]
                      : SUSPEND
                  }
                  value={assessment.suspend}
                  onChange={(suspend) => onChange({ suspend, chosenUnder: presumption })}
                />
              )}
            </>
          )}

          {assessment.suspended && (
            <>
              <Field
                id="custody-operational"
                label="For how long is the sentence suspended?"
                hint={
                  <>
                    Under <Law href={LAW.s288.href}>{LAW.s288.text}</Law>, the operational period must be at
                    least 6 months and not more than 2 years. It should be tailored to the length of the term,
                    the requirements and the risk of reoffending.
                  </>
                }
              >
                <NumberSlider
                  id="custody-operational"
                  value={operational}
                  onChange={(months) =>
                    onChange({
                      operationalMonths: months,
                      // The supervision period cannot outlast it.
                      supervisionMonths:
                        value.supervisionMonths !== null
                          ? Math.min(value.supervisionMonths, months)
                          : null,
                    })
                  }
                  min={SSO_PERIOD_MONTHS.min}
                  max={SSO_PERIOD_MONTHS.max}
                  unit="months"
                  format={formatMonths}
                />
              </Field>

              {hasRequirements && (
                <Field
                  id="custody-supervision"
                  label="For how long is the supervision period?"
                  hint="The time the requirements have to be completed in: at least 6 months, and not more than 2 years or the operational period if that is shorter."
                >
                  <NumberSlider
                    id="custody-supervision"
                    value={value.supervisionMonths}
                    onChange={(supervisionMonths) => onChange({ supervisionMonths })}
                    min={SSO_PERIOD_MONTHS.min}
                    max={Math.max(SSO_PERIOD_MONTHS.min, operational ?? SSO_PERIOD_MONTHS.max)}
                    unit="months"
                    format={formatMonths}
                  />
                </Field>
              )}
            </>
          )}

          {assessment.asksServing && (
            <YesNo
              id="custody-serving"
              label="Is the Defendant serving a custodial sentence, other than on recall?"
              value={value.serving ?? null}
              onChange={(serving) => onChange({ serving })}
            />
          )}
          {assessment.asksServing && value.serving && (
            <Options
              id="custody-with-serving"
              label={several ? 'How are these sentences to be served?' : 'How is this sentence to be served?'}
              options={WITH_SERVING}
              value={assessment.withServing}
              onChange={(withServing) => onChange({ withServing })}
            />
          )}

          {assessment.toServe && (
            <TaggedCurfew
              label="How many days has the Defendant spent on bail under a qualifying tagged curfew?"
              days={assessment.curfew.days}
              broken={assessment.curfew.broken}
              onChange={(taggedDays, brokenDays) => onChange({ taggedDays, brokenDays })}
            />
          )}
        </>
      )}
    </Section>
  )
}
