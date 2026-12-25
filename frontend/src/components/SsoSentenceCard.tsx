import { useState } from 'react'
import Guide from './Guide'
import Law from './Law'
import Notice from './Notice'
import NumberSlider from './NumberSlider'
import OffenceHead from './OffenceHead'
import OutcomeBox from './OutcomeBox'
import { Field, Money, Options, Text, YesNo } from './Section'
import SectionToggle from './SectionToggle'
import TermSlider from './TermSlider'
import { ssoAction, ssoAmendments, type PriorAnswers, type SsoGap } from '../caseSentence'
import { pounds } from '../fines'
import { custodyTitle, formatMonths } from '../sentence'
import { LAW, SSO_BREACH_FINE_MAX } from '../sentencingLaw'
import { formatTerm, SSO_BREACH_GUIDELINE, SSO_LABEL, type Length } from '../sso'
import { breachOptions, turnsOnCompliance, type SsoPenalty } from '../ssoBreach'
import type { Offence } from '../types'

const PENALTIES: { value: SsoPenalty; label: string }[] = [
  { value: 'reduced', label: 'Activate with a lesser term' },
  { value: 'amend', label: 'Amend the order' },
  { value: 'fine', label: 'Impose a fine' },
]

/** One thing to settle, under what can or should be done about it. */
function Stage({ box, children }: { box: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mh-stage">
      <Notice>{box}</Notice>
      {children}
    </div>
  )
}

const GUIDELINES = <Guide href={SSO_BREACH_GUIDELINE}>sentencing guidelines</Guide>

/** What is done about the suspended sentence order the offences were committed during, set out as the
 * sentence for each offence is and among them. It is one order, and so one card, however many offences
 * it was imposed for. */
export default function SsoSentenceCard({
  offences,
  term,
  value,
  onChange,
  several,
  clash,
  gap,
}: {
  /** What the order was imposed for. Never empty. */
  offences: Offence[]
  /** What its terms come to as they are served. */
  term: { text: string } & Length
  value: PriorAnswers
  onChange: (patch: Partial<PriorAnswers>) => void
  /** There is more than one new offence. */
  several: boolean
  /** Why how serious they are said to be cannot stand beside their own sentences, where it cannot. */
  clash: string | null
  /** What it is waiting on, null once it is settled. */
  gap: SsoGap | null
}) {
  const [open, setOpen] = useState(true)
  const action = ssoAction(value)
  const amending = action === 'amend' || action === 'extend'

  const summary: [string, string][] =
    ssoAction(value, term) === 'full'
      ? [['Sentence', custodyTitle(term.text)]]
      : action === 'reduced' && value.ssoReducedTerm
        ? [['Original term', custodyTitle(term.text)], ['Sentence', custodyTitle(formatTerm(value.ssoReducedTerm))]]
        : action === 'fine' && value.ssoFine !== null
          ? [['Sentence', `${pounds(value.ssoFine)} Fine`]]
          : ssoAmendments(value).length > 0
            ? [['Sentence', 'Order Amended']]
            : []

  return (
    <div className="mh-card mh-sent" id="sent-sso">
      <OffenceHead
        offence={offences[0]}
        also={offences.slice(1)}
        badge={SSO_LABEL}
        heading="h3"
        extraGuideline={{ label: 'View sentencing guideline for breach of SSO', href: SSO_BREACH_GUIDELINE }}
      />
      <div className="mh-ga">
        <SectionToggle label="Sentence" open={open} onToggle={() => setOpen((o) => !o)} todo={gap !== null} />
        {open && (
          <div className="mh-ga__body">
            <Stage
              box={
                <>
                  Under <Law href={LAW.sch16para14.href}>{LAW.sch16para14.text}</Law>, you must activate the
                  sentence unless it would be unjust.
                </>
              }
            >
              <Options
                id="sent-sso-breach"
                label={`How serious ${several ? 'are the new offences' : 'is the new offence'} compared with the original ${offences.length > 1 ? 'offences' : 'offence'}?`}
                options={breachOptions(several)}
                under
                value={value.ssoBreach}
                onChange={(ssoBreach) => onChange({ ssoBreach })}
              />
              {clash && <Notice>{clash}</Notice>}
            </Stage>

            {turnsOnCompliance(value.ssoBreach) && (
              <Stage
                box={
                  <>
                    Under the {GUIDELINES}, the suspended sentence should be activated, in full or
                    in part, depending on compliance.
                  </>
                }
              >
                <Options
                  id="sent-sso-compliance"
                  label="What was the level of compliance with the Suspended Sentence Order?"
                  options={[
                    { value: 'low', label: 'None or low' },
                    { value: 'high', label: 'Medium or high' },
                  ]}
                  value={value.ssoCompliance}
                  onChange={(ssoCompliance) => onChange({ ssoCompliance })}
                />
              </Stage>
            )}

            {value.ssoBreach === 'noCustody' && (
              <Stage
                box={
                  <>
                    Under the {GUIDELINES}, you can activate the suspended sentence with a reduction, amend the
                    order, or impose a fine.
                  </>
                }
              >
                <Options
                  id="sent-sso-action"
                  label="How is the suspended sentence dealt with?"
                  options={PENALTIES}
                  value={value.ssoPenalty}
                  onChange={(ssoPenalty) => onChange({ ssoPenalty })}
                />
              </Stage>
            )}

            {/* However the answers come to it, there is nothing further to ask. */}
            {action === 'full' && (
              <Stage box={<>Under the {GUIDELINES}, the suspended sentence should be activated in full.</>} />
            )}

            {action === 'reduced' && (
              <Stage
                box={
                  <>
                    Under the {GUIDELINES}, the term should be reduced for any unpaid work or curfew requirements
                    completed.
                  </>
                }
              >
                <Field id="sent-sso-term" label="What lesser term is substituted?">
                  <TermSlider
                    id="sent-sso-term"
                    value={value.ssoReducedTerm}
                    onChange={(ssoReducedTerm) => onChange({ ssoReducedTerm })}
                    minDays={1}
                    maxDays={term.days}
                    maxText={term.text}
                    start={term.unit ?? undefined}
                    marks={[{ days: term.days, label: 'Original term', tone: 'limit' }]}
                  />
                </Field>
              </Stage>
            )}

            {action === 'fine' && (
              <Stage
                box={
                  <>
                    Under <Law href={LAW.sch16para13.href}>{LAW.sch16para13.text}</Law>, you can impose a fine of
                    up to {pounds(SSO_BREACH_FINE_MAX)}. The order continues.
                  </>
                }
              >
                <Field id="sent-sso-fine" label="What fine?">
                  <Money
                    id="sent-sso-fine-box"
                    value={value.ssoFine}
                    onChange={(amount) =>
                      onChange({ ssoFine: amount === null ? null : Math.min(SSO_BREACH_FINE_MAX, amount) })
                    }
                    labelledBy="sent-sso-fine"
                  />
                </Field>
              </Stage>
            )}

            {amending && (
              <Stage
                box={
                  <>
                    Under <Law href={LAW.sch16para13.href}>{LAW.sch16para13.text}</Law>, what you can amend
                    depends on the order’s requirements.
                  </>
                }
              >
                <YesNo
                  id="sent-sso-requirements"
                  label="Does the order impose community requirements?"
                  value={value.ssoRequirements}
                  onChange={(ssoRequirements) => onChange({ ssoRequirements })}
                />
              </Stage>
            )}

            {amending && value.ssoRequirements !== null && (
              <Stage
                box={
                  value.ssoRequirements
                    ? 'You can impose more onerous requirements, extend the supervision period and/or extend the operational period.'
                    : 'Without community requirements, you can only extend the operational period.'
                }
              >
                {value.ssoRequirements === true && (
                  <>
                    <Field
                      id="sent-sso-onerous"
                      label="What more onerous requirements are imposed, if any?"
                      hint="Any that could have been included when the order was made."
                    >
                      <Text
                        id="sent-sso-onerous-box"
                        value={value.ssoOnerous}
                        onChange={(ssoOnerous) => onChange({ ssoOnerous })}
                        placeholder="e.g. 40 additional hours of unpaid work"
                        labelledBy="sent-sso-onerous"
                      />
                    </Field>
                    <Field
                      id="sent-sso-supervision"
                      label="By how many months is the supervision period extended?"
                      hint="It may not run past 2 years from the order, or past the operational period."
                    >
                      <NumberSlider
                        id="sent-sso-supervision"
                        value={value.ssoExtendSupervision}
                        onChange={(ssoExtendSupervision) => onChange({ ssoExtendSupervision })}
                        min={0}
                        max={18}
                        unit="months"
                        format={(n) => (n === 0 ? 'Not extended' : formatMonths(n))}
                      />
                    </Field>
                  </>
                )}
                <Field
                  id="sent-sso-operational"
                  label="By how many months is the operational period extended?"
                  hint="It may not run past 2 years from the date the order was made."
                >
                  <NumberSlider
                    id="sent-sso-operational"
                    value={value.ssoExtendOperational}
                    onChange={(ssoExtendOperational) => onChange({ ssoExtendOperational })}
                    min={0}
                    max={18}
                    unit="months"
                    format={(n) => (n === 0 ? 'Not extended' : formatMonths(n))}
                  />
                </Field>
              </Stage>
            )}
          </div>
        )}
      </div>

      {summary.length > 0 && (
        <div className="mh-ga__outcomewrap mh-sent__outcome">
          <OutcomeBox fields={summary} />
        </div>
      )}
    </div>
  )
}
