import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import SectionToggle from './SectionToggle'
import OutcomeBox from './OutcomeBox'
import Notice from './Notice'
import { Field, Options, YesNo } from './Section'
import { categoryShort, type Category } from '../category'
import { byName, categorise, NO_PICKS, type Categorised, type Picks } from '../categorise'
import { useCollapseOn } from '../collapse'
import { useSaved } from '../saved'
import type { FlatTable, GuidelineChoice, GuidelineFactors } from '../types'

// ---- Presentational pieces ----------------------------------------------------

function LevelGroup({
  title,
  levels,
  selected,
  onSelect,
  groupId,
  children,
}: {
  title: string
  levels: { label: string; factors: string[] }[]
  selected: number | null
  onSelect: (i: number) => void
  groupId: string
  /** What is to be known before it is picked from. */
  children?: React.ReactNode
}) {
  return (
    <div className="mh-ga__col">
      {children}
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

// ---- Main component ------------------------------------------------------------

/** Too long an answer to stand beside its question without squeezing it. */
const long = (answer: string) => answer.length > 40

/** The guidelines an offence could have, and the one said to apply. */
interface Applies {
  choices: GuidelineChoice[]
  chosen: string | null
  onChoose: (choice: GuidelineChoice) => void
}

export default function GuidelineAssessment({
  id,
  data,
  loading,
  error,
  guidelineUrl,
  offenceTitle,
  applies,
  first,
  waiting = false,
  named,
  outcomeFor,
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
  /** Where the facts and not the charge decide which guideline applies. */
  applies?: Applies
  /** What is asked before the guideline is known, where the offence has none of its own, and whether one of those
   * questions is waiting to be answered. */
  first?: React.ReactNode
  waiting?: boolean
  /** The name of the guideline, where it is not the offence's own. */
  named?: string
  /** What the outcome comes to for the offence, where the guideline is not its own. */
  outcomeFor?: (fields: [string, string][], table: string | undefined, categories: Category[]) => [string, string][]
  /** Called with the outcome shown in the box below, or null while unresolved,
   * plus whether this charge still has a question waiting to be answered and what was picked to get there. */
  onOutcome?: (fields: [string, string][] | null, pending: boolean, categories: Category[]) => void
  /** Bumped when the bench moves past the charges; folds this panel away. */
  collapseSignal?: number
}) {
  const [open, setOpen] = useSaved('assessment.open', true)
  // What has not been answered stays in sight.
  useCollapseOn(collapseSignal, () => pending || setOpen(false))
  // What is picked of each guideline, by its address: where another is said to apply, what was picked
  // of the first is not taken for picks of that.
  const [picks, setPicks] = useSaved<Record<string, Picks>>('assessment.picks', {})
  // Picks were once kept by their place in the guideline. A case saved then is read once into names, of the
  // guideline they were picked from alone: the offence can have been given another since.
  const [oldFrom] = useSaved<string>('assessment.guideline', '')
  const [selections, setSelections] = useSaved<Record<number, number>>('assessment.selections', {})
  const [oldCulp, setOldCulp] = useSaved<number | null>('assessment.culpability', null)
  const [oldHarm, setOldHarm] = useSaved<number | null>('assessment.harm', null)
  const [oldSelector, setOldSelector] = useSaved<number | null>('assessment.selector', null)
  const hasOld = Object.keys(selections).length > 0 || oldCulp !== null || oldHarm !== null || oldSelector !== null
  const old =
    hasOld && data && data.url === oldFrom
      ? byName({ selections, culpability: oldCulp, harm: oldHarm, selector: oldSelector }, data)
      : null

  const own: Picks = (data && picks[data.url]) ?? old ?? NO_PICKS
  function pick(change: Partial<Picks>) {
    if (!data) return
    setPicks((prev) => ({ ...prev, [data.url]: { ...own, ...change } }))
    if (hasOld) {
      setSelections({})
      setOldCulp(null)
      setOldHarm(null)
      setOldSelector(null)
    }
  }

  const { ask, groups, columns, asksImpact, fields: stated, pending: unpicked, categories }: Categorised = data
    ? categorise(data, own, offenceTitle)
    : { ask: null, groups: [], columns: null, asksImpact: false, fields: null, pending: false, categories: [] }
  const fields = stated && outcomeFor ? outcomeFor(stated, own.table, categories) : stated
  const undecided = waiting || (applies !== undefined && applies.chosen === null)
  const byOverload = data?.byOverload === true && !loading

  // Still something here for the bench to choose, so this charge is unanswered.
  // A guideline that is loading counts too, otherwise the next section would flash
  // open before the grid arrives. One that carries no grid or selector has nothing
  // to answer and is settled as soon as it has loaded.
  const pending = undecided || loading || unpicked

  // What was picked, which stands beside the name of the panel. Once the last of it is, the panel closes, and so it
  // does where it is opened again to pick something else. A percentage is typed, so it is not known when that is done.
  const said =
    pending || !data
      ? ''
      : [
          named && `Guideline: ${named}`,
          applies?.choices.find((c) => c.url === applies.chosen)?.label,
          byOverload && `Weight exceeded by: ${own.overload}%`,
          columns && categories.length === 0 && columns.picked !== null && `${columns.title}: ${columns.options[columns.picked].label}`,
          categoryShort(categories, ask && own.table ? { question: ask.question, picked: own.table } : undefined),
        ]
          .filter(Boolean)
          .join(', ')
  const panel = useRef<HTMLDivElement>(null)
  const touched = useRef(false)
  const before = useRef(said)
  useEffect(() => {
    if (said === before.current) return
    before.current = said
    if (said === '' || byOverload) return
    // What was pressed goes with the panel, so its name is kept in sight, and takes the focus from the keyboard.
    if (touched.current) {
      const name = panel.current?.querySelector<HTMLElement>('.mh-ga__toggle')
      name?.scrollIntoView({ block: 'nearest' })
      if (panel.current?.querySelector(':focus-visible')) name?.focus({ preventScroll: true })
      touched.current = false
    }
    setOpen(false)
  }, [said, byOverload, setOpen])

  // Report the resolved outcome up so the charges can be compared with each
  // other; keyed on the values themselves so it fires only when they change.
  const onOutcomeRef = useRef(onOutcome)
  useEffect(() => {
    onOutcomeRef.current = onOutcome
  })
  const outcomeKey = JSON.stringify(fields)
  const categoryKey = JSON.stringify(fields ? categories : [])
  useEffect(() => {
    onOutcomeRef.current?.(
      JSON.parse(outcomeKey) as [string, string][] | null,
      pending,
      JSON.parse(categoryKey) as Category[],
    )
  }, [outcomeKey, pending, categoryKey])

  // --- Is there anything to put inside the collapsible? ---
  // Guidelines with a straight starting point / range have nothing to choose,
  // so the "Sentencing Categorisation" section is dropped entirely and only the
  // outcome box below it is shown.
  const tables = data && !data.grid && !data.selector && data.variants.length === 0 ? data.tables : []
  const structured = Boolean(data && (data.grid || data.selector || data.outcome || data.variants.length > 0 || data.tables.length > 0))
  const showsMessage = loading || error || Boolean(data && !structured)
  const hasFactors =
    first !== undefined ||
    applies !== undefined ||
    byOverload ||
    showsMessage ||
    ask !== null ||
    groups.length > 0 ||
    columns !== null ||
    tables.length > 0

  return (
    <div className="mh-ga" id={id} ref={panel}>
      {hasFactors && (
        <SectionToggle
          label={said ? `Sentencing Categorisation (${said})` : 'Sentencing Categorisation'}
          open={open}
          onToggle={() => setOpen((o) => !o)}
          todo={pending && !loading}
        />
      )}

      {hasFactors && open && (
        <div className="mh-ga__body" onClickCapture={() => (touched.current = true)}>
          {first}

          {applies && (
            <Options
              id={`${id ?? 'ga'}-guideline`}
              label="Which guideline applies?"
              options={applies.choices.map((c) => ({ value: c.url, label: c.label }))}
              under={applies.choices.some((c) => long(c.label))}
              value={applies.chosen}
              onChange={(url) => applies.onChoose(applies.choices.find((c) => c.url === url)!)}
            />
          )}

          {ask && (
            <Options
              id={`${id ?? 'ga'}-table`}
              label={ask.question}
              options={ask.options.map((title) => ({ value: title, label: title }))}
              under={ask.options.some(long)}
              value={own.table ?? null}
              onChange={(table) => pick({ table })}
            />
          )}

          {byOverload && (
            <Field id={`${id ?? 'ga'}-overload`} label="By what percentage was the weight exceeded?">
              <div className="mh-money">
                <span className="mh-money__box">
                  <input
                    className="mh-input mh-input--compact"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    value={own.overload ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value
                      pick({ overload: raw.trim() === '' || !Number.isFinite(Number(raw)) ? null : Math.max(0, Number(raw)) })
                    }}
                    aria-labelledby={`${id ?? 'ga'}-overload`}
                  />
                  <span aria-hidden="true">%</span>
                </span>
              </div>
            </Field>
          )}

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

          {data && !loading && !structured && (
            <p className="mh-muted">
              No structured sentencing levels found for this guideline.{' '}
              <a href={guidelineUrl} target="_blank" rel="noopener noreferrer">
                View the guideline
              </a>
              .
            </p>
          )}

          {groups.length > 0 && (
            <>
              <p className="mh-ga__hint">
                {groups.length === 1
                  ? 'Select the category that best fits the facts.'
                  : 'Select the category in each group that best fits the facts.'}
              </p>
              <div className="mh-ga__cols">
                {groups.map((group, i) => (
                  <LevelGroup
                    key={group.title}
                    title={group.title}
                    levels={group.levels}
                    groupId={`${id ?? 'ga'}-section-${i}`}
                    selected={group.picked}
                    onSelect={(level) =>
                      pick({ groups: { ...own.groups, [group.title]: group.levels[level].label } })
                    }
                  >
                    {data?.byIntent && /harm/i.test(group.title) && !/culpab/i.test(group.title) && (
                      <Notice>
                        Where no child existed, choose the harm by the sexual activity the Defendant intended, usually with
                        only a very small reduction within the range.
                      </Notice>
                    )}
                  </LevelGroup>
                ))}
              </div>
            </>
          )}

          {asksImpact && (
            <YesNo
              id={`${id ?? 'ga'}-impact`}
              label="Was there a serious detrimental effect on the victim, or was the victim particularly vulnerable?"
              value={own.impact ?? null}
              onChange={(impact) => pick({ impact })}
            />
          )}

          {/* Column-oriented selector: the lookup table *is* the selector */}
          {columns && (
            <>
              <p className="mh-ga__hint">Select the column that most fits the facts of the offence.</p>
              <SelectableTable
                table={columns.table}
                outcomeRows={columns.outcomeRows}
                columns={columns.options.map((o) => o.column as number)}
                selected={columns.picked}
                onSelect={(option) =>
                  pick({ groups: { ...own.groups, [columns.title]: columns.options[option].label } })
                }
                label={columns.title}
              />
            </>
          )}

          {/* Any further table the selector didn't come from */}
          {columns && data && data.tables.length > 0 && (
            <>
              <h4 className="mh-ga__heading mh-ga__heading--table">Reference table</h4>
              <FlatTables tables={data.tables} />
            </>
          )}

          {/* Tables that didn't reduce to a selector — show them as-is */}
          {tables.length > 0 && (
            <>
              <h4 className="mh-ga__heading mh-ga__heading--table">Starting point and range</h4>
              <FlatTables tables={tables} />
            </>
          )}

          {/* Awaiting-selection hint for grids/selectors */}
          {!fields && (groups.length > 0 || columns) && (
            <p className="mh-ga__hint mh-ga__hint--await">
              Select above to see the starting point and range.
            </p>
          )}
        </div>
      )}

      {/* The resolved outcome is always visible, even when the factors
          section above is collapsed. */}
      {fields && (
        <div className="mh-ga__outcomewrap">
          <OutcomeBox fields={fields} />
        </div>
      )}
    </div>
  )
}
