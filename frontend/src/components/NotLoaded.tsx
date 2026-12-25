import { couldNotLoad, type Late } from '../tables'

/** In place of what a box looks things up in, until it has come: that it is on its way, or that it could not
 * be had. */
export default function NotLoaded({ file, what }: { file: Late; what: string }) {
  if (!couldNotLoad(file)) return <p className="mh-hint mh-cond__note">Loading {what}…</p>
  return (
    <div className="mh-notice mh-pick__settles" role="alert">
      <p className="mh-notice__title">
        <span aria-hidden="true">⚠</span>
        <span>The {what} could not be loaded. Check the internet connection and try again.</span>
      </p>
    </div>
  )
}
