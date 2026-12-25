import Law from './Law'
import { LAW } from '../sentencingLaw'

type Cite = { text: string; href: string }

/** Closes the sentences on a case that is going up: whether the offences taken together are
 * within a Magistrates' Court's powers, and so what they are committed under. Powers are
 * exceeded for the case as a whole and not charge by charge: every either-way offence then goes
 * under section 14, whichever of them it was that exceeded them, and the rest alongside. */
export default function PowersFound({
  powers,
  fresh,
  first,
  rest,
  passed,
  sent,
}: {
  powers: 'sufficient' | 'insufficient'
  /** There are orders before the court too, which these offences are told from. */
  fresh: boolean
  /** The offences the committal turns on, what they are called, and what they go under. */
  first: { count: number; name: string; law: Cite }
  /** The others, where they go under something else. */
  rest: { count: number; law: Cite }
  /** Some of the charges are given no separate penalty, and so do not go. */
  passed: boolean
  /** The charges sent for trial, by number, which are not among these. */
  sent: string[]
}) {
  // Those staying behind are among the offences too, so with any of them there are several.
  const one = first.count + rest.count === 1 && !passed
  const each = (n: number, name: string) => (n === 1 ? `the ${name} offence` : `all of the ${name} offences`)
  const several = (n: number, name: string) => `the ${name} ${n === 1 ? 'offence' : 'offences'}`
  const them = one ? 'it' : 'them'
  const split = rest.count > 0
  const lead = split ? each(first.count, first.name) : one ? 'it' : 'they'
  return (
    <div className="mh-notice mh-powersfound" role="status">
      <p className="mh-notice__title">
        <span aria-hidden="true">⚠</span>
        <span>
          The {sent.length > 0 && 'other '}
          {fresh && 'new '}
          {one ? 'offence' : 'offences'}{' '}
          {powers === 'insufficient' ? (one ? 'exceeds' : 'exceed') : one ? 'is within' : 'are within'}{' '}
          Magistrates’ Court powers{!one && ' overall'}.
        </span>
      </p>
      <p>
        {lead[0].toUpperCase() + lead.slice(1)} will therefore {!split && !one && !passed && 'all '}be committed to
        the Crown Court under <Law href={first.law.href}>{first.law.text}</Law>
        {split && (
          <>
            , and {each(rest.count, 'other')} under <Law href={rest.law.href}>{rest.law.text}</Law>
          </>
        )}
        {passed && ', apart from any receiving no separate penalty'}.
      </p>
      {/* And what the Crown Court can do with them there. */}
      <p>
        {powers === 'insufficient' ? (
          <>
            The Crown Court will have its full powers in sentencing{' '}
            {split ? several(first.count, first.name) : them} under{' '}
            <Law href={LAW.s21.href}>{LAW.s21.text}</Law>
            {split && (
              <>
                , and will be capped at sentencing {several(rest.count, 'other')} within Magistrates’
                Court powers under <Law href={LAW.s23.href}>{LAW.s23.text}</Law>
              </>
            )}
            .
          </>
        ) : (
          <>
            The Crown Court will be capped at sentencing {them} within Magistrates’ Court powers under{' '}
            {first.law === LAW.mha43 ? (
              <>
                <Law href={LAW.mha43.href}>{LAW.mha43.text}</Law>
                {split && (
                  <>
                    {' '}
                    and <Law href={LAW.s23.href}>{LAW.s23.text}</Law>
                  </>
                )}
                , unless it makes the hospital order
              </>
            ) : first.law === LAW.s18 ? (
              <>
                <Law href={LAW.s21.href}>{LAW.s21.text}</Law>
                {split && (
                  <>
                    {' '}
                    and <Law href={LAW.s23.href}>{LAW.s23.text}</Law>
                  </>
                )}
                , but will have its full powers in sentencing {split ? several(first.count, first.name) : them} if
                the Defendant is convicted there of {sent.length === 1 ? sent[0] : 'an offence sent for trial'}
              </>
            ) : (
              <Law href={LAW.s23.href}>{LAW.s23.text}</Law>
            )}
            .
          </>
        )}
      </p>
    </div>
  )
}
