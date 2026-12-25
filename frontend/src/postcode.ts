import { AUTHORITY_AREAS, AUTHORITY_POSTCODES, HEALTH_BODIES, POSTCODES } from './areas'

/** Found, but outside England and Wales, where the Act names no body. */
export const OUTSIDE = 'outside'

interface Table {
  text: () => string
  names: () => string[]
  /** Its lines by the first half of the postcode, and the text they were read from, which can come late. */
  read?: { from: string; lines: Map<string, string[]> }
}

const HEALTH: Table = { text: () => POSTCODES, names: () => HEALTH_BODIES }
const SOCIAL: Table = { text: () => AUTHORITY_POSTCODES, names: () => AUTHORITY_AREAS }

function find(table: Table, outward: string, digit: string, letters: string): string | null {
  const from = table.text()
  if (table.read?.from !== from) {
    const lines = from.split('\n').map((line) => {
      const [out, ...rest] = line.split(' ')
      return [out, rest] as const
    })
    table.read = { from, lines: new Map(lines) }
  }
  const named = (code: string): string => table.names()[parseInt(code, 36)] ?? OUTSIDE
  const line = table.read.lines.get(outward)
  if (!line) return null
  for (const part of line) {
    if (part[0] !== digit || part[1] !== '!') continue
    for (let i = 4; i < part.length; i += 2) if (part.slice(i, i + 2) === letters) return named(part.slice(2, 4))
  }
  const run = line.find((part) => part[1] !== '!' && part.slice(0, -2).includes(digit))
  return run ? named(run.slice(-2)) : null
}

const toDigit: Record<string, string> = { O: '0', I: '1', L: '1' }
const toLetter: Record<string, string> = { '0': 'O', '1': 'I' }

/** The first half as typed, then with a letter O or I put right for the number, or the
 * other way about, wherever one could have been meant. */
function outwards(typed: string): string[] {
  let all = ['']
  for (const c of typed) all = all.flatMap((s) => [s + c, ...[toDigit[c], toLetter[c]].filter(Boolean).map((d) => s + d)])
  return all.filter((s) => /^[A-Z]{1,2}\d[A-Z\d]?$/.test(s))
}

/** What the table has for a postcode, `OUTSIDE`, or null where there is no such postcode;
 * undefined until a whole one is typed. Spaces, case and punctuation do not matter. */
function look(table: Table, typed: string): string | null | undefined {
  const plain = typed.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (plain.length < 5) return undefined
  const end = plain.slice(-3)
  const digit = toDigit[end[0]] ?? end[0]
  const letters = [...end.slice(1)].map((c) => toLetter[c] ?? c).join('')
  const starts = plain.length <= 7 ? outwards(plain.slice(0, -3)) : []
  if (plain.length <= 7 && (!/^\d$/.test(digit) || !/^[A-Z]{2}$/.test(letters) || starts.length === 0)) return undefined
  for (const start of starts) {
    const body = find(table, start, digit, letters)
    if (body !== null) return body
  }
  return null
}

/** The integrated care board or Local Health Board for a postcode. */
export const bodyForPostcode = (typed: string) => look(HEALTH, typed)

/** The area whose local social services authority a postcode is in. */
export const authorityForPostcode = (typed: string) => look(SOCIAL, typed)
