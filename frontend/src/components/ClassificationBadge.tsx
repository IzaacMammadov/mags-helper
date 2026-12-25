import type { Classification, ClassificationKind } from '../types'

// Simple inline icons (stroke-based, 18px) keyed by classification kind.
function Icon({ kind }: { kind: ClassificationKind }) {
  const common = {
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  }
  switch (kind) {
    case 'summary_non_imprisonable':
      // Single building — magistrates' court, no custody.
      return (
        <svg {...common}>
          <path d="M4 21h16" />
          <path d="M6 21V8l6-4 6 4v13" />
          <path d="M10 21v-5h4v5" />
        </svg>
      )
    case 'summary_imprisonable':
      // Padlock — summary but imprisonment is available.
      return (
        <svg {...common}>
          <rect x="5" y="11" width="14" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      )
    case 'either_way':
      // Fork — may be heard in either court.
      return (
        <svg {...common}>
          <path d="M6 3v6a3 3 0 0 0 3 3h6a3 3 0 0 1 3 3v6" />
          <path d="M3 6l3-3 3 3" />
          <path d="M15 18l3 3 3-3" />
        </svg>
      )
    case 'indictable':
      // Columned building — Crown Court.
      return (
        <svg {...common}>
          <path d="M3 21h18" />
          <path d="M3 10h18" />
          <path d="M5 6l7-3 7 3" />
          <path d="M6 10v11M10 10v11M14 10v11M18 10v11" />
        </svg>
      )
    default:
      // Info — breach / civil / enforcement / unknown.
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5" />
          <path d="M12 8h.01" />
        </svg>
      )
  }
}

export default function ClassificationBadge({
  classification,
  size = 'lg',
}: {
  classification: Classification
  size?: 'lg' | 'sm'
}) {
  const kind = classification.kind
  return (
    <span className={`mh-mot mh-mot--${kind} mh-mot--${size}`}>
      <Icon kind={kind} />
      <span>{classification.label}</span>
    </span>
  )
}
