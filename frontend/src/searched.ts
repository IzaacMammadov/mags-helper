import type { Classification } from './types'
import type { Searched } from './offenceSearch'

/** The kinds that are not charged as offences: proceedings, breaches of an order, and the enforcement of fines. */
const NOT_CHARGED = ['civil', 'breach', 'enforcement']

/** What the search goes through, put together from the files kept with the page. */
export function searched(
  { kinds, offences }: { kinds: Classification[]; offences: (string | number)[][] },
  { guidelines, offences: own }: { guidelines: { url: string; name: string }[]; offences: Record<string, [number, ...unknown[]]> },
  words: Record<string, string[]>,
): Searched[] {
  return offences.map((row) => {
    const code = String(row[0]).toUpperCase()
    const guideline = guidelines[own[code]?.[0]]
    return {
      code,
      title: String(row[1]),
      legislation: String(row[2]),
      hasGuideline: !!guideline,
      filedUnder: guideline ? [guideline.name, ...(words[guideline.url] ?? [])] : [],
      charged: !NOT_CHARGED.includes(kinds[row[11] as number].kind),
    }
  })
}
