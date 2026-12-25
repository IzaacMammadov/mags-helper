import { Chevron } from './Icons'

/** The header every collapsible section of a card uses. When closed, `todo` shows
 * a red dot to flag that the section still has questions waiting. */
export default function SectionToggle({
  label,
  open,
  onToggle,
  todo = false,
}: {
  label: string
  open: boolean
  onToggle: () => void
  /** Something in here is still unanswered. */
  todo?: boolean
}) {
  return (
    <button
      type="button"
      className="mh-ga__toggle"
      aria-expanded={open}
      onClick={onToggle}
    >
      <span
        className={'mh-ga__chev' + (open ? ' mh-ga__chev--open' : '')}
        aria-hidden="true"
      >
        <Chevron />
      </span>
      {label}
      {!open && todo && (
        <span
          className="mh-ga__todo"
          role="img"
          aria-label="Not filled in yet"
          title="Not filled in yet"
        />
      )}
    </button>
  )
}
