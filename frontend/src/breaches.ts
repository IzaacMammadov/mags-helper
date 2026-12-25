import { madeByCrown, ORDER_COURTS, type OrderCourt } from './orders'
import type { Offence } from './types'

/** Which court imposed the conditional discharge that has been breached. */
export type CdCourt = OrderCourt

export const CD_COURTS = ORDER_COURTS

/** One offence a conditional discharge was imposed for. A further offence committed during its
 * period breaches it.
 *
 * Several discharges can be before the court at once, and each can have been imposed for several
 * offences. So the tool holds a list of these, one per offence, each saying which discharge it
 * belongs to. Which court made that discharge is the same for every offence of it. */
export interface CdEntry {
  id: number
  /** Which discharge: the id of the first offence entered for it. */
  discharge: number
  /** The offence the conditional discharge was imposed for — looked up the same
   * way the charges are, because it is an offence like any other. */
  offence: Offence
  /** The court that imposed it: null until the user says. */
  court: CdCourt | null
}

/** Everything asked of this breach has been answered. */
export const breachAnswered = (entry: CdEntry): boolean => entry.court !== null

/** The breach is dealt with exactly as a charge is, a Magistrates' Court having made the order: which
 * one makes no difference, as they are treated as one court and no consent is sought. */
export const canResentence = (entry: CdEntry): boolean => entry.court === 'magistrates'

/** The offences as saved. A case saved when each was a discharge of its own says nothing of which
 * it belongs to. */
export const asSaved = (entries: CdEntry[]): CdEntry[] =>
  entries.map((e) => ({ ...e, discharge: e.discharge ?? e.id }))

/** The entries with what the offences settle of each discharge: made by the Crown Court where any of its own
 * is triable only on indictment. */
export const cdsAsMade = (entries: CdEntry[]): CdEntry[] =>
  entries.map((e) =>
    madeByCrown(entries.filter((o) => o.discharge === e.discharge).map((o) => o.offence)) ? { ...e, court: 'crown' } : e,
  )

/** One conditional discharge, with the offences it was imposed for. */
export interface Discharge {
  id: number
  /** How the conviction during it is referred to everywhere in the app. Named for what happened,
   * as the other prior matters are, so they read alike wherever they are listed together. It is
   * numbered only where there is another to tell it from. */
  label: string
  /** Never empty, and all carrying the discharge's own answers. */
  entries: CdEntry[]
}

/** The discharges, in the order they were entered. */
export function dischargesOf(entries: CdEntry[]): Discharge[] {
  const ids = [...new Set(entries.map((e) => e.discharge))]
  return ids.map((id, i) => ({
    id,
    label: `Conviction during CD${ids.length > 1 ? ` ${i + 1}` : ''}`,
    entries: entries.filter((e) => e.discharge === id),
  }))
}

/** The details a breach carries in place of a guideline outcome. */
export function breachFields(entry: CdEntry): [string, string][] {
  const fields: [string, string][] = [
    ['Conditional discharge for', entry.offence.title],
  ]
  const court = CD_COURTS.find((c) => c.value === entry.court)
  if (court) fields.push(['Imposed by', court.label])
  return fields
}
