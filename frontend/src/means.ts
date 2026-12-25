/** What the Defendant is ordered to pay, in its parts: each fine and each sum of compensation by its matter's key. */
export interface Payable<Basis> {
  compensation: Record<string, number>
  surcharge: { amount: number; basis: Basis }
  fines: Record<string, number>
  /** The fine for the breach of a suspended sentence order, on which there is no surcharge. */
  breach: number
  costs: number
  /** The vehicle excise duty left unpaid. */
  duty: number
  total: number
}

export const sumOf = (parts: Record<string, number>): number => Object.values(parts).reduce((sum, n) => sum + n, 0)

/** A smaller total shared over the same parts in the same proportions, in whole pounds. */
function shared(parts: Record<string, number>, total: number): Record<string, number> {
  const all = sumOf(parts)
  if (total >= all) return parts
  const each = Object.entries(parts).map(([key, n]) => ({ key, n, share: Math.floor((n * total) / all) }))
  // What the rounding leaves goes a pound at a time to the largest, and any pence with the last of it.
  let left = total - each.reduce((sum, e) => sum + e.share, 0)
  for (const e of [...each].sort((a, b) => b.n - a.n)) {
    const more = Math.min(1, left)
    e.share += more
    left -= more
  }
  return Object.fromEntries(each.map((e) => [e.key, e.share]))
}

/** Whether any of it can be reduced for limited means. The surcharge can be only to leave enough for compensation
 * (Sentencing Act 2020, s.42(3)), and unpaid duty cannot be at all: its amount is fixed, and no enactment giving a
 * discretion over the amount of a fine applies to it (Vehicle Excise and Registration Act 1994, ss.32(2) and 41(2)). */
export const reducible = ({ compensation, fines, breach, costs }: Payable<unknown>): boolean =>
  sumOf(compensation) + sumOf(fines) + breach + costs > 0

/** What is payable by a Defendant who can pay only so much. Everything goes to compensation, whatever is left to the
 * surcharge, whatever is left to the fines, and whatever is left to costs. The surcharge is the one there was before: it is
 * not worked out again on the reduced fines.
 *
 * It can be reduced only to leave enough for compensation (Sentencing Act 2020, s.42(3)), so with none ordered it is
 * payable whatever the means. So is unpaid duty, which is met next after compensation. */
export function withinMeans<Basis>(full: Payable<Basis>, able: number): Payable<Basis> {
  if (able >= full.total) return full
  let left = able
  const compensation = shared(full.compensation, left)
  left = Math.max(0, left - sumOf(compensation) - full.duty)
  const surcharge = {
    ...full.surcharge,
    amount: sumOf(compensation) > 0 ? Math.min(full.surcharge.amount, left) : full.surcharge.amount,
  }
  left = Math.max(0, left - surcharge.amount)
  const { breach, ...fines } = shared({ ...full.fines, breach: full.breach }, left)
  left -= sumOf(fines) + breach
  const costs = Math.min(full.costs, Math.max(0, left))
  return {
    compensation,
    surcharge,
    fines,
    breach,
    costs,
    duty: full.duty,
    total: sumOf(compensation) + surcharge.amount + sumOf(fines) + breach + costs + full.duty,
  }
}
