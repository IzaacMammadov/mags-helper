// Every factor in the guidelines as it is said after "aggravated by" or "mitigated by", and every category with what it gives:
// what cannot read correctly there is listed. A new factor which is goes in src/factorWords.json.
//
//     node frontend/tests/factors.mjs          -a  prints everything that is said
import { existsSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'

registerHooks({
  resolve: (name, context, next) => {
    if (/^\.\.?\//.test(name) && !/\.(ts|json|mjs)$/.test(name) && existsSync(fileURLToPath(new URL(`${name}.ts`, context.parentURL)))) return next(`${name}.ts`, context)
    return next(name, context)
  },
  load: (url, context, next) =>
    url.endsWith('.json') ? { format: 'json', shortCircuit: true, source: readFileSync(fileURLToPath(url)) } : next(url, context),
})
const src = new URL('../src/', import.meta.url)
const { asCause, cameTo, categorisedAs, shortFactor } = await import(new URL('offenceSaid.ts', src))
const { categorise, NO_PICKS } = await import(new URL('categorise.ts', src))
const { scaleOf } = await import(new URL('sentence.ts', src))
const { guidelines } = JSON.parse(readFileSync(new URL('../public/data/guidelines.json', import.meta.url)))

const BAD = [
  /\boffender\b(?! notification)/i, /[a-z]\s*\/\s*[a-z]/i, /\band\s*\/\s*or\b/i, /\b(null|undefined|NaN)\b/, / {2}|\s[,.;]|[,;.]{2}/, /\([^)]*$/, /\ba (?!one)[aeio]/, /\ban [bcdfgjklmnpqrstvwxyz]/i,
  /by (offence|offences (?!taken)|breach|victim|incident|vehicle|animal|dog|child|firearm|weapon) (?!wh)/i,
]
const said = new Set()
const wrong = new Set()
const see = (text) => { said.add(text); if (BAD.some((re) => re.test(text))) wrong.add(text) }

for (const g of guidelines) {
  if (!g?.sections) continue
  const causes = (list) => list.filter((f) => !/hostility|^note:/i.test(f)).map((f) => asCause(shortFactor(f)))
  const aggravated = causes((g.aggravating ?? []).flatMap((a) => a.factors))
  const mitigated = causes(g.mitigating ?? [])
  for (const a of aggravated) see(cameTo('the offence', { aggravated: [a], mitigated: [] }, 'a final sentence of a Band C fine', true))
  for (const m of mitigated) see(cameTo('the offence', { aggravated: [], mitigated: [m] }, 'a final sentence of 26 weeks’ custody', false))
  for (const table of g.variants?.length ? g.variants.map((v) => v.title) : [undefined]) {
    const walk = (groups) => {
      const c = categorise(g, { ...NO_PICKS, table, groups, impact: true, overload: 10 }, '')
      const open = c.groups.find((x) => x.picked === null)
      if (c.fields) see(categorisedAs('the first offence of Theft', c.categories, scaleOf(c.fields)) ?? 'Nothing is said.')
      if (open) for (const l of open.levels) walk({ ...groups, [open.title]: l.label })
      else if (c.columns && c.columns.picked === null) for (const o of c.columns.options) walk({ ...groups, [c.columns.title]: o.label })
    }
    walk({})
  }
}
if (process.argv.includes('-a')) console.log([...said].join('\n'))
console.log(`${said.size} said, ${wrong.size} wrong`)
for (const text of wrong) console.log(' ', text)
process.exitCode = wrong.size > 0 ? 1 : 0
