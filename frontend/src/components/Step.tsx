import { createContext, useContext, useState, type SyntheticEvent } from 'react'
import GuidelineLink from './GuidelineLink'
import { WorkingIn } from '../inTurn'

/** Which part of the hearing a step belongs to. Each has a colour of its own, which
 * the step's number, its heading and every control inside it take — so the page
 * changes colour as the work moves from what is before the court, to the sentence, to
 * bail, to what is said. */
export type Phase = 'case' | 'sentence' | 'bail' | 'final'

/** How many answers a step is still waiting on, by the step's id. Given by whatever
 * holds the list of them, so a run of sections need not each be handed its own. */
const TodoContext = createContext<(id: string) => number>(() => 0)

export function StepTodo({
  of,
  children,
}: {
  of: (id: string) => number
  children: React.ReactNode
}) {
  return <TodoContext.Provider value={of}>{children}</TodoContext.Provider>
}

/** The run of steps: the line down the left of the page that their numbers sit on.
 * Whatever lies between two steps — a result, a notice — is set in beside the line,
 * level with the steps' own panels. */
export function Steps({ children }: { children: React.ReactNode }) {
  const [working, setWorking] = useState<string | null>(null)
  const note = (e: SyntheticEvent) => {
    const step = (e.target as Element).closest('.mh-step')
    if (step) setWorking(step.id)
  }
  return (
    <WorkingIn.Provider value={working}>
      <div className="mh-steps" onClickCapture={note} onInputCapture={note} onKeyDownCapture={note}>
        {children}
      </div>
    </WorkingIn.Provider>
  )
}

/** One step of the page: its number on the line, and a panel holding its heading and
 * whatever it asks.
 *
 * The number is filled once nothing in the step is waited on. While something is, the
 * heading carries the count, and the margin marks each answer on the line itself. */
export default function Step({
  id,
  title,
  phase = 'sentence',
  todo,
  guideline,
  bodyClass,
  children,
}: {
  id: string
  title: string
  phase?: Phase
  /** Answers still to be given here. Read from the surrounding list where left out. */
  todo?: number
  /** The overarching guideline the step rests on, where it has one: linked from the
   * heading, as an offence's guideline is from its card. */
  guideline?: { label: string; href: string }
  /** A further class for the body, where its contents are laid out by one. */
  bodyClass?: string
  children: React.ReactNode
}) {
  const listed = useContext(TodoContext)(id)
  const waiting = todo ?? listed
  const waitingSaid =
    waiting === 1
      ? '1 answer is still required in this section.'
      : `${waiting} answers are still required in this section.`

  return (
    <section
      className={`mh-step mh-step--${phase}` + (waiting > 0 ? ' mh-step--todo' : ' mh-step--clear')}
      id={id}
      aria-labelledby={`${id}-title`}
    >
      <span className="mh-step__node" aria-hidden="true" />
      <div className="mh-step__panel">
        <header className="mh-step__head">
          <h2 className="mh-step__title" id={`${id}-title`}>
            {title}
          </h2>
          {guideline && <GuidelineLink href={guideline.href} label={guideline.label} />}
          {waiting > 0 && (
            <span
              className="mh-step__count"
              role="img"
              aria-label={waitingSaid}
              title={waitingSaid}
            >
              <svg viewBox="0 0 20 20" focusable="false" aria-hidden="true">
                <path d="M10 2v16M3.1 6l13.8 8M3.1 14l13.8-8" />
              </svg>
              {waiting}
            </span>
          )}
        </header>
        <div className={'mh-step__body' + (bodyClass ? ` ${bodyClass}` : '')}>{children}</div>
      </div>
    </section>
  )
}
