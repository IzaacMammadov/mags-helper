import type { Classification, FactorNotes, GuidelineFactors, NoteBlock, Offence, SearchResult } from './types'
import { likeness, line } from './likeness'

/** Every offence, every guideline and what the guidelines say of each factor. All of it is loaded
 * whole as the page opens, whatever is then looked up, and looked up here: were each to be asked
 * for as it was wanted, the asking would say what the case was about. Nothing that is entered is
 * sent anywhere. The files are written by backend/build_data.py. */

type Row = [
  code: string, title: string, legislation: string, categoryCode: string, custodial: string, recordable: string,
  dvlaCode: string, startDate: string, blocked: string, xhb: string, offenceClass: string, kind: number,
]

interface Offences {
  kinds: Classification[]
  offences: Row[]
}

type Shared = Omit<GuidelineFactors, 'code' | 'pointsNote' | 'maximum'>

interface Guidelines {
  guidelines: Shared[]
  /** By offence: which guideline it has, and what of it is that offence's own. */
  offences: Record<string, [guideline: number, pointsNote: string | null, maximum: string | null]>
}

/** By factor, which of the explanations is given of it: the aggravating ones, then the mitigating. */
type Explained = [Record<string, number>, Record<string, number>]

interface Notes {
  blocks: NoteBlock[][]
  guidelines: Explained[]
  /** For an offence with no guideline of its own, which goes by the General one. */
  general: Explained
}

/** A file kept with the page: loaded once, and again only where that failed. */
function kept<T>(name: string, read: (sent: Response) => Promise<T>): () => Promise<T> {
  let loading: Promise<T> | null = null
  return () => {
    loading ??= fetch(`${import.meta.env.BASE_URL}data/${name}`)
      .then((sent) => {
        if (!sent.ok) throw new Error(`${name} could not be loaded (${sent.status})`)
        return read(sent)
      })
      .catch((e) => {
        loading = null
        throw e
      })
    return loading
  }
}

const offences = kept('offences.json', async (sent) => {
  const { kinds, offences: rows } = (await sent.json()) as Offences
  return { kinds, rows, byCode: new Map(rows.map((row) => [row[0].toUpperCase(), row])) }
})
const guidelines = kept('guidelines.json', (sent) => sent.json() as Promise<Guidelines>)
const notes = kept('notes.json', (sent) => sent.json() as Promise<Notes>)

/** Loads all of it. What fails here is tried again when it is wanted. */
export function loadAll() {
  const settle = (loading: Promise<unknown>) => loading.catch(() => {})
  void Promise.all([settle(offences()), settle(guidelines())]).then(() => settle(notes()))
}

const plain = (code: string) => code.trim().toUpperCase()

export async function offence(typed: string): Promise<Offence | null> {
  const [{ kinds, byCode }, { guidelines: all, offences: own }] = await Promise.all([offences(), guidelines()])
  const row = byCode.get(plain(typed))
  if (!row) return null
  const [code, title, legislation, categoryCode, custodial, recordable, dvlaCode, startDate, blocked, xhb, offenceClass, kind] = row
  const guideline = all[own[plain(typed)]?.[0]]
  return {
    code, title, legislation, categoryCode, custodial, recordable, dvlaCode, startDate, blocked, xhb, offenceClass,
    classification: kinds[kind],
    guidelineUrl: guideline?.url ?? '',
    guidelineName: guideline?.name ?? '',
  }
}

export async function guidelineOf(typed: string): Promise<GuidelineFactors | null> {
  const { guidelines: all, offences: own } = await guidelines()
  const code = plain(typed)
  if (!own[code]) return null
  const [at, pointsNote, maximum] = own[code]
  return { ...all[at], code, pointsNote, maximum }
}

export async function notesOf(typed: string): Promise<FactorNotes> {
  const [{ blocks, guidelines: each, general }, { offences: own }] = await Promise.all([notes(), guidelines()])
  const code = plain(typed)
  const [aggravating, mitigating] = own[code] ? each[own[code][0]] : general
  const given = (side: Record<string, number>) =>
    Object.fromEntries(Object.entries(side).map(([factor, at]) => [factor, blocks[at]]))
  return { aggravating: given(aggravating), mitigating: given(mitigating) }
}

/** An offence as the search goes through it. */
interface Title {
  code: string
  title: string
  lowerCode: string
  lowerTitle: string
  hasGuideline: boolean
}

let titles: Promise<Title[]> | null = null
function allTitles(): Promise<Title[]> {
  titles ??= Promise.all([offences(), guidelines()])
    .then(([{ byCode }, { offences: own }]) =>
      [...byCode].map(([code, row]) => ({
        code,
        title: row[1],
        lowerCode: code.toLowerCase(),
        lowerTitle: row[1].toLowerCase(),
        hasGuideline: code in own,
      })),
    )
    .catch((e) => {
      titles = null
      throw e
    })
  return titles
}

/** Lets the page be drawn and typed in before going on. */
const breathe = () =>
  new Promise<void>((go) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => {
      port1.close()
      go()
    }
    port2.postMessage(null)
  })

const lines = new Map<string, ReturnType<typeof line>>()
let lately: { typed: string; found: Promise<{ at: Title; score: number }[]> } | null = null

/** Every offence whose title is something like what was typed, the likest first. It is a second's work
 * on a slow device, so it is done a little at a time, and kept for the next page of the same search. */
function alike(typed: string, all: Title[], signal?: AbortSignal) {
  if (lately?.typed === typed) return lately.found
  const search = async () => {
    const sought = line(typed)
    const found: { at: Title; score: number }[] = []
    let since = performance.now()
    for (const at of all) {
      let title = lines.get(at.title)
      if (!title) lines.set(at.title, (title = line(at.title)))
      const score = likeness(sought, title, 70)
      if (score >= 70) found.push({ at, score })
      if (performance.now() - since > 8) {
        await breathe()
        signal?.throwIfAborted()
        since = performance.now()
      }
    }
    return found.sort((a, b) => b.score - a.score)
  }
  const found = search()
  lately = { typed, found }
  found.catch(() => {
    if (lately?.found === found) lately = null
  })
  return found
}

type Order = (number | string)[]
function inOrder(a: Order, b: Order): number {
  for (let i = 0; i < a.length; i++) {
    if (a[i] < b[i]) return -1
    if (a[i] > b[i]) return 1
  }
  return 0
}

/** One page of what matches: by code; then by title as spelt; then, where those do not fill the page,
 * by titles something like it. Within each, an offence with a guideline comes first. */
export async function search(typed: string, offset: number, limit: number, signal?: AbortSignal): Promise<SearchResult[]> {
  const query = typed.trim()
  if (!query) return []
  const all = await allTitles()
  signal?.throwIfAborted()
  const need = offset + limit
  const lower = query.toLowerCase()
  const ranked = (found: { at: Title; order: Order }[]) => found.sort((a, b) => inOrder(a.order, b.order)).map((f) => f.at)
  const later = (yes: boolean) => (yes ? 1 : 0)

  const byCode = ranked(
    all
      .filter((at) => at.lowerCode.includes(lower))
      .map((at) => ({ at, order: [later(!at.lowerCode.startsWith(lower)), later(!at.hasGuideline), at.code] })),
  )
  const seen = new Set(byCode)
  const byTitle = ranked(
    all.flatMap((at) => {
      const found = seen.has(at) ? -1 : at.lowerTitle.indexOf(lower)
      return found < 0 ? [] : [{ at, order: [later(found > 0), later(!at.hasGuideline), found, at.title.length, at.code] }]
    }),
  )
  const results = [
    ...byCode.map((at) => ({ at, score: 100 })),
    ...byTitle.map((at) => ({ at, score: at.lowerTitle.startsWith(lower) ? 98 : 90 })),
  ]
  if (results.length < need) {
    for (const { at } of results) seen.add(at)
    const near = (await alike(query, all, signal)).slice(0, need - results.length + seen.size)
    near.sort((a, b) => later(!a.at.hasGuideline) - later(!b.at.hasGuideline) || b.score - a.score)
    results.push(...near.filter(({ at }) => !seen.has(at)))
  }
  return results
    .slice(offset, need)
    .map(({ at, score }) => ({ code: at.code, title: at.title, score, hasGuideline: at.hasGuideline }))
}
