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
  type TermItem,
  totalOf,
} from '../caseSentence'
import { listed } from '../committal'
import { IMPOSITION, IMPOSITION_CUSTODY, IMPOSITION_SUSPENDED, TOTALITY } from '../guidance'
import { formatMonths } from '../sentence'
import { LAW, MIN_SUSPENDED_DAYS, SSO_PERIOD_MONTHS } from '../sentencingLaw'

const SUSPEND = [
  { value: 'suspended' as const, label: 'Suspend the sentence' },
  { value: 'immediate' as const, label: 'Immediate custody' },
]

/** Which terms a rule about length has caught, and what each of them is in days, as the rule is put. */
const lengths = (terms: TermItem[]): string =>
  `${listed(terms.map((t) => `${t.label} is ${Math.round(t.days)} days`))}.`

/** The DOM id of the question whether an exemption from the presumption to suspend is made out. */
export const exemptionId = (key: AskedExemption): string => `custody-exempt-${key}`

/** The supervision orders within s.277A(8) which the prior orders are not asked about, made only for those under
 * 18. */
const YOUTH_ORDERS = 'a youth rehabilitation order, a referral order or a detention and training order'

/** What each is waiting for. */
export const EXEMPTION_TODO: Record<AskedExemption, string> = {
  a: 'say whether the Defendant is in custody for anything else.',
  c: 'say whether the Defendant is detained in hospital.',
  f: 'say whether an offence was committed during one of the orders for young people.',
  g: 'say whether a court order was breached.',
  h: 'say whether suspending the sentence would put an individual at risk.',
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
    /** The orders in force, as "a Community Order". */
    orders: string[]
    /** One which is itself the breach of a court order: a charge by its label, or null for one behind an order.
     * Undefined where none is. */
    breach?: string | null
  }
}) {
  const { terms, presumption, exemption, asked, mustServe, tooShort, leastDays, evenly, unsuspendable } = assessment
  const several = terms.length > 1
  // A least length is each sentence's own, and is not met by what several come to one after another: R v
  // Dover Youth Court, ex p K (1998), on section 1A of the Criminal Justice Act 1982, now section 263.
  const severalNew = terms.filter((t) => t.key !== 'sso').length > 1
  const operational = value.operationalMonths
  const least = defendant.adult21 === false ? LAW.s263 : LAW.mca132

  // The same presumption, under the section for the Defendant's age.
  const [presumed, exemptions] = defendant.adult21 === false ? [LAW.s264A, LAW.s264A_3] : [LAW.s277A, LAW.s277A_3]
  const source = exemption === 'd' ? presumed : exemptions
  const { several: more, orders, breach } = offences
  const wasCommitted = `${more ? 'at least one of the offences was' : 'the offence was'} committed while the Defendant was subject to`
  const questions: Record<AskedExemption, { label: string; hint?: string }> = {
    a: {
      label: `Is the Defendant in custody for anything other than ${more ? 'these offences' : 'this offence'}?`,
      hint: 'Serving a sentence, remanded for another offence, or committed to custody by a court. Service custody counts.',
    },
    c: { label: 'Is the Defendant detained in hospital under a hospital order or direction?' },
    f: {
      label: `${more ? 'Were any of the offences' : 'Was the offence'} committed while the Defendant was subject to ${YOUTH_ORDERS}?`,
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
        return `the Defendant is in custody for something other than ${more ? 'these offences' : 'this offence'}`
      case 'c':
        return 'the Defendant is detained in hospital under a hospital order or direction'
      case 'd':
        return several ? 'the sentences come to more than 12 months' : 'the sentence is more than 12 months'
      case 'e':
        return 'the Defendant is being re-sentenced for an offence for which they were given a Community Order'
      case 'f':
        return `${wasCommitted} ${orders.length > 0 ? orders[0] : YOUTH_ORDERS}`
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

  return (
    <Section
      id="sentence-custody"
      title="Custody"
      guideline={{ label: 'View overarching guideline', href: IMPOSITION }}
    >
      {!several && assessment.has.custody && (
        <p className="mh-hint">
          Under the <Guide href={TOTALITY}>Totality guideline</Guide>, whatever else is imposed,
          the total must be just and proportionate to the offending as a whole.
        </p>
      )}

      {/* What this court can impose, where the terms as set go past it. */}
      {assessment.beyond.length > 0 && (
        <div className="mh-notice mh-cd__stop" role="alert">
          <p className="mh-notice__title">
            <span aria-hidden="true">⚠</span>
            <span>
              {assessment.beyond.map((r) => r.matter.label).join(' and ')}{' '}
              {assessment.beyond.length === 1 ? 'carries' : 'carry'} a term beyond Magistrates’
              Court powers.
            </span>
          </p>
          <p>
            Under <Law href={LAW.s224.href}>{LAW.s224.text}</Law>, a magistrates’ court may not impose
            more than 6 months for a summary offence or 12 months for an offence triable either
            way.
            If that is the sentence the offence requires, commit it to the Crown Court for sentence
            under <Law href={LAW.s14.href}>{LAW.s14.text}</Law>.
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
            is detention in a young offender institution, of at least 21 days, and not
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
          ) : unsuspendable.length > 0 ? (
            <Notice
              {...longEnough('If you would like to consider suspending the sentences, you', MIN_SUSPENDED_DAYS)}
            >
              Under <Law href={LAW.s277.href}>{LAW.s277.text}</Law>, a term of less than {MIN_SUSPENDED_DAYS} days
              cannot be suspended. {lengths(unsuspendable)}
            </Notice>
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
                <Notice more="It is your decision whether to suspend the sentence.">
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

              {presumption === 'exempt' && (
                <p className="mh-hint mh-sec__after">
                  Under <Guide href={IMPOSITION_CUSTODY}>Section 8 of the Imposition guideline</Guide>, suspension
                  may be appropriate where there is a realistic prospect of rehabilitation, no high risk of
                  reoffending or harm, strong personal mitigation, or immediate custody would have a significant
                  harmful impact on others. It may not be where the offender presents a risk to any person,
                  appropriate punishment can only be achieved by immediate custody, or there is a history of poor
                  compliance with court orders and the offender is unlikely to comply in future.
                </p>
              )}

              {presumption !== 'open' && (
                <Options
                  id="custody-suspend"
                  label={
                    presumption === 'applies'
                      ? 'Is the sentence suspended, or do exceptional circumstances justify immediate custody?'
                      : 'Is the sentence suspended?'
                  }
                  hint="A suspended sentence is a custodial sentence, and must not be imposed as a more severe form of community order."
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
                    Under <Law href={LAW.s288.href}>{LAW.s288.text}</Law> and{' '}
                    <Guide href={IMPOSITION_SUSPENDED}>Section 9 of the Imposition guideline</Guide>,
                    the operational period must be at least 6 months and not more than 2 years,
                    tailored to the length of the term, the requirements and the risk of
                    reoffending.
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

          {(mustServe || unsuspendable.length > 0 || (assessment.suspend === 'immediate' && presumption !== 'open')) && (
            <Field
              id="custody-tagged"
              label="How many days has the Defendant spent on bail under a qualifying tagged curfew?"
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
                value={value.taggedDays ?? 0}
                onChange={(taggedDays) => onChange({ taggedDays })}
                min={0}
                max={365}
                unit="days"
                format={(n) =>
                  n === 0 ? 'None' : `${n} ${n === 1 ? 'day' : 'days'} — ${Math.ceil(n / 2)} to count`
                }
              />
            </Field>
          )}
        </>
      )}
    </Section>
  )
}
