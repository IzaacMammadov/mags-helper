/** A Sentencing Council guideline, linked: on an offence's head row —
 * where more than one can sit, the offence's own and any the matter raises in its own
 * right — and in the heading of a section that has an overarching guideline. Built in
 * one place, so that every one of them looks and behaves alike. */
export default function GuidelineLink({
  href,
  label,
  title,
}: {
  href: string
  label: string
  title?: string
}) {
  const last = label.lastIndexOf(' ') + 1
  return (
    <a
      className="mh-guideline"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={title}
    >
      {label.slice(0, last)}
      <span className="mh-guideline__last">
        {label.slice(last)}
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M7 17 17 7" />
          <path d="M8 7h9v9" />
        </svg>
      </span>
    </a>
  )
}
