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
import { madeByCrown, routeOf, SCH_2_PARA_5_4, type CrownFooting } from '../orders'
import { useSaved } from '../saved'

/** What is asked of the conditional discharge itself, once and below every offence it was imposed
 * for: which court imposed it, and what follows where that was the Crown Court. */
export default function ConditionalDischargeDetails({
  id,
  entries,
  onCourt,
  footing,
  collapseSignal = 0,
}: {
  /** The discharge's own. */
  id: number
  /** The offences it was imposed for. Never empty. */
  entries: CdEntry[]
  onCourt: (court: CdCourt) => void
  footing: CrownFooting
  collapseSignal?: number
}) {
  const [open, setOpen] = useSaved('details.open', true)
  useCollapseOn(collapseSignal, () => !breachAnswered(entries[0]) || setOpen(false))

  // It is the order's, so every entry carries the same one.
  const { court } = entries[0]
  const route = routeOf(entries.map((e) => e.offence))
  const notice = court === 'crown' && (
    <CrownOrderNotice
      title="Magistrates’ Courts cannot re-sentence Conditional Discharges imposed by the Crown Court!"
      route={route}
      commits="the breach of Conditional Discharge"
      under={{ text: 'Paragraph 5(4) of Schedule 2 of the Sentencing Act 2020', href: SCH_2_PARA_5_4 }}
      because={imposedFor('the Conditional Discharge', entries.length, route)}
      footing={footing}
    />
  )
  // The offences have settled which court it was, and so there is nothing to ask.
  if (madeByCrown(entries.map((e) => e.offence)))
    return (
      <div className="mh-card mh-sso-details" id={cdDetailsTarget(id)}>
        {notice}
      </div>
    )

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
              question="Was the Conditional Discharge imposed by a Magistrates’ Court or the Crown Court?"
              options={CD_COURTS}
              value={court}
              onChange={onCourt}
            />
          </div>
        )}
      </div>

      {/* Outside the collapsible, so folding the questions away does not hide what
          they conclude. */}
      {notice}
    </div>
  )
}
