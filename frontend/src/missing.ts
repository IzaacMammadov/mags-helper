import { canResentence, dischargesOf, type CdEntry } from './breaches'
import { couldGoWith, destination, type ChargeEntry } from './committal'
import { unsaidOf, unsaidTarget } from './analogous'
import { askedHere, type AskedOn } from './saidOnce'
import { RECORD_QUESTIONS } from './minimum'
import { goesByOverload } from './overload'
import { canRevoke, CO_LABEL, type CoEntry } from './community'
import { impossibleTarget, orderImpossible, type OrderKind } from './orders'
import { ssoArranged, ssoTermAsked, SSO_LABEL, SSO_SERVED, type SsoEntry } from './sso'
import type { Offence } from './types'

/** One answer the tool is still waiting on before it can say anything about the
 * case as a whole. */
export interface Missing {
  /** Unique across the whole list — the list key. */
  key: string
  /** What the answer belongs to, named as its card or section names itself:
   * "Charge 2", "Conviction during CD", "Conviction during Community Order". */
  label: string
  /** The offence, where the answer belongs to one. A section's own opening question
   * belongs to none. */
  title?: string
  /** What has to be done, as an instruction that follows the name: "complete the
   * Sentencing Categorisation." */
  todo: string
  /** The element id to jump to, where the answer is given. */
  target: string
  /** The ids of the question itself, narrowest first, where the target is the card or
   * section that holds it. The margin marks the first of them that is on the page,
   * and the target where none is — a question folded away with its panel. */
  at?: string[]
  /** Something entered that cannot be right, rather than an answer still to be given. */
  error?: boolean
}

// Each of these is the whole of what its section still needs, and the page reads a
// section as answered exactly when its list is empty. So the list shown to the bench
// and the gate that holds the result back are one thing and cannot disagree: nothing
// can be waited on without being named, or named without being waited on.

/** The DOM id a charge's card carries, so the list can point at it. */
export function chargeTarget(id: number): string {
  return `charge-${id}`
}

/** The DOM id of a card's Sentencing Categorisation, from the card's own. */
export function assessmentTarget(card: string): string {
  return `${card}-assessment`
}

/** The DOM id the card of an offence the community order was imposed for carries. */
export function coTarget(id: number): string {
  return `co-card-${id}`
}

/** The DOM id of what is asked of a conditional discharge itself. */
export const cdDetailsTarget = (discharge: number): string => `cd-details-${discharge}`

/** The DOM id the card of an offence a conditional discharge was imposed for carries. */
export function cdTarget(id: number): string {
  return `cd-card-${id}`
}

/** The DOM id of the question whether a charge is related to one sent for trial. */
export const relatedTarget = (id: number): string => `charge-${id}-related`

/** Of a question about the record. */
export const recordTarget = (id: number, question: string): string => `charge-${id}-record-${question}`

/** And of whether the Defendant has already pleaded guilty to it. */
export const pleadedTarget = (id: number): string => `charge-${id}-pleaded`

/** What is still wanted to categorise an offence. */
const categorisationTodo = (offence: Offence): string =>
  goesByOverload(offence) ? 'say by what percentage the weight was exceeded.' : 'complete the Sentencing Categorisation.'

/** What is only the breach of an order is no offence, and cannot be sentenced as a charge: the order it
 * breached is what is dealt with. */
export const notAnOffence = (offence: Offence): boolean => offence.classification?.kind === 'breach'

/** The offences entered behind an order which it cannot have been made for, each to be taken out. Nothing more
 * is asked of the order until they are. */
function impossibleOnes(kind: OrderKind, entries: { id: number; offence: Offence }[], label: (id: number) => string): Missing[] {
  return entries
    .filter((e) => orderImpossible(kind, e.offence) !== null)
    .map((e) => ({
      key: `${kind}-impossible-${e.id}`,
      label: label(e.id),
      title: e.offence.title,
      todo: 'remove the offence.',
      target: impossibleTarget(kind, e.id),
      error: true,
    }))
}

/** What the card of an offence to be sentenced here is waiting for, where it is: the next question about one which has
 * no guideline of its own, or something to pick in its guideline. */
function uncategorised(offence: Offence, card: string, pending: boolean | undefined, on: AskedOn): { todo: string; at: string[] }[] {
  const unsaid = unsaidOf(offence)
  // Waited on where it is asked, which can be the card of another charge of the same offence.
  if ((unsaid?.question === 'custody' || unsaid?.question === 'crown') && !askedHere(on, unsaid.question, card, offence)) return []
  if (unsaid) return [{ todo: unsaid.todo, at: [unsaidTarget(card, unsaid.question), assessmentTarget(card)] }]
  return pending ? [{ todo: categorisationTodo(offence), at: [assessmentTarget(card)] }] : []
}

/** A charge is answered when there is nothing left to choose in its guideline, or in what is asked where it has
 * none. */
export function chargesMissing(
  entries: ChargeEntry[],
  pending: Record<number, boolean>,
  on: AskedOn,
): Missing[] {
  // Numbered before anything is dropped, so each keeps the name its card carries.
  return entries.flatMap((entry, i): Missing[] => {
    const named = { label: `Charge ${i + 1}`, title: entry.offence.title, target: chargeTarget(entry.id) }
    if (notAnOffence(entry.offence))
      return [
        {
          ...named,
          key: `charge-impossible-${entry.id}`,
          todo: 'remove the offence.',
          target: impossibleTarget('charge', entry.id),
          error: true,
        },
      ]
    const others = couldGoWith(entry, entries)
    const { waiting } = entry
    return [
      // A second offence with a weapon has a minimum only where it is sentenced.
      ...(waiting && (entry.offence.limits?.least !== 'second' || destination(entry, entries) === 'sentence')
        ? [
            {
              ...named,
              key: `charge-${entry.id}-record`,
              todo: RECORD_QUESTIONS[waiting].todo,
              at: [recordTarget(entry.id, waiting)],
            },
          ]
        : []),
      // Only of one to be sentenced: nothing turns on it where the charge is sent for trial.
      ...(destination(entry, entries) === 'sentence'
        ? uncategorised(entry.offence, chargeTarget(entry.id), pending[entry.id], on).map((todo) => ({
            ...named,
            key: `charge-${entry.id}`,
            ...todo,
          }))
        : []),
      ...(others.length > 0 && entry.related == null
        ? [
            {
              ...named,
              key: `charge-${entry.id}-related`,
              todo: `say whether it is related to ${others.map((c) => c.label).join(' or ')}.`,
              at: [relatedTarget(entry.id)],
            },
          ]
        : []),
      ...(others.length > 0 && entry.related === true && entry.pleaded == null
        ? [
            {
              ...named,
              key: `charge-${entry.id}-pleaded`,
              todo: 'say whether the Defendant pleaded guilty to it at an earlier hearing.',
              at: [pleadedTarget(entry.id)],
            },
          ]
        : []),
    ]
  })
}

/** The suspended sentence order: the question answered, and "yes" meaning the order
 * entered — at least one offence it was imposed for — with its court and, where one
 * is asked, the custodial term imposed for each offence. */
export function ssoMissing(
  active: boolean | null,
  ssos: SsoEntry[],
  /** The Defendant has been convicted here, without which nothing is asked of the order itself. */
  convicted: boolean,
): Missing[] {
  const target = 'sso-title'
  const section = 'Conviction during Suspended Sentence Order'
  if (active === false) return []
  if (active === null) {
    return [{ key: 'sso-active', label: section, todo: 'answer Yes or No.', target, at: ['sso-question'] }]
  }
  if (ssos.length === 0) {
    return [
      {
        key: 'sso-offence',
        label: section,
        todo: 'add the offence the Suspended Sentence Order was imposed for.',
        target,
        at: ['sso-offence'],
      },
    ]
  }
  const impossible = impossibleOnes('sso', ssos, () => SSO_LABEL)
  if (impossible.length > 0) return impossible
  if (!convicted) return []
  const several = ssos.length > 1
  // The court is the order's, so it is waited on once however many offences there
  // are — and named by the offence only where there is just the one to name.
  if (ssos[0].court === null) {
    return [
      {
        key: 'sso-court',
        label: SSO_LABEL,
        title: several ? undefined : ssos[0].offence.title,
        todo: 'say which court imposed the Suspended Sentence Order.',
        target: 'sso-details',
        at: ['sso-court'],
      },
    ]
  }
  // Asked from the same predicate the card renders the question on, so a term is
  // never waited on where there is nowhere to give one.
  const terms = ssos
    .filter((sso) => ssoTermAsked(sso) && sso.custodialTerm === null)
    .map((sso) => ({
      key: `sso-term-${sso.id}`,
      label: SSO_LABEL,
      title: sso.offence.title,
      todo: several
        ? 'give the custodial term imposed for it.'
        : 'give the custodial term of the Suspended Sentence Order.',
      target: 'sso-details',
      at: [`sso-term-${sso.id}`],
    }))
  if (terms.length > 0 || !ssoTermAsked(ssos[0]) || ssoArranged(ssos)) return terms
  return [
    {
      key: 'sso-served',
      label: SSO_LABEL,
      todo: 'say how the suspended sentences are to be served.',
      target: 'sso-details',
      at: [SSO_SERVED],
    },
  ]
}

/** The community order: the question answered, and "yes" meaning at least one offence it was
 * imposed for, with its court and each offence's sentencing factors settled.
 *
 * A pending assessment only counts while an assessment is actually offered. The
 * card stops offering one the moment this court can no longer revoke the order —
 * answering "Crown Court" — and an assessment reports nothing on its way out, so
 * its parting "still pending" would otherwise stand for ever and hold the rest of
 * the page back. Read through canRevoke, the same predicate the card uses to decide
 * whether to assess at all, so the two cannot disagree. */
export function coMissing(
  active: boolean | null,
  cos: CoEntry[],
  pending: Record<number, boolean>,
  /** The Defendant has been convicted here, without which nothing is asked of the order itself. */
  convicted: boolean,
  on: AskedOn,
): Missing[] {
  const target = 'co-title'
  const section = 'Conviction during Community Order'
  if (active === false) return []
  if (active === null) {
    return [{ key: 'co-active', label: section, todo: 'answer Yes or No.', target, at: ['co-question'] }]
  }
  if (cos.length === 0) {
    return [
      {
        key: 'co-offence',
        label: section,
        todo: 'add the offence the Community Order was imposed for.',
        target,
        at: ['co-offence'],
      },
    ]
  }
  const impossible = impossibleOnes('co', cos, () => CO_LABEL)
  if (impossible.length > 0) return impossible
  if (!convicted) return []
  if (cos[0].court === null) {
    return [
      {
        key: 'co-court',
        label: section,
        todo: 'say which court imposed the Community Order.',
        target,
        at: ['co-court', 'co-details'],
      },
    ]
  }
  return cos.filter(canRevoke).flatMap((co) =>
    uncategorised(co.offence, coTarget(co.id), pending[co.id], on).map(({ todo, at }) => ({
      key: `co-${co.id}-factors`,
      label: CO_LABEL,
      title: co.offence.title,
      todo,
      target,
      at: [...at, coTarget(co.id)],
    })),
  )
}

/** The conditional discharges: the question itself answered, and "yes" meaning at least one, with an
 * offence it was imposed for, each discharge's own questions answered and, where this court can
 * re-sentence, each offence's sentencing factors settled. A pending flag is read the same guarded
 * way the community order's is, and for the same reason. */
export function cdMissing(
  active: boolean | null,
  cds: CdEntry[],
  pending: Record<number, boolean>,
  /** The Defendant has been convicted here, without which nothing is asked of the order itself. */
  convicted: boolean,
  on: AskedOn,
): Missing[] {
  const target = 'cd-title'
  const section = 'Conviction during Conditional Discharge'
  if (active === false) return []
  if (active === null) {
    return [{ key: 'cd-active', label: section, todo: 'answer Yes or No.', target, at: ['cd-question'] }]
  }
  if (cds.length === 0) {
    return [
      {
        key: 'cd-offence',
        label: section,
        todo: 'add the offence the Conditional Discharge was imposed for.',
        target,
        at: ['cd-offence'],
      },
    ]
  }
  const discharges = dischargesOf(cds)
  return discharges.flatMap((d): Missing[] => {
    const impossible = impossibleOnes('cd', d.entries, () => d.label)
    if (impossible.length > 0) return impossible
    if (!convicted) return []
    // The discharge's, so waited on once however many offences it was for.
    const { court } = d.entries[0]
    const ask = (question: string, todo: string): Missing[] => [
      {
        key: `cd-${question}-${d.id}`,
        label: discharges.length > 1 ? d.label : section,
        todo,
        target,
        at: [`cd-${question}-${d.id}`, cdDetailsTarget(d.id)],
      },
    ]
    if (court === null) return ask('court', 'say which court imposed the Conditional Discharge.')
    return d.entries.filter(canResentence).flatMap((cd) =>
      uncategorised(cd.offence, cdTarget(cd.id), pending[cd.id], on).map(({ todo, at }) => ({
        key: `cd-${cd.id}-factors`,
        label: d.label,
        title: cd.offence.title,
        todo,
        target,
        at: [...at, cdTarget(cd.id)],
      })),
    )
  })
}
