import Law from './Law'
import { chargeReach, chargeRoute, listed, raisesPowers } from '../committal'
import { S_14, S_20_2, S_20_4, type CrownFooting } from '../orders'

/** What an order was made for, as the reason what can go with it is what it is. */
export function imposedFor(order: string, offences: number, route: 'indictment' | 'summary' | null): string {
  return route === 'indictment'
    ? `${order} was imposed for ${offences > 1 ? 'at least one' : 'an'} either-way or indictable-only offence`
    : `${order} was imposed ${offences > 1 ? 'only for summary offences' : 'for a summary offence'}`
}

/** An order the Crown Court made, which a Magistrates' Court cannot deal with: where it goes, and
 * what goes with it. One wording for a suspended sentence, a community order and a conditional
 * discharge alike, differing only where the law does. */
export default function CrownOrderNotice({
  title,
  route,
  commits,
  under,
  because,
  footing,
}: {
  title: string
  /** What the order was made for, or null while that is not known. */
  route: 'indictment' | 'summary' | null
  /** What is committed, as it follows "commit". */
  commits: string
  under: { text: string; href: string }
  /** What the order was made for, in words: why the new offences can all go with it, or not. */
  because: string
  /** What the charges and the other orders say of it. */
  footing: CrownFooting
}) {
  // One the classification leaves unsettled does not go up. The rest are then named, not to be taken for all.
  const fresh = footing.charges.filter((c) => chargeRoute(c.offence) !== null)
  const names = fresh.length < footing.charges.length ? listed(fresh.map((c) => c.label)) : null
  // Those which carry only a fine raise no question of the powers by themselves, but go with one which does.
  const eitherWay = fresh.some((c) => raisesPowers(c.offence)) ? fresh.filter((c) => chargeRoute(c.offence) === 'indictment').length : 0
  const one = fresh.length === 1
  const reach = one ? chargeReach(fresh[0].offence) : null
  // One order made for an either-way or indictable-only offence is enough to carry everything.
  const carried = route === 'indictment' ? because : footing.carried
  const s20of4 = <Law href={S_20_4}>Section 20(4) of the Sentencing Act 2020</Law>
  const none = one && reach === null && !carried
  return (
    <div className="mh-notice mh-cd__stop" role="alert">
      <p className="mh-notice__title">
        <span aria-hidden="true">⚠</span>
        <span>{title}</span>
      </p>
      <p>
        You should commit {commits} to the Crown Court under <Law href={under.href}>{under.text}</Law>.
        {fresh.length > 0 && (carried || route) && (
          <>
            {' '}
            {eitherWay > 0 && (
              <>
                For {names ?? (one ? 'the new offence' : 'the new offences')}, if you deem your sentencing powers
                insufficient anyway, you should as usual also commit {one ? 'it' : 'them'} to the Crown Court under{' '}
                <Law href={S_14}>Section 14 of the Sentencing Act 2020</Law>. If your powers are sufficient, you
                should still commit{' '}
              </>
            )}
            {eitherWay === 0 && !none && 'You should also commit '}
            {carried ? (
              <>
                {names ?? (one ? 'the new offence' : 'all of the new offences')}
                {!names && eitherWay > 0 && eitherWay < fresh.length && ', even summary ones,'} to the Crown Court
                under{' '}
                <Law href={S_20_2}>Section 20(2) of the Sentencing Act 2020</Law>, so that it can sentence
                everything together. You can do this because {carried}.
              </>
            ) : none ? (
              <>You cannot commit {names ?? 'the new offence'}, because {because}. It should be given no separate penalty.</>
            ) : one ? (
              <>
                {names ?? 'the new offence'}, which{' '}
                {reach === 'imprisonment' ? 'is imprisonable' : 'can lead to a driving disqualification'}, to the
                Crown Court under {s20of4}, so that it can sentence everything together.
              </>
            ) : (
              <>
                any {names ? `of ${names}` : 'new offences'} which are imprisonable or can lead to a driving
                disqualification to the Crown Court under {s20of4}, so that it can sentence everything together. You
                cannot commit any other new offences, because {because}. They should be given no separate penalty.
              </>
            )}
          </>
        )}
      </p>
    </div>
  )
}
