import Typed from './Typed'
import Step, { type Phase } from './Step'

/** One section of the sentence: a step of the page, with a heading and whatever it
 * asks. The same frame the charges, the prior orders and bail use, so the page reads
 * as one run of them. */
export default function Section({
  id,
  title,
  phase,
  todo,
  guideline,
  tight = false,
  children,
}: {
  id: string
  title: string
  phase?: Phase
  /** Set close: each question with its answer on the one line, for a section of many short ones. */
  tight?: boolean
  /** The overarching guideline for the section, linked from its heading. */
  guideline?: { label: string; href: string }
  /** Answers still to be given here, where the section knows better than the list
   * around it. */
  todo?: number
  children: React.ReactNode
}) {
  return (
    <Step id={id} title={title} phase={phase} todo={todo} guideline={guideline} bodyClass={'mh-sec' + (tight ? ' mh-sec--tight' : '')}>
      {children}
    </Step>
  )
}

/** A question within a section: its label, an optional line of help, then whatever
 * answers it. Spaced as the bail questions are. */
export function Field({
  id,
  label,
  parts,
  ending,
  hint,
  points,
  after,
  children,
}: {
  id: string
  label: React.ReactNode
  /** What the question asks about, where it asks of several things at once: the rest
   * of its own sentence, one to a bullet, and set as the question is. Not to be
   * confused with `points`, which belong to the hint and are set as it is. */
  parts?: React.ReactNode[]
  /** How the question's sentence ends, where it goes on after its parts. */
  ending?: React.ReactNode
  hint?: React.ReactNode
  /** What the hint goes on to list, one to a bullet, where it reads better set out
   * than run together. */
  points?: React.ReactNode[]
  /** What follows the list, a paragraph each: how the hint's sentence ends, and
   * anything it goes on to say. */
  after?: React.ReactNode[]
  children: React.ReactNode
}) {
  return (
    <div className="mh-ask">
      {/* The parts are inside the question, so they are read out as it is and the
          answer stands beside the whole of it. */}
      <div className="mh-label" id={id}>
        {label}
        {parts && (
          <ul className="mh-label__parts">
            {parts.map((part, i) => (
              <li key={i}>{part}</li>
            ))}
          </ul>
        )}
        {ending && <div className="mh-label__ending">{ending}</div>}
      </div>
      {hint && <p className="mh-hint">{hint}</p>}
      {points && (
        <ul className="mh-ask__points">
          {points.map((point, i) => (
            <li key={i}>
              <span>{point}</span>
            </li>
          ))}
        </ul>
      )}
      {after?.map((paragraph, i) => (
        <p className="mh-hint" key={i}>
          {paragraph}
        </p>
      ))}
      {children}
    </div>
  )
}

/** A Yes/No question, in the buttons every other one on the page uses. */
export function YesNo({
  id,
  label,
  parts,
  ending,
  hint,
  points,
  after,
  value,
  onChange,
  yes = 'Yes',
  no = 'No',
}: {
  id: string
  label: React.ReactNode
  parts?: React.ReactNode[]
  /** How the question's sentence ends, where it goes on after its parts. */
  ending?: React.ReactNode
  hint?: React.ReactNode
  points?: React.ReactNode[]
  after?: React.ReactNode[]
  value: boolean | null
  onChange: (value: boolean) => void
  yes?: string
  no?: string
}) {
  return (
    <Field id={id} label={label} parts={parts} ending={ending} hint={hint} points={points} after={after}>
      <div className="mh-yn mh-yn--wrap" role="radiogroup" aria-labelledby={id}>
        {[true, false].map((option) => (
          <button
            type="button"
            key={String(option)}
            role="radio"
            aria-checked={value === option}
            className={'mh-yn__btn' + (value === option ? ' mh-yn__btn--on' : '')}
            onClick={() => onChange(option)}
          >
            {option ? yes : no}
          </button>
        ))}
      </div>
    </Field>
  )
}

/** A choose-one question with as many options as it needs, wrapping onto further
 * lines where they do not fit on one. */
export function Options<T extends string>({
  id,
  label,
  hint,
  options,
  under = false,
  value,
  onChange,
}: {
  id: string
  label: React.ReactNode
  hint?: React.ReactNode
  options: { value: T; label: string }[]
  /** Keep the answers under the question, where how many there are changes with the case. */
  under?: boolean
  value: T | null
  onChange: (value: T) => void
}) {
  return (
    <Field id={id} label={label} hint={hint}>
      <div className={'mh-yn mh-yn--wrap' + (under ? ' mh-yn--under' : '')} role="radiogroup" aria-labelledby={id}>
        {options.map((o) => (
          <button
            type="button"
            key={o.value}
            role="radio"
            aria-checked={value === o.value}
            className={'mh-yn__btn' + (value === o.value ? ' mh-yn__btn--on' : '')}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </Field>
  )
}

/** A sum of money typed in pounds. Empty is "not said yet", which is not the same
 * as nought. */
export function Money({
  id,
  value,
  onChange,
  presets = [],
  others = [],
  onPreset = onChange,
  preset = value,
  labelledBy,
}: {
  id: string
  value: number | null
  onChange: (value: number | null) => void
  /** Common amounts, offered as chips beside the box. */
  presets?: { value: number; label: string }[]
  /** What there can be in place of an amount. */
  others?: { label: string; on: boolean; onPress: () => void }[]
  /** What pressing one does, where it settles more than the amount. */
  onPreset?: (value: number) => void
  /** The one that is lit, where it is not simply the amount. */
  preset?: number | null
  labelledBy: string
}) {
  return (
    <div className="mh-money">
      <span className="mh-money__box">
        <span aria-hidden="true">£</span>
        <input
          id={id}
          className="mh-input mh-input--compact"
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          value={value ?? ''}
          onChange={(e) => {
            const raw = e.target.value
            onChange(raw.trim() === '' || !Number.isFinite(Number(raw)) ? null : Math.max(0, Number(raw)))
          }}
          aria-labelledby={labelledBy}
        />
      </span>
      {presets.length + others.length > 0 && (
        <span className="mh-chips">
          {presets.map((p) => (
            <button
              type="button"
              key={p.value}
              className={'mh-chip' + (preset === p.value ? ' mh-chip--on' : '')}
              onClick={() => onPreset(p.value)}
            >
              {p.label}
            </button>
          ))}
          {others.map((o) => (
            <button
              type="button"
              key={o.label}
              aria-pressed={o.on}
              className={'mh-chip' + (o.on ? ' mh-chip--on' : '')}
              onClick={o.onPress}
            >
              {o.label}
            </button>
          ))}
        </span>
      )}
    </div>
  )
}

/** A line of free text: a name, an address, a date as the court will say it. */
export function Text({
  id,
  value,
  onChange,
  placeholder,
  labelledBy,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  labelledBy: string
}) {
  return (
    <Typed
      id={id}
      className="mh-input mh-input--compact mh-textline"
      value={value}
      placeholder={placeholder}
      onChange={onChange}
      aria-labelledby={labelledBy}
    />
  )
}
