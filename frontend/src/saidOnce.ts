import { createContext, useContext } from 'react'
import { crownAsked } from './analogous'
import type { Longest, Offence } from './types'

// What the law fixes for an offence is the same on every card for that offence, whether of a charge or of what an
// earlier order was made for. So where it is not known it is asked on one of them, and holds for the rest.

/** A card on which an offence is categorised. */
export interface Card {
  /** Its DOM id. */
  id: string
  offence: Offence
}

/** What is asked of the offence and not of the charge: its longest term here, and in the Crown Court. */
type OfLaw = 'custody' | 'crown'

/** The card each is asked on, by the code of the offence. */
export type AskedOn = Record<OfLaw, Record<string, string>>

const isAsked = (question: OfLaw, offence: Offence): boolean =>
  question === 'custody' ? offence.limits?.unknown?.includes('custody') === true : crownAsked(offence)

/** The first card of those which would ask it. */
export function askedOn(cards: Card[]): AskedOn {
  const on: AskedOn = { custody: {}, crown: {} }
  for (const { id, offence } of cards) {
    for (const question of ['custody', 'crown'] as const) if (isAsked(question, offence)) on[question][offence.code] ??= id
  }
  return on
}

/** Whether it is asked on this card, and not on another for the same offence. */
export const askedHere = (on: AskedOn, question: OfLaw, card: string, offence: Offence): boolean =>
  isAsked(question, offence) && (on[question][offence.code] ?? card) === card

const AskedOnContext = createContext<AskedOn>({ custody: {}, crown: {} })
export const AskedOnProvider = AskedOnContext.Provider
export const useAskedOn = (): AskedOn => useContext(AskedOnContext)

/** What has been said of each offence, by its code. */
export type Heard = Record<string, { custody?: number; crown?: Longest }>

/** That, from every entry there is: where it is asked, or failing that wherever it was said. */
export function heardOf(cards: Card[], on: AskedOn, all: Offence[]): Heard {
  const heard: Heard = {}
  const hear = (question: OfLaw, { code, said }: Offence) => {
    const it = (heard[code] ??= {})
    if (question === 'custody') it.custody ??= said?.custody
    else it.crown ??= said?.crown
  }
  for (const question of ['custody', 'crown'] as const) {
    for (const { id, offence } of cards) if (on[question][offence.code] === id) hear(question, offence)
    for (const offence of all) hear(question, offence)
  }
  return heard
}

/** The entries with what was said of each offence, the same ones where nothing changes. */
export function asHeard<T extends { offence: Offence }>(entries: T[], heard: Heard): T[] {
  const next = entries.map((entry) => {
    const { limits, code, said } = entry.offence
    const { custody, crown } = heard[code] ?? {}
    const more = {
      ...(limits?.unknown?.includes('custody') && custody !== undefined && custody !== said?.custody && { custody }),
      ...(limits?.unknown?.includes('indictment') && crown !== undefined && crown !== said?.crown && { crown }),
    }
    return Object.keys(more).length > 0 ? { ...entry, offence: { ...entry.offence, said: { ...said, ...more } } } : entry
  })
  return next.some((entry, i) => entry !== entries[i]) ? next : entries
}
