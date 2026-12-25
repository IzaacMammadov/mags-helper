import { Children } from 'react'

/** A reference to a piece of legislation, marked out from the prose around it.
 *
 * Every provision the tool cites goes through this, so they all look alike and are
 * told apart at a glance from ordinary links: a pair of scales, then the citation.
 * It takes the colour of whatever panel it sits in, so it belongs to a warning or
 * a result rather than cutting across it.
 *
 * With an href it is a link to the provision, opened in a new tab so the bench
 * does not lose its place; without one it is the same mark on plain text.
 *
 * A judgment that cannot be read online is `unavailable`: marked in red, saying so when
 * pointed at or reached by keyboard, and leading nowhere. */
export default function Law({
  href,
  unavailable = false,
  children,
}: {
  href?: string
  unavailable?: boolean
  children: React.ReactNode
}) {
  const body = withIcon(children)
  if (unavailable) {
    return (
      <span className="mh-law mh-law--unavailable" tabIndex={0}>
        {body}
        <span className="mh-law__tip" role="tooltip">
          Judgment not publicly available
        </span>
      </span>
    )
  }
  return href ? (
    <a className="mh-law" href={href} target="_blank" rel="noopener noreferrer">
      {body}
    </a>
  ) : (
    <span className="mh-law">{body}</span>
  )
}

/** The icon, bound to the first word of the citation so a line break can never
 * leave the scales stranded at the end of one line and the citation on the next. */
function withIcon(children: React.ReactNode): React.ReactNode {
  const parts = Children.toArray(children)
  const plain = parts.every((p) => typeof p === 'string' || typeof p === 'number')
  if (!plain) {
    return (
      <>
        <Scales />
        {children}
      </>
    )
  }
  const text = parts.join('').trim()
  const cut = text.indexOf(' ')
  const first = cut === -1 ? text : text.slice(0, cut)
  const rest = cut === -1 ? '' : text.slice(cut)
  return (
    <>
      <span className="mh-law__lead">
        <Scales />
        {first}
      </span>
      {rest}
    </>
  )
}

function Scales() {
  return (
    <svg
      className="mh-law__icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 4v16M8 20h8M5 7h14" />
      <path d="M5 7l-3 7a3 3 0 0 0 6 0z" />
      <path d="M19 7l-3 7a3 3 0 0 0 6 0z" />
    </svg>
  )
}
