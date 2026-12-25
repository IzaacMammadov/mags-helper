/** Looks for everything in searches.mjs as a bench would, a letter at a time, and says what does not come up.
 *
 *     node tests/search.mjs
 *
 * The exact title of every offence with a guideline must bring that title first too. It ends with an error where anything listed is not found, or a list is seen to empty and fill again. */
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { SEARCHES } from './searches.mjs'

registerHooks({ resolve: (name, from, next) => next(/^\.\.?\/.*[^s]$|^\.\.?\/[^.]*$/.test(name) && !/\.\w+$/.test(name) ? `${name}.ts` : name, from) })
const read = (name) => JSON.parse(readFileSync(new URL(`../public/data/${name}`, import.meta.url), 'utf8'))
const { searched } = await import('../src/searched.ts')
const { prepare, find } = await import('../src/offenceSearch.ts')

const all = searched(read('offences.json'), read('guidelines.json'), read('words.json'))
const index = await prepare(all, async () => {})

let first = 0
let firsts = 0
const wrong = []
const emptied = []
for (const [typed, best, among = []] of SEARCHES) {
  const found = find(index, typed).slice(0, 5).map((f) => f.code)
  if (best) {
    firsts++
    if (found[0] === best) first++
  }
  const missing = [...(best ? [best] : []), ...among].filter((code) => !found.includes(code))
  if (missing.length || (best && found[0] !== best)) wrong.push(`${typed}: wanted ${best ?? '-'} ${among.join(' ')}, found ${found.join(' ')}`)
  let had = false
  for (let n = 1; n <= typed.length; n++) {
    const some = find(index, typed.slice(0, n)).length > 0
    if (had && !some) emptied.push(typed.slice(0, n))
    had ||= some
  }
}
console.log(wrong.join('\n'))
console.log(`${SEARCHES.length - wrong.length} of ${SEARCHES.length} right; the first is right in ${first} of the ${firsts} that have one answer`)
console.log(emptied.length ? `The list emptied at: ${emptied.join(' | ')}` : 'The list never emptied while typing')
const titled = all.filter((o) => o.hasGuideline)
// Two offences may have the one title.
const misplaced = titled.filter((o) => find(index, o.title)[0]?.title !== o.title)
for (const o of misplaced) console.log(`${o.title}: wanted ${o.code}, found ${find(index, o.title)[0]?.code}`)
console.log(`${titled.length - misplaced.length} of ${titled.length} offences with a guideline come first by their exact title`)
if (wrong.length || emptied.length || misplaced.length) process.exitCode = 1
