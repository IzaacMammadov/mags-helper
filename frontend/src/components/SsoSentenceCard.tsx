import { useState } from 'react'
import Guide from './Guide'
import Law from './Law'
import Notice from './Notice'
import NumberSlider from './NumberSlider'
import OffenceHead from './OffenceHead'
import { Requirement } from './OrderSection'
import OutcomeBox from './OutcomeBox'
import { Field, Money, Options, YesNo } from './Section'
import SectionToggle from './SectionToggle'
import TermSlider from './TermSlider'
import { ssoAction, type PriorAnswers, type SsoGap } from '../caseSentence'
import { pounds } from '../fines'
import { custodyTitle, formatMonths } from '../sentence'
import { LAW, SSO_BREACH_FINE_MAX } from '../sentencingLaw'
import { formatTerm, SSO_BREACH_GUIDELINE, SSO_LABEL, type Length } from '../sso'
import { breachOptions, turnsOnCompliance, UNJUST, type SsoCompliance, type SsoPenalty } from '../ssoBreach'
import { onerousDefs, onerousSpan, SSO_WITHIN } from '../ssoRequirements'
import type { Offence } from '../types'

const PENALTIES: { value: SsoPenalty; label: string }[] = [
  { value: 'reduced', label: 'Activate with a lesser term' },
  { value: 'amend', label: 'Amend the order' },
  { value: 'fine', label: 'Impose a fine' },
]

/** One thing to settle, under what can or should be done about it where that needs saying. */
function Stage({ box, children }: { box?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mh-stage">
      {box && <Notice>{box}</Notice>}
      {children}
    </div>
  )
}

/** Any number of a few answers, pressed on and off. */
function Chips<T extends string>({
  id,
  label,
  options,
  value,
  onChange,
}: {
  id: string
  label: string
  options: { value: T; label: string }[]
  value: T[]
  onChange: (value: T[]) => void
}) {
  return (
    <Field id={id} label={label}>
      <div className="mh-chips" role="group" aria-labelledby={id}>
        {options.map((o) => {
          const on = value.includes(o.value)
          return (
            <button
              type="button"
              key={o.value}
              role="checkbox"
              aria-checked={on}
              className={'mh-chip' + (on ? ' mh-chip--on' : '')}
              onClick={() => onChange(options.map((x) => x.value).filter((v) => value.includes(v) !== (v === o.value)))}
            >
              {o.label}
            </button>
          )
        })}
      </div>
    </Field>
  )
}

const GUIDELINES = <Guide href={SSO_BREACH_GUIDELINE}>sentencing guidelines</Guide>
const IN_FULL = <>Under the {GUIDELINES}, the suspended sentence should be activated in full.</>

/** What is done about the suspended sentence order the offences were committed during, set out as the
 * sentence for each offence is and among them. It is one order, and so one card, however many offences
 * it was imposed for. */
export default function SsoSentenceCard({
  offences,
  term,
  value,
  onChange,
  charges,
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
  /** The charges to say which of were committed during the order, where it matters. */
  charges: { value: string; label: string }[] | null
  /** More than one of the new offences was committed during it. */
  several: boolean
  /** Why how serious they are said to be cannot stand beside their own sentences, where it cannot. */
  clash: string | null
  /** What it is waiting on, null once it is settled. */
  gap: SsoGap | null
}) {
  const [open, setOpen] = useState(true)
  // Nothing follows from an answer that cannot stand, nor is anything asked before it is said of which charges.
  const which = charges === null || value.ssoDuring.some((key) => charges.some((c) => c.value === key))
  const stands = which && !clash
  const action = stands ? ssoAction(value) : null
  const amending = action === 'amend' || action === 'extend'
  const custodial = stands && (value.ssoBreach === 'graver' || value.ssoBreach === 'notGraver')
  const unjust = custodial && value.ssoUnjust === true
  const complying = custodial && value.ssoUnjust === false && turnsOnCompliance(value.ssoBreach)
  const requirements = (
    <YesNo
      id="sent-sso-requirements"
      label="Does the order impose community requirements?"
      value={value.ssoRequirements}
      onChange={(ssoRequirements) => onChange({ ssoRequirements })}
    />
  )

  const summary: [string, string][] =
    action !== null && ssoAction(value, term) === 'full'
      ? [['Sentence', custodyTitle(term.text)]]
      : action === 'reduced' && value.ssoReducedTerm
        ? [['Original term', custodyTitle(term.text)], ['Sentence', custodyTitle(formatTerm(value.ssoReducedTerm))]]
        : action === 'fine' && value.ssoFine
          ? [['Sentence', `${pounds(value.ssoFine)} Fine`]]
          : amending && gap === null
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
              {charges && (
                <Chips
                  id="sent-sso-during"
                  label="Which charges were committed during the Suspended Sentence Order?"
                  options={charges}
                  value={value.ssoDuring}
                  onChange={(ssoDuring) => onChange({ ssoDuring })}
                />
              )}
              {which && (
                <Options
                  id="sent-sso-breach"
                  label={`How serious ${several ? 'are the new offences' : 'is the new offence'} compared with the original ${offences.length > 1 ? 'offences' : 'offence'}?`}
                  options={breachOptions(several)}
                  under
                  value={value.ssoBreach}
                  onChange={(ssoBreach) => onChange({ ssoBreach })}
                />
              )}
              {clash && <Notice>{clash}</Notice>}
            </Stage>

            {custodial && (
              <Stage box={value.ssoBreach === 'graver' && IN_FULL}>
                <YesNo
                  id="sent-sso-unjust"
                  label="Are there new and exceptional circumstances which would make it unjust to activate the suspended sentence?"
                  value={value.ssoUnjust}
                  onChange={(ssoUnjust) => onChange({ ssoUnjust })}
                />
                {unjust && (
                  <Chips
                    id="sent-sso-unjust-why"
                    label="What are they?"
                    options={UNJUST}
                    value={value.ssoUnjustWhy}
                    onChange={(ssoUnjustWhy) => onChange({ ssoUnjustWhy })}
                  />
                )}
                {unjust && value.ssoUnjustWhy.length > 0 && (
                  <Options
                    id="sent-sso-action"
                    label="How is the suspended sentence dealt with?"
                    options={PENALTIES.filter((p) => p.value !== 'reduced')}
                    value={value.ssoPenalty}
                    onChange={(ssoPenalty) => onChange({ ssoPenalty })}
                  />
                )}
              </Stage>
            )}

            {complying && (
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
                    // Without any there is nothing to have complied with.
                    { value: 'none', label: 'No community requirements' },
                  ]}
                  value={value.ssoRequirements === false ? 'none' : value.ssoCompliance}
                  onChange={(level) =>
                    onChange(
                      level === 'none'
                        ? { ssoRequirements: false, ssoCompliance: null }
                        : { ssoRequirements: true, ssoCompliance: level as SsoCompliance },
                    )
                  }
                />
              </Stage>
            )}

            {stands && value.ssoBreach === 'noCustody' && (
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

            {/* However the answers come to it, there is nothing further to ask. It is said above of a graver one. */}
            {action === 'full' && value.ssoBreach !== 'graver' && <Stage box={IN_FULL} />}

            {action === 'reduced' && (
              <Stage
                box={
                  value.ssoRequirements !== false && (
                    <>
                      Under the {GUIDELINES}, the term should be reduced for any unpaid work or curfew requirements
                      completed.
                    </>
                  )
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
                {requirements}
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
                    <Field id="sent-sso-onerous" label="What more onerous requirements are imposed, if any?">
                      <div role="group" aria-labelledby="sent-sso-onerous">
                        {onerousDefs(value.ssoMore).map((def) => (
                          <Requirement
                            key={def.id}
                            def={def}
                            state={value.ssoMore[def.id] ?? { on: false, values: {} }}
                            onChange={(state) => onChange({ ssoMore: { ...value.ssoMore, [def.id]: state } })}
                            level={null}
                            span={onerousSpan()}
                            within={SSO_WITHIN}
                          />
                        ))}
                      </div>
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
