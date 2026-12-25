import { canResentence, dischargesOf, type CdEntry } from './breaches'
import { couldGoWith, destination, type ChargeEntry } from './committal'
import { canRevoke, CO_LABEL, type CoEntry } from './community'
import { ssoImpossible, ssoImpossibleTarget, ssoTermAsked, SSO_LABEL, type SsoEntry } from './sso'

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

/** And of whether the Defendant has already pleaded guilty to it. */
export const pleadedTarget = (id: number): string => `charge-${id}-pleaded`

/** A charge is answered when its guideline has nothing left to choose — which
 * includes a charge with no guideline at all, since that asks nothing. */
export function chargesMissing(
  entries: ChargeEntry[],
  pending: Record<number, boolean>,
): Missing[] {
  // Numbered before anything is dropped, so each keeps the name its card carries.
  return entries.flatMap((entry, i): Missing[] => {
    const named = { label: `Charge ${i + 1}`, title: entry.offence.title, target: chargeTarget(entry.id) }
    const others = couldGoWith(entry, entries)
    return [
      // Only of one to be sentenced: nothing turns on it where the charge is sent for trial.
      ...(pending[entry.id] && destination(entry, entries) === 'sentence'
        ? [
            {
              ...named,
              key: `charge-${entry.id}`,
              todo: 'complete the Sentencing Categorisation.',
              at: [assessmentTarget(chargeTarget(entry.id))],
            },
          ]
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
  // Nothing more is asked of the order until an offence it cannot have been made for is
  // taken out.
  const impossible = ssos.filter(ssoImpossible)
  if (impossible.length > 0) {
    return impossible.map((sso) => ({
      key: `sso-impossible-${sso.id}`,
      label: SSO_LABEL,
      title: sso.offence.title,
      todo: 'remove the offence.',
      target: ssoImpossibleTarget(sso.id),
      error: true,
    }))
  }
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
  return ssos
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
  return cos
    .filter((co) => canRevoke(co) && pending[co.id])
    .map((co) => ({
      key: `co-${co.id}-factors`,
      label: CO_LABEL,
      title: co.offence.title,
      todo: 'complete the Sentencing Categorisation.',
      target,
      at: [assessmentTarget(coTarget(co.id)), coTarget(co.id)],
    }))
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
  if (!convicted) return []
  const discharges = dischargesOf(cds)
  return discharges.flatMap((d): Missing[] => {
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
    if (court === null) return ask('court', 'say which court ordered the Conditional Discharge.')
    return d.entries
      .filter((cd) => canResentence(cd) && pending[cd.id])
      .map((cd) => ({
        key: `cd-${cd.id}-factors`,
        label: d.label,
        title: cd.offence.title,
        todo: 'complete the Sentencing Categorisation.',
        target,
        at: [assessmentTarget(cdTarget(cd.id)), cdTarget(cd.id)],
      }))
  })
}
