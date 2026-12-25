import GuidelineLink from './GuidelineLink'
import ClassificationBadge from './ClassificationBadge'
import { borrowed, goesByGeneral } from '../analogous'
import { listed, tallied } from '../committal'
import { GENERAL_GUIDELINE } from '../guidance'
import { triedAs } from '../shopTheft'
import type { Offence } from '../types'

/** The head every offence entry shares: what the matter is and the offence's title
 * on the left; its code, mode of trial and guideline links on the right, wrapping
 * under the title where they do not fit beside it. Remove stands apart from all of
 * them, in the head's top right corner however the rest wraps. */
export default function OffenceHead({
  offence,
  also = [],
  badge,
  tag,
  titleNote,
  heading: Heading = 'h2',
  guideline = false,
  guidelineLabel = 'View sentencing guideline',
  extraGuideline,
  onRemove,
  removeLabel,
}: {
  offence: Offence
  /** The rest of them, where the one matter is of several offences. */
  also?: Offence[]
  /** How this offence is referred to, e.g. "Charge 2" / "Conviction during CD". */
  badge?: string
  /** Appended to the title in brackets, e.g. "Original Offence" — what the offence
   * is to the matter, rather than part of the offence's own name. */
  titleNote?: string
  /** An extra status chip, e.g. "No separate penalty". */
  tag?: string
  /** Level for the title, so it fits the surrounding document outline. */
  heading?: 'h2' | 'h3'
  /** Show the Sentencing Council link: to the offence's own guideline, or where it has none to the General one and
   * whichever it is sentenced by for an analogous offence. */
  guideline?: boolean
  /** What to call that link, where a card carries a second one and the two have to
   * be told apart. */
  guidelineLabel?: string
  /** A further guideline the matter raises in its own right, rather than one for the
   * offence — e.g. the breach guideline for a suspended sentence order. */
  extraGuideline?: { label: string; href: string }
  onRemove?: () => void
  removeLabel?: string
}) {
  const all = [offence, ...also]
  // Each could have its own, and which is which could not be told.
  const classification = also.length === 0 ? triedAs(offence) : null
  const analogous = borrowed(offence)

  return (
    <div className="mh-card__head">
      <div className="mh-card__info">
      <div className="mh-card__main">
        {badge && <span className="mh-charge-badge">{badge}</span>}
        <Heading className="mh-card__title">
          {listed(tallied(all.map((o) => o.title)))}
          {titleNote && <span className="mh-card__titlenote"> ({titleNote})</span>}
        </Heading>
      </div>
      <div className="mh-card__meta">
          {[...new Set(all.map((o) => o.code))].map((code) => (
            <span className="mh-code-badge" key={code}>{code}</span>
          ))}
          {tag && <span className="mh-tag mh-tag--grey">{tag}</span>}
          {classification && <ClassificationBadge classification={classification} />}
          {guideline && offence.guidelineUrl && (
            <GuidelineLink
              href={offence.guidelineUrl}
              label={guidelineLabel}
              title={offence.guidelineName}
            />
          )}
          {guideline && goesByGeneral(offence) && <GuidelineLink href={GENERAL_GUIDELINE} label="View General guideline" />}
          {guideline && analogous && (
            <GuidelineLink href={analogous.url} label="View analogous guideline" title={analogous.label} />
          )}
          {extraGuideline && (
            <GuidelineLink href={extraGuideline.href} label={extraGuideline.label} />
          )}
      </div>
      </div>
      {onRemove && (
        <button
          type="button"
          className="mh-remove"
          onClick={onRemove}
          aria-label={removeLabel}
        >
          Remove
        </button>
      )}
    </div>
  )
}
