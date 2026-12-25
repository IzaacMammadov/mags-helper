import Choice from './Choice'
import CrownOrderNotice, { imposedFor } from './CrownOrderNotice'
import SectionToggle from './SectionToggle'
import { useCollapseOn } from '../collapse'
import { CO_COURTS, type CoCourt, type CoEntry } from '../community'
import { routeOf, SCH_10_PARA_24_2 } from '../orders'
import { useSaved } from '../saved'

/** What is asked of the community order itself, once and below every offence it was imposed for:
 * which court imposed it, and what follows where that was the Crown Court. */
export default function CommunityOrderDetails({
  entries,
  onCourt,
  collapseSignal = 0,
}: {
  /** The offences the order was imposed for. Never empty. */
  entries: CoEntry[]
  onCourt: (court: CoCourt) => void
  collapseSignal?: number
}) {
  const [open, setOpen] = useSaved('details.open', true)
  useCollapseOn(collapseSignal, () => setOpen(false))

  // The court is the order's, so every entry carries the same one.
  const { court } = entries[0]
  const route = routeOf(entries.map((e) => e.offence))

  return (
    <div className="mh-card mh-sso-details" id="co-details">
      <div className="mh-ga">
        <SectionToggle
          label="Community Order Details"
          open={open}
          onToggle={() => setOpen((o) => !o)}
          todo={court === null}
        />
        {open && (
          <div className="mh-cd__court">
            <Choice
              id="co-court"
              question="Was the Community Order imposed by a Magistrates’ Court or Crown Court?"
              options={CO_COURTS}
              value={court}
              onChange={onCourt}
            />
          </div>
        )}
      </div>

      {/* Outside the collapsible, so folding the question away does not hide what
          it concludes. */}
      {court === 'crown' && (
        <CrownOrderNotice
          title="Magistrates’ Courts cannot revoke/re-sentence Community Orders imposed by the Crown Court!"
          route={route}
          commits="the Community Order"
          under={{ text: 'Paragraph 24(2) of Schedule 10 of the Sentencing Act 2020', href: SCH_10_PARA_24_2 }}
          because={imposedFor('the Community Order', entries.length, route)}
        />
      )}
    </div>
  )
}
