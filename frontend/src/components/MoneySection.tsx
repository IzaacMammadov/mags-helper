import { Fragment } from 'react'
import Guide from './Guide'
import Law from './Law'
import Section, { Field, Money, Options, Text, YesNo } from './Section'
import Notice from './Notice'
import TickList from './TickList'
import { compensationSettled, WHY_NOT, type WithoutCompensation } from '../compensation'
import { finesPayable, meansSettled, type CaseAssessment, type MoneyAnswers } from '../caseSentence'
import { fineQuestions, mattersNamed } from '../fineQuestions'
import { reducible, sumOf } from '../means'
import {
  ASSUMED_INCOMES,
  asksBenefit,
  COMMON_COSTS,
  INCOME_PERIODS,
  likelyAble,
  pounds,
  saidFines,
  SURCHARGE,
  SURCHARGE_BASIS_LABEL,
  weeklyIncome,
} from '../fines'
import {
  FINES_APPROACH,
  OTHER_FINANCIAL_ORDERS,
} from '../guidance'
import { type Cite, LAW } from '../sentencingLaw'

const TOTAL = 'Total to pay'

/** Where a matter stands among them: the charges as they were entered, and an earlier order's offences after. */
const entered = (key: string): number => Number(/^charge-(\d+)$/.exec(key)?.[1] ?? 1e9)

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
  ordering,
  passed,
  duties,
  value,
  onChange,
}: {
  assessment: CaseAssessment
  /** Beside a hospital or guardianship order there is no fine and no surcharge to speak of. */
  ordering: boolean
  /** The charges given no separate penalty, for which compensation can be ordered all the same. */
  passed: { key: string; label: string; title: string }[]
  /** What unpaid vehicle excise duty is ordered under, where an offence among them carries it. */
  duties: Cite[]
  value: MoneyAnswers
  onChange: (patch: Partial<MoneyAnswers>) => void
}) {
  const fines = assessment.results
    .filter((r) => r.pick?.disposal === 'fine' || r.withOrder)
    .map((r) => ({ ...r, fine: r.fine ?? r.withOrder?.fine ?? null }))
  const { surcharge, surcharged, excise, due, full, reduced } = assessment
  const withDuty = duties.length > 0
  // The charges in the order they were entered, whether or not each has a penalty, and then what is sentenced again.
  const compensable = [
    ...assessment.results.map((r) => ({ key: r.matter.key, label: r.matter.label, title: r.matter.offence.title })),
    ...passed,
  ].sort((a, b) => entered(a.key) - entered(b.key))
  const given = Object.values(value.withoutCompensation ?? {}).find((w) => typeof w === 'object')
  // Nothing can be said of the total until each part of it has been.
  const estimate = value.income === null ? 0 : likelyAble(weeklyIncome(value.income, value.period))
  const totalled = value.costs !== null && compensable.every(({ key }) => compensationSettled(value, key)) && (!withDuty || value.duty != null) && (fines.length === 0 || value.income !== null) && full.total > 0
  // Those the surcharge is charged on, by name where others are fined which it is not charged on.
  const counted = fines.filter((r) => surcharged.includes(r.matter.key))
  const chargedOn =
    counted.length === fines.length
      ? 'the fines'
      : `the ${counted.length > 1 ? 'fines' : 'fine'} for ${mattersNamed(counted.map((r) => r.matter.label))}`
  const questions = fineQuestions(assessment.results, value)
  const onlyExcise = excise.length > 0 && excise.length === fines.length
  const stuck = totalled && value.limited === true && (!reducible(full) || (value.able != null && due.total > value.able))

  return (
    <Section
      id="sentence-money"
      title="Financial orders"
      guideline={{ label: 'View supplementary information', href: FINES_APPROACH }}
      tight
    >
      {fines.length > 0 && (
        <>
          <div className="mh-form">
          <Field
            id="money-income"
            label="What is the Defendant’s income?"
          >
            <Money
              id="money-income-box"
              value={value.income}
              onChange={(income) => onChange({ income })}
              presets={ASSUMED_INCOMES}
              // Each is a weekly income.
              onPreset={(income) => onChange({ income, period: 'weekly' })}
              preset={value.period === 'weekly' ? value.income : null}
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

          {questions.map(({ about, key, named, prior, larger }) =>
            about === 'most' ? (
              <Options
                key={`most-${key}`}
                id={`money-most-${key}`}
                label={`${named}: what is the maximum fine?`}
                options={saidFines()}
                value={value.most?.[key] ?? null}
                onChange={(level) => onChange({ most: { ...value.most, [key]: level } })}
              />
            ) : (
              <YesNo
                key={`vehicle-${key}`}
                id={`money-vehicle-${key}`}
                label={
                  larger === 'previous'
                    ? prior
                      ? `${named}: had the Defendant been convicted of loitering or soliciting before that offence?`
                      : `${named}: has the Defendant been convicted of loitering or soliciting before?`
                    : larger === 'goods'
                    ? `${named}: was the vehicle a goods vehicle, or adapted to carry more than eight passengers?`
                    : `${named}: was the vehicle adapted to carry more than eight passengers?`
                }
                value={value.vehicle?.[key] ?? null}
                onChange={(was) => onChange({ vehicle: { ...value.vehicle, [key]: was } })}
              />
            ),
          )}

          </div>

          {value.income === null ? (
            <p className="mh-hint">Enter the income above to work out each {onlyExcise ? 'penalty' : 'fine'}.</p>
          ) : (
            <div className="mh-gridwrap">
              <table className="mh-grid mh-sums">
                <thead>
                  <tr>
                    <th scope="col">Offence</th>
                    <th scope="col">Band</th>
                    <th scope="col" className="mh-sums__n">Before plea</th>
                    <th scope="col" className="mh-sums__n">{onlyExcise ? 'Excise penalty' : 'Fine'}</th>
                    {reduced && <th scope="col" className="mh-sums__n">Reduced to</th>}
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
                      <td className="mh-sums__n">{r.fine ? pounds(r.fine.beforePlea) : '—'}</td>
                      <td className="mh-sums__n">
                        <strong>{r.fine ? pounds(r.fine.afterPlea) : '—'}</strong>
                      </td>
                      {reduced && (
                        <td className="mh-sums__n">
                          <strong>{pounds(due.fines[r.matter.key] ?? 0)}</strong>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {value.income !== null &&
            fines
              .filter((r) => asksBenefit(r.matter.offence))
              .map((r) => (
                <Field
                  key={r.matter.key}
                  id={`money-benefit-${r.matter.key}`}
                  label={`${r.matter.label}: what economic benefit is added to the fine? (optional)`}
                >
                  <Money
                    id={`money-benefit-${r.matter.key}-box`}
                    value={value.benefit?.[r.matter.key] ?? null}
                    onChange={(amount) => {
                      const { [r.matter.key]: _was, ...rest } = value.benefit ?? {}
                      onChange({ benefit: amount ? { ...rest, [r.matter.key]: amount } : rest })
                    }}
                    labelledBy={`money-benefit-${r.matter.key}`}
                  />
                </Field>
              ))}
        </>
      )}

      <h3 className="mh-sec__sub">Compensation</h3>
      <div className="mh-form">
        {compensable.map(({ key, label, title }) => {
          const id = `money-comp-${key}`
          const without = value.withoutCompensation?.[key]
          const unordered = typeof without === 'object' ? without : null
          // An amount, or why there is none: the one takes the place of the other.
          const settle = (amount: number | null, none?: WithoutCompensation) => {
            const { [key]: _amount, ...amounts } = value.compensation
            const { [key]: _none, ...rest } = value.withoutCompensation ?? {}
            onChange({
              compensation: amount ? { ...amounts, [key]: amount } : amounts,
              withoutCompensation: none ? { ...rest, [key]: none } : rest,
            })
          }
          return (
            <Fragment key={key}>
              <Field id={id} label={`${label} — ${title}`}>
                <Money
                  id={`${id}-box`}
                  value={value.compensation[key] ?? null}
                  onChange={(amount) => settle(amount)}
                  others={[
                    {
                      label: 'Compensation Not Applicable',
                      on: without === 'inapplicable',
                      onPress: () => settle(null, without === 'inapplicable' ? undefined : 'inapplicable'),
                    },
                    {
                      label: 'Compensation Not Ordered',
                      on: unordered !== null,
                      // The reasons begin as those given for another offence, which they mostly are.
                      onPress: () => settle(null, unordered ? undefined : (given ?? { why: [] })),
                    },
                  ]}
                  labelledBy={id}
                />
                {(value.compensation[key] ?? 0) > 0 && (
                  <Text
                    id={`${id}-for`}
                    value={value.compensationFor[key] ?? ''}
                    onChange={(text) => onChange({ compensationFor: { ...value.compensationFor, [key]: text } })}
                    placeholder="To whom, and for what — e.g. Tesco, for the goods taken"
                    labelledBy={id}
                  />
                )}
              </Field>
              {unordered && (
                <div className="mh-notice" role="status">
                  <p className="mh-notice__title">
                    <span aria-hidden="true">⚠</span>
                    <span id={`${id}-why`}>
                      Under <Law href={LAW.s55.href}>{LAW.s55.text}</Law>, you must give reasons for not ordering
                      compensation.
                    </span>
                  </p>
                  <TickList
                    compact
                    items={WHY_NOT.map((w) => ({ key: w.value, label: w.label }))}
                    selected={unordered.why}
                    onToggle={(why) =>
                      settle(null, {
                        ...unordered,
                        why: unordered.why.includes(why) ? unordered.why.filter((w) => w !== why) : [...unordered.why, why],
                      })
                    }
                    labelledBy={`${id}-why`}
                  />
                  {unordered.why.includes('other') && (
                    <Text
                      id={`${id}-other`}
                      value={unordered.other ?? ''}
                      onChange={(other) => settle(null, { ...unordered, other })}
                      placeholder="Specify the other reason — e.g. the insurer has already paid"
                      labelledBy={`${id}-why`}
                    />
                  )}
                </div>
              )}
            </Fragment>
          )
        })}
      </div>

      <div className="mh-form">
      {!ordering && (
        <div className="mh-ask">
          <div className="mh-label">Surcharge</div>
          <p className="mh-form__said">
            {surcharge.basis === 'none' ? (
              'No surcharge is payable on the sentence as it stands.'
            ) : (
              <>
                <strong>
                  {surcharge.amount < full.surcharge.amount
                    ? `${pounds(full.surcharge.amount)} reduced to ${pounds(surcharge.amount)}`
                    : pounds(surcharge.amount)}
                </strong>{' '}
                — {SURCHARGE_BASIS_LABEL[surcharge.basis].toLowerCase()}
                {surcharge.basis === 'fine' && `: ${SURCHARGE.finePercent}% of ${chargedOn}, to a maximum of ${pounds(SURCHARGE.fineMost)}`}
                .
              </>
            )}
          </p>
        </div>
      )}

      {withDuty && (
        <Field id="money-duty" label="What unpaid duty is ordered?">
          <Money
            id="money-duty-box"
            value={value.duty ?? null}
            onChange={(duty) => onChange({ duty })}
            presets={[{ value: 0, label: 'No unpaid duty' }]}
            labelledBy="money-duty"
          />
        </Field>
      )}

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
      {totalled && reducible(full) && value.limited && (
        <Field id="money-able" label="What is the total amount the Defendant is able to pay?">
          <div className="mh-form__with">
            <Money
              id="money-able-box"
              value={value.able ?? null}
              onChange={(able) => onChange({ able })}
              labelledBy="money-able"
            />
            {estimate > 0 && <span className="mh-muted">Estimated rule of thumb: {pounds(estimate)}</span>}
          </div>
        </Field>
      )}
      </div>
      {/* What is left once all that can be reduced has been, where it is more than they can pay. */}
      {stuck && surcharge.amount > 0 && sumOf(due.compensation) === 0 && (
        <div className="mh-sec__after">
          <Notice>
            Under <Law href={LAW.s42_3.href}>{LAW.s42_3.text}</Law>, the surcharge can only be reduced to allow for
            compensation, and none is ordered. The Defendant must pay the surcharge of {pounds(surcharge.amount)}.
          </Notice>
        </div>
      )}
      {stuck && due.duty > 0 && (
        <div className="mh-sec__after">
          <Notice>
            Under{' '}
            {duties.map((cite, i) => (
              <span key={cite.href}>
                {i > 0 && ' and '}
                <Law href={cite.href}>{cite.text}</Law>
              </span>
            ))}
            , unpaid duty cannot be reduced. The Defendant must pay the unpaid duty of {pounds(due.duty)}.
          </Notice>
        </div>
      )}

      {totalled && meansSettled(value, full) && due.total > 0 && (
        <>
          <div className="mh-sec__after">
            {sumOf(due.compensation) > 0 ? (
              <Notice>
                Under <Law href={LAW.ca7A.href}>{LAW.ca7A.text}</Law>, because compensation is ordered, you must
                make a deduction from benefits order or an attachment of earnings order, unless it would be impracticable
                or inappropriate.
              </Notice>
            ) : (
              <Notice>
                Under <Law href={LAW.ca9.href}>{LAW.ca9.text}</Law>, you can make a deduction from benefits order or
                an attachment of earnings order only if the Defendant consents. Under{' '}
                <Law href={LAW.ca8.href}>{LAW.ca8.text}</Law>, you must make one if they are in default on another sum
                without an adequate reason, unless it would be impracticable or inappropriate.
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
            value={assessment.payment}
            onChange={(payment) => onChange({ payment })}
          />
        </>
      )}

      <div className="mh-totals" role="status">
        {(
          [
            ...finesPayable(assessment).map(({ label, now, was }) => [label, now, was]),
            ...(full.breach > 0 ? [['Breach of SSO', due.breach, full.breach]] : []),
            ['Compensation', sumOf(due.compensation), sumOf(full.compensation)],
            ['Surcharge', surcharge.amount, full.surcharge.amount],
            ...(withDuty ? [['Unpaid duty', due.duty, full.duty]] : []),
            ['Costs', due.costs, full.costs],
            [TOTAL, due.total, full.total],
          ] as [string, number, number][]
        ).filter(([key]) => !ordering || (key !== 'Fines' && key !== 'Surcharge')).map(([key, amount, was]) => (
          <div className={'mh-totals__item' + (key === TOTAL ? ' mh-totals__item--all' : '')} key={key}>
            <span className="mh-totals__key">{key}</span> <strong>{pounds(amount)}</strong>
            {amount < was && <span className="mh-totals__was"> reduced from {pounds(was)}</span>}
          </div>
        ))}
      </div>
    </Section>
  )
}
