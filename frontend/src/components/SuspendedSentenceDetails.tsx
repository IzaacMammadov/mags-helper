import Choice from './Choice'
import CustodialTermInput from './CustodialTermInput'
import OutcomeBox from './OutcomeBox'
import CrownOrderNotice, { imposedFor } from './CrownOrderNotice'
import SectionToggle from './SectionToggle'
import SsoArrangement from './SsoArrangement'
import { useCollapseOn } from '../collapse'
import { routeOf, SCH_16_PARA_11_2 } from '../orders'
import { useSaved } from '../saved'
import {
  formatTerm,
  ssoTermAsked,
  ssoTotal,
  SSO_COURTS,
  type SsoCourt,
  type SsoEntry,
  type SsoTerm,
} from '../sso'

/** The DOM id of the details, so the list of what is still missing can point at
 * them. */
export const SSO_DETAILS_TARGET = 'sso-details'

/** What is asked of the suspended sentence order itself, once and below every
 * offence it was imposed for: which court imposed it, the custodial term passed for
 * each offence, and — where there are several — how those terms run against one
 * another. Then what follows where that was the Crown Court.
 *
 * Under the offences rather than on any one of them, because none of it belongs to
 * one offence more than another. */
export default function SuspendedSentenceDetails({
  entries,
  onCourt,
  onTerm,
  onMove,
  collapseSignal = 0,
}: {
  /** The offences the order was imposed for. Never empty. */
  entries: SsoEntry[]
  onCourt: (court: SsoCourt) => void
  onTerm: (id: number, term: SsoTerm) => void
  onMove: (id: number, to: number | 'own') => void
  collapseSignal?: number
}) {
  const [open, setOpen] = useSaved('details.open', true)
  useCollapseOn(collapseSignal, () => setOpen(false))

  // The court is the order's, so every entry carries the same one.
  const court = entries[0].court
  const termsAsked = ssoTermAsked(entries[0])
  const several = entries.length > 1
  const route = routeOf(entries.map((e) => e.offence))
  const total = termsAsked ? ssoTotal(entries) : null
  const todo = court === null || (termsAsked && entries.some((e) => e.custodialTerm === null))

  return (
    <div className="mh-card mh-sso-details" id={SSO_DETAILS_TARGET}>
      <div className="mh-ga">
        <SectionToggle
          label="Suspended Sentence Details"
          open={open}
          onToggle={() => setOpen((o) => !o)}
          todo={todo}
        />
        {open && (
          <div className="mh-cd__court">
            <Choice
              id="sso-court"
              question="Was the Suspended Sentence Order imposed by a Magistrates’ Court or Crown Court?"
              options={SSO_COURTS}
              value={court}
              onChange={onCourt}
            />
            {/* Only once the court is known, and only where it was this court's own
                order: a Crown Court one is committed rather than dealt with, so its
                terms are never asked. */}
            {termsAsked &&
              entries.map((entry) => (
                <CustodialTermInput
                  key={entry.id}
                  id={`sso-term-${entry.id}`}
                  question={
                    several
                      ? `What is the Custodial Term imposed for ${entry.offence.title}?`
                      : 'What is the Custodial Term of the Suspended Sentence Order?'
                  }
                  value={entry.custodialTerm}
                  onChange={(term) => onTerm(entry.id, term)}
                />
              ))}
            {/* Only where there is something to arrange: more than one sentence. */}
            {termsAsked && several && <SsoArrangement entries={entries} onMove={onMove} />}
          </div>
        )}
      </div>

      {/* Outside the collapsible, so folding the questions away does not hide what
          they conclude. */}
      {/* The order's term, once every offence's is given: what they come to as they are served. */}
      {total && (
        <div className="mh-ga__outcomewrap">
          <OutcomeBox
            fields={[['Custodial term', total.sum ? formatTerm(total.sum) : total.parts.map(formatTerm).join(' + ')]]}
          />
        </div>
      )}
      {court === 'crown' && (
        <CrownOrderNotice
          title="Magistrates’ Courts cannot deal with breaches of Suspended Sentence Orders imposed by the Crown Court!"
          route={route}
          commits="the breach of SSO"
          under={{ text: 'Paragraph 11(2) of Schedule 16 of the Sentencing Act 2020', href: SCH_16_PARA_11_2 }}
          because={imposedFor('the SSO', entries.length, route)}
        />
      )}
    </div>
  )
}
