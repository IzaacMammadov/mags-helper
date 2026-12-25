import { DAY, DAYS } from './hours'
import read from './openingTimesRead.json'

/** When a station is open on one day: each stretch in minutes from midnight, none where it is
 * closed, and null where the police do not say. */
export type Day = [number, number][] | null

/** A day, or bank holidays. */
export interface Slot {
  name: string
  day: Day
  /** Something said of that day alone: "Times vary". */
  said?: string
}

export interface OpeningTimes {
  /** What qualifies all of it: "Depends on officer availability". */
  status?: string
  /** A week a day at a time, or more than one where they differ. */
  sets: { title?: string; slots: Slot[] }[]
  /** Whatever else the police say. */
  notes: string[]
}

interface Week {
  week: Day[] | null
  bankHolidays: Day
  said: string[]
  notes: string[]
}

// The police write these by hand, in some three hundred and fifty ways. What is plainly days
// and times is set out as a week; whatever is not understood in full is left in their words,
// since a time wrongly shown could put somebody in breach of bail. Those too irregular for
// that were read one by one, in openingTimesRead.json, each against the exact text it was
// read from: once the police change it, the reading no longer applies.

/** Hours that no one week can show: they vary, alternate, or are not now being kept. */
const IRREGULAR =
  /\bvar(y|ies)\b|depend(ent|s|ing)|dependent|ad hoc|guaranteed|week commencing|pattern|every second|temporar(y closure|ily)|until (further|[A-Z])|no longer|transferred|not manned|front (office|desk) open|counter available|usually|if officers/i

/** From here on the times are for something other than the station's counter. */
const ELSEWHERE = /evidence management|property office|lost property/i

const BANK = 7
type Token =
  | { t: 'day'; d: number[] }
  | { t: 'time'; h: number; m: number; half?: string; bare: boolean }
  | { t: 'to' | 'dash' | 'and' | 'closed' | 'all' }
  | { t: 'feast'; name: string }

const WORDS: [RegExp, (m: RegExpMatchArray) => Token | null][] = [
  [/^(24 hours a day|24 hours|24\/7)/, () => ({ t: 'all' })],
  [/^(7 days a week|seven days a week|every day|daily)/, () => ({ t: 'day', d: [0, 1, 2, 3, 4, 5, 6] })],
  [/^weekdays\b/, () => ({ t: 'day', d: [0, 1, 2, 3, 4] })],
  [/^weekends?\b/, () => ({ t: 'day', d: [5, 6] })],
  [/^(public and |other |all )*bank holidays?\b/, () => ({ t: 'day', d: [BANK] })],
  [/^christmas day\b/, () => ({ t: 'feast', name: 'Christmas Day' })],
  [/^boxing day\b/, () => ({ t: 'feast', name: 'Boxing Day' })],
  [/^new year'?s'? day\b/, () => ({ t: 'feast', name: 'New Year’s Day' })],
  [
    /^(mon|tue|wed|thu|fri|sat|sun)(days?|s|sdays?|nesdays?|r|rs|rsdays?|urdays?|ruday)?\b/,
    (m) => ({ t: 'day', d: [DAYS.findIndex((day) => day.toLowerCase().startsWith(m[1]))] }),
  ],
  [/^(midday|noon|12 noon)\b/, () => ({ t: 'time', h: 12, m: 0, bare: false })],
  [/^(12 )?midnight\b/, () => ({ t: 'time', h: 0, m: 0, bare: false })],
  [
    /^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?(?![\d/])(?=\W|$)/,
    (m) => ({ t: 'time', h: +m[1], m: +(m[2] ?? 0), half: m[3], bare: !m[3] && !m[2] }),
  ],
  [/^(to|until)\b/, () => ({ t: 'to' })],
  [/^[-/]/, () => ({ t: 'dash' })],
  [/^(and\b|&|,)/, () => ({ t: 'and' })],
  [/^closed?\b/, () => ({ t: 'closed' })],
  [/^(open|opens|on|at|the|from|all|every|only|between|public counter|during the hours of)\b/, () => null],
  [/^[\s:.*]+/, () => null],
]

function tokens(text: string): Token[] | null {
  let rest = text.toLowerCase().trim()
  const out: Token[] = []
  while (rest) {
    const hit = WORDS.map(([re, make]) => [rest.match(re), make] as const).find(([m]) => m)
    if (!hit) return null
    const token = hit[1](hit[0]!)
    if (token) out.push(token)
    rest = rest.slice(hit[0]![0].length)
  }
  return out
}

type Time = Extract<Token, { t: 'time' }>
/** One stretch, in minutes. Null where it cannot be told morning from afternoon. */
function stretch(a: Time, b: Time): [number, number] | null {
  const at = (x: Time, half = x.half) =>
    (x.h > 12 || !half ? x.h : (x.h % 12) + (half === 'pm' ? 12 : 0)) * 60 + x.m
  if (a.h > 24 || b.h > 24 || a.m > 59 || b.m > 59) return null
  if (a.bare && b.bare) return null
  if (a.bare || (!a.half && b.half)) {
    // "8-5pm": morning, where the afternoon would put it after the end.
    if (!b.half) return null
    const same = at(a, b.half)
    return [same < at(b) ? same : at(a, 'am'), at(b)]
  }
  if (b.bare) return null
  return [at(a), at(b) % DAY]
}

interface Clause {
  days: number[]
  feasts: string[]
  hours: [number, number][]
  closed: boolean
}

/** A stretch of text that is days, or times, or both, and nothing besides. */
function clause(text: string): Clause | null {
  const ts = tokens(text)
  if (!ts || ts.length === 0) return null
  const out: Clause = { days: [], feasts: [], hours: [], closed: false }
  for (let i = 0; i < ts.length; i++) {
    const token = ts[i]
    const [link, next] = [ts[i + 1], ts[i + 2]]
    const joined = link?.t === 'to' || link?.t === 'dash'
    if (token.t === 'day') {
      if (joined && next?.t === 'day') {
        if (token.d.length > 1 || next.d.length > 1 || token.d[0] === BANK || next.d[0] === BANK) return null
        for (let d = token.d[0]; ; d = (d + 1) % 7) {
          out.days.push(d)
          if (d === next.d[0]) break
        }
        i += 2
      } else out.days.push(...token.d)
    } else if (token.t === 'time') {
      if (!joined || next?.t !== 'time') return null
      const s = stretch(token, next)
      if (!s) return null
      out.hours.push(s)
      i += 2
    } else if (token.t === 'all') out.hours.push([0, 0])
    else if (token.t === 'closed') out.closed = true
    else if (token.t === 'feast') out.feasts.push(token.name)
    else if (token.t === 'to') return null
  }
  return out.closed && out.hours.length > 0 ? null : out
}

/** The hours with the breaks in them taken out. */
function less(hours: [number, number][], breaks: [number, number][]): [number, number][] | null {
  let left = hours
  for (const [from, to] of breaks) {
    const i = left.findIndex(([a, b]) => a < from && to < (b <= a ? b + DAY : b))
    if (i < 0) return null
    left = [...left.slice(0, i), [left[i][0], from], [to, left[i][1]], ...left.slice(i + 1)]
  }
  return left
}

/** The text in the pieces the police set it out in, those that run on put back together. */
function pieces(text: string): string[] {
  const parts = text
    .replace(/;\s*(st|nd|rd|th);\s*/g, '$1 ')
    .split(/;\s*/)
    .map((p) => p.trim())
    .filter(Boolean)
  const out: string[] = []
  for (const part of parts) {
    if (/\b(at|on)$|visit$/.test(out[out.length - 1] ?? '')) out[out.length - 1] += ` ${part}`
    else out.push(part)
  }
  return out
}

/** Dates and the like, listed after the line that introduces them. */
function gathered(notes: { text: string; at: number }[]): string[] {
  const out: string[] = []
  let last = -2
  let open = false
  for (const { text, at } of notes) {
    if (open && at === last + 1) out[out.length - 1] += `${out[out.length - 1].match(/[:.]$/) ? '' : ','} ${text}`
    else {
      out.push(text)
      open = false
    }
    if (text.endsWith(':')) open = true
    last = at
  }
  return out
}

function weekOf(text: string, regular = false): Week {
  const said: string[] = []
  const asWritten: Week = {
    week: null,
    bankHolidays: null,
    said,
    notes: gathered(pieces(text.replace(/\s(?=Week \d:|This station (is in|follows))/g, '; ')).map((p, at) => ({ text: p, at }))),
  }
  if (!regular && IRREGULAR.test(text)) return asWritten

  const week: Day[] = DAYS.map(() => null)
  let bankHolidays: Day = null
  const notes: { text: string; at: number }[] = []
  const feasts: string[] = []
  let clash = false
  let elsewhere = false
  // Days whose times come next, or times whose days do.
  let waiting: { clause: Clause; text: string; at: number }[] = []
  const flush = () => {
    notes.push(...waiting.map((w) => ({ text: w.text, at: w.at })))
    waiting = []
  }
  const put = (days: number[], hours: [number, number][]) => {
    for (const d of days) {
      const was = d === BANK ? bankHolidays : week[d]
      if (was && JSON.stringify(was) !== JSON.stringify(hours)) clash = true
      if (d === BANK) bankHolidays = hours
      else week[d] = hours
    }
  }

  const parts = pieces(
    text
      .replace(/[–—−]/g, '-')
      .replace(/[’‘]/g, "'")
      .replace(/: Digital ([^;]+)/g, ': $1 [Digital]')
      .replace(/ - except Christmas Day: Closed/gi, '; Christmas Day closed')
      .replace(/\s(?=This station is in|Temporary changes)/g, '; ')
      // A sentence, or a new day after a time, begins a new piece.
      .replace(/([a-z\d)])\.\s*(?=[A-Z])|([ap]m)\.(?=[a-z])/g, '$1$2; ')
      .replace(/([ap]m|midnight|\)),? (?=(closed )?(mon|tue|wed|thu|fri|sat|sun))(?!sat? *to)/gi, (all, end, _c, _d, i, whole) =>
        // "8am to 4pm Monday to Friday" is one piece, its days after its times.
        /(mon|tue|wed|thu|fri|sat|sun|day|week)/i.test(whole.slice(Math.max(0, whole.lastIndexOf(';', i)), i)) ? `${end}; ` : all,
      ),
  )
  parts.forEach((whole, at) => {
    // In square brackets: something said of those days alone.
    const [, before, remark] = whole.match(/^(.*?)\s*\[([^\]]+)\]$/) ?? [null, whole, '']
    const part = before
    if (remark) {
      const about = clause(part)
      for (const d of about?.days ?? []) said[d] = remark
      if (about && about.hours.length === 0) return
    }
    if (ELSEWHERE.test(part)) elsewhere = true
    if (elsewhere) return void notes.push({ text: part, at })
    // Only a heading for what follows.
    if (/^((station|front counter) )?opening (times|hours):?$|^the opening hours are:$/i.test(part)) return
    // What is in brackets: a break in the day, or something said about it.
    const aside = part.match(/^(.*?)\s*\(([^)]*)\)?\.?$/)
    const inside = aside?.[2] ?? ''
    const bare = (aside && aside[1] ? aside[1] : (aside?.[2] ?? part))
      .replace(/^.*\b(station|counter|office|hall|centre)\b.* is (currently )?open (?=mon)/i, '')
      .replace(/^please note that on (bank holidays) the station is open/i, '$1')
      .replace(/^this enquiry office will be (?=closed)/i, '')
    const told = clause(bare)
    if (!told) {
      flush()
      return void notes.push({ text: part, at })
    }
    if (told.hours.length === 0 && !told.closed) {
      // Days alone: those of the times before them, or of the times to come.
      if (told.days.length > 0 && told.feasts.length === 0 && waiting.length > 0 && waiting.every((w) => w.clause.hours.length > 0)) {
        put(told.days, waiting.flatMap((w) => w.clause.hours))
        waiting = []
      } else {
        flush()
        waiting.push({ clause: told, text: part, at })
      }
      return
    }
    if (told.days.length === 0 && told.feasts.length === 0) {
      if (told.closed) return void notes.push({ text: part, at })
      const days = waiting.length === 1 && waiting[0].clause.hours.length === 0 ? waiting[0].clause.days : []
      // Open all hours is open all days.
      const always = told.hours.length === 1 && told.hours[0][0] === told.hours[0][1]
      if (days.length > 0 || always) {
        put(days.length > 0 ? days : [0, 1, 2, 3, 4, 5, 6], told.hours)
        waiting = []
      } else {
        if (waiting.some((w) => w.clause.hours.length === 0)) flush()
        waiting.push({ clause: told, text: part, at })
      }
      return
    }
    flush()
    if (told.feasts.length > 0) {
      if (told.closed) feasts.push(...told.feasts)
      else return void notes.push({ text: part, at })
    }
    let hours = told.hours
    if (aside?.[1] && inside && !/^full service$/i.test(inside)) {
      const breaks = clause(inside.replace(/^closed /i, ''))
      if (/^closed /i.test(inside) && breaks && breaks.days.length === 0 && breaks.hours.length > 0) {
        const cut = less(hours, breaks.hours)
        if (!cut) clash = true
        else hours = cut
      } else if (/^(including|excluding) bank holidays$/i.test(inside)) {
        put([BANK], /^inc/i.test(inside) ? hours : [])
      } else notes.push({ text: part, at })
    }
    put(told.days, hours)
  })
  // Times and no word of any day are every day's.
  if (week.every((d) => d === null) && waiting.length > 0 && waiting.every((w) => w.clause.hours.length > 0)) {
    put([0, 1, 2, 3, 4, 5, 6], waiting.flatMap((w) => w.clause.hours))
    waiting = []
  }
  flush()

  // "(including bank holidays)" on a line of its own.
  const including = notes.findIndex((n) => /^\(including bank holidays\)$/i.test(n.text))
  if (including >= 0 && week.every((d) => JSON.stringify(d) === JSON.stringify(week[0]))) {
    bankHolidays = week[0]
    notes.splice(including, 1)
  }
  if (clash || (!regular && !week.some((d) => d && d.length > 0))) return asWritten
  // Which goes without saying.
  const rest = gathered(notes).filter((n) => !/^access available during opening hours\.?$/i.test(n))
  const shut = [...new Set(feasts)]
  if (shut.length > 0) rest.push(`Closed ${shut.length > 1 ? `${shut.slice(0, -1).join(', ')} and ${shut[shut.length - 1]}` : shut[0]}`)
  return { week, bankHolidays, said, notes: rest }
}

const slotsOf = ({ week, bankHolidays, said }: Week): Slot[] => [
  ...(week ?? []).map((day, d) => ({ name: DAYS[d], day, said: said[d] })),
  ...(bankHolidays ? [{ name: 'Bank holidays', day: bankHolidays }] : []),
]

interface Reading {
  status?: string
  weeks?: { title?: string; says: string }[]
  notes?: string[]
}

export function openingTimes(text: string): OpeningTimes {
  const reading = (read as Record<string, Reading>)[text]
  if (!reading) {
    const plain = weekOf(text)
    return { sets: plain.week ? [{ slots: slotsOf(plain) }] : [], notes: plain.notes }
  }
  const weeks = (reading.weeks ?? []).map(({ title, says }) => ({ title, ...weekOf(says, true) }))
  return {
    status: reading.status,
    sets: weeks.map((w) => ({ title: w.title, slots: slotsOf(w) })),
    notes: [...(reading.notes ?? []), ...weeks.flatMap((w) => w.notes)],
  }
}
