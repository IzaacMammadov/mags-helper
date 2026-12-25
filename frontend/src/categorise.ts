import { IMPACT, type Category } from './category'
import { canonicalOutcome } from './outcome'
import { overloaded } from './overload'
import type { OutcomeFields } from './seriousness'
import type {
  CulpMatrix,
  FlatTable,
  GridCell,
  GuidelineFactors,
  GuidelineLevel,
  GuidelineSection,
  SentenceGrid,
  SelectorOption,
} from './types'

/** Categorising an offence by its guideline: what there is to pick, and the starting point and range
 * the picks lead to. What is picked is kept by what it is called and not by its place in the
 * guideline, which can change from one day to the next. */
export interface Picks {
  /** The sentence table that applies, where the guideline has several and the charge does not say. */
  table?: string
  /** What is picked in each group, by the group's title. */
  groups: Record<string, string>
  /** Whether the victim was badly affected or vulnerable, where that raises the category of harm. */
  impact?: boolean
  /** By how many percent the vehicle was over its weight. */
  overload?: number | null
}

export const NO_PICKS: Picks = { groups: {} }

/** One thing to pick from, as it is shown. Each settles something: a group which would not is left out. */
export interface Group {
  title: string
  levels: GuidelineLevel[]
  /** The place of the level picked. */
  picked: number | null
}

export interface Categorised {
  /** Which sentence table applies, where that has to be said before anything else is. */
  ask: { question: string; options: string[] } | null
  groups: Group[]
  /** A lookup table whose columns are what is picked from, and the place of the option picked. */
  columns: { title: string; table: FlatTable; outcomeRows: number[]; options: SelectorOption[]; picked: number | null } | null
  /** Whether the impact on the victim is to be said, which it is once there is a category for it to raise. */
  asksImpact: boolean
  fields: OutcomeFields | null
  /** Something is still to be picked. */
  pending: boolean
  categories: Category[]
}

// ---- Label keying -----------------------------------------------------------
// A label can be identified several ways; collect every plausible key so
// "A – High culpability" matches a grid column labelled either "A" or "High".

const SYNONYM: Record<string, string> = {
  lower: 'lesser',
  low: 'lesser',
  higher: 'high',
}

// Words that appear in axis labels but identify nothing on their own.
const GENERIC = new Set(['category', 'culpability', 'harm', 'level', 'type', 'factors', 'starting', 'range'])

function labelKeys(label: string): string[] {
  const t = label.trim()
  const keys = new Set<string>()
  const digit = t.match(/\d+/)
  if (digit) keys.add(digit[0])
  const lead = t.match(/^([A-Z])(\s*[–—-]|$)/)
  if (lead) keys.add(lead[1].toLowerCase())
  const trail = t.match(/(?:^|\s)([A-Z])$/)
  if (trail) keys.add(trail[1].toLowerCase())
  const word = t.toLowerCase().match(/\b(very\s+high|higher|high|medium|lesser|lower|low|greater)\b/)
  if (word) {
    const w = word[1].replace(/\s+/g, '')
    keys.add(SYNONYM[w] ?? w)
  }
  const first = t.toLowerCase().match(/^[a-z]+/)
  if (first && !GENERIC.has(first[0])) keys.add(SYNONYM[first[0]] ?? first[0])
  return [...keys]
}

/** Key for matching a selected level against a category definition's
 * (culpability, harm) pairs: "Factors indicating higher culpability" -> "high",
 * "Raised harm" -> "raised", "No raised harm" -> "no". */
function pairKey(label: string): string | null {
  const t = label.trim().toLowerCase()
  if (/^(no|not|without)\b/.test(t)) return 'no'
  const m = t.match(/\b(very\s+high|higher|high|greater|lower|lesser|low|medium|raised)\b/)
  if (!m) return null
  const w = m[1].replace(/\s+/g, '')
  return SYNONYM[w] ?? w
}

/** Map each of `labels` to the single grid-axis index whose keys intersect
 * its own. Returns null unless every label maps to exactly one, all distinct. */
function axisMapping(labels: string[], axis: string[]): number[] | null {
  const axisKeySets = axis.map(labelKeys)
  const mapping: number[] = []
  for (const label of labels) {
    const keys = labelKeys(label)
    const hits = axisKeySets
      .map((ks, i) => ({ ks, i }))
      .filter(({ ks }) => ks.some((k) => keys.includes(k)))
    if (hits.length !== 1) return null
    mapping.push(hits[0].i)
  }
  if (new Set(mapping).size !== mapping.length) return null
  return mapping
}

// ---- Resolution plans ---------------------------------------------------------

type AxisPlan =
  | { kind: 'auto' } // single row/column — resolves to index 0
  | { kind: 'section'; section: GuidelineSection; mapping: number[] }
  | { kind: 'matrix'; col: GuidelineSection; row: GuidelineSection; colMap: number[]; rowMap: number[] }
  | { kind: 'synthetic' } // user picks the grid axis label directly

const labelsOf = (section: GuidelineSection) => section.levels.map((l) => l.label)

function planCulpability(grid: SentenceGrid, matrix: CulpMatrix | null, sections: GuidelineSection[]): AxisPlan {
  if (grid.culpabilities.length === 1) return { kind: 'auto' }
  if (sections.length === 1) {
    const mapping = axisMapping(labelsOf(sections[0]), grid.culpabilities)
    if (mapping) return { kind: 'section', section: sections[0], mapping }
  }
  if (sections.length === 2 && matrix && axisMapping([...new Set(matrix.values.flat())], grid.culpabilities)) {
    for (const [col, row] of [sections, [...sections].reverse()]) {
      const colMap = axisMapping(labelsOf(col), matrix.cols)
      const rowMap = axisMapping(labelsOf(row), matrix.rows)
      if (colMap && rowMap) return { kind: 'matrix', col, row, colMap, rowMap }
    }
  }
  return { kind: 'synthetic' }
}

function planHarm(grid: SentenceGrid, sections: GuidelineSection[]): AxisPlan {
  if (grid.harms.length === 1) return { kind: 'auto' }
  if (sections.length === 1) {
    const mapping = axisMapping(labelsOf(sections[0]), grid.harms)
    if (mapping) return { kind: 'section', section: sections[0], mapping }
  }
  return { kind: 'synthetic' }
}

/** The speed limit a speeding offence is charged under, where its title names
 * exactly one: "Exceed a 20 mph speed limit…" gives 20.
 *
 * Null where it names none ("exceed limit for type of vehicle") or lists several
 * ("exceed 5 / 18 / 20 / 30 / 40 / 50 / 60 mph limit for a goods vehicle"), since
 * then the charge does not settle which row of the table applies. */
function chargedSpeedLimit(title: string): string | null {
  // A slash-separated run of figures is a list of alternatives, of which only the
  // last sits next to "mph" — so it must be ruled out before the figures are read.
  if (/\d\s*\/\s*\d/.test(title)) return null
  const limits = new Set([...title.matchAll(/(\d+)\s*mph/gi)].map((m) => m[1]))
  return limits.size === 1 ? [...limits][0] : null
}

/** A speeding lookup table cut down to the one speed limit the offence is charged
 * under: that limit's row of recorded speeds, over the outcome rows. The other
 * limits' rows are not this offence's and only have to be read past — and the limit
 * itself is not shown either, the charge having already stated it.
 *
 * The speeds stay a row of the body rather than becoming the heading, so they are
 * still part of the column that is picked: the bench clicks the speed, as in the
 * whole table. The table is left with no heading row, which an empty one says.
 *
 * Unchanged — the whole table — unless it is a table of speed limits, the limit is
 * known, and the table has a row for it. Outcome rows are renumbered to match. */
function narrowToLimit(
  table: FlatTable,
  outcomeRows: number[],
  limit: string | null,
): { table: FlatTable; outcomeRows: number[] } {
  const whole = { table, outcomeRows }
  const heading = table.rows[0] ?? []
  if (limit === null || !/speed limit/i.test(heading[0] ?? '')) return whole
  const outcome = new Set(outcomeRows)
  const speeds = table.rows.find((row, i) => i > 0 && !outcome.has(i) && row[0].trim() === limit)
  if (!speeds) return whole

  return {
    table: {
      rows: [
        [],
        // Labelled as the speeds' own column heading labels them, in place of the
        // limit the row used to start with.
        [heading[1] ?? '', ...speeds.slice(1)],
        ...table.rows.filter((_, i) => outcome.has(i)),
      ],
    },
    // The outcome rows are now every row after the speeds.
    outcomeRows: outcomeRows.map((_, at) => at + 2),
  }
}

/** The guideline with the sentence table that applies standing as its own. Null while that is to be said. */
function withTable(data: GuidelineFactors, picks: Picks): GuidelineFactors | null {
  if (data.variants.length === 0) return data
  const chosen = data.variants.find((v) => v.title === picks.table)
  return chosen ? { ...data, ...chosen, sections: chosen.sections ?? data.sections, variants: [] } : null
}

const cellFields = (cell: GridCell): OutcomeFields => [
  ['Starting point', cell.startingPoint],
  ['Category range', cell.categoryRange],
  ...(cell.endorsement ? ([['Points/disqualification', cell.endorsement]] as OutcomeFields) : []),
]

/** What is left to pick of an offence's guideline, and what the picks come to. */
export function categorise(guideline: GuidelineFactors, picks: Picks, offenceTitle = ''): Categorised {
  const data = withTable(guideline, picks)
  if (!data) {
    return {
      ask: { question: guideline.question, options: guideline.variants.map((v) => v.title) },
      groups: [],
      columns: null,
      asksImpact: false,
      fields: null,
      pending: true,
      categories: [],
    }
  }
  const ask = guideline.variants.length > 0 ? { question: guideline.question, options: guideline.variants.map((v) => v.title) } : null
  const { grid, selector, sections } = data
  const culpability = sections.filter((s) => (s.axis ? s.axis === 'culpability' : /culpab/i.test(s.title)))
  const harm = sections.filter((s) => (s.axis ? s.axis === 'harm' : /harm/i.test(s.title) && !/culpab/i.test(s.title)))

  const groups: Group[] = []
  const add = (title: string, levels: GuidelineLevel[]): Group => {
    const at = levels.findIndex((l) => l.label === picks.groups[title])
    const group = { title, levels, picked: at === -1 ? null : at }
    groups.push(group)
    return group
  }
  // In the order the guideline has them, whichever of its groups is wanted.
  const asked = (wanted: GuidelineSection[]) =>
    new Map(sections.filter((s) => wanted.includes(s)).map((s) => [s, add(s.title, s.levels)]))

  let fields: OutcomeFields | null = null
  let columns: Categorised['columns'] = null
  let option: SelectorOption | null = null
  let asksImpact = false
  // The category of harm that the impact on the victim takes the offence up to.
  let raisedTo: string | null = null

  if (grid) {
    const culpPlan = planCulpability(grid, data.culpMatrix, culpability)
    const harmPlan = planHarm(grid, harm)
    const wanted = [culpPlan, harmPlan].flatMap((plan) =>
      plan.kind === 'section' ? [plan.section] : plan.kind === 'matrix' ? [plan.col, plan.row] : [],
    )
    const held = asked(wanted)
    const at = (plan: AxisPlan, title: string, axis: string[]): number | null => {
      if (plan.kind === 'auto') return 0
      if (plan.kind === 'section') {
        const level = held.get(plan.section)!.picked
        return level === null ? null : plan.mapping[level]
      }
      if (plan.kind === 'matrix') {
        const col = held.get(plan.col)!.picked
        const row = held.get(plan.row)!.picked
        if (col === null || row === null) return null
        const letter = data.culpMatrix!.values[plan.rowMap[row]][plan.colMap[col]].toLowerCase()
        const hits = axis.flatMap((c, i) => (labelKeys(c).includes(letter) ? [i] : []))
        return hits.length === 1 ? hits[0] : null
      }
      return add(title, axis.map((label) => ({ label, factors: [] }))).picked
    }
    const culpIndex = at(culpPlan, 'Culpability', grid.culpabilities)
    let harmIndex = at(harmPlan, 'Harm', grid.harms)
    asksImpact = data.byImpact && harmIndex !== null && harmIndex > 0
    if (asksImpact && harmIndex !== null) {
      if (picks.impact) raisedTo = grid.harms[harmIndex - 1]
      harmIndex = picks.impact === undefined ? null : picks.impact ? harmIndex - 1 : harmIndex
    }
    const cell = culpIndex !== null && harmIndex !== null ? grid.cells[harmIndex]?.[culpIndex] : undefined
    if (cell) fields = cellFields(cell)
  } else if (selector) {
    // The category is worked out from the culpability and harm picked, by how the guideline defines
    // each, rather than asked for as well. Every level must be one the definitions speak of.
    const derivable =
      selector.options.some((o) => o.pairs.length > 0) &&
      culpability.length === 1 &&
      harm.length === 1 &&
      [...culpability[0].levels, ...harm[0].levels].every((l) => pairKey(l.label))
    if (derivable) {
      const held = asked([culpability[0], harm[0]])
      const [c, h] = [held.get(culpability[0])!, held.get(harm[0])!]
      if (c.picked !== null && h.picked !== null) {
        const ck = pairKey(c.levels[c.picked].label)
        const hk = pairKey(h.levels[h.picked].label)
        // Taken in the guideline's order; one it defines as neither is what is left.
        option =
          selector.options.find((o) => o.pairs.some(([pc, ph]) => (pc == null || pc === ck) && (ph == null || ph === hk))) ??
          selector.options.find((o) => o.pairs.length === 0) ??
          null
      }
    } else if (selector.options.length === 1) {
      option = selector.options[0]
    } else if (selector.table && selector.options.every((o) => o.column != null)) {
      const at = selector.options.findIndex((o) => o.label === picks.groups[selector.title])
      option = selector.options[at] ?? null
      columns = {
        title: selector.title,
        ...narrowToLimit(selector.table, selector.outcomeRows, chargedSpeedLimit(offenceTitle)),
        options: selector.options,
        picked: at === -1 ? null : at,
      }
    } else {
      const group = add(selector.title, selector.options.map((o) => ({ label: o.label, factors: o.factors })))
      option = group.picked === null ? null : selector.options[group.picked]
    }
    if (option) fields = Object.entries(option.fields)
  } else if (data.outcome && !(data.byOverload && picks.overload == null)) {
    const outcome = data.byOverload ? overloaded(data.outcome, picks.overload ?? 0) : data.outcome
    fields = []
    if (outcome.startingPoint) fields.push(['Starting point', outcome.startingPoint])
    if (outcome.range) fields.push(['Range', outcome.range])
  }

  if (data.pointsNote) {
    // "points", plural: a starting point is not one of them.
    if (fields && !fields.some(([k]) => /disqual|points/i.test(k))) fields.push(['Points/disqualification', data.pointsNote])
    // The points alone, for a motoring offence whose sentence the guideline does not give.
    if (!fields && !grid && !selector && !data.byOverload) fields = [['Points/disqualification', data.pointsNote]]
  }
  // However the guideline worded it, the outcome always reads the same.
  const canonical = fields ? canonicalOutcome(fields) : []
  fields = canonical.length > 0 ? canonical : null

  const categories: Category[] = [
    ...groups.flatMap((g) => (g.picked === null ? [] : [{ title: g.title, label: g.levels[g.picked].label }])),
    ...(raisedTo ? [{ title: IMPACT, label: raisedTo }] : []),
    // A speed is picked by its column, whose own label is only the fine it leads to.
    ...(columns && option?.column != null && columns.table.rows[0].length === 0
      ? [{ title: columns.table.rows[1][0], label: columns.table.rows[1][option.column] }]
      : []),
  ]
  return { ask, groups, columns, asksImpact, fields, pending: !fields && Boolean(grid || selector || data.byOverload), categories }
}

/** What was picked when picks were kept by their place in the guideline. */
export interface OldPicks {
  selections: Record<number, number>
  culpability: number | null
  harm: number | null
  selector: number | null
}

/** The same picks by name, as far as the guideline still has what they were of. */
export function byName(old: OldPicks, data: GuidelineFactors): Picks {
  const groups: Record<string, string> = {}
  const keep = (title: string | undefined, label: string | undefined) => {
    if (title && label) groups[title] = label
  }
  for (const [i, level] of Object.entries(old.selections)) {
    const section = data.sections[Number(i)]
    keep(section?.title, section?.levels[level]?.label)
  }
  // These were rows and columns of the sentence table itself, picked where the guideline had no group for
  // them. Where it has one now the table may not be the one it was, and they are asked again.
  const has = (axis: RegExp) => data.sections.some((s) => s.axis || axis.test(s.title))
  if (old.harm !== null && !has(/harm/i)) keep('Harm', data.grid?.harms[old.harm])
  if (old.culpability !== null && !has(/culpab/i)) keep('Culpability', data.grid?.culpabilities[old.culpability])
  if (old.selector !== null) keep(data.selector?.title, data.selector?.options[old.selector]?.label)
  return { groups }
}
