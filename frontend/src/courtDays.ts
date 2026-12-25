// Dates in England and Wales, worked in whole days. Each is held at midnight UTC, so that neither the
// computer's own time zone nor a change of the clocks can move it.

const DAY = 24 * 60 * 60 * 1000
const at = (year: number, month: number, day: number) => new Date(Date.UTC(year, month - 1, day))
const plus = (date: Date, days: number) => new Date(date.getTime() + days * DAY)
const iso = (date: Date) => date.toISOString().slice(0, 10)
const isWeekend = (date: Date) => date.getUTCDay() === 0 || date.getUTCDay() === 6

/** The date now in the United Kingdom, wherever the computer thinks it is. */
export function ukToday(now: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(now)
  const part = (type: string) => Number(parts.find((p) => p.type === type)!.value)
  return at(part('year'), part('month'), part('day'))
}

/** The last day of so many days after today, as a date box holds it: "2027-01-22". */
export const dayAfter = (days: number, today: Date = ukToday()): string => iso(plus(today, days))

/** Easter Sunday, by the Gregorian calendar's own reckoning. */
function easter(year: number): Date {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return at(year, Math.floor(n / 31), (n % 31) + 1)
}

/** The first Monday on or after a date. */
const monday = (from: Date) => plus(from, (8 - from.getUTCDay()) % 7)

/** The bank holidays of each year gov.uk has published, by year, those proclaimed for that year only with
 * them. Loaded from bank_holidays.json, which backend/lists.py keeps. */
let PUBLISHED: Record<string, Record<string, string>> = {}

export function takeHolidays(sent: unknown): void {
  PUBLISHED = sent as typeof PUBLISHED
}

/** The bank holidays of a year, and Christmas Day and Good Friday with them: as published, or, for a year
 * that has not been, as they fall by rule. One that falls on a weekend is kept on the next working day. */
export function bankHolidays(year: number): Set<string> {
  if (PUBLISHED[year]) return new Set(Object.keys(PUBLISHED[year]))
  const days = new Set<string>()
  for (const day of [at(year, 1, 1), at(year, 12, 25), at(year, 12, 26)]) {
    let kept = day
    while (isWeekend(kept) || days.has(iso(kept))) kept = plus(kept, 1)
    days.add(iso(kept))
  }
  const sunday = easter(year)
  for (const day of [
    plus(sunday, -2),
    plus(sunday, 1),
    monday(at(year, 5, 1)),
    monday(at(year, 5, 25)),
    monday(at(year, 8, 25)),
  ])
    days.add(iso(day))
  return days
}

/** The last day of a period of so many days beginning with the day after `today`, not counting
 * Saturdays, Sundays, Christmas Day, Good Friday or bank holidays. */
export function lastCourtDay(days: number, today: Date = ukToday()): Date {
  let date = today
  for (let counted = 0; counted < days; ) {
    date = plus(date, 1)
    if (!isWeekend(date) && !bankHolidays(date.getUTCFullYear()).has(iso(date))) counted += 1
  }
  return date
}

/** "Wednesday 30 December 2026". */
export const dayInWords = (date: Date): string =>
  date
    .toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    .replace(',', '')
