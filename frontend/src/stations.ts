import type { Place } from './places'

// Every police station in the UK whose details could be had: the forces' shared station finder, Police
// Scotland, Avon and Somerset Police, the Metropolitan Police and nidirect; and for Northern Ireland,
// names, and some addresses there, in London and in Scotland, © OpenStreetMap contributors (ODbL).
// The same list, with each source, is police_stations.csv. Loaded from stations.json, in which
// backend/lists.py keeps the opening times of the two forces that let a program read theirs.
// Found by name, town, street or postcode alike.
const plain = (text: string) => text.toLowerCase().replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

export interface Station {
  name: string
  address: string
  hours: string
  at: Place
  shut: boolean
  label: string
  byName: string
  byAll: string
}

/** Opening times which are not a plain week, as read by hand: by the exact words of the police. */
export interface Reading {
  status?: string
  weeks?: { title?: string; says: string }[]
  notes?: string[]
}

export let STATIONS: Station[] = []
export let READINGS: Record<string, Reading> = {}

export const hasStations = () => STATIONS.length > 0

export function takeStations(sent: unknown): void {
  const its = sent as {
    stations: { name: string; address: string; hours: string; at: Place; shut?: true }[]
    read: Record<string, Reading>
  }
  STATIONS = its.stations.map((s) => ({
    name: s.name,
    address: s.address,
    hours: s.hours,
    at: s.at,
    shut: s.shut === true,
    label: s.name,
    byName: ` ${plain(s.name)}`,
    byAll: ` ${plain(`${s.name} ${s.address}`)}`,
  }))
  READINGS = its.read
}

/** What is typed, a word at a time, as the names and addresses above are held. */
export const wordsOf = (typed: string) => plain(typed).split(' ').filter(Boolean).map((w) => ` ${w}`)
