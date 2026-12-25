import type { Belief, GroundFound, Part } from './bailLaw'
import type { Purpose } from './bailConditions'

// Why bail is refused, or granted on conditions, as it is said to the Defendant: the exceptions found, and the
// reasons the bench picks from. The words are the Judicial College's where its remand pronouncements have them;
// the other reasons follow paragraph 9 of Part 1 of Schedule 1 to the Bail Act 1976 and what the Crown
// Prosecution Service lists as bearing on bail. Each reason completes "because".

/** What a reason may be given for: anything the Defendant is believed to be going to do, whether bail is refused
 * for it or granted on conditions which guard against it; and custody for their own protection. */
type Feared = Belief | Purpose

interface Reason {
  value: string
  say: string
  /** Where bail is being decided on several offences. */
  many?: string
}

const SHARED: Reason[] = [
  {
    value: 'seriousness',
    say: 'of the nature and seriousness of the offence and how you might be dealt with for it',
    many: 'of the nature and seriousness of the offences and how you might be dealt with for them',
  },
  { value: 'record', say: 'of your criminal record and personal background and character' },
  { value: 'bail', say: 'you have not complied with previous grants of bail' },
  { value: 'evidence', say: 'of the strength of the evidence against you' },
  { value: 'orders', say: 'you have not complied with previous court orders' },
]
const ABODE: Reason = { value: 'abode', say: 'you have no fixed abode' }
const ABROAD: Reason = { value: 'abroad', say: 'you have links abroad and could leave the country' }
const ON_BAIL: Reason = {
  value: 'onBail',
  say: 'you were already on bail at the time of the offence',
  many: 'you were already on bail at the time of at least one of the offences',
}
const OFFENDING: Reason[] = [
  ON_BAIL,
  {
    value: 'underOrder',
    say: 'you were subject to a court order or on licence at the time of the offence',
    many: 'you were subject to a court order or on licence at the time of at least one of the offences',
  },
  { value: 'similar', say: 'you have previous convictions for similar offences' },
  { value: 'drugs', say: 'you have a history of offending linked to drugs or alcohol' },
  { value: 'threats', say: 'you have threatened to commit offences' },
]
const APPROACHED: Reason = { value: 'approached', say: 'you have already contacted or threatened a witness in the case' }
const PROTECTION: Reason[] = [
  { value: 'saidHarm', say: 'you have said that you will harm yourself or take your own life' },
  { value: 'triedHarm', say: 'you have recently tried to harm yourself or take your own life' },
  { value: 'unwell', say: 'you are seriously mentally unwell and cannot keep yourself safe' },
  { value: 'noBed', say: 'you need treatment in hospital and no bed is available yet' },
  { value: 'medication', say: 'you are not taking the medication you need to stay well' },
  { value: 'threatened', say: 'others have threatened to harm you' },
  { value: 'attacked', say: 'you have recently been attacked and may be attacked again' },
  {
    value: 'reprisals',
    say: 'there is a risk of reprisals against you because of the offence',
    many: 'there is a risk of reprisals against you because of the offences',
  },
  { value: 'coAccused', say: 'you are at risk from others involved in the case' },
  { value: 'gang', say: 'you are at risk from a gang or from people to whom you owe money' },
  { value: 'exploited', say: 'there are signs that you are being exploited or controlled by others' },
  { value: 'abused', say: 'you are at risk of abuse from someone you live with' },
  { value: 'drugLife', say: 'your use of drugs or alcohol is putting your life at risk' },
  { value: 'withdrawal', say: 'you need medical supervision while you withdraw from drugs or alcohol' },
  { value: 'noCare', say: 'you cannot look after yourself and have no one to help you' },
  { value: 'nowhere', say: 'you have nowhere safe to go' },
]
const APPOINTMENTS: Reason[] = [
  { value: 'noContact', say: 'you cannot easily be contacted' },
  { value: 'drugsKeep', say: 'your use of drugs or alcohol means that you are unlikely to keep appointments' },
  ABODE,
]

const REASONS: Record<Feared, { reasons: Reason[]; example: string }> = {
  surrender: {
    reasons: [
      ...SHARED,
      ABODE,
      { value: 'ties', say: 'you have few ties to the community' },
      ABROAD,
      { value: 'false', say: 'you have given false details about who you are or where you live' },
      { value: 'evade', say: 'you tried to avoid being arrested' },
    ],
    example: 'e.g. you were found hiding when the police came to arrest you',
  },
  offend: { reasons: [...SHARED, ...OFFENDING], example: 'e.g. you have no lawful income' },
  interfere: {
    reasons: [
      ...SHARED,
      { value: 'knowsWitness', say: 'you know a witness in the case and how to contact them' },
      APPROACHED,
      { value: 'interfered', say: 'you have interfered with witnesses before' },
      { value: 'atLarge', say: 'others who may have been involved have not yet been found' },
      { value: 'evidenceOut', say: 'there is evidence still to be found, which you could hide or destroy' },
    ],
    example: 'e.g. you work with the main witness',
  },
  associated: {
    reasons: [
      ...SHARED,
      ...OFFENDING,
      { value: 'violence', say: 'you have a history of violence or threats towards a partner or family member' },
      { value: 'returning', say: 'you would be returning to live with or near the person at risk' },
    ],
    example: 'e.g. you have gone to their home since your arrest',
  },
  protection: { reasons: PROTECTION, example: 'e.g. you have been told that you will be attacked if you go home' },
  reports: {
    reasons: [
      { value: 'missedReport', say: 'you have missed appointments for a report before' },
      { value: 'probation', say: 'you have not co-operated with the Probation Service' },
      { value: 'missedMedical', say: 'you have missed medical appointments' },
      { value: 'failed', say: 'you have failed to come to court before when on bail' },
      ...APPOINTMENTS,
    ],
    example: 'e.g. you left the hospital before the last assessment was finished',
  },
  interview: {
    reasons: [
      { value: 'missedLawyer', say: 'you have missed appointments with your legal representative before' },
      { value: 'noLawyerContact', say: 'you have not kept in contact with your legal representative' },
      ...APPOINTMENTS,
    ],
    example: 'e.g. you have recently moved to a new address',
  },
}

const NO_RISK: Reason[] = [
  { value: 'ownTreatment', say: 'you have since referred yourself for treatment' },
  { value: 'inTreatment', say: 'you are already receiving treatment for your use of drugs' },
  { value: 'noConvictions', say: 'you have no previous convictions' },
  { value: 'complied', say: 'you have complied with previous grants of bail' },
  { value: 'support', say: 'you have a stable address and people to support you' },
]

/** What the bail decision settles of the reasons for it. */
export interface ReasonsContext {
  /** Bail is being decided on more than one offence. */
  several: boolean
  /** Reasons which are not open: ruled out by an answer already given, or said already by the exception itself. */
  without: string[]
}

export interface ReasonOption {
  value: string
  label: string
}

/** Those which can be picked, each once, in the order they are said. */
function offered(reasons: Reason[], { several, without }: ReasonsContext): ReasonOption[] {
  return reasons
    .filter((r, i) => reasons.findIndex((other) => other.value === r.value) === i)
    .filter((r) => !without.includes(r.value))
    // Said already by the one about previous grants of bail, where that is offered too.
    .filter((r, _, rest) => r.value !== 'failed' || !rest.some((other) => other.value === 'bail'))
    .map((r) => ({ value: r.value, label: several && r.many ? r.many : r.say }))
}

/** The reasons which can be given for believing any of these, with an example of another. */
export const reasonsFor = (feared: Feared[], context: ReasonsContext): { options: ReasonOption[]; example: string } => ({
  options: offered(feared.flatMap((f) => REASONS[f].reasons), context),
  example: feared.length > 0 ? REASONS[feared[0]].example : '',
})
export const reasonsForNoRisk = (context: ReasonsContext): ReasonOption[] => offered(NO_RISK, context)

/** Each belief as the question about it puts it, following "the Defendant would". */
const BELIEF_ASKED: Record<Belief, string> = {
  surrender: 'fail to surrender to custody',
  offend: 'commit an offence on bail',
  interfere: 'interfere with the course of justice',
  associated: 'injure an associated person or put them in fear of injury',
}

const BELIEFS: Belief[] = ['surrender', 'offend', 'interfere', 'associated']

/** What was found on belief, for which reasons are owed. The other exceptions are facts, and are their own reason:
 * a sentence being served, bail at the date of the offence, an arrest, a report which could not otherwise be
 * made, or too little time. */
export const believedOf = (grounds: GroundFound[]): Belief[] =>
  BELIEFS.filter((b) => grounds.some((g) => g.beliefs.includes(b)))

const listed = (items: string[]): string =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

/** The question why, which says what is believed. */
export function whyBelieved(beliefs: Belief[], protection: boolean): string {
  const would = beliefs.length > 0 ? `would ${listed(beliefs.map((b) => BELIEF_ASKED[b]))}` : ''
  const both = would && protection ? (beliefs.length > 1 ? ', and ' : ' and ') : ''
  return `What are your reasons for believing that the Defendant ${would}${both}${protection ? 'should be kept in custody for their own protection' : ''}?`
}

/** Each belief as it is said to the Defendant, following "you will". */
const willDo = (associated: string): Record<Belief, string> => ({
  surrender: 'not come back to court',
  offend: 'commit an offence on bail',
  interfere: 'interfere with witnesses or obstruct the course of the case',
  associated: `commit an offence that is likely to cause, or make ${associated} fear, physical or mental injury`,
})

/** The exceptions found, as they are said to the Defendant: what the list opens with, and the list. */
export function exceptionsSaid(
  grounds: GroundFound[],
  {
    part,
    several,
    servingToday,
    associated,
  }: {
    part: Part | null
    several: boolean
    /** The custodial sentence is one passed today. */
    servingToday: boolean
    /** The associated person's name. */
    associated: string
  },
): { lead: string; list: string[] } {
  const will = willDo(associated)
  const believe = (beliefs: Belief[]) =>
    `there are substantial grounds to believe that you will ${listed(beliefs.map((b) => (b === 'surrender' && beliefs.length > 1 ? 'fail to come back to court' : will[b])))}`
  const arrested = 'you have been arrested in these proceedings for not coming to court or not keeping to your bail conditions'
  const onBail = `you were already on bail on the date of ${several ? 'at least one of the offences' : 'the offence'}`
  // Nothing but beliefs, which are then said once to be believed.
  if (grounds.every((g) => (part === 'I' && g.beliefs.length > 0) || (part === 'IA' && g.key === 'associated')))
    return {
      lead: 'We are not granting you bail because there are substantial grounds to believe that:',
      list: believedOf(grounds).map((b) => `you will ${will[b]}`),
    }
  const said = ({ key, beliefs }: GroundFound): string => {
    switch (key) {
      case 'surrender':
        return 'you have failed to come to court before when on bail and, in view of that, we believe that you will not come back to court'
      case 'offend':
        return `${onBail}, and ${believe(beliefs)}`
      case 's7':
        return beliefs.length > 0 ? `${arrested}, and ${believe(beliefs)}` : arrested
      case 'associated':
        return part === 'II' ? `${arrested}, and ${believe(beliefs)}` : believe(beliefs)
      case 'onBail':
        return onBail
      case 'protection':
        return 'you should be kept in custody for your own protection'
      case 'serving':
        return `you are ${servingToday ? 'now' : 'already'} serving a custodial sentence`
      case 'information':
        return 'there has not been enough time to obtain the information we need to decide about bail'
      case 'reports':
        return 'it would not be practicable to complete the inquiries or report without keeping you in custody'
      default:
        return 'you tested positive for a Class A drug, you have not agreed to an assessment or follow-up, and there is a significant risk that you will commit an offence on bail'
    }
  }
  return { lead: 'We are not granting you bail because:', list: grounds.map(said) }
}
