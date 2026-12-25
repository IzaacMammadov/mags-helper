import { useEffect, useRef, useState } from 'react'
import { longestOf, type TermItem } from '../caseSentence'

/** Where a term can be dropped: into a run that is already there, or into one of
 * its own after the rest. */
type Drop = number | 'own'

/** How custodial terms are served, set by dragging: those of the sentences this court is
 * passing, and those a suspended sentence order was made with.
 *
 * Terms in the same box are served at the same time, and the boxes follow one
 * another from left to right. Dragging a term into another's box makes the two
 * concurrent; dragging it into the empty box at the end makes it consecutive to
 * everything before it. What each box counts for, and what it all comes to, is
 * worked out underneath.
 *
 * Pointer events rather than the browser's own drag and drop, so it works by touch;
 * the arrow keys do the same for anyone not dragging at all. */
export default function TermArrangement({
  runs,
  unsaid,
  held = 'Charges',
  onMove,
  total,
}: {
  runs: TermItem[][]
  /** It has not been said how the new terms are served, so the first box only holds them. */
  unsaid: boolean
  /** What that box then holds. */
  held?: string
  onMove: (key: string, to: Drop) => void
  /** What the terms come to, said under the boxes. Left out where it is said elsewhere. */
  total?: React.ReactNode
}) {
  const [drag, setDrag] = useState<{ key: string; dx: number; dy: number; over: Drop | null } | null>(null)
  const origin = useRef({ x: 0, y: 0 })
  // A term moved with the keyboard lands in another box, which is another element —
  // so focus is put back on it there.
  const items = useRef(new Map<string, HTMLDivElement>())
  const refocus = useRef<string | null>(null)
  useEffect(() => {
    if (refocus.current === null) return
    items.current.get(refocus.current)?.focus()
    refocus.current = null
  })

  function begin(e: React.PointerEvent<HTMLDivElement>, key: string) {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.focus()
    e.currentTarget.setPointerCapture(e.pointerId)
    origin.current = { x: e.clientX, y: e.clientY }
    setDrag({ key, dx: 0, dy: 0, over: null })
  }

  function move(e: React.PointerEvent<HTMLDivElement>) {
    if (!drag) return
    const zone = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-drop]')
    const drop = zone?.dataset.drop
    setDrag({
      key: drag.key,
      dx: e.clientX - origin.current.x,
      dy: e.clientY - origin.current.y,
      over: drop == null ? null : drop === 'own' ? 'own' : Number(drop),
    })
  }

  function end() {
    if (drag && drag.over !== null) onMove(drag.key, drag.over)
    setDrag(null)
  }

  function key(e: React.KeyboardEvent, itemKey: string, run: number) {
    if (e.key === 'ArrowLeft' && run > 0) {
      e.preventDefault()
      refocus.current = itemKey
      onMove(itemKey, run - 1)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      refocus.current = itemKey
      onMove(itemKey, run < runs.length - 1 ? run + 1 : 'own')
    }
  }

  return (
    <div className="mh-run mh-run--open">
      <div className="mh-run__track">
        {runs.map((run, i) => (
          <div className="mh-run__step" key={run.map((t) => t.key).join('-')}>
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
                {unsaid && i === 0 ? held : run.length > 1 ? 'At the same time (concurrent)' : i === 0 ? 'First' : 'Afterwards (consecutive)'}
              </span>
              {run.map((item) => {
                const dragging = drag?.key === item.key
                return (
                  <div
                    key={item.key}
                    ref={(el) => {
                      if (el) items.current.set(item.key, el)
                      else items.current.delete(item.key)
                    }}
                    className={'mh-run__item' + (dragging ? ' mh-run__item--dragging' : '')}
                    style={dragging ? { transform: `translate(${drag.dx}px, ${drag.dy}px)` } : undefined}
                    role="button"
                    tabIndex={0}
                    aria-label={`${item.label && `${item.label}, `}${item.title}, ${item.text}. Drag, or use the left and right arrow keys, to change when it is served.`}
                    onPointerDown={(e) => begin(e, item.key)}
                    onPointerMove={move}
                    onPointerUp={end}
                    onPointerCancel={() => setDrag(null)}
                    onKeyDown={(e) => key(e, item.key, i)}
                  >
                    <span className="mh-run__grip" aria-hidden="true">
                      ⠿
                    </span>
                    <span className="mh-run__offence">
                      {item.label && (
                        <>
                          <strong>{item.label}</strong> —{' '}
                        </>
                      )}
                      {item.title}
                    </span>
                    <span className="mh-run__term">{item.text}</span>
                  </div>
                )
              })}
              {run.length > 1 && !(unsaid && i === 0) && (
                <span className="mh-run__counts">
                  Counts as {longestOf(run).text}
                </span>
              )}
            </div>
          </div>
        ))}

        <div className="mh-run__step">
          <span className="mh-run__then">
            <span aria-hidden="true">→</span> then
          </span>
          <div
            className={'mh-run__box mh-run__box--empty' + (drag?.over === 'own' ? ' mh-run__box--over' : '')}
            data-drop="own"
          >
            Drop here to serve it afterwards (consecutive)
          </div>
        </div>
      </div>

      {!unsaid && total && (
        <p className="mh-run__total" aria-live="polite">
          {total}
        </p>
      )}
    </div>
  )
}
