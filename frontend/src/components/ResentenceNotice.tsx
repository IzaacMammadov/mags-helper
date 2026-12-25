import type { Offence } from '../types'

/** Why what a prior order was imposed for has to be categorised, above the offences to be: once for the
 * order, however many there are. Nothing is said where none of them has a guideline to do it by. */
export default function ResentenceNotice({ order, offences }: { order: string; offences: Offence[] }) {
  if (!offences.some((o) => o.guidelineUrl || o.guidelineChoices)) return null
  const one = offences.length === 1
  const them = `the original ${one ? 'offence' : 'offences'}`
  return (
    <div className="mh-notice mh-resentence" role="status">
      <p className="mh-notice__title">
        <span aria-hidden="true">⚠</span>
        <span>
          You will be revoking the {order} and resentencing {them}, so you should ask for the details of{' '}
          {them} in order to categorise {one ? 'it' : 'them'} properly.
        </span>
      </p>
    </div>
  )
}
