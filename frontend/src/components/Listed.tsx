import { useState } from 'react'
import { Adds } from './Icons'
import Typed from './Typed'

/** Several answers of one kind, typed one at a time. */
export default function Listed({
  id,
  label,
  placeholder,
  add,
  value,
  onChange,
  extra = false,
}: {
  id: string
  label: string
  placeholder: string
  add: string
  value: string[]
  onChange: (value: string[]) => void
  /** They are added to a list of things to tick, under which this stands: there may be none, any
   * can be taken away, and another is added from a bar as it is to any such list. */
  extra?: boolean
}) {
  // The one just added, to be typed in at once.
  const [added, setAdded] = useState<number | null>(null)
  const more = () => {
    setAdded(value.length)
    onChange([...value, ''])
  }
  const rows = value.map((text, i) => (
    <div className="mh-listed" key={i}>
      <Typed
        className="mh-input mh-input--compact"
        aria-labelledby={extra ? undefined : id}
        aria-label={extra ? label : undefined}
        value={text}
        placeholder={i === 0 ? placeholder : undefined}
        autoFocus={added === i}
        wraps={extra}
        onChange={(next) => onChange(value.map((v, n) => (n === i ? next : v)))}
        onEnter={() => {
          if (i === value.length - 1 && text.trim()) more()
        }}
      />
      {(extra || value.length > 1) && (
        <button
          type="button"
          className="mh-remove"
          onClick={() => {
            setAdded(null)
            onChange(value.filter((_, n) => n !== i))
          }}
        >
          Remove
        </button>
      )}
    </div>
  ))
  if (extra) {
    return (
      <div className="mh-ticks mh-ticks--compact mh-extra" role="group" aria-label={label} id={id}>
        {rows}
        <button type="button" className="mh-tick mh-tick--bar" onClick={more}>
          <Adds>{add}</Adds>
        </button>
      </div>
    )
  }
  return (
    <div className="mh-cond__field" role="group" aria-labelledby={id}>
      <span className="mh-cond__fieldlabel" id={id}>
        {label}
      </span>
      {rows}
      <button type="button" className="mh-clear mh-cond__more" onClick={more}>
        <Adds>{add}</Adds>
      </button>
    </div>
  )
}
