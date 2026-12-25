/** The page's own marks, drawn at one weight and in the colour of the words they stand by, so that none depends on
 * how a typeface would draw it. Those that are written into the text of a notice or a tick box are in the
 * stylesheet, drawn the same. */
function Mark({ size = 16, weight = 2.25, children }: { size?: number; weight?: number; children: React.ReactNode }) {
  return (
    <svg
      className="mh-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

/** Points along the line while something is folded away. */
export const Chevron = () => (
  <Mark>
    <path d="m9 5 7 7-7 7" />
  </Mark>
)

export const Plus = () => (
  <Mark>
    <path d="M12 5v14M5 12h14" />
  </Mark>
)

/** An i in a ring, drawn thinner than the rest: there is one beside nearly every factor. */
export const Info = () => (
  <Mark size={18} weight={1.75}>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 11.25v5.5M12 7.5v.01" />
  </Mark>
)

export const Moon = () => (
  <Mark>
    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
  </Mark>
)

export const Sun = () => (
  <Mark>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
  </Mark>
)

/** A label that adds something: its plus drawn, and not written. */
export function Adds({ children }: { children: string }) {
  return (
    <>
      <Plus />
      <span>{children.replace(/^\+ /, '')}</span>
    </>
  )
}
