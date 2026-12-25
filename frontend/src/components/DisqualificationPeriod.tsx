import TermSlider from './TermSlider'
import type { PeriodLimits } from '../driving'
import type { Term } from '../sentence'

/** How long a Defendant is disqualified from driving: the least it has to be is where the scale begins, and is
 * marked, and the guideline's range runs along it. */
export default function DisqualificationPeriod({
  id,
  value,
  onChange,
  limits,
  guideline = null,
}: {
  id: string
  value: Term | null
  onChange: (term: Term) => void
  limits: PeriodLimits
  /** The guideline's range, in days. */
  guideline?: { fromDays: number; toDays: number } | null
}) {
  const { minDays, maxDays, units, start, least } = limits
  return (
    <TermSlider
      id={id}
      value={value}
      onChange={onChange}
      minDays={minDays}
      maxDays={maxDays}
      units={units}
      // Days are for the short ones, which have no room on a scale that runs to the longest.
      mostIn={{ days: 180, weeks: 52 }}
      start={start}
      band={guideline && guideline.fromDays <= maxDays ? { ...guideline, label: 'Guideline' } : null}
      marks={least === null ? [] : [{ days: minDays, label: `Minimum (${least} months)`, tone: 'start' }]}
    />
  )
}
