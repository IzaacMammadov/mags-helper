/** Sets the starting points and ranges of every guideline to every other maximum there could be, and some by hand.
 *
 *     node tests/adjusted.mjs
 *
 * It ends with an error where one comes out wrong, out of order, past the maximum or impossible for the offence. */
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'

registerHooks({
  resolve: (name, from, next) => next(/^\.\.?\//.test(name) && !/\.\w+$/.test(name) ? `${name}.ts` : name, from),
  load: (url, from, next) => next(url, url.endsWith('.json') ? { ...from, importAttributes: { type: 'json' } } : from),
})
const { adjusted } = await import('../src/adjusted.ts')
const { parsePoint, parseRange, restatePoint, restateRange } = await import('../src/sentence.ts')
const { endKey } = await import('../src/seriousness.ts')

const outcome = (start, range) => [['Starting point', restatePoint(start)], ['Sentencing range', restateRange(range)]]
const wrong = []

// The longest term of what the guideline is for and of the offence, in months; what it says; what that becomes.
const BY_HAND = [
  [6, 3, '12 weeks’ custody', 'High level community order – 26 weeks’ custody', '6 Weeks’ Custody', 'Medium Level Community Order – 3 Months’ Custody'],
  [6, 24, 'High level community order', 'Low level community order – 26 weeks’ custody', 'High Level Community Order', 'Medium Level Community Order – 2 Years’ Custody'],
  [60, 24, '1 year’s custody', 'High level community order – 2 years’ custody', '20 Weeks’ Custody', 'Medium Level Community Order – 9 Months’ Custody'],
  [120, 3, '18 months’ custody', '6 months’ – 4 years’ custody', 'High Level Community Order', 'High Level Community Order – 6 Weeks’ Custody'],
  [6, 0, 'High level community order', 'Low level community order – 26 weeks’ custody', 'Band F Fine', 'Band D Fine – Band F Fine'],
  [60, 1, '12 weeks’ custody', 'Medium level community order – 1 year’s custody', 'High Level Community Order', 'Low Level Community Order – High Level Community Order'],
  ['life', 24, '3 years’ custody', '1 – 4 years’ custody', '2 Years’ Custody', '1 Year’s Custody – 2 Years’ Custody'],
  [0, 6, 'Band B fine', 'Band A fine – Band C fine', 'Band B Fine', 'Band A Fine – Band C Fine'],
]
for (const [from, to, start, range, ...want] of BY_HAND) {
  const got = adjusted(outcome(start, range), from, to, to !== 0).map(([, text]) => text)
  if (got.join() !== want.join()) wrong.push(`${start}; ${range}, from ${from} to ${to}: ${got.join('; ')}`)
}

/** Every starting point with its range, wherever in a guideline it is. */
function stated(part) {
  if (!part || typeof part !== 'object') return []
  if (part.startingPoint && (part.categoryRange || part.range)) return [[part.startingPoint, part.categoryRange || part.range]]
  return Object.values(part).flatMap(stated)
}
const compare = (a, b) => a[0] - b[0] || a[1] - b[1]
const { guidelines, analogous } = JSON.parse(readFileSync(new URL('../public/data/guidelines.json', import.meta.url), 'utf8'))
let tried = 0
for (const [label, at, longest] of analogous)
  for (const [start, range] of stated(guidelines[at]))
    for (const from of longest && typeof longest === 'object' ? new Set(Object.values(longest)) : [longest])
      for (const to of [0, 0.46, 1, 2, 3, 4, 6, 12, 18, 24, 36, 48, 60, 84, 120, 168, 'life'])
        for (const imprisonable of to === 0 ? [false] : [true, false]) {
          const before = outcome(start, range)
          if (!from || !parseRange(before[1][1])) continue
          tried++
          const [[, point], [, ends]] = adjusted(before, from, to, imprisonable)
          const all = [parseRange(ends)?.low, parseRange(ends)?.high, parsePoint(point)]
          const most = typeof to === 'number' ? to * 30.4375 + 0.6 : Infinity
          if (!all[1] || compare(endKey(all[0]), endKey(all[1])) > 0) wrong.push(`${label}, ${from} to ${to}: ${range} became ${ends}`)
          else if (all.some((p) => (p?.disposal === 'custody' && (!imprisonable || p.days > most)) || (p?.disposal === 'community' && !imprisonable)))
            wrong.push(`${label}, ${from} to ${to}: ${point}; ${ends} cannot be passed`)
        }

console.log(`${tried} tried, ${wrong.length} wrong`)
for (const line of wrong.slice(0, 20)) console.log(`  ${line}`)
process.exit(wrong.length > 0 ? 1 : 0)
