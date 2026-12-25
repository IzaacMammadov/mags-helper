// Periods which begin today, such as the length of an order, by the calendar.

const two = (n: number) => String(n).padStart(2, '0')

/** A date as a date control holds it: "2027-06-17". */
export const isoOf = (date: Date): string => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`

const lengthOfMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate()

/** The same day of the month so many months on, or the last day of that month where it is too short to have it. */
export function monthsOn(from: Date, months: number): Date {
  const [year, month] = [from.getFullYear(), from.getMonth() + months]
  return new Date(year, month, Math.min(from.getDate(), lengthOfMonth(year, month)))
}

/** The last day of so many months counted from this one: 17 June for a year from 18 June, and the last day of
 * February for a month from 31 January. */
export function lastDay(from: Date, months: number): Date {
  const [year, month] = [from.getFullYear(), from.getMonth() + months]
  const longest = lengthOfMonth(year, month)
  return new Date(year, month, from.getDate() > longest ? longest : from.getDate() - 1)
}

/** The last day of so many days counted from this one. */
export const lastOfDays = (from: Date, days: number): Date =>
  new Date(from.getFullYear(), from.getMonth(), from.getDate() + days - 1)

/** How many days there are from the one to the other, both of them counted. */
export const daysBetween = (from: Date, to: Date): number =>
  Math.round(
    (Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) -
      Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) /
      86_400_000,
  ) + 1
