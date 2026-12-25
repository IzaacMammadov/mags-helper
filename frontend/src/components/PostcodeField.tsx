import { useEffect, useRef, useState } from 'react'
import { Field } from './Section'
import NotLoaded from './NotLoaded'
import { hasAreas } from '../areas'

/** A postcode, for what it leads to. What is typed stays in the box and is not kept
 * with the case. */
export default function PostcodeField({
  id,
  label,
  find,
  onFound,
  settles,
  unknown,
  onUnknown,
}: {
  id: string
  label: React.ReactNode
  /** What a postcode leads to: null where there is no such postcode, and undefined
   * until a whole one is typed. */
  find: (typed: string) => string | null | undefined
  /** What was found, or null while there is nothing. */
  onFound: (found: string | null) => void
  settles: string | null
  /** The postcode is not known. */
  unknown: boolean
  onUnknown: () => void
}) {
  const [text, setText] = useState('')
  // Part of a postcode is wrong only once the box is left with no more to come.
  const [left, setLeft] = useState(false)
  const found = find(text)
  // Where the postcodes come after one was typed, what it leads to is handed on then.
  const handed = useRef<string | null>(null)
  useEffect(() => {
    if (!found || found === handed.current) return
    handed.current = found
    onFound(found)
  }, [found, onFound])
  const unmatched = found === null || (left && text.trim() !== '' && found === undefined)
  const wrong = unmatched && hasAreas()
  return (
    <Field id={id} label={label}>
      <input
        id={`${id}-box`}
        className="mh-input"
        type="text"
        autoComplete="off"
        spellCheck={false}
        aria-labelledby={id}
        aria-invalid={wrong}
        value={text}
        onBlur={() => setLeft(true)}
        placeholder="e.g. N22 8LE"
        onChange={(e) => {
          setText(e.target.value)
          setLeft(false)
          handed.current = find(e.target.value) ?? null
          onFound(handed.current)
        }}
      />
      {wrong && (
        <div className="mh-notice mh-pick__settles" role="alert">
          <p className="mh-notice__title">
            <span aria-hidden="true">⚠</span>
            <span>Postcode not recognised.</span>
          </p>
        </div>
      )}
      {unmatched && !wrong && <NotLoaded file="areas.json" what="postcodes" />}
      {settles && (
        <div className="mh-notice mh-cd__proceed mh-pick__settles" role="status">
          <p className="mh-notice__title">
            <span aria-hidden="true">✓</span>
            <span>{settles}</span>
          </p>
        </div>
      )}
      {!settles && !unknown && (
        <button
          type="button"
          className="mh-clear mh-pick__unknown"
          // Leaving the box can put a line above this, which would move it mid-click.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setText('')
            onUnknown()
          }}
        >
          Postcode not known
        </button>
      )}
    </Field>
  )
}
