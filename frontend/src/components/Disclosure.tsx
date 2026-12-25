import { useState } from 'react'
import { Chevron } from './Icons'

/** A panel of standing reference above the charges, folded away until it is wanted.
 * Closed to begin with: it is there to be consulted, not to be read past. */
export default function Disclosure({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(false)

  return (
    <div className="mh-panel">
      <button
        type="button"
        className="mh-panel__toggle"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className={'mh-ga__chev' + (open ? ' mh-ga__chev--open' : '')} aria-hidden="true">
          <Chevron />
        </span>
        {title}
      </button>

      {open && <div className="mh-panel__body">{children}</div>}
    </div>
  )
}
