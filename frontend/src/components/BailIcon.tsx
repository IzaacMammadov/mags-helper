/** The risks a condition of bail may guard against, and the conditions themselves, each as a
 * line drawing in the manner of the scales beside a citation. */
/** A pound sign centred on a point, its line kept to one thickness at any size. */
function Pound({ x, y, scale, width }: { x: number; y: number; scale: number; width: number }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${scale})`}
      strokeWidth={width / scale}
      d="M2.4-2.3C2.2-3.5 1.3-4 .4-4-.9-4-1.6-3.1-1.6-1.9-1.6-.5-.9.3-.9 1.7-.9 2.8-1.5 3.5-2.5 4H2.7M-2.5.3H1.2"
    />
  )
}

const PATHS = {
  // A door, and someone gone through it.
  surrender: <path d="M13 4H5v16h8M10 12h11M17 8l4 4-4 4" />,
  // Handcuffs: the locks solid, the chain in links, and one cuff open. Turned over, so the chain hangs
  // beneath the cuffs.
  offend: (
    <g transform="matrix(1 0 0 -1 0 24)">
      <circle cx="6.2" cy="16" r="4.6" />
      <path d="M15.6 12.2a4.6 4.6 0 1 0 6.2 2.2" />
      <path d="M6.2 9.2C6.2 5 9 3.6 11.7 5.4S17.2 6 17.2 9.2" strokeDasharray="2.2 2.3" />
      <path
        d="M4.1 9.1h4.2a.9.9 0 0 1 .9.9v1.2a.9.9 0 0 1-.9.9H4.1a.9.9 0 0 1-.9-.9V10a.9.9 0 0 1 .9-.9zM15.1 9.1h4.2a.9.9 0 0 1 .9.9v1.2a.9.9 0 0 1-.9.9h-4.2a.9.9 0 0 1-.9-.9V10a.9.9 0 0 1 .9-.9z"
        fill="currentColor"
        stroke="none"
      />
    </g>
  ),
  // Something said to a witness.
  interfere: <path d="M4 5h16v11h-9l-4 4v-4H4zM8 9h8M8 12h5" />,
  // A shield.
  protection: <path d="M12 3l8 3v6c0 4.5-3.3 7.6-8 9-4.7-1.4-8-4.5-8-9V6z" />,
  // A report.
  reports: <path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6" />,
  // Two people meeting.
  interview: (
    <path d="M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5M16 11a2.5 2.5 0 1 0 0-5M16.5 14c2.8 0 5 1.9 5 5" />
  ),
  // A house.
  residence: <path d="M3.5 11L12 4l8.5 7M6 9.5V20h12V9.5M10 20v-6h4v6" />,
  // A clock.
  curfew: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2" />,
  // A police car, head on, with its lights flashing.
  reporting: (
    <>
      <path d="M5 12l1.8-4.5h10.4L19 12M4 12h16v6H4zM6 18v2M18 18v2M5.5 3.5L4 2.5M18.5 3.5l1.5-1M10.5 15h3" />
      <path
        d="M9 3.5h6v2.3H9zM7.3 16.1a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2zM16.7 16.1a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2z"
        fill="currentColor"
        stroke="none"
      />
    </>
  ),
  // A person, crossed out.
  contact: <path d="M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16.5 7l4.5 4.5M21 7l-4.5 4.5" />,
  // No entry.
  exclusion: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.7 5.7l12.6 12.6" />,
  // A passport.
  travel: <path d="M5 3h14v18H5zM12 13.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM8.5 10h7M9 17.5h6" />,
  // A clipboard, with what is on it done.
  drugs: <path d="M9 3h6v3.5H9zM9 4.8H5.5V21h13V4.8H15M8.8 13.6l2.3 2.3 4.2-4.4" />,
  // A stethoscope.
  examination: (
    <path d="M7 3H5v5.5a4 4 0 0 0 8 0V3h-2M9 12.5V15a5 5 0 0 0 10 0v-2.2M19 12.8a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />
  ),
  // A padlock.
  lock: <path d="M6 11h12v9.5H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11" />,
  // A signal.
  monitoring: <path d="M12 13.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7M5.6 18.4a9 9 0 0 1 0-12.8M18.4 5.6a9 9 0 0 1 0 12.8" />,
  // A pen, for a requirement in the court's own words.
  other: <path d="M4 16.5L15.5 5l3.5 3.5L7.5 20H4zM13 7.5l3.5 3.5M12 20h8" />,
  // Someone who stands to pay: a person, and a pound coin.
  surety: (
    <>
      <path d="M8.5 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-3.6 2.7-6 6-6 .9 0 1.7.2 2.4.5" />
      <circle cx="17" cy="16" r="5.3" />
      <Pound x={17} y={16} scale={0.68} width={1.5} />
    </>
  ),
  // Money handed over: a bag of it.
  security: (
    <>
      <path d="M9 7.5L7 3.5h10L15 7.5M9 7.5h6c3.5 2.5 5.5 6 5.5 9 0 3-2 4.5-4.5 4.5H8c-2.5 0-4.5-1.5-4.5-4.5 0-3 2-6.5 5.5-9z" />
      <Pound x={12} y={14.3} scale={0.85} width={1.6} />
    </>
  ),
}

export type BailIconName = keyof typeof PATHS

export default function BailIcon({ name }: { name: BailIconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  )
}
