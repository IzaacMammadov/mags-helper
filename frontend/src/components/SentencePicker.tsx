import BandShare from './BandShare'
import LadderCustody, { figures, lineEnd, longestTerm } from './LadderCustody'
import { within } from './MarkedSlider'
import NumberSlider from './NumberSlider'
import TermSlider from './TermSlider'
import { TERM_UNITS, termDays } from '../sso'
import {
  CAP_SHARE,
  DISPOSAL_LABEL,
  formatMonths,
  isPastLine,
  ladderLayout,
  ladderSpan,
  LEVEL_WITH,
  PAST_LINE,
  pickFor,
  rungOf,
  RUNGS,
  startingPick,
  termFromDays,
  type CustodyScale,
  type Disposal,
  type Pick,
  type Place,
  type Rung,
  type Scale,
} from '../sentence'

/** How long a term of custody can be set for one offence here. */
export interface CustodyBounds {
  /** The shortest term a court may pass. */
  minDays: number
  /** What the line on the ladder runs to, which is the longest that can be typed. */
  scale: CustodyScale
}

/** One offence's sentence, chosen against the guideline.
 *
 * The ladder is the whole scale on a line — discharge, the fine bands, the levels of
 * community order, custody — with the guideline's range drawn under it and its
 * starting point marked, so the bench sees where the guideline puts the offence
 * before choosing where it puts it. Picking a rung picks the kind of sentence, and what
 * the kind then needs setting is set underneath; custody is dragged along its own part
 * of the ladder, which settles both at once. */
export default function SentencePicker({
  id,
  label,
  scale,
  value,
  onChange,
  custody,
  imprisonable,
  conditional = true,
  committing,
  rangeLabel = 'Range',
}: {
  /** Unique on the page: the ids of everything inside are made from it. */
  id: string
  /** What is picked, where nothing on the page with that id says so. */
  label?: string
  scale: Scale
  value: Pick | null
  onChange: (pick: Pick) => void
  custody: CustodyBounds
  /** Whether the offence can be punished with imprisonment — without which neither
   * custody nor a community order is available. */
  imprisonable: boolean
  /** Whether it can be given a conditional discharge. */
  conditional?: boolean
  /** The sentence only shows what the case is committed under, so all that matters of one short
   * of custody is which it is. */
  committing: boolean
  /** What the shaded stretch is called: the guideline's range. */
  rangeLabel?: string
}) {
  const on = value ? rungOf(value) : null
  const layout = ladderLayout(imprisonable, conditional)
  // What is not on this ladder is nowhere to start from.
  const guided = startingPick(scale)
  const starts = guided && layout.has(rungOf(guided).key) ? guided : null
  // No longer than the offence can carry here, though the guideline is for the Crown Court too.
  const start =
    starts?.disposal === 'custody' && !custody.scale.capped && (starts.over || termDays(starts.term) > custody.scale.days + 0.5)
      ? { ...starts, over: undefined, term: longestTerm(custody.scale, starts.term.unit) }
      : starts

  // From the first of these cells to the last, as one stretch.
  const over = (keys: string[]): Place => {
    const first = layout.get(keys[0])!
    const last = layout.get(keys[keys.length - 1])!
    return { from: first.from, share: last.from + last.share - first.from }
  }

  // The range and starting point as stretches of the ladder.
  const range = scale.range
    ? ([
        ladderSpan(scale.range.low, custody.scale, layout)[0],
        ladderSpan(scale.range.high, custody.scale, layout)[1],
      ] as const)
    : null
  const startAt = scale.start ? ladderSpan(scale.start, custody.scale, layout) : null

  // Custody takes up the end of the ladder.
  const custodyShare = layout.get('custody')?.share ?? 0
  const custodyRung = RUNGS[RUNGS.length - 1]
  const custodyPick = pickFor(custodyRung, scale, value)
  // Its line, and the cell after that for anything longer.
  const lineShare = custodyShare * (custody.scale.capped ? 1 - CAP_SHARE : 1)
  const past = custody.scale.capped && isPastLine(value)
  const onLine = value?.disposal === 'custody' && !past
  // The handle stops half its width short of each end of the line, so a place on the line is
  // drawn that much in too. Everywhere else a place is simply so far along the ladder.
  const lineFrom = 100 - custodyShare
  const spot = (percent: number) => {
    const share = (percent - lineFrom) / lineShare
    return imprisonable && share > 1e-6 && share < 1 - 1e-6
      ? `calc(${lineFrom}% + 10px + (${lineShare}% - 20px) * ${share})`
      : `${percent}%`
  }

  // Those drawn two to a column.
  const paired = imprisonable ? LEVEL_WITH.flatMap(({ band, level }) => [`fine-${band}`, `co-${level}`]) : []
  const cell = (rung: Rung, width: number) => (
    <button
      type="button"
      key={rung.key}
      role="radio"
      aria-checked={on?.key === rung.key}
      aria-label={
        rung.disposal === 'fine'
          ? `Band ${rung.label} fine`
          : rung.disposal === 'community'
            ? `${rung.label} level community order`
            : (rung.name ?? rung.label)
      }
      title={rung.name}
      className={
        'mh-ladder__rung' +
        ` mh-ladder__rung--${rung.disposal}` +
        (on?.key === rung.key ? ' mh-ladder__rung--on' : '')
      }
      style={{ width: `${width}%` }}
      onClick={() => onChange(pickFor(rung, scale, value))}
    >
      {rung.label}
    </button>
  )

  return (
    <div className="mh-pick">
      {/* Where the guideline begins and how far it goes, over the ladder it is drawn on. */}
      {(scale.startText || scale.rangeText) && (
        <div className="mh-pick__guide">
          {scale.startText && (
            <p>
              <span className="mh-pick__guidekey">Starting point</span> <strong>{scale.startText}</strong>
            </p>
          )}
          {scale.rangeText && scale.rangeText !== scale.startText && (
            <p>
              <span className="mh-pick__guidekey">{rangeLabel}</span> <strong>{scale.rangeText}</strong>
            </p>
          )}
          {start && (
            <button type="button" className="mh-yn__btn" onClick={() => onChange(start)}>
              Set to the starting point
            </button>
          )}
        </div>
      )}

      <div className="mh-ladder">
        {/* The kinds of sentence, named over the rungs that make each up. */}
        <div className="mh-ladder__groups" aria-hidden="true">
          {(
            [
              ['discharge', over(['discharge-absolute', ...(conditional ? ['discharge-conditional'] : [])])],
              // Named again over the bands which stand with the community orders.
              ...(imprisonable
                ? [
                    ['fine', over(['fine-A', 'fine-C'])],
                    ['fine', over(['fine-D', 'fine-F'])],
                    ['custody', over(['custody'])],
                  ]
                : [['fine', over(['fine-A', 'fine-F'])]]),
            ] as [Disposal, Place][]
          ).map(([disposal, { from, share }]) => (
            <span key={from} style={{ width: `${share}%` }}>
              {DISPOSAL_LABEL[disposal]}
            </span>
          ))}
        </div>

        <div
          className={'mh-ladder__rungs' + (imprisonable ? ' mh-ladder__rungs--pairs' : '')}
          role="radiogroup"
          aria-label={label}
          aria-labelledby={label ? undefined : id}
        >
          {RUNGS.filter((rung) => layout.has(rung.key) && !paired.includes(rung.key) && rung.disposal !== 'custody').map(
            (rung) => cell(rung, layout.get(rung.key)!.share),
          )}
          {/* Level with one another, so one over the other. */}
          {imprisonable &&
            LEVEL_WITH.map(({ band, level }) => (
              <div className="mh-ladder__pair" key={band} style={{ width: `${layout.get(`co-${level}`)!.share}%` }}>
                {RUNGS.filter((rung) => rung.band === band || rung.level === level).map((rung) => cell(rung, 100))}
              </div>
            ))}
          {imprisonable && custodyPick.disposal === 'custody' && (
            <>
              <LadderCustody
                term={onLine ? value.term : null}
                unit={custodyPick.term.unit}
                onChange={(term) => onChange({ disposal: 'custody', term })}
                minDays={custody.minDays}
                days={custody.scale.days}
                width={`${lineShare}%`}
              />
              {custody.scale.capped && (
                <button
                  type="button"
                  role="radio"
                  aria-checked={past}
                  aria-label={`Custody for more than ${lineEnd(custody.scale, custodyPick.term.unit)}`}
                  className={'mh-ladder__rung mh-ladder__rung--past' + (past ? ' mh-ladder__rung--on' : '')}
                  style={{ width: `${custodyShare - lineShare}%` }}
                  onClick={() => {
                    // A longer term already typed is left as it is.
                    if (!past)
                      onChange({
                        disposal: 'custody',
                        term: termFromDays(termDays(PAST_LINE), custodyPick.term.unit),
                        over: true,
                      })
                  }}
                >
                  &gt;{lineEnd(custody.scale, custodyPick.term.unit)}
                </button>
              )}
            </>
          )}
        </div>

        {/* The guideline, drawn under the rungs it covers. */}
        {(imprisonable || range || startAt) && (
          <div
            className={'mh-ladder__guide' + (imprisonable ? ' mh-ladder__guide--figures' : '')}
            aria-hidden="true"
          >
            {/* Named under its cells, the fines level with it being named over theirs. */}
            {imprisonable && (
              <span
                className="mh-ladder__under"
                style={{ left: `${over(['co-low', 'co-high']).from}%`, width: `${over(['co-low', 'co-high']).share}%` }}
              >
                {DISPOSAL_LABEL.community}
              </span>
            )}
            {/* The lengths along custody's line, kept out of the bar itself. */}
            {imprisonable &&
              custodyPick.disposal === 'custody' &&
              figures(custody.scale, custodyPick.term.unit).map((f) => (
                <span
                  key={f.text}
                  className={'mh-ladder__figure' + (f.end ? ' mh-ladder__figure--end' : '')}
                  style={{ left: f.end ? `calc(${lineFrom + custodyShare * f.at}% - 4px)` : spot(lineFrom + custodyShare * f.at) }}
                >
                  {f.text}
                </span>
              ))}
            {range && range[0] < 100 && (
              <span
                className="mh-ladder__range"
                style={{
                  left: spot(range[0]),
                  width: `max(1%, ${spot(range[1])} - ${spot(range[0])})`,
                }}
              >
                <span>{rangeLabel}</span>
              </span>
            )}
            {startAt && startAt[0] < 100 && (
              <>
                <span
                  className="mh-ladder__start"
                  style={{ left: spot((startAt[0] + startAt[1]) / 2) }}
                />
                <span
                  className="mh-ladder__startname"
                  style={{ left: within(spot((startAt[0] + startAt[1]) / 2), 'Starting point') }}
                >
                  Starting point
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Which discharge is picked on the ladder itself; all that is left to set is
          how long a conditional one runs. */}
      {!committing && value?.disposal === 'discharge' && value.kind === 'conditional' && (
        <div className="mh-pick__detail">
          <p className="mh-label" id={`${id}-months`}>
            For how long is the discharge conditional?
          </p>
          <NumberSlider
            id={`${id}-months`}
            value={value.months}
            onChange={(months) => onChange({ ...value, months })}
            min={1}
            max={36}
            unit="months"
            format={formatMonths}
          />
        </div>
      )}

      {!committing && value?.disposal === 'fine' && (
        <BandShare
          id={`${id}-percent`}
          band={value.band}
          percent={value.percent}
          start={scale.start?.band === value.band ? scale.start.percent : undefined}
          onChange={(percent) => onChange({ ...value, percent })}
        />
      )}

      {value?.disposal === 'custody' && !past && (
        <div className="mh-pick__detail">
          <p className="mh-label" id={`${id}-term`}>
            What term of custody?
          </p>
          <TermSlider
            id={`${id}-term`}
            value={value.term}
            onChange={(term) => onChange({ disposal: 'custody', term })}
            minDays={custody.minDays}
            maxDays={custody.scale.days}
            units={TERM_UNITS.map((u) => u.value).filter((unit) => termDays({ value: 1, unit }) <= custody.scale.days + 0.5)}
            // Dragged on the ladder; this is for the exact figure, and what it is stated in.
            slider={false}
          />
        </div>
      )}
    </div>
  )
}
