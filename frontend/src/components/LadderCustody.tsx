import { formatTerm, termDays, type TermUnit } from '../sso'
import { custodyAt, type CustodyScale, type Term } from '../sentence'

/** The longest whole number of the unit that the line runs to. */
const longest = (days: number, unit: TermUnit) => Math.max(1, Math.floor(days / termDays({ value: 1, unit }) + 1e-9))

/** The longest term the line runs to. */
export const longestTerm = (scale: CustodyScale, unit: TermUnit): Term => ({ value: longest(scale.days, unit), unit })

/** What the line ends at, in whatever the term is stated in: "18 months", "78 weeks", "547 days",
 * or the most the offence carries. */
export const lineEnd = (scale: CustodyScale, unit: TermUnit): string => formatTerm(longestTerm(scale, unit))

/** Round numbers to step by, the smallest that leaves room for each to be written. */
const STEPS: Record<TermUnit, number[]> = {
  days: [1, 2, 5, 10, 20, 50, 100, 200],
  weeks: [1, 2, 5, 10, 15, 20],
  months: [1, 2, 3, 6],
}

/** The narrowest the line is drawn, in pixels, and about how wide a letter under it is. */
const LINE = { capped: 334, whole: 412 }
const LETTER = 6.2

/** What is written under the line, and how far along custody's part of the ladder: round
 * lengths, then what the line ends at. */
export function figures(scale: CustodyScale, unit: TermUnit): { text: string; at: number; end?: boolean }[] {
  const per = termDays({ value: 1, unit })
  const total = scale.days / per
  const line = scale.capped ? LINE.capped : LINE.whole
  const end = lineEnd(scale, unit)
  const wide = (text: string) => text.length * LETTER
  const text = (n: number) => formatTerm({ value: n, unit })
  const step = STEPS[unit].find((n) => (n / total) * line >= wide(text(n)) + 8) ?? longest(scale.days, unit)
  return [
    ...Array.from({ length: Math.floor(total / step) }, (_, i) => step * (i + 1))
      // Clear of what is written at the end.
      .filter((n) => (n / total) * line + wide(text(n)) / 2 <= line - wide(end) - 4)
      .map((n) => ({ text: text(n), at: custodyAt(n * per, scale)[0] })),
    { text: end, at: custodyAt(scale.days, scale)[1], end: true },
  ]
}

/** Custody on the ladder. Every other kind of sentence is a cell to press; custody is a length
 * of time, so its part of the ladder is a line to drag along, or to press where the term
 * falls. Anything longer than the line runs to is a cell of its own after it. */
export default function LadderCustody({
  term,
  unit,
  onChange,
  minDays,
  days,
  width,
}: {
  /** The term set, or null where the sentence chosen is not on this line. */
  term: Term | null
  /** What the term is stated in, or would be. */
  unit: TermUnit
  onChange: (term: Term) => void
  minDays: number
  /** What the line runs to. */
  days: number
  width: string
}) {
  const per = termDays({ value: 1, unit })
  const least = Math.max(1, Math.ceil(minDays / per - 1e-9))
  const most = Math.max(least, longest(days, unit))
  const at = term?.value ?? 0

  return (
    <div
      className={'mh-ladder__rung mh-ladder__rung--custody' + (term ? ' mh-ladder__rung--on' : '')}
      style={{ width }}
    >
      <span className="mh-ladder__line" aria-hidden="true">
        <span style={{ width: `${Math.min(100, ((at * per) / days) * 100)}%` }} />
      </span>
      <input
        type="range"
        className={'mh-ladder__drag' + (term ? '' : ' mh-ladder__drag--unset')}
        min={0}
        max={days / per}
        step={1}
        value={at}
        onChange={(e) =>
          onChange({ value: Math.min(most, Math.max(least, Math.round(Number(e.target.value)))), unit })
        }
        aria-label="Custody"
        aria-valuetext={term ? formatTerm(term) : 'Not set'}
      />
    </div>
  )
}
