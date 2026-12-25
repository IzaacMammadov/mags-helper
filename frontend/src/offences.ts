import type { Analogous } from './analogous'
import type {
  Classification, ClassificationKind, FactorNotes, GuidelineChoice, GuidelineFactors, Limits, NoteBlock, Offence, Said, SearchResult,
} from './types'
import { COMMON } from './everyday'
import { find, prepare, type Index, type Match } from './offenceSearch'
import { searched } from './searched'
import { LINE_MONTHS } from './sentence'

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
  offences: Record<string, Own>
  /** Where the facts and not the charge decide which guideline an offence has: what each is called, and
   * the same of each. The first is what `offences` has. */
  choices?: Record<string, [label: string, ...Own][]>
  /** The General guideline, for an offence with none of its own. */
  general: number
  /** Those which can be used for an analogous offence, each with every table it has. */
  analogous: [label: string, guideline: number, longest: Analogous['longest']][]
}

type Own = [guideline: number, pointsNote: string | null, maximum: string | null]

/** By factor, which of the explanations is given of it: the aggravating ones, then the mitigating. */
type Explained = [Record<string, number>, Record<string, number>]

interface Notes {
  blocks: NoteBlock[][]
  guidelines: Explained[]
  /** For an offence with no guideline of its own, which goes by the General one. */
  general: Explained
}

/** By offence, with how it is tried where the Offence Index has that wrong, and the offence whose guideline it goes
 * by where the Council's list leaves it out, or until its own takes effect. */
type Fixed = Record<string, Limits & { kind?: ClassificationKind; like?: string }>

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
const limits = kept('limits.json', (sent) => sent.json() as Promise<Fixed>)
const guidelines = kept('guidelines.json', async (sent) => {
  const [held, fixed] = await Promise.all([sent.json() as Promise<Guidelines>, limits()])
  // One published before it takes effect is nobody's guideline until the day it does.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date())
  const inForce = ([at]: Own) => !held.guidelines[at].effectiveFrom || held.guidelines[at].effectiveFrom <= today
  held.offences = Object.fromEntries(Object.entries(held.offences).filter(([, own]) => inForce(own)))
  held.analogous = (held.analogous ?? []).filter(([, at]) => inForce([at, null, null]))
  for (const [code, { like }] of Object.entries(fixed)) {
    if (like && held.offences[like]) held.offences[code] ??= held.offences[like]
  }
  return held
})
const notes = kept('notes.json', (sent) => sent.json() as Promise<Notes>)
/** By guideline, the words the Sentencing Council files it under. */
const words = kept('words.json', (sent) => sent.json() as Promise<Record<string, string[]>>)

/** Loads all of it. What fails here is tried again when it is wanted. */
export function loadAll() {
  const settle = (loading: Promise<unknown>) => loading.catch(() => {})
  void Promise.all([settle(offences()), settle(guidelines()), settle(words())]).then(() => Promise.all([settle(indexes()), settle(notes())]))
}

const plain = (code: string) => code.trim().toUpperCase()

export async function offence(typed: string): Promise<Offence | null> {
  const [{ kinds, byCode }, fixed] = await Promise.all([offences(), limits()])
  const row = byCode.get(plain(typed))
  return row ? upToDate({ ...listed(row, kinds, fixed), guidelineUrl: '', guidelineName: '' }) : null
}

/** What an offence has of its guideline: of the one said to apply, where it could be several. */
function ownOf({ guidelines: all, offences: own, choices }: Guidelines, offence: Offence): Own | null {
  const code = plain(offence.code)
  const several = choices?.[code]
  if (!several) return own[code] ?? null
  const chosen = offence.guidelineChosen && several.find(([, at]) => all[at].url === offence.guidelineUrl)
  return chosen ? [chosen[1], chosen[2], chosen[3]] : null
}

/** What the files have of an offence, but for its guideline, and what has been said of it where they do not say. */
function listed(row: Row, kinds: Classification[], fixed: Fixed, said: Said = {}) {
  const [code, title, legislation, categoryCode, custodial, recordable, dvlaCode, startDate, blocked, xhb, offenceClass, kind] = row
  const { kind: tried, like: _like, ...most } = fixed[code] ?? {}
  const as = (tried && kinds.find((k) => k.kind === tried)) || kinds[kind]
  const { custody, crown } = said
  const heard = most.unknown?.includes('custody') && custody !== undefined
  if (heard) most.months = custody
  if (most.unknown?.includes('indictment') && crown !== undefined) {
    most.indictment = crown
    // Custody can be set no further than it goes there, where that is short of what the line runs to.
    if (most.months !== 0 && crown !== 'life' && crown > 0 && crown <= LINE_MONTHS) most.line = crown
  }
  return {
    code, title, legislation, categoryCode, custodial, recordable, dvlaCode, startDate, blocked, xhb, offenceClass,
    classification:
      (heard && custody === 0 && as.kind === 'summary_imprisonable' && kinds.find((k) => k.kind === 'summary_non_imprisonable')) || as,
    limits: most,
  }
}

/** The limits of an offence for which there is a guideline for goods vehicles over 3.5 tonnes, and for vehicles which
 * carry more than eight passengers. Where that is the one which applies, the larger of its two fines is the limit. */
function ofVehicle(limits: Limits, guideline: string): Limits {
  if (limits.ask !== 'goods' || limits.larger === undefined || !/goods vehicle \(over 3\.5 tonnes\)$/.test(guideline)) return limits
  const { larger, ask: _ask, fine: _fine, ...rest } = limits
  return larger === null ? rest : { ...rest, fine: larger }
}

/** An offence as the files now have it, which since it was saved can have changed. The same one where nothing has.
 * Which guideline applies stays as it was said, for as long as that is still one of them. */
export async function upToDate(offence: Offence): Promise<Offence> {
  const [{ kinds, byCode }, held, fixed] = await Promise.all([offences(), guidelines(), limits()])
  const row = byCode.get(plain(offence.code))
  const own = ownOf(held, offence)
  const guideline = own && held.guidelines[own[0]]
  const choices: GuidelineChoice[] | undefined = held.choices?.[plain(offence.code)]?.map(([label, at]) => ({
    label,
    url: held.guidelines[at].url,
    name: held.guidelines[at].name,
  }))
  const { guidelineChoices: _choices, guidelineChosen: _chosen, ...rest } = offence
  // One picked for an analogous offence which is no longer there is asked for again.
  const { guideline: picked, ...others } = offence.said ?? {}
  if (picked && !held.analogous.some(([, at]) => held.guidelines[at].url === picked.url)) rest.said = others
  const has = row && listed(row, kinds, fixed, offence.said)
  const now: Offence = {
    ...rest,
    ...(has && { ...has, limits: ofVehicle(has.limits, guideline?.name ?? '') }),
    guidelineUrl: guideline?.url ?? '',
    guidelineName: guideline?.name ?? '',
    ...(choices && { guidelineChoices: choices, ...(own && { guidelineChosen: true }) }),
  }
  const said = (of: Offence) => JSON.stringify(Object.entries(of).sort(([a], [b]) => (a < b ? -1 : 1)))
  return said(now) === said(offence) ? offence : now
}

export async function guidelineOf(offence: Offence): Promise<GuidelineFactors | null> {
  const held = await guidelines()
  const own = ownOf(held, offence)
  if (!own) return null
  const [at, pointsNote, maximum] = own
  return { ...held.guidelines[at], code: plain(offence.code), pointsNote, maximum }
}

/** What of a guideline is no offence's in particular. */
const shared = (of: Shared): GuidelineFactors => ({ ...of, code: '', pointsNote: null, maximum: null })

/** The General guideline, whose factors are those of an offence with no guideline of its own. */
export async function generalGuideline(): Promise<GuidelineFactors> {
  const held = await guidelines()
  return shared(held.guidelines[held.general])
}

/** The guidelines there are to sentence an analogous offence by. */
export async function analogousOnes(): Promise<Analogous[]> {
  const held = await guidelines()
  return held.analogous.map(([label, at, longest]) => ({ url: held.guidelines[at].url, label, longest }))
}

/** One of them, by its address. */
export async function analogousAt(url: string): Promise<GuidelineFactors> {
  const held = await guidelines()
  const found = held.analogous.find(([, at]) => held.guidelines[at].url === url)
  if (!found) throw new Error(`There is no guideline at ${url}`)
  return shared(held.guidelines[found[1]])
}

/** The guidelines of the offences that answer to what was typed, by address, the likeliest first. */
export async function guidelinesBy(typed: string): Promise<string[]> {
  if (!typed.trim()) return []
  const [held, { usual }] = await Promise.all([guidelines(), indexes()])
  const found = find(whole ?? usual, typed).filter(({ code }) => held.offences[code])
  return [...new Set(found.map(({ code }) => held.guidelines[held.offences[code][0]].url))]
}

export async function notesOf(offence: Offence): Promise<FactorNotes> {
  const [{ blocks, guidelines: each, general }, held] = await Promise.all([notes(), guidelines()])
  const own = ownOf(held, offence)
  const [aggravating, mitigating] = own ? each[own[0]] : general
  const given = (side: Record<string, number>) =>
    Object.fromEntries(Object.entries(side).map(([factor, at]) => [factor, blocks[at]]))
  return { aggravating: given(aggravating), mitigating: given(mitigating) }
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

/** The search takes about a second to get ready on a slow device. So that nothing typed the moment the page opens has to
 * wait for it, the offences usually meant, a tenth of them, are got ready first, and all of them after that. */
let ready: Promise<{ usual: Index; whole: Promise<Index> }> | null = null
let whole: Index | null = null
function indexes() {
  // Without the Council's words the search still has the titles and the everyday names.
  ready ??= Promise.all([offences(), guidelines(), words().catch(() => ({}))])
    .then(async ([{ kinds, rows }, listed, filed]) => {
      const all = searched({ kinds, offences: rows }, listed, filed)
      const usual = await prepare(all.filter((o) => o.hasGuideline || o.code in COMMON), breathe)
      return { usual, whole: prepare(all, breathe).then((index) => (whole = index)) }
    })
    .catch((e) => {
      ready = null
      throw e
    })
  return ready
}

/** Resolves once every offence can be found: true where that was not so already, and what was found may be added to. */
export async function searchGrows(): Promise<boolean> {
  if (whole) return false
  await (await indexes()).whole
  return true
}

/** What was last found, for the next page of the same search. */
let lately: { typed: string; index: Index; found: Match[] } | null = null

/** One page of the offences that answer to what was typed, the likeliest first. */
export async function search(typed: string, offset: number, limit: number, signal?: AbortSignal): Promise<SearchResult[]> {
  const page = (index: Index) => {
    if (lately?.typed !== typed || lately.index !== index) lately = { typed, index, found: find(index, typed) }
    return lately.found.slice(offset, offset + limit)
  }
  if (whole) return page(whole)
  const { usual, whole: coming } = await indexes()
  signal?.throwIfAborted()
  const found = page(whole ?? usual)
  if (found.length || whole) return found
  const index = await coming
  signal?.throwIfAborted()
  return page(index)
}
