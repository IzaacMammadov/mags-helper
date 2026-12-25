import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import SectionToggle from './SectionToggle'
import OutcomeBox from './OutcomeBox'
import type { Category } from '../category'
import { canonicalOutcome } from '../outcome'
import { useCollapseOn } from '../collapse'
import { useSaved } from '../saved'
import type {
  CulpMatrix,
  FlatTable,
  GuidelineFactors,
  GuidelineSection,
  SentenceGrid,
} from '../types'

// ---- Label keying -----------------------------------------------------------
// A label can be identified several ways; collect every plausible key so
// "A – High culpability" matches a grid column labelled either "A" or "High".

const SYNONYM: Record<string, string> = {
  lower: 'lesser',
  low: 'lesser',
  higher: 'high',
}

// Words that appear in axis labels but identify nothing on their own.
const GENERIC = new Set([
  'category',
  'culpability',
  'harm',
  'level',
  'type',
  'factors',
  'starting',
  'range',
])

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
  | { kind: 'section'; sectionIndex: number; mapping: number[] }
  | { kind: 'matrix'; colSection: number; rowSection: number; colMap: number[]; rowMap: number[] }
  | { kind: 'synthetic' } // user picks the grid axis label directly

function planCulpability(
  grid: SentenceGrid,
  matrix: CulpMatrix | null,
  culpSections: { s: GuidelineSection; i: number }[],
): AxisPlan {
  if (grid.culpabilities.length === 1) return { kind: 'auto' }
  if (culpSections.length === 1) {
    const mapping = axisMapping(
      culpSections[0].s.levels.map((l) => l.label),
      grid.culpabilities,
    )
    if (mapping) return { kind: 'section', sectionIndex: culpSections[0].i, mapping }
  }
  if (culpSections.length === 2 && matrix) {
    const letterMap = axisMapping(
      matrix.values.flat().filter((v, i, a) => a.indexOf(v) === i),
      grid.culpabilities,
    )
    const s0 = culpSections[0].s.levels.map((l) => l.label)
    const s1 = culpSections[1].s.levels.map((l) => l.label)
    const tryPair = (colSec: number, rowSec: number) => {
      const colMap = axisMapping(colSec === 0 ? s0 : s1, matrix.cols)
      const rowMap = axisMapping(rowSec === 0 ? s0 : s1, matrix.rows)
      return colMap && rowMap ? { colMap, rowMap } : null
    }
    if (letterMap) {
      const a = tryPair(0, 1)
      if (a)
        return {
          kind: 'matrix',
          colSection: culpSections[0].i,
          rowSection: culpSections[1].i,
          colMap: a.colMap,
          rowMap: a.rowMap,
        }
      const b = tryPair(1, 0)
      if (b)
        return {
          kind: 'matrix',
          colSection: culpSections[1].i,
          rowSection: culpSections[0].i,
          colMap: b.colMap,
          rowMap: b.rowMap,
        }
    }
  }
  return { kind: 'synthetic' }
}

function planHarm(
  grid: SentenceGrid,
  harmSections: { s: GuidelineSection; i: number }[],
): AxisPlan {
  if (grid.harms.length === 1) return { kind: 'auto' }
  if (harmSections.length === 1) {
    const mapping = axisMapping(
      harmSections[0].s.levels.map((l) => l.label),
      grid.harms,
    )
    if (mapping) return { kind: 'section', sectionIndex: harmSections[0].i, mapping }
  }
  return { kind: 'synthetic' }
}

// ---- Presentational pieces ----------------------------------------------------

function LevelGroup({
  title,
  levels,
  selected,
  onSelect,
  groupId,
}: {
  title: string
  levels: { label: string; factors: string[] }[]
  selected: number | null
  onSelect: (i: number) => void
  groupId: string
}) {
  return (
    <div className="mh-ga__col">
      <h4 className="mh-ga__heading" id={groupId}>
        {title}
      </h4>
      <div role="radiogroup" aria-labelledby={groupId} className="mh-ga__levels" data-ask>
        {levels.map((lvl, i) => (
          <button
            type="button"
            key={lvl.label + i}
            role="radio"
            aria-checked={selected === i}
            className={'mh-level' + (selected === i ? ' mh-level--on' : '')}
            onClick={() => onSelect(i)}
          >
            <span className="mh-level__label">{lvl.label}</span>
            {lvl.factors.length > 0 && (
              <ul className="mh-level__factors">
                {lvl.factors.map((f, j) => (
                  <li key={j}>{f}</li>
                ))}
              </ul>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}

function FlatTables({ tables }: { tables: FlatTable[] }) {
  return (
    <>
      {tables.map((t, ti) => (
        <div className="mh-gridwrap" key={ti}>
          <table className="mh-grid">
            <thead>
              <tr>
                {t.rows[0].map((c, i) => (
                  <th scope="col" key={i}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {t.rows.slice(1).map((row, ri) => (
                <tr key={ri}>
                  {row.map((c, ci) => (
                    <td key={ci}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </>
  )
}

/** A lookup table whose columns are the choice (e.g. speeding: speed limit ×
 * recorded speed, with the sentence bands as columns). Clicking anywhere in a
 * column picks it; the outcome row cells are the keyboard-reachable radios. */
function SelectableTable({
  table,
  outcomeRows,
  columns,
  selected,
  onSelect,
  label,
}: {
  table: FlatTable
  outcomeRows: number[]
  /** option index -> table column index */
  columns: number[]
  selected: number | null
  onSelect: (option: number) => void
  label: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const rows = table.rows
  // table column -> option index
  const optionOf = new Map(columns.map((col, opt) => [col, opt]))
  const outcomeSet = new Set(outcomeRows)
  const firstOutcomeRow = outcomeRows.length ? Math.min(...outcomeRows) : rows.length

  // Merge repeated header cells (a colspan flattened during parsing), never
  // merging the label column into the selectable ones.
  const header: { text: string; span: number }[] = []
  rows[0].forEach((text, i) => {
    const prev = header[header.length - 1]
    if (i > 1 && prev && prev.text === text) prev.span += 1
    else header.push({ text, span: 1 })
  })

  function cellProps(col: number, isRadio: boolean, edge: 'top' | 'bottom' | null) {
    const opt = optionOf.get(col)
    if (opt == null) return {}
    const on = selected === opt
    return {
      className:
        'mh-seltable__pick' +
        (on ? ' mh-seltable__pick--on' : '') +
        (hover === opt && !on ? ' mh-seltable__pick--hover' : '') +
        (edge ? ` mh-seltable__pick--${edge}` : ''),
      onClick: () => onSelect(opt),
      onMouseEnter: () => setHover(opt),
      onMouseLeave: () => setHover((h) => (h === opt ? null : h)),
      ...(isRadio
        ? {
            role: 'radio',
            'aria-checked': on,
            tabIndex: on || (selected === null && opt === 0) ? 0 : -1,
            onKeyDown: (e: KeyboardEvent) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault()
                onSelect(opt)
              } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault()
                const next =
                  (opt + (e.key === 'ArrowRight' ? 1 : columns.length - 1)) % columns.length
                onSelect(next)
              }
            },
          }
        : {}),
    }
  }

  return (
    <div className="mh-gridwrap" role="radiogroup" aria-label={label}>
      <table className="mh-grid mh-seltable">
        {/* A table narrowed to one row of choices carries no heading row at all. */}
        {header.length > 0 && (
          <thead>
            <tr>
              {header.map((h, i) => (
                <th scope="col" key={i} colSpan={h.span}>
                  {h.text}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.slice(1).map((row, i) => {
            const ri = i + 1
            const isOutcome = outcomeSet.has(ri)
            return (
              <tr
                key={ri}
                className={isOutcome ? 'mh-seltable__outcome' : undefined}
              >
                {row.map((c, ci) =>
                  ci === 0 ? (
                    <th scope="row" key={ci}>
                      {c}
                    </th>
                  ) : (
                    <td
                      key={ci}
                      {...cellProps(
                        ci,
                        ri === firstOutcomeRow,
                        ri === 1 ? 'top' : ri === rows.length - 1 ? 'bottom' : null,
                      )}
                    >
                      {c}
                    </td>
                  ),
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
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
  const speeds = table.rows.find(
    (row, i) => i > 0 && !outcome.has(i) && row[0].trim() === limit,
  )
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

// Field display order in the outcome box.
// ---- Main component ------------------------------------------------------------

export default function GuidelineAssessment({
  id,
  data,
  loading,
  error,
  guidelineUrl,
  offenceTitle,
  onOutcome,
  collapseSignal = 0,
}: {
  /** A DOM id for the assessment, where something elsewhere on the page points at it. */
  id?: string
  /** The offence as charged. A speeding offence's title names its speed limit,
   * which is what lets the lookup table show that limit's row alone. */
  offenceTitle?: string
  data: GuidelineFactors | null
  loading: boolean
  error: boolean
  guidelineUrl: string
  /** Called with the outcome shown in the box below, or null while unresolved,
   * plus whether this charge still has a question waiting to be answered and what was picked to get there. */
  onOutcome?: (fields: [string, string][] | null, pending: boolean, categories: Category[]) => void
  /** Bumped when the bench moves past the charges; folds this panel away. */
  collapseSignal?: number
}) {
  const [open, setOpen] = useSaved('assessment.open', true)
  useCollapseOn(collapseSignal, () => setOpen(false))
  // One selection per section (by section index), per synthetic axis, and
  // for the table selector.
  const [selections, setSelections] = useSaved<Record<number, number>>('assessment.selections', {})
  const [synCulp, setSynCulp] = useSaved<number | null>('assessment.culpability', null)
  const [synHarm, setSynHarm] = useSaved<number | null>('assessment.harm', null)
  const [selectorSel, setSelectorSel] = useSaved<number | null>('assessment.selector', null)

  const sections = data?.sections ?? []
  const hasSections = sections.length > 0
  const selector = data?.selector ?? null
  const hasLevels = Boolean(
    hasSections || data?.grid || selector || (data && data.tables.length > 0) || data?.outcome,
  )

  // --- Grid resolution ---
  const culpSections = sections
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => /culpab/i.test(s.title))
  const harmSections = sections
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => /harm/i.test(s.title) && !/culpab/i.test(s.title))

  const culpPlan = data?.grid ? planCulpability(data.grid, data.culpMatrix, culpSections) : null
  const harmPlan = data?.grid ? planHarm(data.grid, harmSections) : null

  let culpIndex: number | null = null
  if (data?.grid && culpPlan) {
    if (culpPlan.kind === 'auto') culpIndex = 0
    else if (culpPlan.kind === 'section') {
      const sel = selections[culpPlan.sectionIndex]
      culpIndex = sel != null ? culpPlan.mapping[sel] : null
    } else if (culpPlan.kind === 'matrix' && data.culpMatrix) {
      const colSel = selections[culpPlan.colSection]
      const rowSel = selections[culpPlan.rowSection]
      if (colSel != null && rowSel != null) {
        const letter = data.culpMatrix.values[culpPlan.rowMap[rowSel]][culpPlan.colMap[colSel]]
        const hits = data.grid.culpabilities
          .map((c, i) => ({ ks: labelKeys(c), i }))
          .filter(({ ks }) => ks.includes(letter.toLowerCase()))
        culpIndex = hits.length === 1 ? hits[0].i : null
      }
    } else culpIndex = synCulp
  }
  let harmIndex: number | null = null
  if (data?.grid && harmPlan) {
    if (harmPlan.kind === 'auto') harmIndex = 0
    else if (harmPlan.kind === 'section') {
      const sel = selections[harmPlan.sectionIndex]
      harmIndex = sel != null ? harmPlan.mapping[sel] : null
    } else harmIndex = synHarm
  }
  const resolvedCell =
    data?.grid && culpIndex !== null && harmIndex !== null
      ? data.grid.cells[harmIndex][culpIndex]
      : null

  // --- Selector resolution ---
  // Precedence: derive the option from culpability/harm selections via the
  // category-definition pairs (never ask twice); else auto-pick a lone
  // option; else fall back to the user's direct choice.
  const anyPairs = selector?.options.some((o) => o.pairs.length > 0) ?? false
  const derivable = Boolean(
    selector &&
      anyPairs &&
      culpSections.length === 1 &&
      harmSections.length === 1 &&
      // every level must be keyable, or derivation would dead-end — fall
      // back to the visible selector instead
      culpSections[0].s.levels.every((l) => pairKey(l.label)) &&
      harmSections[0].s.levels.every((l) => pairKey(l.label)),
  )
  let derivedIdx: number | null = null
  if (derivable && selector) {
    const cs = selections[culpSections[0].i]
    const hs = selections[harmSections[0].i]
    if (cs != null && hs != null) {
      const ck = pairKey(culpSections[0].s.levels[cs].label)
      const hk = pairKey(harmSections[0].s.levels[hs].label)
      if (ck && hk) {
        // Options are evaluated in guideline order; an option without pairs
        // (the "neither" definition) is the fallback.
        let idx = selector.options.findIndex((o) =>
          o.pairs.some(
            ([pc, ph]) => (pc == null || pc === ck) && (ph == null || ph === hk),
          ),
        )
        if (idx === -1) idx = selector.options.findIndex((o) => o.pairs.length === 0)
        derivedIdx = idx === -1 ? null : idx
      }
    }
  }
  const effectiveSelectorSel = derivable
    ? derivedIdx
    : selector && selector.options.length === 1
      ? 0
      : selectorSel
  const selectedOption =
    selector && effectiveSelectorSel != null
      ? selector.options[effectiveSelectorSel]
      : null

  // --- Assemble the outcome box fields ---
  let outcomeFields: [string, string][] | null = null
  if (resolvedCell) {
    outcomeFields = [
      ['Starting point', resolvedCell.startingPoint],
      ['Category range', resolvedCell.categoryRange],
    ]
  } else if (selectedOption) {
    outcomeFields = Object.entries(selectedOption.fields)
  } else if (data?.outcome) {
    outcomeFields = []
    if (data.outcome.startingPoint)
      outcomeFields.push(['Starting point', data.outcome.startingPoint])
    if (data.outcome.range) outcomeFields.push(['Range', data.outcome.range])
  }
  if (outcomeFields && data?.pointsNote) {
    const hasDisq = outcomeFields.some(([k]) => /disqual|point/i.test(k))
    if (!hasDisq)
      outcomeFields.push(['Disqualification / penalty points', data.pointsNote])
  }
  // A points-only box for motoring offences whose outcome isn't resolved yet.
  if (!outcomeFields && data?.pointsNote && !loading && !data?.grid && !selector) {
    outcomeFields = [['Disqualification / penalty points', data.pointsNote]]
  }
  // However the guideline worded it, the box always reads the same three rows.
  if (outcomeFields) {
    const canonical = canonicalOutcome(outcomeFields)
    outcomeFields = canonical.length > 0 ? canonical : null
  }

  // Still something here for the bench to choose, so this charge is unanswered.
  // A guideline that is loading counts too, otherwise the next section would flash
  // open before the grid arrives. One that carries no grid or selector has nothing
  // to answer and is settled as soon as it has loaded.
  const pending = !outcomeFields && (loading || Boolean(data?.grid || selector))

  // What was picked, in the order it is asked. A speed is picked by its column, whose own label is only the
  // fine it leads to.
  const speeds =
    selector?.table && selectedOption?.column != null
      ? narrowToLimit(selector.table, selector.outcomeRows, offenceTitle ? chargedSpeedLimit(offenceTitle) : null).table
      : null
  const categories: Category[] = [
    ...sections.flatMap((s, i) => (selections[i] != null && s.levels[selections[i]] ? [{ title: s.title, label: s.levels[selections[i]].label }] : [])),
    ...(data?.grid && culpPlan?.kind === 'synthetic' && synCulp !== null ? [{ title: 'Culpability', label: data.grid.culpabilities[synCulp] }] : []),
    ...(data?.grid && harmPlan?.kind === 'synthetic' && synHarm !== null ? [{ title: 'Harm', label: data.grid.harms[synHarm] }] : []),
    ...(selector && selectedOption && selector.options.length > 1
      ? selectedOption.column == null
        ? [{ title: selector.title, label: selectedOption.label }]
        : speeds && speeds.rows[0].length === 0
          ? [{ title: speeds.rows[1][0], label: speeds.rows[1][selectedOption.column] }]
          : []
      : []),
  ]

  // Report the resolved outcome up so the charges can be compared with each
  // other; keyed on the values themselves so it fires only when they change.
  const onOutcomeRef = useRef(onOutcome)
  useEffect(() => {
    onOutcomeRef.current = onOutcome
  })
  const outcomeKey = JSON.stringify(outcomeFields ?? null)
  const categoryKey = JSON.stringify(outcomeFields ? categories : [])
  useEffect(() => {
    const fields = JSON.parse(outcomeKey) as [string, string][] | null
    onOutcomeRef.current?.(fields && fields.length > 0 ? fields : null, pending, JSON.parse(categoryKey) as Category[])
  }, [outcomeKey, pending, categoryKey])

  // --- Is there anything to put inside the collapsible? ---
  // Guidelines with a straight starting point / range have nothing to choose,
  // so the "Sentencing Categorisation" section is dropped entirely and only the
  // outcome box below it is shown.
  const showsSynthetic = Boolean(
    data?.grid && (culpPlan?.kind === 'synthetic' || harmPlan?.kind === 'synthetic'),
  )
  // A column-oriented selector (e.g. speeding) is chosen by clicking its own
  // lookup table, so it never gets a separate list of options.
  const colTable =
    selector?.table && selector.options.every((o) => o.column != null)
      ? selector.table
      : null
  const showsColTable = Boolean(colTable && selector && selector.options.length > 1)
  // For a speeding offence charged under one stated limit, only that limit's row.
  const shownColTable =
    colTable && selector
      ? narrowToLimit(
          colTable,
          selector.outcomeRows,
          offenceTitle ? chargedSpeedLimit(offenceTitle) : null,
        )
      : null
  const showsSelector = Boolean(
    selector && selector.options.length > 1 && !derivable && !showsColTable,
  )
  const showsFlatTables = Boolean(
    !selector && data && !loading && !data.grid && data.tables.length > 0,
  )
  const showsAwaitHint = pending && !loading
  const showsMessage = loading || error || Boolean(data && !loading && !hasLevels)
  const hasFactors =
    showsMessage ||
    hasSections ||
    showsSynthetic ||
    showsSelector ||
    showsColTable ||
    showsFlatTables ||
    showsAwaitHint

  return (
    <div className="mh-ga" id={id}>
      {hasFactors && (
        <SectionToggle
          label="Sentencing Categorisation"
          open={open}
          onToggle={() => setOpen((o) => !o)}
          todo={showsAwaitHint}
        />
      )}

      {hasFactors && open && (
        <div className="mh-ga__body">
          {loading && <p className="mh-muted">Loading guideline…</p>}

          {error && (
            <p className="mh-muted">
              Couldn’t load the guideline.{' '}
              <a href={guidelineUrl} target="_blank" rel="noopener noreferrer">
                Open the guideline
              </a>
              .
            </p>
          )}

          {data && !loading && !hasLevels && (
            <p className="mh-muted">
              No structured sentencing levels found for this guideline.{' '}
              <a href={guidelineUrl} target="_blank" rel="noopener noreferrer">
                View the guideline
              </a>
              .
            </p>
          )}

          {(hasSections || showsSynthetic || showsSelector) && (
            <p className="mh-ga__hint">
              Select the category in each group that best fits the facts.
            </p>
          )}

          {showsColTable && !hasSections && (
            <p className="mh-ga__hint">
              Select the column that most fits the facts of the offence.
            </p>
          )}

          {hasSections && (
            <div className="mh-ga__cols">
              {sections.map((section, i) => (
                <LevelGroup
                  key={section.title + i}
                  title={section.title}
                  levels={section.levels}
                  groupId={`${id ?? 'ga'}-section-${i}`}
                  selected={selections[i] ?? null}
                  onSelect={(level) =>
                    setSelections((prev) => ({ ...prev, [i]: level }))
                  }
                />
              ))}
            </div>
          )}

          {/* Synthetic axis choosers for grid axes without matching factor boxes */}
          {data?.grid && (culpPlan?.kind === 'synthetic' || harmPlan?.kind === 'synthetic') && (
            <div className="mh-ga__cols mh-ga__cols--synthetic">
              {culpPlan?.kind === 'synthetic' && (
                <LevelGroup
                  title="Culpability"
                  levels={data.grid.culpabilities.map((c) => ({ label: c, factors: [] }))}
                  groupId={`${id ?? 'ga'}-syn-culp`}
                  selected={synCulp}
                  onSelect={setSynCulp}
                />
              )}
              {harmPlan?.kind === 'synthetic' && (
                <LevelGroup
                  title="Harm"
                  levels={data.grid.harms.map((h) => ({ label: h, factors: [] }))}
                  groupId={`${id ?? 'ga'}-syn-harm`}
                  selected={synHarm}
                  onSelect={setSynHarm}
                />
              )}
            </div>
          )}

          {/* Sentence-table selector (rows or bands) — hidden when the
              category is derived from the culpability/harm selections */}
          {showsSelector && selector && (
            <div className="mh-ga__cols">
              <LevelGroup
                title={selector.title}
                levels={selector.options.map((o) => ({
                  label: o.label,
                  factors: o.factors,
                }))}
                groupId={`${id ?? 'ga'}-selector`}
                selected={effectiveSelectorSel}
                onSelect={setSelectorSel}
              />
            </div>
          )}

          {/* Column-oriented selector: the lookup table *is* the selector */}
          {showsColTable && shownColTable && selector && (
            <SelectableTable
              table={shownColTable.table}
              outcomeRows={shownColTable.outcomeRows}
              columns={selector.options.map((o) => o.column as number)}
              selected={effectiveSelectorSel}
              onSelect={setSelectorSel}
              label={selector.title}
            />
          )}

          {/* Any further table the selector didn't come from */}
          {showsColTable && data && data.tables.length > 0 && (
            <>
              <h4 className="mh-ga__heading mh-ga__heading--table">Reference table</h4>
              <FlatTables tables={data.tables} />
            </>
          )}

          {/* Tables that didn't reduce to a selector — show them as-is */}
          {!selector && data && !loading && !data.grid && data.tables.length > 0 && (
            <>
              <h4 className="mh-ga__heading mh-ga__heading--table">
                Starting point and range
              </h4>
              <FlatTables tables={data.tables} />
            </>
          )}

          {/* Awaiting-selection hint for grids/selectors */}
          {!outcomeFields && !loading && (data?.grid || selector) && (
            <p className="mh-ga__hint mh-ga__hint--await">
              Select above to see the starting point and range.
            </p>
          )}
        </div>
      )}

      {/* The resolved outcome is always visible, even when the factors
          section above is collapsed. */}
      {outcomeFields && outcomeFields.length > 0 && (
        <div
          className={
            'mh-ga__outcomewrap' + (hasFactors ? '' : ' mh-ga__outcomewrap--only')
          }
        >
          <OutcomeBox fields={outcomeFields} />
        </div>
      )}
    </div>
  )
}
