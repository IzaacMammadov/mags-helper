import { madeByCrown, ORDER_COURTS, type OrderCourt } from './orders'
import type { Offence } from './types'

/** Which court imposed the community order — it decides whether this court can
 * revoke and re-sentence it. */
export type CoCourt = OrderCourt

export const CO_COURTS = ORDER_COURTS

/** The Sentencing Council guideline for breaching the order, as distinct from the
 * guideline for the offence the order was imposed for. */
export const CO_BREACH_GUIDELINE =
  'https://sentencingcouncil.org.uk/guidelines/breach-of-a-community-order/?source=7510'

/** One offence the community order in force when the charges were committed was imposed for.
 *
 * Committing a further offence is not itself a breach of a community order, so
 * this is a conviction *during* the order, not a breach of it.
 *
 * Only one order can be in force at a time, but it can have been imposed for several offences. So
 * the tool holds a list of these, one per offence, and they are all the one order: they share its
 * court, and what is done with the order is done with all of them. */
export interface CoEntry {
  /** Tells this offence's card and DOM ids apart from every other's. */
  id: number
  /** The offence the community order was imposed for. */
  offence: Offence
  /** The court that imposed the order: null until the user says. The order's and not the
   * offence's, so every entry carries the same one. */
  court: CoCourt | null
}

/** The order's entries with what its offences settle of it: made by the Crown Court where any of them is
 * triable only on indictment. */
export const coAsMade = (entries: CoEntry[]): CoEntry[] =>
  madeByCrown(entries.map((e) => e.offence)) ? entries.map((e) => ({ ...e, court: 'crown' })) : entries

/** What becomes of an order whose offences take no separate penalty: revoked without them being
 * sentenced again (Sch 10 para 23(2)(a)), or left running. */
export type CoLeft = 'revoke' | 'leave'

/** This court can revoke and re-sentence the order itself, so the original
 * offence is assessed exactly as a charge is. */
export function canRevoke(entry: CoEntry): boolean {
  return entry.court === 'magistrates'
}

/** How the conviction during a community order is referred to across the app — named
 * for what happened rather than for what the court does about it, so the prior
 * matters read alike wherever they are listed together.
 *
 * A constant and not a function of position, for the reason SSO_LABEL gives: only
 * one community order can be in force, so there is nothing to number it against. */
export const CO_LABEL = 'Conviction during CO'

/** The details it carries alongside any guideline outcome. */
export function coFields(entry: CoEntry): [string, string][] {
  return [['Community order for', entry.offence.title]]
}
