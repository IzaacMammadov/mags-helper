import Law from './Law'
import { S_14, S_20_2, S_20_4 } from '../orders'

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
}: {
  title: string
  /** What the order was made for, or null while that is not known. */
  route: 'indictment' | 'summary' | null
  /** What is committed, as it follows "commit". */
  commits: string
  under: { text: string; href: string }
  /** What the order was made for, in words: why the new offences can all go with it, or not. */
  because: string
}) {
  return (
    <div className="mh-notice mh-cd__stop" role="alert">
      <p className="mh-notice__title">
        <span aria-hidden="true">⚠</span>
        <span>{title}</span>
      </p>
      {route && (
        <p>
          You should commit {commits} to the Crown Court under <Law href={under.href}>{under.text}</Law>
          . For the new offences, if you deem your sentencing powers insufficient anyway, you should
          as usual also commit them to the Crown Court under{' '}
          <Law href={S_14}>Section 14 of the Sentencing Act 2020</Law>
          {route === 'indictment' ? (
            <>
              . If your powers are sufficient, you should still commit all of the new offences, even
              summary ones, to the Crown Court under{' '}
              <Law href={S_20_2}>Section 20(2) of the Sentencing Act 2020</Law>
              , so that it can sentence everything together. You can do this because {because}.
            </>
          ) : (
            <>
              . If your powers are sufficient, you should still commit any new offences which are
              imprisonable or can lead to a driving disqualification to the Crown Court under{' '}
              <Law href={S_20_4}>Section 20(4) of the Sentencing Act 2020</Law>
              , so that it can sentence everything together. You cannot commit any other new
              offences, because {because}. They should be given no separate penalty.
            </>
          )}
        </p>
      )}
    </div>
  )
}
