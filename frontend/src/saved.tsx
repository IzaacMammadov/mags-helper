import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'

import type { Conditions } from './bailConditions'
import { PREVIOUS, type MoneyAnswers } from './caseSentence'
import { readPeriods, type Requirements } from './requirements'
import type { MatterSentence } from './sentence'
import type { Offence } from './types'

const ACTIVE_KEY = 'mh-case-active'
const slotKey = (slot: number) => `mh-case-${slot}`

/** The number of every case with anything saved under it, lowest first. There can be as many as are wanted. */
export function savedSlots(): number[] {
  try {
    return Object.keys(localStorage)
      .flatMap((key) => /^mh-case-([1-9]\d*)$/.exec(key)?.[1] ?? [])
      .map(Number)
      .sort((a, b) => a - b)
  } catch {
    return []
  }
}
/** Bumped whenever what is saved changes shape, so an older save is set aside
 * rather than read as something it is not. */
const VERSION = 1

interface Saved {
  v: number
  /** Whether each part of the case — sentencing, bail — has anything in it. The
   * switcher marks the case as in progress if any does. */
  inUse: Record<string, boolean>
  data: Record<string, unknown>
}

/** A factor without the mark of a footnote, which for three of them stands in brackets instead. */
const unmarked = (factor: string): string =>
  factor
    .replace(/^(Genuine emergency established|Spiked drinks|Very short distance driven) \*$/, '$1 (even where not amounting to special reasons)')
    .replace(/\s*\*+$/, '')

function load(slot: number): Saved {
  try {
    const raw = localStorage.getItem(slotKey(slot))
    if (raw) {
      const saved = JSON.parse(raw) as Saved
      if (saved && saved.v === VERSION && saved.data && typeof saved.data === 'object') {
        // Saved before bail had a part of its own, when this was one flag for the case.
        if (typeof saved.inUse !== 'object' || saved.inUse === null) {
          saved.inUse = { sentencing: Boolean(saved.inUse) }
        }
        // Saved when a suspended sentence order was held as its one offence: it is
        // now the list of the offences it was made for.
        if ('sso.entry' in saved.data) {
          if (saved.data['sso.entry'] && !('sso.entries' in saved.data)) {
            saved.data['sso.entries'] = [saved.data['sso.entry']]
          }
          delete saved.data['sso.entry']
        }
        // Likewise a community order.
        if ('co.entry' in saved.data) {
          if (saved.data['co.entry'] && !('co.entries' in saved.data)) {
            saved.data['co.entries'] = [saved.data['co.entry']]
          }
          delete saved.data['co.entry']
        }
        // Saved when what was picked of a guideline was kept by its place in it, and not which guideline that was: it
        // is the one the offence had then, for the offence can have another by now.
        for (const key of Object.keys(saved.data)) {
          const [, card, kind, id] = /^((charge|sso|co|cd)-(\d+)\/)assessment\.selections$/.exec(key) ?? []
          if (!card || `${card}assessment.guideline` in saved.data) continue
          const entries = saved.data[kind === 'charge' ? 'charges' : `${kind}.entries`]
          const of = Array.isArray(entries) ? (entries as { id: number; offence?: Offence }[]).find((e) => e.id === Number(id)) : undefined
          saved.data[`${card}assessment.guideline`] = of?.offence?.guidelineUrl ?? ''
        }
        // Saved when a guideline's factors still had the marks of its footnotes on them: each is known by its words.
        const matters = saved.data['sentence.matters'] as Record<string, Partial<MatterSentence>> | undefined
        for (const matter of Object.values(matters ?? {})) {
          for (const side of ['aggravating', 'mitigating'] as const) {
            if (matter[side]) matter[side] = matter[side].map(unmarked)
          }
        }
        // Saved when the maximum fine, and any earlier conviction that raises it, were asked again for each charge of the
        // same offence. The first of those answered stands for them all.
        const money = saved.data['sentence.money'] as Partial<MoneyAnswers> | undefined
        for (const [key, list] of [['charge', 'charges'], ['co', 'co.entries'], ['cd', 'cd.entries']]) {
          const entries = saved.data[list]
          for (const { id, offence } of Array.isArray(entries) ? (entries as { id: number; offence?: Offence }[]) : []) {
            const matter = `${key}-${id}`
            const most = money?.most?.[matter]
            if (most && offence) money!.most![offence.code] ??= most
            const before = money?.vehicle?.[matter]
            if (before !== undefined && key === 'charge' && offence?.limits?.ask === 'previous') money!.vehicle![PREVIOUS] ??= before
            if (money?.most) delete money.most[matter]
          }
        }
        // Saved when the Defendant could be detained in default of payment: how the total is collected is asked again.
        if ((money?.payment as string) === 'detention') delete money!.payment
        // Saved when conditions of bail were a yes or a no: a yes named no risk, so the
        // question is put again.
        const bail = saved.data['bail.answers'] as Record<string, string> | undefined
        if (bail?.conditionsNeeded === 'yes') delete bail.conditionsNeeded
        // Saved when the exemptions from the presumption to suspend were ticks: those ticked were found, and the
        // rest are asked about.
        const custody = saved.data['sentence.custody'] as { exemptions?: string[]; exempt?: object } | undefined
        if (custody?.exemptions) {
          custody.exempt ??= Object.fromEntries(
            custody.exemptions.filter((e) => 'acfgh'.includes(e)).map((e) => [e, true]),
          )
          delete custody.exemptions
        }
        // Saved when how long a requirement lasts, and until when, was typed in words.
        const order = saved.data['sentence.order'] as { requirements?: Requirements } | undefined
        if (order?.requirements) readPeriods(order.requirements)
        // Saved when a hostel was a requirement of its own: it is now an address to live at.
        const items = (saved.data['bail.conditions'] as Conditions | undefined)?.items
        if (items?.hostel) {
          if (items.hostel.on && !items.residence?.on) items.residence = items.hostel
          delete items.hostel
        }
        return saved
      }
    }
  } catch {
    // Storage refused, or what is there cannot be read: start the case empty.
  }
  return { v: VERSION, inUse: {}, data: {} }
}

/** The case last worked on, so a refresh comes back to it. */
export function activeSlot(): number {
  try {
    const n = Number(localStorage.getItem(ACTIVE_KEY))
    if (Number.isInteger(n) && n > 0) return n
  } catch {
    // Fall through to the first.
  }
  return 1
}

export function rememberActiveSlot(slot: number) {
  try {
    localStorage.setItem(ACTIVE_KEY, String(slot))
  } catch {
    // Private browsing can refuse storage; the switch still happens for this visit.
  }
}

const NAMES_KEY = 'mh-case-names'

/** What each case has been called, by its number: kept apart from what the case holds, and only in this browser. */
export function caseNames(): Record<number, string> {
  try {
    const names = JSON.parse(localStorage.getItem(NAMES_KEY) ?? '{}') as Record<string, unknown>
    return Object.fromEntries(
      Object.entries(names ?? {}).filter(
        (entry): entry is [string, string] => Number(entry[0]) > 0 && typeof entry[1] === 'string' && entry[1].trim() !== '',
      ),
    )
  } catch {
    return {}
  }
}

export function rememberCaseNames(names: Record<number, string>) {
  try {
    if (Object.keys(names).length === 0) localStorage.removeItem(NAMES_KEY)
    else localStorage.setItem(NAMES_KEY, JSON.stringify(names))
  } catch {
    // The names still stand for this visit.
  }
}

/** Forget one part of these cases — one tab's share of each — and leave the rest of
 * what each case has saved alone. `owns` says which saved names belong to the part.
 * Whatever is on screen for one of the cases has to be started again by the caller:
 * this only empties what is stored. */
export function forgetPart(
  slots: readonly number[],
  part: string,
  owns: (key: string) => boolean,
) {
  for (const slot of slots) {
    const saved = load(slot)
    for (const key of Object.keys(saved.data)) if (owns(key)) delete saved.data[key]
    saved.inUse[part] = false
    try {
      // A case with nothing left in any part is not kept at all.
      if (Object.keys(saved.data).length === 0) localStorage.removeItem(slotKey(slot))
      else localStorage.setItem(slotKey(slot), JSON.stringify(saved))
    } catch {
      // Nothing was saved there to begin with.
    }
  }
}

/** Which parts of which cases have anything in them, read once from what is saved:
 * by case number, then by part. */
export type InUse = Record<number, Record<string, boolean>>

export function slotsInUse(): InUse {
  return Object.fromEntries(savedSlots().map((n) => [n, load(n).inUse]))
}

interface Store {
  /** Prepended to every name, so each card keeps its answers apart from the next. */
  prefix: string
  has(key: string): boolean
  read(key: string): unknown
  write(key: string, value: unknown): void
  /** Every name saved in the case, whichever card or part it belongs to. */
  keys(): string[]
  remove(key: string): void
  setInUse(part: string, inUse: boolean): void
  /** Stop saving: the page this store belonged to has gone, and a lookup that comes
   * back late must not write a cleared case back into place. */
  close(): void
  reopen(): void
}

function openStore(slot: number, notify: (inUse: Record<string, boolean>) => void): Store {
  const saved = load(slot)
  let queued = false
  let closed = false
  // Many values change together; they are written out once, after the last of them.
  const persist = () => {
    if (queued) return
    queued = true
    queueMicrotask(() => {
      queued = false
      if (closed) return
      try {
        localStorage.setItem(slotKey(slot), JSON.stringify(saved))
      } catch {
        // Nothing to be done: the case still works, it just will not survive a refresh.
      }
    })
  }
  return {
    prefix: '',
    has: (key) => key in saved.data,
    read: (key) => saved.data[key],
    write(key, value) {
      saved.data[key] = value
      persist()
    },
    keys: () => Object.keys(saved.data),
    remove(key) {
      delete saved.data[key]
      persist()
    },
    setInUse(part, inUse) {
      if (Boolean(saved.inUse[part]) !== inUse) {
        saved.inUse[part] = inUse
        persist()
      }
      notify({ ...saved.inUse })
    },
    close() {
      closed = true
    },
    reopen() {
      closed = false
    },
  }
}

const StoreContext = createContext<Store | null>(null)

function useStore(): Store {
  const store = useContext(StoreContext)
  if (!store) throw new Error('Saved state is used outside a CaseProvider')
  return store
}

/** Holds one case's saved state for everything rendered inside it. Give it a key of
 * the slot, so switching case starts the page again from what that case has saved. */
export function CaseProvider({
  slot,
  onInUse,
  children,
}: {
  slot: number
  /** Told, part by part, whenever the case gains or loses its contents. */
  onInUse: (inUse: Record<string, boolean>) => void
  children: React.ReactNode
}) {
  const notify = useRef(onInUse)
  useEffect(() => {
    notify.current = onInUse
  }, [onInUse])
  const store = useMemo(() => openStore(slot, (inUse) => notify.current(inUse)), [slot])
  useEffect(() => {
    store.reopen()
    return () => store.close()
  }, [store])
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}

/** Sets apart the saved state of one card — a charge, a prior order — from every
 * other, so the same question asked on two cards is saved as two answers. */
export function SavedScope({ name, children }: { name: string; children: React.ReactNode }) {
  const store = useStore()
  const scoped = useMemo(() => ({ ...store, prefix: `${store.prefix}${name}/` }), [store, name])
  return <StoreContext.Provider value={scoped}>{children}</StoreContext.Provider>
}

/** useState, but the value belongs to the case: it is saved as it changes and is
 * there again after a refresh or on coming back to the case. */
export function useSaved<T>(name: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const store = useStore()
  const key = store.prefix + name
  const [value, setValue] = useState<T>(() => (store.has(key) ? (store.read(key) as T) : initial))
  useEffect(() => {
    store.write(key, value)
  }, [store, key, value])
  return [value, setValue]
}

/** Hands out ids that are never given twice within a case, refresh or no refresh —
 * a card's saved answers are filed under its id, so a reused one would inherit them. */
export function useSavedCounter(name: string): () => number {
  const store = useStore()
  const key = store.prefix + name
  return useCallback(() => {
    const next = store.has(key) ? (store.read(key) as number) : 1
    store.write(key, next + 1)
    return next
  }, [store, key])
}

/** Reports whether one part of the case has anything in it. The switcher marks the
 * case as in progress while any part does. */
export function useMarkInUse(part: string, inUse: boolean) {
  const store = useStore()
  useEffect(() => {
    store.setInUse(part, inUse)
  }, [store, part, inUse])
}
