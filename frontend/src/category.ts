/** One thing picked in categorising an offence: the group it was picked in, and the choice, in the
 * guideline's own words. */
export interface Category {
  title: string
  label: string
}

/** What a category of harm raised for the impact on the victim is kept under, its label being the one it is raised to. */
export const IMPACT = 'Victim impact'

const lower = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1)

/** "Breath (μg) 60 – 89 / Blood (mg) 138–206" as "breath (μg) 60–89 or blood (mg) 138–206". */
function alternatives(label: string): string {
  const each = label.split(' / ').map((part) => lower(part.trim()).replace(/(\d)\s*[-–]\s*(\d)/g, '$1–$2'))
  return each.length > 1 ? `${each.slice(0, -1).join(', ')} or ${each[each.length - 1]}` : each[0]
}

/** A level of culpability or harm as it is said: "medium (category B)", "category 2", "greater". */
function levelWords(label: string): string | null {
  const t = label.replace(/\s+/g, ' ').trim()
  if (/^(no|not|without)\b/i.test(t)) return 'not raised'
  if (/\blow or no\b/i.test(t)) return 'low or none'
  const word = /\b(very high|higher|high|medium|lesser|lower|low|greater|raised|deliberate|reckless|negligent)\b/i.exec(t)?.[1].toLowerCase()
  const mark = (/^([A-D])(?= ?[–—-]| |$)/.exec(t) ?? /\b([A-D]|\d)$/.exec(t))?.[1]
  if (word && mark) return `${word} (category ${mark})`
  return word ?? (mark ? `category ${mark}` : null)
}

/** How an offence has been categorised, as the end of a sentence which starts "we have": "assessed your
 * culpability as medium (category B) and the harm as category 3". Null where nothing had to be picked, or what was
 * cannot be put in words. */
export function categoryWords(categories: Category[]): string | null {
  const assessed: string[] = []
  const harm: string[] = []
  let overall: string | null = null
  let basis: string | null = null
  const said = { culpability: false, harm: false }
  // Indecent images are placed by what they show and by what was done with them.
  const images = categories.find(({ label }) => /^category [a-c]$/i.test(label.trim()))
  const done = categories.find(({ label }) => /^(possession|distribution|production)$/i.test(label.trim()))
  if (images && done) return `placed the offence in ${lower(images.label)}, as one of ${lower(done.label)}`
  const raised = categories.find(({ title }) => title === IMPACT)
  for (const { title, label } of categories) {
    if (title === IMPACT) continue
    const role = /^(leading|significant|lesser) role$/i.exec(label.trim())
    const level = levelWords(label)
    if (/weapon/i.test(title)) assessed.push(`the weapon as ${lower(label)}`)
    else if (role) assessed.push(`your role as ${role[1].toLowerCase()}`)
    else if (/harm/i.test(title) && !/culpab/i.test(title)) {
      if (level) harm.push(`the harm as ${level}${raised ? `, increased to ${lower(raised.label)} because of the high impact on the victim` : ''}`)
      said.harm ||= level !== null
    } else if (/culpab/i.test(`${title} ${label}`)) {
      // A table can go on to ask for what the groups above it have settled.
      if (level && !said.culpability) assessed.push(`${/other culpab/i.test(title) ? 'the other factors in your culpability' : 'your culpability'} as ${level}`)
      said.culpability ||= level !== null
    } else if (/compliance/i.test(title)) assessed.push(/^wilful/i.test(label) ? `your conduct as ${lower(label)}` : `your compliance with the order as ${level}`)
    else if (/^category\b/i.test(label)) overall = `the offence in ${lower(label)}`
    else basis = `sentenced you on the basis of the following ${lower(title)}: ${alternatives(label)}`
  }
  // Culpability first, whichever the guideline asks first.
  assessed.push(...harm)
  const list = assessed.length > 1 ? `${assessed.slice(0, -1).join(', ')} and ${assessed[assessed.length - 1]}` : assessed[0]
  if (list) return `assessed ${list}${overall ? `, which places ${overall}` : ''}`
  return overall ? `placed ${overall}` : basis
}

/** A level as shortly as it can be put: "B", "3", "Higher", "Type 1". */
function levelShort(label: string): string {
  const t = label.replace(/\s+/g, ' ').trim()
  if (/^(no|not|without)\b/i.test(t)) return 'Not raised'
  if (/\blow or no\b/i.test(t)) return 'Low or none'
  const mark = (/^([A-D])(?= ?[–—-] ?| [A-Z]|$)/.exec(t) ?? /^(?:harm )?(?:category|culpability) ([A-D1-9](?: \([^)]*\))?)$/i.exec(t))?.[1]
  if (mark) return mark
  const word =
    /\b(culpability|harm|compliance)\b/i.test(t) && !/^wilful/i.test(t)
      ? /\b(very high|higher|high|medium|lesser|lower|low|greater|raised)\b/i.exec(t)?.[1]
      : /^(\w+) role$/i.exec(t)?.[1]
  if (word) return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
  return t.replace(/(\d)\s*[-–]\s*(?=\d)/g, '$1–')
}

/** What a group is of, as shortly as it can be put. */
const groupShort = (title: string): string =>
  /weapon/i.test(title)
    ? 'Weapon'
    : /\brole\b/i.test(title)
      ? 'Role'
      : /compliance/i.test(title)
        ? 'Compliance'
        : /culpab/i.test(title)
          ? 'Culpability'
          : /harm/i.test(title)
            ? 'Harm'
            : /^offence category$/i.test(title)
              ? 'Category'
              : title.replace(/\s*:\s*$/, '')

/** The sentence table picked, by the question which of them applies was put as. */
const tableShort = (question: string, table: string): string => {
  const number = /^table (\d+)/i.exec(table)?.[1]
  if (number) return `Table ${number}`
  if (/course of a business/i.test(question)) return `In the course of a business: ${table}`
  return /^how old/i.test(question) ? `Victim’s age: ${table}` : table
}

/** How an offence has been categorised, as it stands in brackets beside the name of what it is picked in:
 * "Culpability: B, Harm: 3". Empty where nothing was. */
export function categoryShort(categories: Category[], table?: { question: string; picked: string }): string {
  const raised = categories.find(({ title }) => title === IMPACT)
  return [
    ...(table ? [tableShort(table.question, table.picked)] : []),
    ...categories
      .filter((c) => c !== raised)
      .map(({ title, label }) => {
        const name = groupShort(title)
        return `${name}: ${levelShort(label)}${name === 'Harm' && raised ? ` raised to ${levelShort(raised.label)}` : ''}`
      }),
  ].join(', ')
}

/** The culpability and the harm as one, where one is a letter and the other a figure: "B3". Null where they are not, or
 * where that is not all that was picked. */
export function categoryCode(categories: Category[]): string | null {
  const raised = categories.find(({ title }) => title === IMPACT)
  const own = categories.filter((c) => c !== raised)
  const of = (name: string) => own.filter(({ title }) => groupShort(title) === name).map(({ label }) => levelShort(label))
  const [culpability, harm] = [of('Culpability'), of('Harm')]
  const at = raised ? levelShort(raised.label) : harm[0]
  return own.length === 2 && culpability.length === 1 && harm.length === 1 && /^[A-D]$/.test(culpability[0]) && /^\d$/.test(at)
    ? culpability[0] + at
    : null
}
