import Guide from './Guide'
import Law from './Law'
import Section, { Field, Money, Options, Text, YesNo } from './Section'
import Notice from './Notice'
import { meansSettled, type CaseAssessment, type MoneyAnswers } from '../caseSentence'
import { sumOf } from '../means'
import {
  ASSUMED_INCOMES,
  COMMON_COSTS,
  INCOME_PERIODS,
  likelyAble,
  pounds,
  SURCHARGE_BASIS_LABEL,
  weeklyIncome,
} from '../fines'
import {
  FINES_APPROACH,
  OTHER_FINANCIAL_ORDERS,
} from '../guidance'
import { LAW } from '../sentencingLaw'

/** Everything the Defendant is ordered to pay: the fines, compensation, the
 * surcharge and prosecution costs, added up.
 *
 * Worked exactly as the Sentencing Council's fine calculator works it — the same
 * shares of income, the same caps, the same rounding — so the total here is the
 * total the bench would reach there, without retyping the case into it. What the
 * calculator asks for and this does not is whatever the tool already knows: the
 * bands and percentages set on each offence, the reduction for each plea, and the
 * kind of sentence the surcharge is charged on. */
export default function MoneySection({
  assessment,
  value,
  onChange,
}: {
  assessment: CaseAssessment
  value: MoneyAnswers
  onChange: (patch: Partial<MoneyAnswers>) => void
}) {
  const fines = assessment.results
    .filter((r) => r.pick?.disposal === 'fine' || r.withOrder)
    .map((r) => ({ ...r, fine: r.fine ?? r.withOrder?.fine ?? null }))
  const { surcharge, due, full, reduced } = assessment
  const anyCompensation = sumOf(full.compensation) > 0
  // Nothing can be said of the total until each part of it has been.
  const estimate = value.income === null ? 0 : likelyAble(weeklyIncome(value.income, value.period))
  const totalled = value.costs !== null && (fines.length === 0 || value.income !== null) && full.total > 0

  return (
    <Section
      id="sentence-money"
      title="Financial orders"
      guideline={{ label: 'View supplementary information', href: FINES_APPROACH }}
      tight
    >
      {fines.length > 0 && (
        <>
          <Field
            id="money-income"
            label="What is the Defendant’s income?"
          >
            <Money
              id="money-income-box"
              value={value.income}
              onChange={(income) => onChange({ income })}
              presets={ASSUMED_INCOMES}
              labelledBy="money-income"
            />
          </Field>
          <Options
            id="money-period"
            label="How often is that received?"
            options={INCOME_PERIODS}
            value={value.period}
            onChange={(period) => onChange({ period })}
          />

          {fines
            .filter((r) => r.motorway && !r.withOrder)
            .map((r) => (
              <YesNo
                key={r.matter.key}
                id={`money-motorway-${r.matter.key}`}
                label={`${r.matter.label}: was the offence committed on a motorway?`}
                hint="The maximum fine is level 4 (£2,500) on a motorway and level 3 (£1,000) elsewhere."
                value={value.motorway[r.matter.key] ?? null}
                onChange={(on) => onChange({ motorway: { ...value.motorway, [r.matter.key]: on } })}
              />
            ))}

          <h3 className="mh-sec__sub">Fines</h3>
          {value.income === null ? (
            <p className="mh-hint">Enter the income above to work out each fine.</p>
          ) : (
            <div className="mh-gridwrap">
              <table className="mh-grid mh-sums">
                <thead>
                  <tr>
                    <th scope="col">Offence</th>
                    <th scope="col">Band</th>
                    <th scope="col">Before plea</th>
                    <th scope="col">Fine</th>
                    {reduced && <th scope="col">Reduced to</th>}
                  </tr>
                </thead>
                <tbody>
                  {fines.map((r) => (
                    <tr key={r.matter.key}>
                      <th scope="row">
                        {r.matter.label} — {r.matter.offence.title}
                      </th>
                      <td>
                        {r.pick?.disposal === 'fine' && `Band ${r.pick.band} (${r.pick.percent}%)`}
                        {r.withOrder && `Band ${r.withOrder.band} (${r.withOrder.percent}%), with the community order`}
                        {r.fine?.capped && <span className="mh-muted"> — held to the offence’s maximum</span>}
                      </td>
                      <td>{r.fine ? pounds(r.fine.beforePlea) : '—'}</td>
                      <td>
                        <strong>{r.fine ? pounds(r.fine.afterPlea) : '—'}</strong>
                      </td>
                      {reduced && (
                        <td>
                          <strong>{pounds(due.fines[r.matter.key] ?? 0)}</strong>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <h3 className="mh-sec__sub">Compensation</h3>
      <div className="mh-comp">
        {assessment.results.map((r) => (
          <Field key={r.matter.key} id={`money-comp-${r.matter.key}`} label={`${r.matter.label} — ${r.matter.offence.title}`}>
            <Money
              id={`money-comp-${r.matter.key}-box`}
              value={value.compensation[r.matter.key] ?? null}
              onChange={(amount) => {
                const next = { ...value.compensation }
                if (amount === null || amount === 0) delete next[r.matter.key]
                else next[r.matter.key] = amount
                onChange({ compensation: next })
              }}
              labelledBy={`money-comp-${r.matter.key}`}
            />
            {(value.compensation[r.matter.key] ?? 0) > 0 && (
              <Text
                id={`money-comp-${r.matter.key}-for`}
                value={value.compensationFor[r.matter.key] ?? ''}
                onChange={(text) =>
                  onChange({ compensationFor: { ...value.compensationFor, [r.matter.key]: text } })
                }
                placeholder="To whom, and for what — e.g. Tesco, for the goods taken"
                labelledBy={`money-comp-${r.matter.key}`}
              />
            )}
          </Field>
        ))}
      </div>
      {!anyCompensation && (
        <Field
          id="money-nocomp"
          label="If compensation could be ordered and is not, why not?"
          hint={
            <>
              Under <Law href={LAW.s55.href}>{LAW.s55.text}</Law>, you must give reasons. Leave
              blank where there was no injury, loss or damage.
            </>
          }
        >
          <Text
            id="money-nocomp-box"
            value={value.noCompensation}
            onChange={(noCompensation) => onChange({ noCompensation })}
            placeholder="e.g. the Defendant has no means to pay it"
            labelledBy="money-nocomp"
          />
        </Field>
      )}

      <p className="mh-said">
        <strong className="mh-said__of">Surcharge</strong>
        {surcharge.basis === 'none' ? (
          'No surcharge is payable on the sentence as it stands.'
        ) : (
          <>
            <strong>{pounds(surcharge.amount)}</strong> — {SURCHARGE_BASIS_LABEL[surcharge.basis].toLowerCase()}
            {surcharge.basis === 'fine' && ': 40% of the fines, to a maximum of £2,000'}
            .
          </>
        )}
      </p>

      <Field
        id="money-costs"
        label={
          <>
            What costs are ordered? (See{' '}
            <Guide href={OTHER_FINANCIAL_ORDERS}>supplementary information here</Guide>)
          </>
        }
      >
        <Money
          id="money-costs-box"
          value={value.costs}
          onChange={(costs) => onChange({ costs })}
          presets={[
            { value: 0, label: 'No costs' },
            ...COMMON_COSTS.map((c) => ({ value: c, label: pounds(c) })),
          ]}
          labelledBy="money-costs"
        />
      </Field>

      {totalled && (
        <YesNo
          id="money-limited"
          label="Should the total amount be reduced due to limited means?"
          value={value.limited ?? null}
          onChange={(limited) => onChange({ limited })}
        />
      )}
      {totalled && value.limited && (
        <Field
          id="money-able"
          label={`What is the total amount the Defendant is able to pay?${estimate > 0 ? ` (Estimated rule of thumb: ${pounds(estimate)})` : ''}`}
        >
          <Money
            id="money-able-box"
            value={value.able ?? null}
            onChange={(able) => onChange({ able })}
            labelledBy="money-able"
          />
        </Field>
      )}
      {reduced && value.able != null && due.total > value.able && (
        <div className="mh-sec__after">
          <Notice>
            Under <Law href={LAW.s42_3.href}>{LAW.s42_3.text}</Law>, the surcharge can only be reduced to allow for
            compensation, and none is ordered. The Defendant must pay the surcharge of {pounds(surcharge.amount)}.
          </Notice>
        </div>
      )}

      {totalled && meansSettled(value, full.total) && due.total > 0 && (
        <>
          <div className="mh-sec__after">
            {sumOf(due.compensation) > 0 ? (
              <Notice more="A deduction from benefits order is for a Defendant who is entitled to a relevant benefit. An attachment of earnings order is for one who is in employment.">
                Under <Law href={LAW.ca7A.href}>{LAW.ca7A.text}</Law>, because compensation is ordered, you must
                make a deduction from benefits order or an attachment of earnings order, unless it would be impracticable
                or inappropriate.
              </Notice>
            ) : (
              <Notice>
                Under <Law href={LAW.ca9.href}>{LAW.ca9.text}</Law>, you can make a deduction from benefits order or
                an attachment of earnings order only if the Defendant consents, unless they are already in default on
                another sum.
              </Notice>
            )}
          </div>
          <Options
            id="money-payment"
            label="Should a deduction from benefits order or an attachment of earnings order be made?"
            options={[
              { value: 'benefits' as const, label: 'Deduction from benefits order' },
              { value: 'earnings' as const, label: 'Attachment of earnings order' },
              {
                value: 'none' as const,
                label: sumOf(due.compensation) > 0 ? 'Neither — impracticable or inappropriate' : 'Neither',
              },
            ]}
            value={value.payment ?? null}
            onChange={(payment) => onChange({ payment })}
          />
        </>
      )}

      <div className="mh-outcome mh-sec__total" role="status">
        {(
          [
            ['Fines', sumOf(due.fines), sumOf(full.fines)],
            ...(full.breach > 0 ? [['Breach of SSO', due.breach, full.breach]] : []),
            ['Compensation', sumOf(due.compensation), sumOf(full.compensation)],
            ['Surcharge', surcharge.amount, full.surcharge.amount],
            ['Costs', due.costs, full.costs],
            ['Total to pay', due.total, full.total],
          ] as [string, number, number][]
        ).map(([key, amount, was]) => (
          <div className="mh-outcome__item" key={key}>
            <span className="mh-outcome__key">{key}</span>
            <strong>{amount < was ? `${pounds(was)} reduced to ${pounds(amount)}` : pounds(amount)}</strong>
          </div>
        ))}
      </div>
    </Section>
  )
}
