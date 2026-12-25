import { Cited } from './BailQuestions'
import Disclosure from './Disclosure'
import { listed } from '../committal'
import { durationDays, scaleOf } from '../sentence'
import { LAW, PRESUMPTION } from '../sentencingLaw'
import type { OutcomeFields } from '../seriousness'
import type { Offence } from '../types'

/** What bears on the prospect of custody: each matter before the court with what it starts at,
 * and whether a suspended sentence order was in force. */
export interface AtStake {
  duringSso: boolean
  /** Or a community order was. */
  duringSupervision: boolean
  matters: { key: string; label: string; fields: OutcomeFields }[]
  /** The indictable-only charges, by the name each goes by: "Charge 1". */
  indictableOnly: string[]
  /** The offences behind the orders to be dealt with as well as the charges. */
  orderOffences: Offence[]
}

/** The presumption that a short sentence is suspended, and so is not immediate; with what takes
 * a case out of it folded away. */
function Presumption() {
  return (
    <div className="mh-notice" role="status">
      <p className="mh-notice__title">
        <span aria-hidden="true">⚠</span>
        <span>
          There is a presumption to suspend all custodial sentences of {PRESUMPTION.months} months or
          less.
        </span>
      </p>
      <p>
        Under <Cited cite={LAW.s277A} /> (<Cited cite={LAW.s264A} /> for a Defendant under 21), such a
        sentence must be suspended unless there are exceptional circumstances or one of the
        conditions listed below applies.
      </p>
      <Disclosure title="When the presumption does not apply">
        <ul className="mh-stake__points">
          <li>The Defendant is already in custody or detained in hospital.</li>
          <li>
            The offence was committed while subject to a supervision order (e.g. Community Order,
            Suspended Sentence Order).
          </li>
          <li>
            You are resentencing a supervision order (e.g. Community Order, Suspended Sentence
            Order).
          </li>
          <li>
            The offence, or an associated offence, occurred in circumstances closely connected with a
            breach of a court order (e.g. Restraining Order).
          </li>
          <li>
            A particular individual is at significant risk of physical or psychological harm were the
            sentence to be suspended.
          </li>
          <li>
            The total consecutive sentence of all convictions is more than {PRESUMPTION.months} months
            custody.
          </li>
        </ul>
      </Disclosure>
    </div>
  )
}

/** Why the custody is likely to be longer than the presumption reaches: an indictable-only charge,
 * which has no range here, or else the tops of the ranges. Null where neither says so. */
function pastPresumption({ matters, indictableOnly }: AtStake): string | null {
  const length = `more than ${PRESUMPTION.months} months`
  if (indictableOnly.length > 0)
    return `${listed(indictableOnly)} ${indictableOnly.length === 1 ? 'is' : 'are'} indictable only, so a custodial sentence of ${length} is likely.`
  const tops = matters
    .map((m) => scaleOf(m.fields).range?.high)
    .flatMap((top) => (top?.disposal === 'custody' && top.days ? [top.days] : []))
  const total = tops.reduce((sum, days) => sum + days, 0)
  if (total <= durationDays(`${PRESUMPTION.months} months`)! + 0.5) return null
  return `${tops.length === 1 ? 'The top of the sentencing range is' : 'The tops of the sentencing ranges add up to'} ${length}’ custody.`
}

/** In place of the presumption, where the sentence is likely to be past it: likely, and so still the
 * question's to settle. */
function Likely({
  reason,
  duringSupervision,
}: {
  reason: string
  duringSupervision: boolean
}) {
  return (
    <div className="mh-notice" role="status">
      <p className="mh-notice__title">
        <span aria-hidden="true">⚠</span>
        <span>There is likely a real prospect of an immediate custodial sentence.</span>
      </p>
      <p>
        {reason} Under <Cited cite={LAW.s277A} /> (
        <Cited cite={LAW.s264A} /> for a Defendant under 21), the presumption to suspend{' '}
        {duringSupervision
          ? 'does not extend to an offence committed while the Defendant was subject to a community order'
          : `applies only to custodial sentences of ${PRESUMPTION.months} months or less`}
        .
      </p>
    </div>
  )
}

/** In place of the presumption, where a community order was in force and so takes the case out of it. */
function NoPresumption() {
  return (
    <div className="mh-notice" role="status">
      <p className="mh-notice__title">
        <span aria-hidden="true">⚠</span>
        <span>
          The presumption to suspend custodial sentences of {PRESUMPTION.months} months or less does
          not apply.
        </span>
      </p>
      <p>
        Under <Cited cite={LAW.s277A} /> (<Cited cite={LAW.s264A} /> for a Defendant under 21), it does
        not extend to an offence committed while the Defendant was subject to a community order.
      </p>
    </div>
  )
}

/** Set above the question, for it to be answered from. Where a suspended sentence order was in
 * force that alone answers it; otherwise whether the sentence is likely to be past the presumption that
 * a short one is suspended, or that presumption itself, then everything the Defendant is facing. */
export default function Prospect({ stake }: { stake: AtStake }) {
  if (stake.duringSso) {
    // True of an offence only being sent for trial as well as of one there is a conviction for.
    return (
      <div className="mh-notice" role="status">
        <p className="mh-notice__title">
          <span aria-hidden="true">⚠</span>
          <span>There is a real prospect of an immediate custodial sentence.</span>
        </p>
        <p>
          An offence was committed during a suspended sentence order. Under{' '}
          <Cited cite={LAW.sch16para14} />, on conviction the suspended sentence must be activated unless
          it would be unjust to do so.
        </p>
      </div>
    )
  }
  const past = pastPresumption(stake)
  return (
    <>
      {past ? (
        <Likely reason={past} duringSupervision={stake.duringSupervision} />
      ) : stake.duringSupervision ? (
        <NoPresumption />
      ) : (
        <Presumption />
      )}
      <Facing matters={stake.matters} />
    </>
  )
}

function Facing({ matters }: { matters: AtStake['matters'] }) {
  return (
    <div className="mh-stake">
      <p className="mh-stake__title">The Defendant is facing:</p>
      <ul className="mh-stake__list">
        {matters.map((m) => (
          <li key={m.key} className="mh-stake__matter">
            <span className="mh-stake__label">{m.label}</span>
            {m.fields.length > 0 && (
              <div className="mh-outcome">
                {m.fields.map(([key, value]) => (
                  <div className="mh-outcome__item" key={key}>
                    <span className="mh-outcome__key">{key}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
