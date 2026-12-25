import Choice from './Choice'
import CrownOrderNotice, { imposedFor } from './CrownOrderNotice'
import SectionToggle from './SectionToggle'
import {
  breachAnswered,
  CD_COURTS,
  type CdCourt,
  type CdEntry,
} from '../breaches'
import { useCollapseOn } from '../collapse'
import { cdDetailsTarget } from '../missing'
import { routeOf, SCH_2_PARA_5_4 } from '../orders'
import { useSaved } from '../saved'

/** What is asked of the conditional discharge itself, once and below every offence it was imposed
 * for: which court ordered it, and what follows where that was the Crown Court. */
export default function ConditionalDischargeDetails({
  id,
  entries,
  onCourt,
  collapseSignal = 0,
}: {
  /** The discharge's own. */
  id: number
  /** The offences it was imposed for. Never empty. */
  entries: CdEntry[]
  onCourt: (court: CdCourt) => void
  collapseSignal?: number
}) {
  const [open, setOpen] = useSaved('details.open', true)
  useCollapseOn(collapseSignal, () => setOpen(false))

  // It is the order's, so every entry carries the same one.
  const { court } = entries[0]
  const route = routeOf(entries.map((e) => e.offence))

  return (
    <div className="mh-card mh-sso-details" id={cdDetailsTarget(id)}>
      <div className="mh-ga">
        <SectionToggle
          label="Conditional Discharge Details"
          open={open}
          onToggle={() => setOpen((o) => !o)}
          todo={!breachAnswered(entries[0])}
        />
        {open && (
          <div className="mh-cd__court">
            <Choice
              id={`cd-court-${id}`}
              question="Was the conditional discharge ordered in the Magistrates’ Court or the Crown Court?"
              options={CD_COURTS}
              value={court}
              onChange={onCourt}
            />
          </div>
        )}
      </div>

      {/* Outside the collapsible, so folding the questions away does not hide what
          they conclude. */}
      {court === 'crown' && (
        <CrownOrderNotice
          title="Magistrates’ Courts cannot re-sentence Conditional Discharges imposed by the Crown Court!"
          route={route}
          commits="the breach of Conditional Discharge"
          under={{ text: 'Paragraph 5(4) of Schedule 2 of the Sentencing Act 2020', href: SCH_2_PARA_5_4 }}
          because={imposedFor('the Conditional Discharge', entries.length, route)}
        />
      )}
    </div>
  )
}
