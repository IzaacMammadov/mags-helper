import { impossibleTarget, orderImpossible, type OrderKind } from '../orders'
import type { Offence } from '../types'

/** The red box on a card which cannot be right as it stands, until it is taken out. */
export function ImpossibleBox({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <div className="mh-card__warning" id={id} role="alert">
      <span aria-hidden="true">⚠</span>
      <span>{children}</span>
    </div>
  )
}

/** The same on an offence no order of the kind can have been made for. Nothing where one can. */
export default function ImpossibleOffence({ kind, id, offence }: { kind: OrderKind; id: number; offence: Offence }) {
  const why = orderImpossible(kind, offence)
  return why && <ImpossibleBox id={impossibleTarget(kind, id)}>{why}</ImpossibleBox>
}
