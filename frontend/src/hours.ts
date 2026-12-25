/** Hours on given days of the week: when a curfew runs, or when to report. */
export interface Hours {
  /** 0 for Monday to 6 for Sunday: the days on which the hours begin. */
  days: number[]
  /** "19:00", or empty until given. */
  from: string
  until: string
}

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const NO_HOURS: Hours = { days: [], from: '', until: '' }
export const DAY = 24 * 60

export const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
export const timeOf = (minutes: number) => {
  const m = ((minutes % DAY) + DAY) % DAY
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** From the one time to the other, past midnight where the second is the earlier. */
export const lengthOf = ({ from, until }: Hours) =>
  from && until ? (minutesOf(until) - minutesOf(from) + DAY) % DAY : 0

export function lengthInWords(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return [h && `${h} ${h === 1 ? 'hour' : 'hours'}`, m && `${m} ${m === 1 ? 'minute' : 'minutes'}`]
    .filter(Boolean)
    .join(' ')
}

/** "7pm", "7.30pm", "12 midnight". */
export function clock(time: string): string {
  const m = minutesOf(time)
  if (m === 0) return '12 midnight'
  if (m === 720) return '12 noon'
  const h = Math.floor(m / 60)
  const past = m % 60 ? `.${String(m % 60).padStart(2, '0')}` : ''
  return `${h % 12 || 12}${past}${h < 12 ? 'am' : 'pm'}`
}

const listed = (words: string[]) =>
  words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`

/** "every day", "Monday to Friday", "Monday and Thursday"; or the same in the plural. */
export function daysInWords(days: number[], plural = false): string {
  if (days.length === 7) return 'every day'
  const name = (d: number) => DAYS[d] + (plural ? 's' : '')
  const runs: number[][] = []
  for (const d of [...days].sort((a, b) => a - b)) {
    const last = runs[runs.length - 1]
    if (last && last[last.length - 1] === d - 1) last.push(d)
    else runs.push([d])
  }
  return listed(
    runs.flatMap((r) => (r.length > 2 ? [`${name(r[0])} to ${name(r[r.length - 1])}`] : r.map(name))),
  )
}

/** One set of hours after another: "A; and B", "A; B; and C". */
const clauses = (sets: string[]) =>
  sets.length < 2 ? (sets[0] ?? '') : `${sets.slice(0, -1).join('; ')}; and ${sets[sets.length - 1]}`

/** Whether the hours can be stated. A time alone, "at 10am", will do where `single`, and the same time given twice
 * is a time alone. */
export const complete = (h: Hours, single = false) =>
  h.days.length > 0 && h.from !== '' && (single || lengthOf(h) > 0)

/** The sets of hours with no day in more than one of them: a day in several, as an older
 * saved case can have, stays with the first. */
export const apart = (hours: Hours[]): Hours[] =>
  hours.map((h, i) => ({
    ...h,
    days: h.days.filter((d) => !hours.slice(0, i).some((before) => before.days.includes(d))),
  }))

/** The sets of hours with one of them changed. Whatever days it now has are taken out of the
 * others. */
export const changed = (hours: Hours[], i: number, next: Hours): Hours[] =>
  hours.map((h, n) => (n === i ? next : { ...h, days: h.days.filter((d) => !next.days.includes(d)) }))

/** What the hours still need, each with the DOM id of where it is given: the field's own,
 * and then which part of it. */
export function hoursGaps(hours: Hours[] | undefined, id: string, single = false): { at: string; what: string }[] {
  const rows = hours?.length ? apart(hours) : [NO_HOURS]
  return rows.flatMap((h, i) => {
    const which = rows.length > 1 ? ` (${i + 1} of ${rows.length})` : ''
    const gaps: { at: string; what: string }[] = []
    if (h.days.length === 0) gaps.push({ at: `${id}-days-${i}`, what: `Days${which}` })
    if (!h.from) gaps.push({ at: `${id}-from-${i}`, what: `From${which}` })
    // The same time twice is no hours at all.
    if (!single && (!h.until || (h.from && lengthOf(h) === 0))) gaps.push({ at: `${id}-until-${i}`, what: `Until${which}` })
    return gaps
  })
}

/** "between 7pm and 7am every day", "at 10am on Mondays and Thursdays"; empty until some
 * are complete. */
export const hoursInWords = (hours: Hours[], single = false): string =>
  clauses(apart(hours)
    .filter((h) => complete(h, single))
    .map((h) => {
      const time = lengthOf(h) > 0 ? `between ${clock(h.from)} and ${clock(h.until)}` : `at ${clock(h.from)}`
      return `${time} ${h.days.length === 7 ? '' : 'on '}${daysInWords(h.days, true)}`
    }))

/** The same as the pronouncement card puts it. */
export const hoursPronounced = (hours: Hours[]): string =>
  clauses(apart(hours)
    .map((h) => `between the hours of ${clock(h.from)} and ${clock(h.until)} on the following days: ${daysInWords(h.days)}`))

/** Whether a curfew keeps to 2 to 20 hours in a day and 112 in any 7 days: by the day each set of hours begins, and by
 * the clock too, since hours that run past midnight can meet the next day's. */
export function withinCurfewLimits(hours: Hours[]): boolean {
  const daily = DAYS.map((_, d) =>
    apart(hours).filter((h) => h.days.includes(d)).reduce((sum, h) => sum + lengthOf(h), 0),
  )
  // Every minute of the week, Sunday night running on into Monday.
  const week = new Uint8Array(7 * DAY)
  for (const h of apart(hours))
    for (const d of h.days)
      for (let m = 0; m < lengthOf(h); m++) week[(d * DAY + minutesOf(h.from) + m) % week.length] = 1
  const byClock = DAYS.map((_, d) => week.subarray(d * DAY, (d + 1) * DAY).reduce((sum, m) => sum + m, 0))
  return (
    daily.every((m) => m === 0 || (m >= 120 && m <= 1200)) &&
    byClock.every((m) => m <= 1200) &&
    daily.reduce((a, b) => a + b, 0) <= 112 * 60
  )
}

/** A date picked on a date control ("2027-08-17") as it is said: "17 August 2027". */
export function dateInWords(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return ''
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}
