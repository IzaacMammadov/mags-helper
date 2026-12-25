import Law from './Law'
import BailIcon from './BailIcon'
import TickList from './TickList'
import { LAW, type Cite, type QuestionId, type Together } from '../bailLaw'

/** A provision, cited in the page's one way of citing them. */
export function Cited({ cite }: { cite: Cite }) {
  return <Law href={cite.href}>{cite.text}</Law>
}

/** The DOM id a question carries, so the list of what is still missing can point
 * at it. */
export const questionTarget = (id: string) => `bail-q-${id}`

/** Said wherever more than one answer may be ticked. */
export const SELECT_ALL = 'Select all that apply.'

export interface Option {
  value: string
  label: string
  icon?: React.ReactNode
}

const YES_NO: Option[] = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
]

/** Of a question with any number of answers: the one that rules out the others. */
export const NONE = 'no'

/** The answers to such a question once one is ticked or unticked, joined by commas:
 * empty where nothing is ticked, which leaves the question unanswered. */
function toggled(value: string | null, key: string): string {
  const chosen = (value ?? '').split(',').filter(Boolean)
  if (chosen.includes(key)) return chosen.filter((k) => k !== key).join(',')
  return key === NONE ? NONE : [...chosen.filter((k) => k !== NONE), key].join(',')
}

/** One question put to the bench: what is asked, the provision it comes from, and
 * the answers it can have.
 *
 * In the same idiom as every other question on the site — a bold label and a row of
 * choose-one buttons — with the statute's own words as the question wherever it has
 * words for it, and where they come from underneath. */
export function Ask({
  id,
  question,
  hint,
  options = YES_NO,
  many = false,
  value,
  onChange,
}: {
  id: string
  question: React.ReactNode
  /** A line under it. */
  hint?: React.ReactNode
  options?: Option[]
  /** Any number of the options may be chosen, or else none of them. */
  many?: boolean
  value: string | null
  onChange: (value: string) => void
}) {
  const labelId = `${questionTarget(id)}-label`
  return (
    <div className="mh-ask" id={questionTarget(id)}>
      <p className="mh-label" id={labelId}>
        {question}
      </p>
      {hint && <p className="mh-hint">{hint}</p>}
      {many && <p className="mh-hint">{SELECT_ALL}</p>}
      {many && (
        <TickList
          compact
          labelledBy={labelId}
          items={options.map((o) => ({ key: o.value, label: o.label, icon: o.icon }))}
          none={{ key: NONE, label: 'None of the above' }}
          selected={(value ?? '').split(',').filter(Boolean)}
          onToggle={(key) => onChange(toggled(value, key))}
        />
      )}
      {!many && (
      <div className="mh-yn mh-yn--wrap" role="radiogroup" aria-labelledby={labelId}>
        {options.map((o) => (
          <button
            type="button"
            key={o.value}
            role="radio"
            aria-checked={value === o.value}
            className={'mh-yn__btn' + (value === o.value ? ' mh-yn__btn--on' : '')}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
      )}
    </div>
  )
}

/** One question asked of several things, with an answer to each: the question once, and then each
 * thing beside its own Yes and No. */
export function AskEach({
  ids,
  answers,
  onChange,
}: {
  ids: Together[]
  answers: Partial<Record<QuestionId, string>>
  onChange: (id: QuestionId, value: string) => void
}) {
  const stem = 'bail-q-believed-label'
  return (
    <div className="mh-ask mh-ask--each">
      <p className="mh-label" id={stem}>
        {GROUNDS}:
      </p>
      <ul className="mh-each">
        {ids.map((id) => {
          const labelId = `${questionTarget(id)}-label`
          return (
            <li className="mh-each__row" id={questionTarget(id)} key={id}>
              <div className="mh-each__label">
                <span id={labelId}>{WOULD_ASKED[id]}</span>
                {UNDER[id] && <p className="mh-hint">{UNDER[id]}</p>}
              </div>
              <div className="mh-yn" role="radiogroup" aria-labelledby={`${stem} ${labelId}`}>
                {YES_NO.map((o) => (
                  <button
                    type="button"
                    key={o.value}
                    role="radio"
                    aria-checked={answers[id] === o.value}
                    className={'mh-yn__btn' + (answers[id] === o.value ? ' mh-yn__btn--on' : '')}
                    onClick={() => onChange(id, o.value)}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const FLA_62: Cite = {
  text: 'Section 62 of the Family Law Act 1996',
  href: 'https://www.legislation.gov.uk/ukpga/1996/27/section/62',
}

/** The test nearly every exception turns on, in the Act's words. */
const IF_RELEASED = 'if released on bail (whether subject to conditions or not)'
const GROUNDS = `Are there substantial grounds for believing that the Defendant, ${IF_RELEASED}, would`

/** The things asked about together, each ending that question. */
const WOULD_ASKED: Record<Together, React.ReactNode> = {
  riskSurrender: 'fail to surrender to custody?',
  riskOffend: 'commit an offence while on bail?',
  riskInterfere:
    'interfere with witnesses or otherwise obstruct the course of justice, whether in relation to themselves or any other person?',
  riskAssociated: (
    <>
      commit an offence while on bail by engaging in conduct that would, or would be likely to, cause
      physical or mental injury to an associated person, or cause an associated person to fear physical or
      mental injury?
    </>
  ),
}

/** What is said under one of them, whether it is asked with the others or alone. */
const UNDER: Partial<Record<Together, React.ReactNode>> = {
  riskAssociated: (
    <>
      “Associated person” is defined in <Cited cite={FLA_62} />.
    </>
  ),
}

/** One of them where it is the only one asked. */
const together = (id: Together): React.ReactNode => (
  <>
    {GROUNDS} {WOULD_ASKED[id]}
  </>
)

interface Wording {
  /** The question in a few words, for the list of what is still unanswered. */
  short: string
  question: React.ReactNode
  hint?: React.ReactNode
  options?: Option[]
  many?: boolean
}

/** How each question is put. */
export function wording(
  id: QuestionId,
  context: { onBailOf: string; failure: string },
): Wording {
  switch (id) {
    case 's25Offence':
      return {
        short: 'whether the sexual activity was caused',
        question: 'Was the sexual activity involving penetration caused, and not only incited?',
      }
    case 's25Previous':
      return {
        short: 'previous convictions for homicide or rape',
        question: (
          <>
            Has the Defendant previously been convicted of murder, attempted murder, manslaughter, rape,
            assault by penetration or another penetrative sexual offence listed in{' '}
            <Cited cite={LAW.cjpoa25} />?
          </>
        ),
      }
    case 's25Exceptional':
      return {
        short: 'exceptional circumstances',
        question:
          'Are there exceptional circumstances which justify granting bail?',
      }
    case 'nrp':
      return {
        short: 'the prospect of an immediate custodial sentence',
        question: 'Is there a real prospect of an immediate custodial sentence?',
        // The Act asks whether there is no such prospect, and the answer is held as it asks.
        options: [
          { value: 'no', label: 'Yes' },
          { value: 'yes', label: 'No' },
        ],
      }
    case 'riskSurrender':
      return {
        short: 'failing to surrender',
        question: together('riskSurrender'),
      }
    case 'riskOffend':
      return {
        short: 'offending on bail',
        question: together('riskOffend'),
      }
    case 'riskInterfere':
      return {
        short: 'interfering with witnesses',
        question: together('riskInterfere'),
      }
    case 'riskAssociated':
      return {
        short: 'injury to an associated person',
        question: together('riskAssociated'),
        hint: UNDER.riskAssociated,
      }
    case 'onBailAtOffence':
      return {
        short: 'being on bail at the date of the offence',
        question: `Was the Defendant on bail in criminal proceedings on the date of ${context.onBailOf}?`,
      }
    case 'arrestedS7':
      return {
        short: 'an arrest for not surrendering to bail or breaching bail conditions',
        question:
          'Having been released on bail in, or in connection with, these proceedings, has the Defendant been arrested for not surrendering to bail or breaching bail conditions?',
      }
    case 'failedBefore':
      return {
        short: 'a previous failure to surrender',
        question:
          'Has the Defendant previously failed to surrender to custody when on bail in criminal proceedings?',
      }
    case 'surrenderInView':
      return {
        short: 'failing to surrender again',
        question: `Do you believe, in view of ${context.failure}, that the Defendant, ${IF_RELEASED}, would fail to surrender to custody?`,
      }
    case 'ownProtection':
      return {
        short: 'custody for the Defendant’s own protection',
        question:
          'Should the Defendant be kept in custody for their own protection?',
      }
    case 'servingSentence':
      return {
        short: 'serving a sentence',
        question: 'Is the Defendant in custody serving a sentence?',
      }
    case 'insufficientInfo':
      return {
        short: 'insufficient information',
        question:
          'Has there been too little time since the proceedings began to obtain sufficient information to decide on bail?',
      }
    case 'reportsImpracticable':
      return {
        short: 'the inquiries or report',
        question:
          'Would it be impracticable to complete the inquiries or make the report without keeping the Defendant in custody?',
      }
    case 'drugSample':
      return {
        short: 'a Class A drug sample',
        question:
          'Has a sample taken from the Defendant revealed the presence in their body of a specified Class A drug?',
      }
    case 'drugLinked':
      return {
        short: 'the drug’s connection with the offence',
        question:
          'Are there substantial grounds for believing that the Defendant’s misuse of a specified Class A drug caused or contributed to the offence, or that the offence was motivated wholly or partly by their intended misuse of one?',
      }
    case 'drugArrangements':
      return {
        short: 'assessment arrangements',
        question:
          'Have you been notified by the Secretary of State that arrangements for relevant assessments or follow-up have been made, and has that notice not been withdrawn?',
      }
    case 'drugAgrees':
      return {
        short: 'whether the Defendant agrees to an assessment',
        question:
          'Does the Defendant agree to undergo the relevant assessment and participate in any follow-up proposed?',
      }
    case 'drugNoRisk':
      return {
        short: 'the risk of offending on bail',
        question:
          'Is there a significant risk of the Defendant committing an offence while on bail (whether subject to conditions or not)?',
        // The Act asks whether there is no such risk, and the answer is held as it asks.
        options: [
          { value: 'no', label: 'Yes' },
          { value: 'yes', label: 'No' },
        ],
      }
    case 'withhold':
      return {
        short: 'whether bail is granted',
        question: 'Do you grant bail to the Defendant or remand into custody?',
        // The answer is still whether bail is withheld, so the engine reads it as
        // before; only the wording is the bench's choice between the two.
        options: [
          { value: 'no', label: 'Grant Bail' },
          { value: 'yes', label: 'Remand into Custody' },
        ],
      }
    case 'grantDiscretion':
      return {
        short: 'whether bail is granted',
        question: 'Do you grant bail to the Defendant or remand into custody?',
        options: [
          { value: 'yes', label: 'Grant Bail' },
          { value: 'no', label: 'Remand into Custody' },
        ],
      }
    case 'conditionsNeeded':
      return {
        short: 'the risks that would justify conditions of bail',
        // Section 3(6) asks whether a condition is necessary for one of its purposes, with or
        // without the right to bail; Sharkey says what risk is enough. Each risk is one
        // of those purposes put the other way round. The same six are asked
        // about either way: paragraph 8(1) of Part I restates four of them where there is
        // the right to bail, and expressly leaves section 3(6)(d) and (e) standing.
        question: (
          <>
            Under{' '}
            <Law unavailable>R v Mansfield Justices ex parte Sharkey [1985] QB 613</Law>, is there
            a “real and not a fanciful risk of”:
          </>
        ),
        many: true,
        options: [
          { value: 'surrender', label: 'Failure to surrender to custody', icon: <BailIcon name="surrender" /> },
          { value: 'offend', label: 'An offence being committed on bail', icon: <BailIcon name="offend" /> },
          { value: 'interfere', label: 'Interference with witnesses or obstruction of justice', icon: <BailIcon name="interfere" /> },
          { value: 'protection', label: 'Harm to the Defendant', icon: <BailIcon name="protection" /> },
          { value: 'reports', label: 'Unavailability for inquiries or a report', icon: <BailIcon name="reports" /> },
          { value: 'interview', label: 'Failure to attend an interview with a legal representative', icon: <BailIcon name="interview" /> },
        ],
      }
  }
}
