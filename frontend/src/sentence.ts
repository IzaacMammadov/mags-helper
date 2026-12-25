import { formatTerm, termDays, type SsoTerm, type TermUnit } from './sso'
import type { OutcomeFields } from './seriousness'

/** A length of time as a court states it: a whole number of days, weeks or months.
 * The same shape a suspended sentence's term is transcribed in, so the two can be
 * set against one another. */
export type Term = SsoTerm

/** The four kinds of sentence a guideline's range runs through, least to most
 * serious. A suspended sentence is not a fifth: it is custody, and whether custody
 * is suspended is decided for the case as a whole once every term is known. */
export type Disposal = 'discharge' | 'fine' | 'community' | 'custody'

export const DISPOSAL_LABEL: Record<Disposal, string> = {
  discharge: 'Discharge',
  fine: 'Fine',
  community: 'Community order',
  custody: 'Custody',
}

export type Band = 'A' | 'B' | 'C' | 'D' | 'E' | 'F'
export const BAND_LETTERS: Band[] = ['A', 'B', 'C', 'D', 'E', 'F']

/** Each fine band as a share of relevant weekly income: where it starts, how far it
 * runs either way, and the step the Sentencing Council's own fine calculator moves
 * it by. */
export const BANDS: Record<Band, { start: number; min: number; max: number; step: number }> = {
  A: { start: 50, min: 25, max: 75, step: 5 },
  B: { start: 100, min: 75, max: 125, step: 5 },
  C: { start: 150, min: 125, max: 175, step: 5 },
  D: { start: 250, min: 200, max: 300, step: 10 },
  E: { start: 400, min: 300, max: 500, step: 20 },
  F: { start: 600, min: 500, max: 700, step: 20 },
}

/** A share of income in words, as it stands beside a band. */
export const bandShare = (percent: number): string => `${percent}% of relevant weekly income`

export type CoLevel = 'low' | 'medium' | 'high'
export const CO_LEVELS: CoLevel[] = ['low', 'medium', 'high']
export const CO_LEVEL_LABEL: Record<CoLevel, string> = {
  low: 'Low Level',
  medium: 'Medium Level',
  high: 'High Level',
}

/** A sentence for one offence, as the bench has set it.
 *
 * Each kind carries only what belongs to that offence. A fine is a band and a share
 * of income, the cash following from the income entered once for the case; a
 * community order is a level, its length and requirements being those of the one
 * order made for everything; custody is the term for this offence, how the terms run
 * together being settled afterwards. */
export type DischargeKind = 'absolute' | 'conditional'

export type Pick =
  | { disposal: 'discharge'; kind: DischargeKind; months: number }
  | { disposal: 'fine'; band: Band; percent: number }
  | { disposal: 'community'; level: CoLevel }
  /** `over` is longer than the ladder's line with no figure given: the term is then only a stand-in, and is
   * neither said nor counted. */
  | { disposal: 'custody'; term: Term; over?: boolean }

/** As far as custody's line on the ladder runs: the longest term which a third off for a guilty
 * plea brings within the 12 months a Magistrates' Court can pass. */
export let LINE_MONTHS = 18

/** The stand-in for anything longer. */
export let PAST_LINE: Term = { value: LINE_MONTHS + 1, unit: 'months' }

/** The line for the most custody there can be for one offence. */
export function takeLine(limitMonths: number): void {
  LINE_MONTHS = limitMonths * 1.5
  PAST_LINE = { value: LINE_MONTHS + 1, unit: 'months' }
}

/** Custody for longer than the line: beyond a Magistrates' Court whatever the credit for a
 * guilty plea, so how much longer is never asked. */
export const isPastLine = (pick: Pick | null): boolean =>
  pick?.disposal === 'custody' && (pick.over === true || termDays(pick.term) > termDays({ value: LINE_MONTHS, unit: 'months' }) + 0.5)

// ---- Reading a guideline's starting point and range --------------------------

/** A point on a guideline's scale: a kind of sentence, and how much of it where the
 * guideline says. */
export interface Point {
  disposal: Disposal
  band?: Band
  level?: CoLevel
  /** A discharge only, where the guideline says which. */
  kind?: DischargeKind
  /** A fine only: its share of relevant weekly income, where that is not simply what the band starts at. */
  percent?: number
  /** Custody only: the term in days. */
  days?: number
}

/** Mean days in a month and a year, so a guideline's "6 months" and "26 weeks" land
 * on the same place on a scale. */
const DAYS = { day: 1, week: 7, month: 30.4375, year: 365.25 }

/** The length of time a phrase states — "1 year 6 months", "26 weeks" — in days, or
 * null where it states none. */
export function durationDays(text: string): number | null {
  let days = 0
  let found = false
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(day|week|month|year)/gi)) {
    days += parseFloat(m[1]) * DAYS[m[2].toLowerCase() as keyof typeof DAYS]
    found = true
  }
  return found ? days : null
}

/** Where a range divides into its two ends: at a dash, or at "to". An en or em
 * dash divides wherever it falls — the Council's pages sometimes set one tight
 * against a word, "order– 1 year’s" — but a hyphen only with a space beside it, so
 * a hyphenated word is not cut in two. */
const RANGE_SPLIT = /\s*[–—]\s*|\s+-\s*|\s*-\s+|\s+to\s+/i

const NUMBER_WORDS: Record<string, string> = {
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6',
  seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12',
}

/** A guideline's wording with its accidents mended: a word the markup has split
 * ("custod y"), a number spelt out ("3 years six months"), a footnote mark. */
function tidy(text: string): string {
  return text
    .replace(/custod\s+y/gi, 'custody')
    .replace(/[*†‡¹²³]/g, '')
    .replace(
      /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b(?=\s+(day|week|month|year))/gi,
      (word) => NUMBER_WORDS[word.toLowerCase()],
    )
    .replace(/\s+/g, ' ')
    .trim()
}

/** One end of a range, or a starting point, read off the guideline's own words.
 * Null where the words name no kind of sentence the scale has.
 *
 * `custodyImplied` is for the low end of a range written "26 weeks’ – 1 year’s
 * custody": the first half is a length with no noun, the noun being shared. */
export function parsePoint(text: string, custodyImplied = false): Point | null {
  const t = text.toLowerCase()
  const days = durationDays(t)
  if (/custod|imprison|detention/.test(t) && days !== null) return { disposal: 'custody', days }
  // The non-domestic burglary guideline writes one end "Low level community".
  if (/community order|level community$/.test(t)) {
    const level = /high/.test(t) ? 'high' : /medium/.test(t) ? 'medium' : /low/.test(t) ? 'low' : undefined
    return { disposal: 'community', level }
  }
  const band = /band\s*([a-f])\b/.exec(t)
  const share = /(\d+)% of relevant weekly income/.exec(t)
  if (band) return { disposal: 'fine', band: band[1].toUpperCase() as Band, ...(share && { percent: Number(share[1]) }) }
  if (/\bfine\b/.test(t)) return { disposal: 'fine' }
  if (/discharge/.test(t)) {
    const kind = /absolute/.test(t) ? 'absolute' : /conditional/.test(t) ? 'conditional' : undefined
    return { disposal: 'discharge', kind }
  }
  if (custodyImplied && days !== null) return { disposal: 'custody', days }
  return null
}

/** The two ends of a range as they are written, or the one where it names one thing. */
export const rangeEnds = (text: string): string[] => tidy(text).split(RANGE_SPLIT).filter((p) => p.trim())

/** A guideline's range as its two ends. A range that names one thing — "Band B
 * fine" — is that thing at both ends. Null where either end cannot be read, so a
 * half-understood range is never drawn. */
export function parseRange(text: string): { low: Point; high: Point } | null {
  const parts = rangeEnds(text)
  if (parts.length === 1) {
    const only = parsePoint(parts[0])
    return only ? { low: only, high: only } : null
  }
  if (parts.length !== 2) return null
  const high = parsePoint(parts[1])
  // "1 – 4 years’ custody": the low end is a bare number, its unit shared with the
  // high end as well as its noun.
  const unit = /\d\s*(day|week|month|year)/i.exec(parts[1])
  const lowText = /^\s*\d+(\.\d+)?\s*$/.test(parts[0]) && unit ? `${parts[0]} ${unit[1]}s` : parts[0]
  const low = parsePoint(lowText, high?.disposal === 'custody')
  return low && high ? { low, high } : null
}

// ---- One wording for every guideline ------------------------------------------
// Guidelines word the same sentence many ways — "Band C fine", "band C", "Fine Band
// C"; "26 weeks’ custody", "26 weeks' custody", "6 months custody". A starting point
// or a range is shown in one vocabulary whichever guideline it came from: Absolute
// Discharge, Conditional Discharge, Band A–F Fine, Low / Medium / High Level
// Community Order, and a length of Custody.

/** A custodial length as its parts, so it is a quantity and not a phrase. */
export interface Length {
  years: number
  months: number
  weeks: number
  days: number
}

const LENGTH_UNITS: [keyof Length, string, string][] = [
  ['years', 'Year', 'Years'],
  ['months', 'Month', 'Months'],
  ['weeks', 'Week', 'Weeks'],
  ['days', 'Day', 'Days'],
]

/** The length a phrase states, part by part. Null where it states none, or states
 * a fraction of a unit, which no whole number of parts can carry. */
export function parseLength(text: string): Length | null {
  const length: Length = { years: 0, months: 0, weeks: 0, days: 0 }
  let found = false
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(day|week|month|year)/gi)) {
    if (m[1].includes('.')) return null
    length[`${m[2].toLowerCase()}s` as keyof Length] += parseInt(m[1], 10)
    found = true
  }
  return found ? length : null
}

/** "1 Year 6 Months’ Custody", "26 Weeks’ Custody", "1 Day’s Custody". The
 * possessive follows the last part stated, as it does when said. */
function formatCustody(length: Length): string {
  const parts = LENGTH_UNITS.filter(([key]) => length[key] > 0).map(
    ([key, one, many]) => ({ n: length[key], text: `${length[key]} ${length[key] === 1 ? one : many}` }),
  )
  if (parts.length === 0) return 'Custody'
  const last = parts[parts.length - 1]
  return `${parts.map((p) => p.text).join(' ')}${last.n === 1 ? '’s' : '’'} Custody`
}

// What each kind of sentence looks like when it is the whole of what is stated.
// Strict, where parsePoint is generous: a starting point that says more than one
// thing — "Band C fine or low level community order" — is left in its own words
// rather than being cut down to the part that happens to be recognised.
const STATED = {
  conditional: /^conditional\s+discharge$/i,
  absolute: /^(absolute\s+)?discharge$/i,
  fine: /^(fine\s+)?band\s*([a-f])(\s+fine)?(\s+\(\d+% of relevant weekly income\))?$/i,
  excise: /^band\s*([a-f])\s+excise penalty$/i,
  community: /^(low|medium|high)\s+level\s+community(\s+order)?$/i,
  custody: /^(\d+\s*(years?|months?|weeks?|days?)\s*[’']?s?[,\s]*(and\s+)?)+((of\s+)?(custody|imprisonment))?$/i,
}

/** One sentence in the one wording, or null where the text is not exactly one of
 * the kinds. `custodyImplied` is for the low end of "26 weeks’ – 1 year’s custody",
 * whose noun is the high end's. */
function restate(text: string, custodyImplied = false): string | null {
  const t = tidy(text)
  // "Medium level community order or Band E fine": each alternative restated, where
  // every one of them is exactly one of the kinds.
  const alternatives = t.split(/\s+or\s+/i)
  if (alternatives.length > 1) {
    const each = alternatives.map((a) => restate(a, custodyImplied))
    return each.every((a) => a !== null) ? each.join(' or ') : null
  }
  if (STATED.conditional.test(t)) return 'Conditional Discharge'
  // "Discharge" on its own is an absolute discharge.
  if (STATED.absolute.test(t)) return 'Absolute Discharge'
  const fine = STATED.fine.exec(t)
  if (fine) return `Band ${fine[2].toUpperCase()} Fine${fine[4] ?? ''}`
  const excise = STATED.excise.exec(t)
  if (excise) return `Band ${excise[1].toUpperCase()} Excise Penalty`
  const community = STATED.community.exec(t)
  if (community) {
    const level = community[1].toLowerCase()
    return `${level.charAt(0).toUpperCase()}${level.slice(1)} Level Community Order`
  }
  if (STATED.custody.test(t) && (custodyImplied || /custody|imprisonment/i.test(t))) {
    const length = parseLength(t)
    return length ? formatCustody(length) : null
  }
  return null
}

/** A starting point in the one wording; its own words where it is not exactly one
 * of the kinds. */
export function restatePoint(text: string): string {
  return restate(text) ?? text
}

/** A range in the one wording — "Absolute Discharge – Low Level Community Order" —
 * or its own words where either end is not exactly one of the kinds. A range that
 * names one thing is that thing. */
export function restateRange(text: string): string {
  const parts = rangeEnds(text)
  if (parts.length === 1) return restate(parts[0]) ?? text
  if (parts.length !== 2) return text
  const high = restate(parts[1])
  if (!high) return text
  const custody = / Custody$/.test(high)
  // "1 – 4 years’ custody": the low end is a bare number, its unit the high end's.
  const unit = /\d\s*(day|week|month|year)/i.exec(parts[1])
  const lowText = /^\s*\d+\s*$/.test(parts[0]) && unit ? `${parts[0].trim()} ${unit[1]}s` : parts[0]
  const low = restate(lowText, custody)
  if (!low) return text
  return low === high ? low : `${low} – ${high}`
}

/** What a matter's resolved outcome says about its sentence, in the form the scale
 * can draw: where it starts and how far the range runs. Either can be missing — a
 * guideline whose words the scale cannot read still has them shown as written. */
export interface Scale {
  start: Point | null
  range: { low: Point; high: Point } | null
  startText: string
  rangeText: string
}

export function scaleOf(outcome: OutcomeFields): Scale {
  const stated = outcome.find(([k]) => /starting/i.test(k))?.[1] ?? ''
  const rangeText = outcome.find(([k]) => /range/i.test(k))?.[1] ?? ''
  const range = rangeText ? parseRange(rangeText) : null
  // An outcome that states only a range is shown with it in both rows, so every
  // outcome box reads alike. A spread is not a starting point, though — "Discharge
  // to Band C fine" starts nowhere in particular — so it is not taken for one here.
  const spread =
    stated === rangeText &&
    range !== null &&
    JSON.stringify(range.low) !== JSON.stringify(range.high)
  const startText = spread ? '' : stated
  return {
    start: startText ? parsePoint(startText) : null,
    range,
    startText,
    rangeText,
  }
}

// ---- The ladder ---------------------------------------------------------------
// The whole scale on one line: the two discharges, the six fine bands, then custody by
// length. Bands D, E and F are as serious as a low, medium and high level community order,
// so each of those stands with its band and not after it. Every cell but custody is a step
// of its own; custody is a stretch, placed along by its term.

export interface Rung {
  key: string
  disposal: Disposal
  /** Which discharge, on the two cells that are one. */
  kind?: DischargeKind
  band?: Band
  level?: CoLevel
  /** The cell in full, where what it reads is an abbreviation. */
  name?: string
  /** What the cell reads. */
  label: string
}

export const RUNGS: Rung[] = [
  // The lesser first, as everything on the ladder runs.
  { key: 'discharge-absolute', disposal: 'discharge', kind: 'absolute', label: 'AD', name: 'Absolute Discharge' },
  { key: 'discharge-conditional', disposal: 'discharge', kind: 'conditional', label: 'CD', name: 'Conditional Discharge' },
  ...BAND_LETTERS.map((band) => ({
    key: `fine-${band}`,
    disposal: 'fine' as const,
    band,
    label: band,
  })),
  ...CO_LEVELS.map((level) => ({
    key: `co-${level}`,
    disposal: 'community' as const,
    level,
    label: level === 'low' ? 'Low' : level === 'medium' ? 'Medium' : 'High',
  })),
  { key: 'custody', disposal: 'custody', label: 'Custody' },
]

/** The bands of fine and levels of community order that are as serious as one another. */
export const LEVEL_WITH: { band: Band; level: CoLevel }[] = [
  { band: 'D', level: 'low' },
  { band: 'E', level: 'medium' },
  { band: 'F', level: 'high' },
]

/** Where a cell stands along the ladder and how wide it is, as percentages. */
export interface Place {
  from: number
  share: number
}

/** The ladder's columns, by the cells each holds. An offence not punishable with imprisonment
 * can take neither custody nor a community order, so its ladder ends at the fines, and the breach of
 * some orders cannot be given a conditional discharge: what cannot be passed is not drawn, and what
 * is left is drawn the full width. */
export function ladderLayout(imprisonable: boolean, conditional = true): Map<string, Place> {
  const discharges = ['discharge-absolute', ...(conditional ? ['discharge-conditional'] : [])]
  const columns: { keys: string[]; share: number }[] = imprisonable
    ? [
        ...discharges.map((key) => ({ keys: [key], share: 10 / discharges.length })),
        ...['fine-A', 'fine-B', 'fine-C'].map((key) => ({ keys: [key], share: 5 })),
        ...LEVEL_WITH.map(({ band, level }) => ({ keys: [`fine-${band}`, `co-${level}`], share: 9 })),
        { keys: ['custody'], share: 48 },
      ]
    : [
        ...discharges.map((key) => ({ keys: [key], share: 25 / discharges.length })),
        ...BAND_LETTERS.map((band) => ({ keys: [`fine-${band}`], share: 12.5 })),
      ]
  const places = new Map<string, Place>()
  let from = 0
  for (const { keys, share } of columns) {
    for (const key of keys) places.set(key, { from, share })
    from += share
  }
  return places
}

/** What the line for custody on the ladder runs to. */
export interface CustodyScale {
  days: number
  /** The offence can carry more, for which there is a cell after the line. */
  capped: boolean
}

/** How much of custody's part of the ladder that cell takes. */
export const CAP_SHARE = 0.18

/** Where a term falls in custody's part of the ladder, as shares of it: a place on the line, or
 * the whole of the cell after it. */
export function custodyAt(days: number, { days: top, capped }: CustodyScale): [number, number] {
  const line = capped ? 1 - CAP_SHARE : 1
  if (capped && days > top + 0.5) return [line, 1]
  const at = Math.min(1, days / top) * line
  return [at, at]
}

/** The stretch of the ladder a point covers, as percentages from the left. A point
 * that names a kind of sentence without a size — "a fine" — covers the whole of that
 * kind. Custody is a single place along its stretch. */
export function ladderSpan(point: Point, custody: CustodyScale, layout: Map<string, Place>): [number, number] {
  const cells = RUNGS.filter((r) => {
    if (r.disposal !== point.disposal) return false
    if (point.kind && r.kind !== point.kind) return false
    if (point.band && r.band !== point.band) return false
    if (point.level && r.level !== point.level) return false
    return true
  }).flatMap((r) => layout.get(r.key) ?? [])
  // Past the end, where the ladder drawn has no such cell.
  if (cells.length === 0) return [100, 100]
  const first = cells[0]
  const last = cells[cells.length - 1]
  if (point.disposal === 'custody') {
    const [from, to] = custodyAt(point.days ?? 0, custody)
    return [first.from + first.share * from, first.from + first.share * to]
  }
  return [first.from, last.from + last.share]
}

/** The rung a pick sits on. */
export function rungOf(pick: Pick): Rung {
  return RUNGS.find(
    (r) =>
      r.disposal === pick.disposal &&
      (pick.disposal !== 'discharge' || r.kind === pick.kind) &&
      (pick.disposal !== 'fine' || r.band === pick.band) &&
      (pick.disposal !== 'community' || r.level === pick.level),
  )!
}

// ---- Picks ----------------------------------------------------------------------

/** A term as close to a number of days as a whole number of the unit can be. */
export function termFromDays(days: number, unit: TermUnit): Term {
  const per = unit === 'days' ? 1 : unit === 'weeks' ? 7 : DAYS.month
  return { value: Math.max(1, Math.round(days / per)), unit }
}

/** The unit a guideline states a length in, so a term taken from it is set in the
 * words the guideline used: "26 weeks" stays weeks, "1 year" becomes 12 months. */
export function unitOf(text: string): TermUnit {
  if (/year|month/i.test(text)) return 'months'
  if (/week/i.test(text)) return 'weeks'
  return /day/i.test(text) ? 'days' : 'weeks'
}

/** A pick for a rung, starting from what the guideline gives where it gives
 * anything for that kind of sentence, and from the middle of the kind otherwise. */
export function pickFor(rung: Rung, scale: Scale, before: Pick | null): Pick {
  switch (rung.disposal) {
    case 'discharge':
      // The cell says which discharge; the length of a conditional one is kept from
      // whatever was set before, since moving between the two does not change it.
      return {
        disposal: 'discharge',
        kind: rung.kind ?? 'conditional',
        months: before?.disposal === 'discharge' ? before.months : 12,
      }
    case 'fine': {
      const band = rung.band ?? 'A'
      return before?.disposal === 'fine' && before.band === band
        ? before
        : { disposal: 'fine', band, percent: (scale.start?.band === band && scale.start.percent) || BANDS[band].start }
    }
    case 'community':
      return { disposal: 'community', level: rung.level ?? 'medium' }
    case 'custody': {
      if (before?.disposal === 'custody') return before
      const at =
        scale.start?.disposal === 'custody'
          ? { days: scale.start.days!, text: scale.startText }
          : scale.range?.low.disposal === 'custody'
            ? { days: scale.range.low.days!, text: scale.rangeText }
            : scale.range?.high.disposal === 'custody'
              ? { days: scale.range.high.days!, text: scale.rangeText }
              : null
      if (at && at.days > termDays({ value: LINE_MONTHS, unit: 'months' }) + 0.5) return { disposal: 'custody', term: PAST_LINE, over: true }
      return {
        disposal: 'custody',
        term: at ? termFromDays(at.days, unitOf(at.text)) : { value: 12, unit: 'weeks' },
      }
    }
  }
}

/** The guideline's starting point as a pick, where it can be read as one. */
export function startingPick(scale: Scale): Pick | null {
  const start = scale.start
  if (!start) return null
  const rung = RUNGS.find(
    (r) =>
      r.disposal === start.disposal &&
      // A discharge the guideline does not name further is begun as a conditional one.
      (start.disposal !== 'discharge' || r.kind === (start.kind ?? 'conditional')) &&
      (!start.band || r.band === start.band) &&
      (!start.level || r.level === start.level),
  )
  // A starting point that names a kind without a size settles nothing to start from.
  if (!rung || (start.disposal === 'fine' && !start.band)) return null
  if (start.disposal === 'community' && !start.level) return null
  return pickFor(rung, scale, null)
}

/** The kind of sentence alone, for one that is not to be passed here. */
export function describeKind(pick: Pick): string {
  if (pick.disposal === 'discharge') return pick.kind === 'absolute' ? 'Absolute Discharge' : 'Conditional Discharge'
  return pick.disposal === 'fine' ? `Band ${pick.band} Fine` : describePick(pick)
}

/** A pick as it stands in brackets beside the name of what it is picked in: "Band C Fine 150% RWI". */
export const pickShort = (pick: Pick): string =>
  pick.disposal === 'fine' ? `Band ${pick.band} Fine ${pick.percent}% RWI` : describePick(pick)

/** A pick in words, as it would be said. */
export function describePick(pick: Pick): string {
  switch (pick.disposal) {
    case 'discharge':
      return pick.kind === 'absolute'
        ? 'Absolute Discharge'
        : `Conditional Discharge for ${formatMonths(pick.months)}`
    case 'fine':
      return `Band ${pick.band} Fine (${bandShare(pick.percent)})`
    case 'community':
      return `${CO_LEVEL_LABEL[pick.level]} Community Order`
    case 'custody':
      return isPastLine(pick) ? `More than ${LINE_MONTHS} Months’ Custody` : custodyWords(pick.term, true)
  }
}

/** A length already put in words — "17 weeks and 2 days" — as the heading form of
 * a custodial sentence: "17 Weeks and 2 Days’ Custody". */
export function custodyTitle(text: string): string {
  const t = text.replace(/\b(?!and\b)[a-z]/g, (c) => c.toUpperCase())
  const last = /(\d+)\s+\w+$/.exec(t)
  return `${t}${last && last[1] === '1' ? '’s' : '’'} Custody`
}

/** A term of custody as a phrase: "26 Weeks’ Custody" where it stands as a
 * heading, "26 weeks’ custody" in the middle of a sentence. */
function custodyWords(term: Term, heading: boolean): string {
  const length = formatTerm(term)
  return heading ? custodyTitle(length) : `${length}${term.value === 1 ? '’s' : '’'} custody`
}

/** A pick as it falls in the middle of a sentence spoken in court: "a high level
 * community order", "a Band C fine", "12 weeks’ custody". */
export function sayPick(pick: Pick): string {
  switch (pick.disposal) {
    case 'discharge':
      return pick.kind === 'absolute'
        ? 'an absolute discharge'
        : `a conditional discharge for ${formatMonths(pick.months)}`
    case 'fine':
      return `a Band ${pick.band} fine`
    case 'community':
      return `a ${CO_LEVEL_LABEL[pick.level].toLowerCase()} community order`
    case 'custody':
      return custodyWords(pick.term, false)
  }
}

/** "18 months", "1 year", "2 years 6 months" — a period in months as it is said. */
export function formatMonths(months: number): string {
  const years = Math.floor(months / 12)
  const rest = months % 12
  if (years === 0 || months < 24) {
    if (months === 12) return '12 months'
    return `${months} ${months === 1 ? 'month' : 'months'}`
  }
  const y = `${years} years`
  return rest === 0 ? y : `${y} ${rest} ${rest === 1 ? 'month' : 'months'}`
}

/** Ranks picks by how severe they are, so "more than" can be said of two of them. */
export function severity(pick: Pick): number {
  switch (pick.disposal) {
    case 'discharge':
      return pick.kind === 'absolute' ? 0 : 1
    case 'fine':
      return 10 + pick.percent / 100
    case 'community':
      return 20 + CO_LEVELS.indexOf(pick.level)
    case 'custody':
      return 30 + termDays(pick.term)
  }
}

// ---- Reduction for a guilty plea ---------------------------------------------

/** The reduction for a guilty plea, as a whole percentage: none on a conviction after trial. */
export interface Plea {
  percent: number
  /** It has been taken into account already, in the type of sentence set, so there is no more to come off. */
  byType?: boolean
}

/** The most there is: 1/3, which the scale shows as 33%. */
export const FULL_CREDIT = 33

/** The share of the sentence taken off. 1/3 is a third exactly, as the
 * Council's calculators make it, and not thirty-three hundredths. */
export function pleaFraction(plea: Plea | null): number {
  if (!plea) return 0
  return plea.percent >= FULL_CREDIT ? 1 / 3 : plea.percent / 100
}

/** A share of a sentence as it is said: a percentage, but for 1/3, which 33% is not. */
export function fractionWords(fraction: number): string {
  return Math.abs(fraction - 1 / 3) < 1e-9 ? '1/3' : `${Math.round(fraction * 1000) / 10}%`
}

/** A custodial term after the reduction, rounded down to the day, since a part-day is never
 * served. A term in months comes back in months and days, and one in weeks in weeks and days;
 * where it falls below one of them it is in days alone. */
export function reduceTerm(term: Term, fraction: number): { term: Term; extraDays: number } {
  if (fraction <= 0) return { term, extraDays: 0 }
  // Rounded as the calculator rounds it, so 1 − ⅓ does not fall a hair short of ⅔.
  const keep = Math.round((1 - fraction) * 1e10) / 1e10
  if (term.unit === 'months') {
    // As with keep, so that 18 less a third is 12 and not a hair under.
    const exact = Math.round(term.value * keep * 1e6) / 1e6
    const months = Math.floor(exact)
    if (months >= 1) {
      const over = termDays({ value: exact - months, unit: 'months' })
      return { term: { value: months, unit: 'months' }, extraDays: Math.floor(over + 1e-3) }
    }
  }
  const days = Math.floor(termDays(term) * keep)
  if (term.unit === 'weeks') {
    const weeks = Math.floor(days / 7)
    if (weeks >= 1) return { term: { value: weeks, unit: 'weeks' }, extraDays: days - weeks * 7 }
  }
  return { term: { value: Math.max(1, days), unit: 'days' }, extraDays: 0 }
}

/** A reduced term in words: "17 weeks and 2 days". */
export function formatReduced(reduced: { term: Term; extraDays: number }): string {
  const main = formatTerm(reduced.term)
  if (reduced.extraDays === 0) return main
  return `${main} and ${reduced.extraDays} ${reduced.extraDays === 1 ? 'day' : 'days'}`
}

/** A reduced term's length in days, for adding up and for the limits on this
 * court's powers. */
export function reducedDays(reduced: { term: Term; extraDays: number }): number {
  return termDays(reduced.term) + reduced.extraDays
}

// ---- One matter's sentence ----------------------------------------------------

/** Which form of the offence was charged, where the guideline sentences an
 * aggravated form by uplift. */
export type OffenceForm = 'basic' | 'hostility' | 'emergency' | 'other'

/** Everything the bench settles about one matter on the way to its sentence, in the
 * order the guideline's steps take it. */
export interface MatterSentence {
  /** Step two: the factors found, by the guideline's own wording. */
  aggravating: string[]
  mitigating: string[]
  /** Those of the bench's own, which the guideline does not list, as they were typed. */
  ownAggravating?: string[]
  ownMitigating?: string[]
  /** The sentence for the offence before any reduction for a guilty plea — and, for
   * an aggravated form of the offence, before the uplift. */
  basic: Pick | null
  /** The form charged. Only asked where the guideline has an uplift step. */
  form: OffenceForm | null
  /** Which of the uplift's levels the case falls at. */
  upliftLevel: number | null
  /** The sentence after the uplift. */
  uplifted: Pick | null
  plea: Plea | null
  /** Whether there are exceptional circumstances for less than the minimum sentence for the offence, asked where it
   * is less. */
  exceptional?: boolean | null
  /** Whether the Defendant has been convicted of the offence before, asked where only then is it imprisonable. */
  again?: boolean | null
}

export const NO_SENTENCE: MatterSentence = {
  aggravating: [],
  mitigating: [],
  basic: null,
  form: null,
  upliftLevel: null,
  uplifted: null,
  plea: null,
}

/** The factors typed in, leaving out any row still empty. */
export const ownFactors = (typed: string[] | undefined): string[] =>
  (typed ?? []).map((f) => f.trim()).filter(Boolean)

/** The sentence before any reduction for a plea: the uplifted one where the form
 * charged is an aggravated one, the basic one otherwise. */
export function beforePlea(s: MatterSentence): Pick | null {
  if (s.form && s.form !== 'basic') return s.uplifted
  return s.basic
}

/** The reduction that comes off for the plea. */
export function reductionOf(s: MatterSentence): number {
  return pleaFraction(s.plea)
}

/** The reduction given, in words. */
export function reductionWords(s: MatterSentence): string {
  return fractionWords(reductionOf(s))
}

/** How many days a sentence has to be for so many to be left of it by a reduction. */
export function daysBefore(days: number, fraction: number): number {
  let before = days
  while (reducedDays(reduceTerm({ value: before, unit: 'days' }, fraction)) < days) before += 1
  return before
}

/** The matter's sentence made custody of so many days, before any reduction for a plea. */
export function custodyFor(s: MatterSentence, days: number): MatterSentence {
  const pick: Pick = { disposal: 'custody', term: { value: days, unit: 'days' } }
  return s.form && s.form !== 'basic' ? { ...s, uplifted: pick } : { ...s, basic: pick }
}

/** A custodial term as finally passed for the matter, any reduction taken off. Null where the
 * sentence is not custody. */
export function finalCustody(s: MatterSentence): { term: Term; extraDays: number } | null {
  const pick = beforePlea(s)
  if (pick?.disposal !== 'custody') return null
  return reduceTerm(pick.term, reductionOf(s))
}
