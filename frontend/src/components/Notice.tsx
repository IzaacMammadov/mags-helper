/** The orange box in which the page explains what can, must or should be done: one bold line, over what
 * it bears on, with what follows from it where that needs saying and a button to do it where the page can. */
export default function Notice({
  children,
  more,
  action,
}: {
  children: React.ReactNode
  more?: React.ReactNode
  action?: { label: string; onClick: () => void }
}) {
  return (
    <div className="mh-notice" role="status">
      <p className="mh-notice__title">
        <span aria-hidden="true">⚠</span>
        <span>{children}</span>
      </p>
      {more && <p>{more}</p>}
      {action && (
        <button type="button" className="mh-yn__btn mh-notice__action" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  )
}
