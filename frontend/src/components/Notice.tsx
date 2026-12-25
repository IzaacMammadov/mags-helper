/** The orange box in which the page explains what can, must or should be done: one bold line, over what
 * it bears on, with what follows from it where that needs saying and a button to do it where the page can. */
export default function Notice({
  id,
  children,
  more,
  action,
}: {
  /** Where something is waited on that is put right here. */
  id?: string
  children: React.ReactNode
  more?: React.ReactNode
  action?: { label: string; onClick: () => void }
}) {
  return (
    <div className="mh-notice" role="status" id={id}>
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
