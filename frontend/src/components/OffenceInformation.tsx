import Law from './Law'
import SectionToggle from './SectionToggle'
import { useCollapseOn } from '../collapse'
import { useSaved } from '../saved'
import { maximumSaid } from '../maximum'
import { triedAs } from '../shopTheft'
import { LAW } from '../sentencingLaw'
import type { Offence } from '../types'

function YesNoTag({ value, invert = false }: { value: string; invert?: boolean }) {
  const v = (value || '').toUpperCase()
  if (v === 'Y') {
    return (
      <span className={`mh-tag ${invert ? 'mh-tag--red' : 'mh-tag--green'}`}>Yes</span>
    )
  }
  if (v === 'N') {
    return (
      <span className={`mh-tag ${invert ? 'mh-tag--green' : 'mh-tag--grey'}`}>No</span>
    )
  }
  return <span className="mh-muted">Not stated</span>
}

// Crown Court seriousness class descriptions (the raw "Offence Class" column).
// Only classes 1/2/3 are meaningful; "S" = summary (no Crown Court class).
const CROWN_COURT_CLASS: Record<string, string> = {
  '1': 'Normally heard by a High Court Judge, these are the most serious offences which include murder, manslaughter and treason.',
  '2': 'These are predominantly sexual offences and are usually heard by a Circuit Judge under the authority of the Presiding Judge.',
  '3': 'Includes all other offences not in class 1 or 2 and are normally tried by a Circuit Judge or Recorder.',
}

const hasText = (v: string) => Boolean(v && v.trim())
const isYesNo = (v: string) => ['Y', 'N'].includes((v || '').trim().toUpperCase())

/** The reference details for an offence, on any card that shows one. Renders
 * nothing when the CJS data carries none of them. */
export default function OffenceInformation({
  offence,
  collapseSignal = 0,
}: {
  offence: Offence
  collapseSignal?: number
}) {
  const [open, setOpen] = useSaved('information.open', false)
  useCollapseOn(collapseSignal, () => setOpen(false))

  // Build only the rows that have real content; drop anything blank or N/A.
  const rows: [string, React.ReactNode][] = []

  const maximum = maximumSaid({ ...offence, classification: triedAs(offence) })
  if (maximum) {
    rows.push([
      'Maximum penalty',
      <>
        <strong>{maximum}</strong>
        {offence.limits?.weeks51 && (
          <>
            {' '}
            (51 weeks’ custody once <Law href={LAW.cja281.href}>{LAW.cja281.text}</Law> is in force)
          </>
        )}
      </>,
    ])
  }
  if (hasText(offence.legislation)) rows.push(['Authority', offence.legislation])

  const cc = offence.offenceClass.trim().toUpperCase()
  if (CROWN_COURT_CLASS[cc]) {
    rows.push([
      'Crown Court class',
      <>
        <strong>Class {cc}</strong> — {CROWN_COURT_CLASS[cc]}
      </>,
    ])
  }

  if (isYesNo(offence.recordable))
    rows.push(['Recordable on PNC', <YesNoTag value={offence.recordable} />])
  if (hasText(offence.dvlaCode)) rows.push(['DVLA code', offence.dvlaCode])

  if (rows.length === 0) return null

  return (
    <div className="mh-ga">
      <SectionToggle
        label="Offence Information"
        open={open}
        onToggle={() => setOpen((o) => !o)}
      />
      {open && (
        <dl className="mh-details">
          {rows.map(([label, node]) => (
            <div className="mh-details__row" key={label}>
              <dt className="mh-details__key">{label}</dt>
              <dd className="mh-details__value">{node}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
