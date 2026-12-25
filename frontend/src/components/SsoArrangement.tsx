import { useEffect, useRef, useState } from 'react'
import { formatTerm, ssoRuns, termDays, type SsoEntry } from '../sso'

/** Where a sentence can be dropped: into a run that is already there, or into one
 * of its own after the rest. */
type Drop = number | 'own'

/** How the order's sentences are served, set by dragging.
 *
 * "Concurrent" and "consecutive" are easy to mix up, so they are shown rather than
 * named: sentences in the same box are served at the same time, and the boxes
 * follow one another from left to right. Dragging an offence into another's box
 * makes the two concurrent; dragging it into the empty box at the end makes it
 * consecutive to everything before it. What each box counts for is worked out in it.
 *
 * The drag is done with pointer events and not the browser's own drag and drop, so
 * it works by touch as well as with a mouse. The arrow keys do the same for anyone
 * not dragging at all. */
export default function SsoArrangement({
  entries,
  onMove,
}: {
  entries: SsoEntry[]
  onMove: (id: number, to: Drop) => void
}) {
  const runs = ssoRuns(entries)
  // What is being dragged, how far it has come, and what it is over.
  const [drag, setDrag] = useState<{ id: number; dx: number; dy: number; over: Drop | null } | null>(
    null,
  )
  const origin = useRef({ x: 0, y: 0 })
  // A sentence moved with the keyboard lands in another box, which is another
  // element — so focus is put back on it there, or the next key press would go
  // nowhere.
  const items = useRef(new Map<number, HTMLDivElement>())
  const refocus = useRef<number | null>(null)
  useEffect(() => {
    if (refocus.current === null) return
    items.current.get(refocus.current)?.focus()
    refocus.current = null
  })

  function begin(e: React.PointerEvent<HTMLDivElement>, id: number) {
    if (e.button !== 0) return
    // Otherwise the browser reads the drag as the start of a text selection.
    e.preventDefault()
    e.currentTarget.focus()
    e.currentTarget.setPointerCapture(e.pointerId)
    origin.current = { x: e.clientX, y: e.clientY }
    setDrag({ id, dx: 0, dy: 0, over: null })
  }

  function move(e: React.PointerEvent<HTMLDivElement>) {
    if (!drag) return
    // The sentence under the pointer is the one being dragged, which takes no
    // pointer events while it is — so this finds the box beneath it.
    const zone = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-drop]')
    const drop = zone?.dataset.drop
    setDrag({
      id: drag.id,
      dx: e.clientX - origin.current.x,
      dy: e.clientY - origin.current.y,
      over: drop == null ? null : drop === 'own' ? 'own' : Number(drop),
    })
  }

  function end() {
    if (drag && drag.over !== null) onMove(drag.id, drag.over)
    setDrag(null)
  }

  /** Left and right move a sentence a box at a time; right from the last box gives
   * it a box of its own. */
  function key(e: React.KeyboardEvent, id: number, run: number) {
    if (e.key === 'ArrowLeft' && run > 0) {
      e.preventDefault()
      refocus.current = id
      onMove(id, run - 1)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      refocus.current = id
      onMove(id, run < runs.length - 1 ? run + 1 : 'own')
    }
  }

  return (
    <div className="mh-run" aria-labelledby="sso-run-title">
      <h3 className="mh-run__title" id="sso-run-title">
        How the suspended sentences run
      </h3>
      <p className="mh-hint">
        Drag an offence into the same box as another for the two sentences to be served
        at the same time. Drag it into the empty box for it to be served afterwards.
      </p>

      <div className="mh-run__track">
        {runs.map((run, i) => {
          // What the box counts for: its longest sentence, once they are all given.
          const terms = run.map((e) => e.custodialTerm)
          const longest = terms.every((t) => t !== null)
            ? terms.reduce((a, b) => (termDays(b!) > termDays(a!) ? b : a))
            : null
          return (
            <div className="mh-run__step" key={run.map((e) => e.id).join('-')}>
              {i > 0 && (
                <span className="mh-run__then">
                  <span aria-hidden="true">→</span> then
                </span>
              )}
              <div
                className={'mh-run__box' + (drag?.over === i ? ' mh-run__box--over' : '')}
                data-drop={i}
              >
                <span className="mh-run__caption">
                  {run.length > 1 ? 'At the same time (concurrent)' : i === 0 ? 'First' : 'Afterwards (consecutive)'}
                </span>
                {run.map((entry) => {
                  const dragging = drag?.id === entry.id
                  return (
                    <div
                      key={entry.id}
                      ref={(el) => {
                        if (el) items.current.set(entry.id, el)
                        else items.current.delete(entry.id)
                      }}
                      className={'mh-run__item' + (dragging ? ' mh-run__item--dragging' : '')}
                      style={
                        dragging
                          ? { transform: `translate(${drag.dx}px, ${drag.dy}px)` }
                          : undefined
                      }
                      role="button"
                      tabIndex={0}
                      aria-label={`${entry.offence.title}, ${
                        entry.custodialTerm ? formatTerm(entry.custodialTerm) : 'term not set'
                      }. Drag, or use the left and right arrow keys, to change when it is served.`}
                      onPointerDown={(e) => begin(e, entry.id)}
                      onPointerMove={move}
                      onPointerUp={end}
                      onPointerCancel={() => setDrag(null)}
                      onKeyDown={(e) => key(e, entry.id, i)}
                    >
                      <span className="mh-run__grip" aria-hidden="true">
                        ⠿
                      </span>
                      <span className="mh-run__offence">{entry.offence.title}</span>
                      <span className="mh-run__term">
                        {entry.custodialTerm ? formatTerm(entry.custodialTerm) : 'Term not set'}
                      </span>
                    </div>
                  )
                })}
                {run.length > 1 && longest && (
                  <span className="mh-run__counts">Counts as {formatTerm(longest)}</span>
                )}
              </div>
            </div>
          )
        })}

        <div className="mh-run__step">
          <span className="mh-run__then">
            <span aria-hidden="true">→</span> then
          </span>
          <div
            className={
              'mh-run__box mh-run__box--empty' + (drag?.over === 'own' ? ' mh-run__box--over' : '')
            }
            data-drop="own"
          >
            Drop here to serve it afterwards (consecutive)
          </div>
        </div>
      </div>
    </div>
  )
}
