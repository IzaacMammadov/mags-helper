import { goTo, useAllMissing } from './MissingMarks'
import ResultBox from './ResultBox'
import type { Missing } from '../missing'

/** What the page is still waiting on: at the foot of the page, for all of it.
 *
 * Until every question on the page is answered there is a result, or a pronouncement,
 * that cannot be given yet — and from the foot of the page that looks exactly like
 * there being nothing more to say. So the foot of the page says what is outstanding
 * instead, one answer to a line, each linked to where it is given.
 *
 * Errors, which are to be put right rather than answered, have a box of their own above
 * it.
 *
 * It lists only what can be answered now: a question
 * that has not been asked yet is not on the page, and is not listed until it is.
 * Whatever it lists is marked in the page's left margin too, level with where each
 * answer is given. Nothing outstanding, no box. */
export default function MissingAnswers() {
  const items = useAllMissing()
  const errors = items.filter((m) => m.error)
  const answers = items.filter((m) => !m.error)
  return (
    <>
      {errors.length > 0 && <Waiting id="errors" tag="ERRORS" items={errors} />}
      {answers.length > 0 && <Waiting id="missing" items={answers} />}
    </>
  )
}

function Waiting({ id, tag, items }: { id: string; tag?: string; items: Missing[] }) {
  return (
    <ResultBox
      id={id}
      variant="waiting"
      tag={tag}
      actions={items.map((m) => ({
        key: `${m.key}|${m.label}|${m.title ?? ''}|${m.todo}`,
        action: (
          <>
            {/* Named first and the instruction after it, as a result's bullets are —
                and the name is the link, so it reads as where to go. */}
            <a href={`#${m.target}`} onClick={(e) => goTo(m) && e.preventDefault()}>
              <strong>{m.label}</strong>
            </a>
            {m.title && <> ({m.title})</>} — {m.todo}
          </>
        ),
      }))}
    />
  )
}
