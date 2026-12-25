/** One instruction in a result: what the bench should do. */
export interface ResultAction {
  /** Unique within the box — the list key. */
  key: string
  action: React.ReactNode
}

/** A conclusion the tool has reached, stated as an instruction.
 *
 * General to any result, not to one situation: the heading names the outcome, the
 * bullets say what to do about it, and the reasoning follows them — the bench
 * needs the instruction first and the explanation second.
 *
 * It carries the one colour used nowhere else on the page, so a result reads as
 * the conclusion rather than as another of the warnings and go-aheads that led to
 * it. Anything the tool resolves to a course of action belongs in one of these.
 *
 * A partial result is the same panel in its own colour: the tool has taken the case
 * as far as it can, and what is left is a judgement for the bench rather than a step
 * to be worked out. The tag says so, so the two are never read as the same thing.
 *
 * And a waiting panel is the same again with no conclusion in it at all: it stands
 * where the result will be and lists what is holding it back. Its bullets are still
 * what to do, so the anatomy holds — but it takes no colour, since it is the absence
 * of a result rather than one. */

/** What the tag reads for each kind of panel. */
const TAGS = {
  result: 'RESULT',
  partial: 'PARTIAL RESULT',
  waiting: 'MISSING ANSWERS',
} as const

export default function ResultBox({
  id,
  title,
  variant = 'result',
  tag = TAGS[variant],
  actions,
  explanation,
}: {
  /** Unique per box, so several can sit on one page. */
  id: string
  /** What the result is, stated beside the tag. Left out where the tag is the whole
   * of the heading — a waiting panel has no outcome to state. */
  title?: string
  /** Whether the tool has settled the case, only taken it as far as it can, or is
   * still waiting to be able to say anything. The tag and the colour both follow
   * from this, so a caller cannot set one without the other. */
  variant?: keyof typeof TAGS
  /** Overrides the tag, for the waiting panel that lists errors. */
  tag?: string
  /** What to do, one bullet each. */
  actions: ResultAction[]
  /** Why — kept after the instructions rather than before them. */
  explanation?: React.ReactNode
}) {
  return (
    <section
      className={'mh-result' + (variant === 'result' ? '' : ` mh-result--${variant}`)}
      aria-labelledby={`${id}-title`}
    >
      <h2 className="mh-result__title" id={`${id}-title`}>
        <span className="mh-result__tag">{tag}</span>
        {title && <> <span>{title}</span></>}
      </h2>

      <ul className="mh-result__list">
        {actions.map((a) => (
          <li key={a.key}>{a.action}</li>
        ))}
      </ul>

      {explanation && <div className="mh-result__why">{explanation}</div>}
    </section>
  )
}
