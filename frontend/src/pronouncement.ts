import { borrowed, goesByGeneral } from './analogous'
import { sumOf } from './means'
import { categoryWords } from './category'
import { CROWN_COURTS } from './crownCourts'
import { inSentence, type Pick } from './healthBody'
import { isDomestic } from './domestic'
import { isExcisePenalty } from './excise'
import { examinationCondition, type Monitored, type Purpose } from './bailConditions'
import type { Belief, GroundFound, Part as BailSchedulePart } from './bailLaw'
import { believedOf, exceptionsSaid, reasonsFor, reasonsForNoRisk, whyBelieved, type ReasonsContext } from './bailReasons'
import type { Admission, Awaiting } from './hospitalRoute'
import {
  ANIMAL_REASONS,
  animalOrder,
  animals,
  because,
  CBO_REASONS,
  dogBanned,
  dogConditions,
  dogCosts,
  dogOrder,
  drivingExtension,
  drivingTerm,
  FIVE_YEARS,
  FOOTBALL_REASONS,
  footballLimits,
  footballSpared,
  forfeited,
  FURTHER,
  hygieneBans,
  lasts,
  LIFE,
  must,
  mustNot,
  periodOf,
  property,
  PUB,
  sexualOffences,
  standing,
  TWO_YEARS,
  vehicleOf,
  YEAR,
  type AncillaryAnswers,
  type AncillaryContext,
  type AncillaryId,
  type Values,
} from './ancillary'
import { aside } from './ownWords'
import { notification, type Convicted, type Fact, type Notification, type NotificationInput } from './notification'
import {
  activates,
  type CaseAssessment,
  type CustodyAnswers,
  type DefendantAnswers,
  finesPayable,
  longestOf,
  type MatterResult,
  type MoneyAnswers,
  type OrderAnswers,
  type PriorAnswers,
  ssoAction,
  ssoImposed,
  type TermItem,
  type Today,
  totalOf,
} from './caseSentence'
import {
  courseBy,
  daysSaid,
  GROUNDS,
  highRisk,
  reasonsSaid,
  testName,
  type Because,
  type DrivingAnswers,
  type Licence,
  type Reason,
} from './driving'
import { type CommittalName, type CrownOrderUp, orderKept } from './committal'
import { dayAfter, dayInWords, lastCourtDay, ukToday } from './courtDays'
import { pounds } from './fines'
import { PRONOUNCEMENT_BUILDER } from './guidance'
import { dateInWords, hoursInWords, hoursPronounced } from './hours'
import { lastDay, lastOfDays } from './periods'
import { fieldsAsked, imposed, type RequirementDef, type RequirementId, type RequirementState } from './requirements'
import { ownFactors, formatMonths, reductionOf, reductionWords, sayPick } from './sentence'
import { formatTerm, type Length } from './sso'
import { UNJUST } from './ssoBreach'

// The words said in court, put together from the Judicial College's pronouncements
// as the Sentencing Council's pronouncement builder publishes them
// (sentencingcouncil.org.uk/pronouncement-builder). Each part names the
// pronouncement it is taken from. The wording is theirs; what the tool does is
// choose between their alternatives, fill their blanks with what the bench has
// decided, and make the number agree. A blank nothing on the page fills is asked for
// (see Ask), and the text is held back until it has been given. Where the published
// wording does not reach the situation — a community order revoked on a further
// conviction, penalty points — the tool's own words are kept as close to it as they
// can be and the part says so.

/** One thing the pronouncement needs that nothing above it on the page settles:
 * a name, a date, a reason, or which of the published alternatives applies. Each is
 * put to the bench as a question, so the text is never shown with a gap in it. */
/** Why a question is asked, where a provision requires what it asks for: a line that
 * names the provision, which is the link. */
export interface Basis {
  lead: string
  cite: { text: string; href: string }
  /** The rest of the sentence, where it does not end with the citation. */
  rest?: string
  /** What follows that sentence, where the question needs more said of it. */
  after?: string
}

export type Ask =
  | { key: string; kind: 'text'; label: string; placeholder?: string; optional?: boolean; basis?: Basis }
  | { key: string; kind: 'choice'; label: string; options: { value: string; label: string }[]; basis?: Basis }
  /** One of a long list, found by typing part of it. */
  | { key: string; kind: 'pick'; label: string; placeholder: string; items: Pick[] }
  | { key: string; kind: 'tick'; label: string }
  | { key: string; kind: 'date'; label: string }
  | { key: string; kind: 'time'; label: string }
  /** A hearing: its date and time, and optionally the courtroom. Answered under
   * `key.date`, `key.time` and `key.court`. `last` is the last date there can be, where
   * the law sets one. */
  | { key: string; kind: 'when'; label: string; last?: string }
  /** An appointment: its date, its time and its place, any of which may be left
   * out, and the time not asked without the date. Answered under `key.date`, `key.time` and `key.place`. */
  | { key: string; kind: 'meeting'; label: string }
  | { key: string; kind: 'ticks'; label: string; options: { value: string; label: string }[]; optional?: boolean; basis?: Basis }

/** The answers, by each question's key. A tick is "yes" or absent; several ticks
 * are their values joined by commas. */
export type Details = Record<string, string>

/** Collects the questions as the pronouncement is put together, and hands back the
 * answers given so far. Building the text and building the list of questions are
 * one pass, so a question can never be asked that the text does not use, or a gap
 * left that no question fills. */
class Script {
  asks: Ask[] = []
  /** Questions that must be answered and have not been. */
  open: Ask[] = []
  private details: Details
  constructor(details: Details) {
    this.details = details
  }
  private add(ask: Ask, answered: boolean, optional: boolean) {
    if (this.asks.some((a) => a.key === ask.key)) return
    this.asks.push(ask)
    if (!answered && !optional) this.open.push(ask)
  }
  /** A detail typed in. Empty until it is given. */
  text(key: string, label: string, placeholder?: string, optional = false, basis?: Basis): string {
    const value = (this.details[key] ?? '').trim()
    this.add({ key, kind: 'text', label, placeholder, optional, basis }, value !== '', optional)
    return value
  }
  /** One of several published alternatives. Null until one is chosen. */
  choice<T extends string>(key: string, label: string, options: { value: T; label: string }[], basis?: Basis): T | null {
    const value = options.find((o) => o.value === this.details[key])?.value ?? null
    this.add({ key, kind: 'choice', label, options, basis }, value !== null, false)
    return value
  }
  /** One of a long list. Empty until one of them is picked. */
  pick(key: string, label: string, placeholder: string, items: Pick[]): string {
    const value = items.find((i) => i.value === this.details[key])?.value ?? ''
    this.add({ key, kind: 'pick', label, placeholder, items }, value !== '', false)
    return value
  }
  /** Something said only where it applies. */
  tick(key: string, label: string): boolean {
    this.add({ key, kind: 'tick', label }, true, true)
    return this.details[key] === 'yes'
  }
  /** A date, as a court says it: "17 August 2027". Empty until it is picked. */
  date(key: string, label: string): string {
    const value = dateInWords(this.details[key] ?? '')
    this.add({ key, kind: 'date', label }, value !== '', false)
    return value
  }
  /** A time of day: "2pm", "9.30am". Empty until it is picked. */
  time(key: string, label: string): string {
    const value = sayClock(this.details[key] ?? '')
    this.add({ key, kind: 'time', label }, value !== '', false)
    return value
  }
  /** A hearing, as it follows "on" or "until": "23 September 2027 at 9am in Court 3". */
  when(key: string, label: string, last?: string): string {
    const given = this.details[`${key}.date`] ?? ''
    const date = last && given > last ? '' : dateInWords(given)
    const time = sayClock(this.details[`${key}.time`] ?? '')
    const court = (this.details[`${key}.court`] ?? '').trim()
    this.add({ key, kind: 'when', label, last }, date !== '' && time !== '', false)
    return `${date} at ${time}${court ? ` in Court ${court}` : ''}`
  }
  /** The date alone of a hearing already asked about. */
  dayOf(key: string): string {
    return dateInWords(this.details[`${key}.date`] ?? '')
  }
  /** An appointment, as it follows the word: " on 5 January 2027 at 2pm at Wood
   * Green". Every part of it is optional, so it is whatever of the
   * three has been given — and nothing at all where none has. */
  meeting(key: string, label: string): string {
    const date = dateInWords(this.details[`${key}.date`] ?? '')
    const time = date && sayClock(this.details[`${key}.time`] ?? '')
    const place = (this.details[`${key}.place`] ?? '').trim()
    this.add({ key, kind: 'meeting', label }, true, true)
    return `${date ? ` on ${date}` : ''}${time ? ` at ${time}` : ''}${place ? ` at ${place}` : ''}`
  }
  /** Any number of a set of published alternatives. */
  ticks(key: string, label: string, options: { value: string; label: string }[], optional = false, basis?: Basis): string[] {
    const chosen = (this.details[key] ?? '').split(',').filter((v) => options.some((o) => o.value === v))
    this.add({ key, kind: 'ticks', label, options, optional, basis }, chosen.length > 0, optional)
    return options.filter((o) => chosen.includes(o.value)).map((o) => o.label)
  }
}

/** A time picked on a time control ("14:30") as it is said: "2.30pm". */
function sayClock(clock: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(clock)
  if (!m) return ''
  const hour = Number(m[1])
  const minutes = m[2]
  const twelve = hour % 12 === 0 ? 12 : hour % 12
  return `${twelve}${minutes === '00' ? '' : `.${minutes}`}${hour < 12 ? 'am' : 'pm'}`
}

/** One line of a pronouncement: something said, with a `lead` where it opens on what matters most, or a list of
 * things said. */
export type Line = { say: string; lead?: string } | { list: string[] }

export interface Part {
  /** What this part of the pronouncement is. Not shown: the text is read out as one
   * piece. It names the part for whoever works on the wording. */
  title: string
  /** The published pronouncement it is taken from, where it is one. */
  source?: { name: string; href: string }
  /** The wording is the tool's own, the builder having none for the situation. */
  own?: boolean
  lines: Line[]
}

/** The duty is the same with or without the general right to bail; the line says which the
 * Defendant had. */
const reasonsForWithholdingBail = (right: boolean): Basis => ({
  lead: 'Under',
  cite: {
    text: 'Rule 14.2(5)(a) of the Criminal Procedure Rules 2025',
    href: 'https://www.legislation.gov.uk/uksi/2025/909/rule/14.2',
  },
  rest: right
    ? ', you must give reasons for withholding bail where, as in this case, the Defendant had a general right to bail'
    : ', you must give reasons for withholding bail even if, as in this case, the Defendant did not have a general right to bail',
})

const card = (name: string, slug: string) => ({ name, href: `${PRONOUNCEMENT_BUILDER}${slug}/` })

const CARDS = {
  custody: card('Custodial sentence', 'custodial-sentence'),
  ssoNone: card('Suspended sentence order (without requirements)', 'suspended-sentence-order-sso-without-requirements'),
  ssoUnpaid: card('Suspended sentence order (unpaid work requirement only)', 'suspended-sentence-order-sso-unpaid-work-requirement-only'),
  ssoMany: card('Suspended sentence order (multiple requirements)', 'suspended-sentence-order-sso-multiple-requirements'),
  community: card('Community order', 'community-order'),
  money: card('Financial penalties (compensation, fines)', 'financial-penalties-compensation-fines'),
  costs: card('Ancillary orders (surcharge, costs)', 'ancillary-orders-surcharge-costs'),
  absolute: card('Discharge – absolute', 'discharge-absolute'),
  conditional: card('Discharge – conditional', 'discharge-conditional'),
  disqualification: card('Disqualification – general', 'disqualification-general'),
  interim: card('Disqualification – interim', 'disqualification-interim'),
  untilTest: card('Disqualification – until test passed', 'disqualification-until-test-passed'),
  course: card('Drink-driving rehabilitation courses', 'drink-driving-rehabilitation-courses'),
  psr: card('Adjournment for pre-sentence reports', 'adjournment-for-pre-sentence-reports'),
  medical: card('Adjournment for medical reports', 'adjournment-for-medical-reports'),
  committal: card('Committal for sentence', 'committal-for-sentence'),
  dangerous: card('Dangerous offenders – committal for sentence', 'dangerous-offenders-committal-for-sentence'),
  hospital: card('Hospital order', 'hospital-order'),
  interimHospital: card('Interim hospital order', 'interim-hospital-order'),
  ssoActivate: card(
    'Breach of a suspended sentence order (further offence during operational period) – activation of the sentence',
    'breach-of-a-suspended-sentence-order-further-offence-during-operational-period-activation-of-the-sentence',
  ),
  ssoNotActivate: card(
    'Breach of a suspended sentence order (further offence during operational period) – non-activation of the sentence',
    'breach-of-a-suspended-sentence-order-further-offence-during-operational-period-non-activation-of-the-sentence',
  ),
  restraining: card('Restraining order', 'restraining-order'),
  dapo: card('Domestic abuse protection order (DAPO)', 'domestic-abuse-protection-order-dapo'),
  cbo: card('Criminal behaviour order', 'criminal-behaviour-order'),
  football: card('Football banning order', 'football-banning-order'),
  premises: card('Exclusion order – licensed premises', 'exclusion-order-licensed-premises'),
  shpo: card('Sexual harm prevention order', 'sexual-harm-prevention-order'),
  notification: card('Sexual offences notification requirements (on sentence)', 'sexual-offences-notification-requirements-on-sentence'),
  notificationMeanwhile: card('Sexual offences notification requirements (adjournment)', 'sexual-offences-notification-requirements-adjournment'),
  binding: card('Bind over', 'bind-over'),
  parenting: card('Parenting order (failing to send child to school)', 'parenting-order-failing-to-send-child-to-school'),
  dogBannedType: card(
    'Contingent destruction order (Prohibited dogs – Dangerous Dogs Act 1991)',
    'contingent-destruction-order-prohibited-dogs-dangerous-dogs-act-1991',
  ),
  dogControl: card(
    'Contingent destruction order (Non-prohibited dogs – Dangerous Dogs Act 1991)',
    'contingent-destruction-order-non-prohibited-dogs-dangerous-dogs-act-1991',
  ),
  dogCustody: card(
    'Disqualification from having custody of a dog (Dangerous Dogs Act 1991)',
    'disqualification-from-having-custody-of-a-dog-dangerous-dogs-act-1991',
  ),
  bailUnconditional: card('Unconditional bail', 'unconditional-bail'),
  bailConditional: card('Conditional bail', 'conditional-bail'),
  bailMonitoring: card('Conditional bail – exclusion and attendance monitoring', 'conditional-bail-exclusion-and-attendance-monitoring'),
  remand: card('Remand in custody', 'remand-in-custody-either-way-indictable-offences'),
  animal: card(
    'Disqualification from having custody of any animal (Animal Welfare Act 2006)',
    'disqualification-from-having-custody-of-any-animalanimal-s-of-a-specified-type-s-animal-welfare-act-2006',
  ),
}

/** "a, b and c". */
function listed(items: string[]): string {
  if (items.length < 2) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

const numberInWords = (n: number): string =>
  ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n - 1] ?? String(n)

/** The same for things in the words they are listed in, some of which have commas of their own, other than in a figure. */
function itemised(items: string[]): string {
  if (items.length < 2 || !items.some((i) => /,(?!\d{3})/.test(i))) return listed(items)
  return `${items.slice(0, -1).join('; ')}; and ${items[items.length - 1]}`
}

/** A figure with its unit, in the number it takes: "1 hour", "40 hours". */
function counted(value: RequirementState['values'][string] | undefined, unit: string, one: string): string {
  return `${value ?? ''} ${Number(value) === 1 ? one : unit}`
}

/** One of the bench's own, as it runs on in a sentence: not taken down where it opens with
 * initials, and without a full stop of its own. */
function ownFactor(factor: string): string {
  const words = factor.replace(/[.;,]+$/, '')
  return /^[A-Z](?![a-z ])/.test(words) ? words : words.charAt(0).toLowerCase() + words.slice(1)
}

/** A factor as it is said in the reasons: its opening words, without the gloss the
 * guideline hangs on it. */
function shortFactor(factor: string): string {
  // Set out by who did it, which is no matter to what has to be stated (Sentencing Act 2020, s.70A(2)).
  if (/grooming a person under the age of 18/i.test(factor)) return 'the grooming of a person under the age of 18'
  let cut = factor
    .replace(/[*†‡¹²³]/g, '')
    // "Other(s) put at risk of harm" is said of others.
    .replace(/(\w)\(s\)/g, '$1s')
    .replace(/,\s*having regard.*$/i, '')
    .replace(/\s+based on any of the following.*$/i, '')
    .replace(/\s+–\s+(see below|a careful examination).*$/i, '')
    .replace(/,?\s+except where already taken into account at step one/i, '')
  // One bracket can hold another, and some are never closed.
  for (let last = ''; last !== cut; ) [last, cut] = [cut, cut.replace(/\s*\([^()]*\)\s*/g, ' ')]
  return ownFactor(cut.replace(/\s*\(.*$/, '').replace(/\s+([,.;])/g, '$1').trim())
}

/** A sentence that ends in whatever was typed, without doubling its full stop. */
function closed(text: string): string {
  return /[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`
}

/** A date as a court says it: "17 June 2027". */
function sayDate(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

/** The bail decision, as the pronouncement needs it. */
export interface BailDecision {
  granted: boolean
  /** The conditions the bench found necessary, each as it is stated. */
  conditions: string[]
  /** Those the Act makes conditions whatever the risk. With neither, bail is unconditional. */
  compulsory: string[]
  /** One of them is an appointment with the Probation Service, with its place, date and time. */
  probation: boolean
  /** The risks found to be real, which the conditions are for. */
  risks: Purpose[]
  /** Electronic monitoring of the conditions, where it is imposed. */
  monitored: Monitored | null
  /** The Defendant tested positive for a Class A drug and refused assessment, and is bailed
   * all the same. */
  drugsRefused: boolean
  /** The Defendant has the general right to bail. */
  right: boolean
  /** The exceptions to that right found made out, where bail is withheld. Empty where
   * there is no right to bail: the refusal is then in the court's discretion and rests
   * on no listed exception. */
  grounds: GroundFound[]
  /** The Part of Schedule 1 they come from. */
  part: BailSchedulePart | null
  /** The custodial sentence the Defendant is serving was passed today. */
  servingToday: boolean
  /** Bail is decided on more than one offence. */
  several: boolean
  /** The reasons for it which are not open. */
  withoutReasons: string[]
  /** The law and not the court keeps bail from being granted, so there are no reasons to ask for:
   * a charge of murder or treason, or section 25 with no exceptional circumstances. */
  barred: 'murder' | 'treason' | 'excluded' | null
  /** Granted though section 25 applies, for exceptional circumstances which are to be stated. */
  exceptional: boolean
  /** Refused because the Act says it may not be granted (paragraph 6A), so the ground found is the
   * whole of the reason. */
  mustRefuse: boolean
}

/** Why bail cannot be granted, as it is said where the law decides it. */
const BARRED: Record<NonNullable<BailDecision['barred']>, string> = {
  murder: 'Because you are charged with murder, we cannot grant you bail. Only a judge of the Crown Court can do so.',
  treason:
    'Because you are charged with treason, we cannot grant you bail. Only a judge of the High Court or the Secretary of State can do so.',
  excluded:
    'Because of the offence before us and your previous conviction, we can grant you bail only if there are exceptional circumstances. We do not find that there are any.',
}

export interface PronouncementInput {
  today: Today
  /** The date the sentence is passed, which the orders' end dates are counted from. */
  date: Date
  assessment: CaseAssessment
  defendant: DefendantAnswers
  custody: CustodyAnswers
  order: OrderAnswers
  money: MoneyAnswers
  driving: DrivingAnswers
  /** What is done about the licence for what is dealt with today. */
  licence: Licence
  ancillary: AncillaryAnswers
  /** The offences as the ancillary orders turn on them. */
  ancillaryContext: AncillaryContext
  /** Every offence of which the Defendant is convicted, for what follows from a sexual one. */
  notification: NotificationInput
  prior: PriorAnswers
  /** What takes no separate penalty: offences, and prior orders about which nothing is done. */
  nsp: CommittalName[]
  /** The suspended sentence order this court is dealing with, by its term. */
  sso:
    | ({
        text: string
        longest: number
        /** The sentence passed for each offence, as they are served. */
        runs: SsoSentence[][]
        /** How many of the new offences were committed during it. */
        fresh: number
      } & Length)
    | null
  /** It is left to another day, with no date fixed, a hospital or guardianship order being made. */
  ssoAdjourned: boolean
  /** The discharges such an order cannot be made in place of, which go on. */
  cdsLeft: CommittalName[]
  /** The community order's original offence, where the order is before the court. */
  co: string[]
  /** The original offences re-sentenced, by the conditional discharge imposed for them, which
   * ceases. */
  cdsResentenced: string[][]
  /** The court order one of the offences is itself the breach of, as "a restraining order". */
  brokenOrder: string | null
  /** Committal: the offences committed because this court's powers are
   * insufficient, those committed alongside, this court's own orders that travel
   * with them, and any orders the Crown Court itself made, which only it can deal
   * with. `alongside` is the provision the offences committed alongside travel
   * under, as it is said: section 20, or section 20(4) where every Crown Court
   * order was made for a summary offence. */
  committal: {
    /** Those committed because the Defendant is dangerous, under section 15, and the kinds of offence there is a risk
     * of. */
    dangerous?: { offences: string[]; kinds: string } | null
    s14: string[]
    /** Those within the powers, but related to an offence sent for trial. */
    s18: string[]
    s20: string[]
    /** This court's own orders. */
    orders: CommittalName[]
    /** It is with what a prior order was imposed for that the offences are beyond this court's powers. */
    combined: boolean
    /** Something going up is punishable with imprisonment. Left out where the assessment holds what is. */
    custodial?: boolean
    crownOrders: CrownOrderUp[]
    /** What cannot go up with the rest, and takes no separate penalty; and which of it is new
     * offences, which the Defendant is convicted of all the same. */
    noSeparate: CommittalName[]
    notSent: string[]
    alongside: string
  } | null
  /** The charges sent for trial whatever is done with the rest, and which of them go only because
   * they are related to another. */
  sent: { title: string; related: boolean }[]
  /** The Defendant is held from today, in prison or in hospital, for something other than what is sent for trial. */
  heldToday: boolean
  /** The offences an interim disqualification is imposed for on adjourning or committing. */
  interim: string[]
  /** The report can be prepared today, so the case is only put back. */
  psrToday: boolean
  /** A pre-sentence report is requested for the Crown Court on a committal. */
  committalPsr: boolean
  /** Offences committed for a restriction order, with the Defendant held until the
   * Crown Court disposes of the case. */
  detained: {
    /** Held in hospital, or in custody where no hospital has arranged to. */
    place: 'hospital' | 'custody'
    offences: string[]
    /** Offences going up alongside them under section 20. */
    along: string[]
    orders: CommittalName[]
    crownOrders: CrownOrderUp[]
    /** Offences no power sends up, which take no separate penalty. */
    noSeparate: string[]
    /** When the hospital admits the Defendant, where one is to. */
    admission: Admission | null
    /** Those among them an interim disqualification is imposed for. */
    interim: string[]
  } | null
  /** A hospital order made by this court: the offences it is made for, and those
   * taking no separate penalty. Null where the order is picked as the outcome. */
  hospitalOrder: { offences: string[]; noSeparate: string[]; admission: Admission | null } | null
  /** A guardianship order made by this court. */
  guardianship: { name: string; offences: string[]; noSeparate: string[] } | null
  /** On an adjournment for evidence an order needs, which order. */
  sought: 'hospital' | 'guardianship'
  /** The area whose local social services authority is asked about guardianship. */
  authority: string | null
  /** On an adjournment for evidence a hospital or guardianship order needs, which
   * evidence. */
  awaiting: Awaiting | null
  /** How many doctors an adjournment for medical evidence is for. */
  doctors: 'one' | 'two'
  /** A pre-sentence report is wanted as well as the medical one. */
  withPsr?: boolean
  /** The case goes up for a restriction order. */
  restriction?: boolean
  /** The health body asked which hospitals could admit the Defendant, where one is. */
  informant: string | null
  /** On a remand to hospital for a report, when the hospital admits the Defendant. */
  remandAdmission: Admission | null
  /** The bail decision, where the Defendant leaves court with the case unfinished.
   * Null until it has been reached. */
  bail: BailDecision | null
}

// ---- The pieces ----------------------------------------------------------------

const HOSTILITY = [
  { value: 'race', label: 'race' },
  { value: 'religion', label: 'religion' },
  { value: 'disability', label: 'disability' },
  { value: 'orientation', label: 'sexual orientation' },
  { value: 'transgender', label: 'transgender identity' },
]

/** A guideline's name as it is said: each of the offences it is headed with, and not the year it was revised. */
const guidelineWords = (name: string): string =>
  itemised([
    ...new Set(
      name
        .replace(/\s*\(Revised \d{4}\)/gi, '')
        .split(/\s+\/\s*(?=[A-Z])|\s*\/\s+(?=[A-Z])/)
        .map((part) => part.trim().replace(/\.$/, '')),
    ),
  ])

/** The reasons, from what the bench found: the guidelines it followed, which s.52(6) requires it to identify, how it
 * categorised each offence, and the aggravating and mitigating factors. */
function reasons(script: Script, input: PronouncementInput): Line[] {
  const { results } = input.assessment
  const lines: Line[] = []
  const several = results.length > 1 || likePassed(input)
  // One the sentence for any of its offences is outside the range of has not been followed.
  const left = new Set(results.filter((r) => r.outside).map((r) => r.matter.offence.guidelineName))
  const guidelines = [...new Set(results.map((r) => r.matter.offence.guidelineName).filter((g) => g && !left.has(g)))]
  const general = results.some((r) => goesByGeneral(r.matter.offence))
  if (general && guidelines.length === 0) lines.push({ say: 'We have followed the Sentencing Council’s General guideline.' })
  else if (general)
    lines.push(
      { say: 'We have followed these Sentencing Council guidelines:' },
      { list: [...guidelines.map((g) => `${guidelineWords(g)}.`), 'General guideline.'] },
    )
  else if (guidelines.length === 1) lines.push({ say: `We have followed the Sentencing Council guideline for ${guidelineWords(guidelines[0])}.` })
  else if (guidelines.length > 1)
    lines.push({ say: 'We have followed the Sentencing Council guidelines for:' }, { list: guidelines.map((g) => `${guidelineWords(g)}.`) })
  const analogous = [...new Set(results.flatMap((r) => borrowed(r.matter.offence)?.label ?? []))].filter(
    (label) => !guidelines.some((g) => guidelineWords(g) === guidelineWords(label)),
  )
  if (analogous.length === 1) lines.push({ say: `We have also considered the guideline for ${guidelineWords(analogous[0])}.` })
  if (analogous.length > 1)
    lines.push({ say: 'We have also considered the guidelines for:' }, { list: analogous.map((g) => `${guidelineWords(g)}.`) })
  const names = namesHere(input)
  const findings: { r: MatterResult; found: string[] }[] = []
  for (const r of results) {
    // Everything found of one offence is said together, and the offence named the once.
    const found: string[] = []
    const category = categoryWords(r.matter.categories ?? [])
    if (category) found.push(`we have ${category}.`)
    const hostile = r.sentence.aggravating.some((f) => /hostility/i.test(f))
    const others = r.sentence.aggravating.filter((f) => !/hostility|^note:/i.test(f))
    const aggravated = [...others.map(shortFactor), ...ownFactors(r.sentence.ownAggravating).map(ownFactor)]
    if (aggravated.length > 0) {
      found.push(`the offence is aggravated by the following: ${itemised(aggravated)}.`)
    }
    if (hostile) {
      // Only the kinds the guideline's own factor names: for a racially or
      // religiously aggravated offence the factor leaves race and religion out,
      // those being the offence itself (s.66(3)).
      const factor = r.sentence.aggravating.find((f) => /hostility/i.test(f))!.toLowerCase()
      const named = HOSTILITY.filter((h) => factor.includes(h.label))
      const kinds = script.ticks(
        `hostility-${r.matter.key}`,
        `${r.matter.label}: the offence was aggravated by hostility based on —`,
        named.length > 0 ? named : HOSTILITY,
      )
      found.push(`${aggravated.length > 0 ? 'it was also' : 'the offence was'} aggravated by hostility based on ${listed(kinds)}.`)
    }
    const mitigated = [...r.sentence.mitigating.map(shortFactor), ...ownFactors(r.sentence.ownMitigating).map(ownFactor)]
    if (mitigated.length > 0) {
      found.push(`we have taken into account the following mitigation: ${itemised(mitigated)}.`)
    }
    if (found.length > 0) findings.push({ r, found })
  }
  for (const { r, found } of findings) {
    // The same found of all those alike is said the once, where it does not speak of the one offence.
    const same = findings
      .filter((f) => f.r.matter.kind === r.matter.kind && f.r.matter.offence.title === r.matter.offence.title && f.found.join() === found.join())
      .map((f) => f.r)
    const together = same.length > 1 && !/the offence/.test(found.join())
    if (together && same[0] !== r) continue
    const lead = `For ${together ? offencesOf(names, same) : names[r.matter.key]}, `
    lines.push({ say: found.map((text, i) => (i === 0 && several ? lead + text : capital(text))).join(' ') })
  }
  return lines
}

/** What is said of a minimum sentence, where it was found that there are, or are not, exceptional circumstances for
 * less. */
function minimums(script: Script, input: PronouncementInput): Line[] {
  const { results } = input.assessment
  const names = namesHere(input)
  return results.flatMap((r): Line[] => {
    const found = r.least && (r.sentence.exceptional ?? null)
    if (found === null) return []
    const several = results.length > 1 || likePassed(input)
    const second = r.matter.minimum === 'second'
    const required = `${second ? 'Because of your earlier conviction, the' : 'The'} law requires a sentence of at least 6 months’ custody for ${several ? offenceOf(names, r) : 'this offence'}`
    if (!found) return [{ say: `${required}. We do not find any exceptional circumstances which justify less.` }]
    const key = `minimum-${r.matter.key}`
    const ask = 'What are the exceptional circumstances which justify less than 6 months’ custody?'
    const label = several ? `${r.matter.label}: ${ask.charAt(0).toLowerCase()}${ask.slice(1)}` : ask
    const example = 'e.g. the earlier conviction was 14 years ago, and you handed the knife over at once'
    const mitigation = [
      ...r.sentence.mitigating.map(shortFactor),
      ...ownFactors(r.sentence.ownMitigating).map(ownFactor),
    ].map((f) => ({ value: f.replace(/[^a-z0-9]+/gi, '-'), label: capital(f) }))
    const chosen = mitigation.length > 0 ? script.ticks(key, label, [...mitigation, { value: 'other', label: 'Other' }]) : []
    const other =
      mitigation.length === 0
        ? script.text(`${key}-other`, label, example)
        : chosen.includes('Other')
          ? script.text(`${key}-other`, 'Specify the other circumstances', example)
          : ''
    const why = [...chosen.filter((c) => c !== 'Other'), ...(other ? [other] : [])].map(ownFactor)
    return [{ say: `${required} unless there are exceptional circumstances. We find that exceptional circumstances exist: ${itemised(why)}.` }]
  })
}

/** Those given custody for no more reason than that the law requires it, for which it need not otherwise be justified
 * (section 230(3)). */
const onlyRequired = (r: MatterResult): boolean => r.least !== null && r.sentence.exceptional === false

/** An offence, as far as it has to be known to be named. */
interface Named {
  matter: { key: string; offence: { title: string } }
}

/** One offence as it is named within a sentence: "the offence of Theft", "the first offence of Theft". */
function offenceOf(names: Record<string, string>, r: Named): string {
  const name = names[r.matter.key]
  return name === r.matter.offence.title ? `the offence of ${name}` : name
}

/** Several of them: "the offences of Theft and Affray", or each by its own name where they need telling apart, which those
 * alike do not where all of them are among these. Where only some are: "the second and third offences of Theft". */
function offencesOf(names: Record<string, string>, results: Named[]): string {
  const nth = new RegExp(`^the (${ORDINALS.join('|')}|\\d+th) `)
  const alike = (name: string) => name.replace(nth, 'the ')
  const all = (r: Named) => {
    const name = names[r.matter.key]
    if (!nth.test(name)) return 1
    const same = (n: string) => nth.test(n) && alike(n) === alike(name)
    const n = Object.values(names).filter(same).length
    return results.filter((o) => same(names[o.matter.key])).length === n ? n : 0
  }
  if (results.length > 1 && results.every((r) => all(r) > 0 && !names[r.matter.key].includes('original offence of')))
    return `the offences of ${listed(counting(results.map((r) => r.matter.offence.title)))}`
  return listed([
    ...new Set(
      results.map((r) => {
        const which = results.flatMap((o) => (alike(names[o.matter.key]) === alike(names[r.matter.key]) ? (nth.exec(names[o.matter.key])?.[1] ?? []) : []))
        if (which.length < 2) return offenceOf(names, r)
        const several = alike(names[r.matter.key]).replace('offence of', 'offences of')
        return all(r) > 1 ? `${several} (${numberInWords(all(r))} offences)` : several.replace('the ', `the ${listed(which)} `)
      }),
    ),
  ])
}

/** What must be said of an aggravated form of the offence: that it was so
 * aggravated, and what the sentence would have been without. Said once for those of which it is the same. */
function uplifts(input: PronouncementInput): Line[] {
  const names = namesHere(input)
  const uplifted = input.assessment.results.flatMap((r) => {
    const s = r.sentence
    if (!s.form || s.form === 'basic' || !s.basic) return []
    const without =
      s.basic.disposal === 'fine' ? (r.basicFine ? `a fine of ${pounds(r.basicFine.beforePlea)}` : 'a fine') : sayPick(s.basic)
    return [{ r, emergency: s.form === 'emergency', without }]
  })
  const alike = (a: (typeof uplifted)[number]) =>
    uplifted.filter((b) => b.emergency === a.emergency && b.without === a.without)
  return uplifted
    .filter((u) => alike(u)[0] === u)
    .map((u) => {
      const its = alike(u).map(({ r }) => r)
      const several = its.length > 1
      const why = u.emergency
        ? `because the victim ${several ? 'of each ' : ''}was an emergency worker`
        : 'by reason of race or religion'
      return {
        say: `${capital(offencesOf(names, its))} ${several ? 'were' : 'was'} aggravated ${why}. Without that aggravation ${several ? 'each' : 'the'} sentence would have been ${u.without}.`,
      }
    })
}

function domestic(input: PronouncementInput): Line[] {
  const found = input.assessment.results.filter((r) => isDomestic(r.matter.offence, r.sentence))
  if (found.length === 0) return []
  return [
    {
      say: `It is our view that ${likePassed(input) || found.length < input.assessment.results.length ? offencesOf(namesHere(input), found) : found.length === 1 ? 'the offence' : 'the offences'} involved domestic abuse.`,
    },
  ]
}

/** "We have reduced your sentence because you pleaded guilty…" — with what it
 * would have been, for each matter reduced. */
/** That the plea is reflected in the type of sentence, for each matter where it is, and how much was taken off for the rest. */
function plea(input: PronouncementInput, activated = false): Line[] {
  const { results } = input.assessment
  const changed = results.filter((r) => r.sentence.plea?.byType)
  const names = namesHere(input)
  const what = changed.length === results.length && !activated ? '' : ` for ${offencesOf(names, changed)}`
  return [
    ...reducedForPlea(results, names, activated),
    ...(changed.length > 0
      ? [{ say: `We have taken your guilty plea into account by changing the type of sentence${what}.` }]
      : []),
  ]
}

function reducedForPlea(results: MatterResult[], names: Record<string, string>, activated: boolean): Line[] {
  // A discharge is not made any less by a plea.
  const reduced = results.filter((r) => r.pick && r.pick.disposal !== 'discharge' && reductionOf(r.sentence) > 0)
  if (reduced.length === 0) return []
  const would = (r: MatterResult) => {
    if (r.custody) return r.custody.before
    if (r.fine) return `${isExcisePenalty(r.matter.offence) ? 'an excise penalty' : 'a fine'} of ${pounds(r.fine.beforePlea)}`
    if (r.pick?.disposal === 'community') return 'a more onerous order'
    return sayPick(r.pick!)
  }
  const fractions = [...new Set(reduced.map((r) => reductionWords(r.sentence)))]
  const by = fractions.length === 1 ? ` by ${fractions[0]}` : ''
  if (results.length === 1 && !activated)
    return [{ say: `We have reduced your sentence${by} because you pleaded guilty. If you had not, it would have been ${would(reduced[0])}.` }]
  if (reduced.length === 1)
    return [
      {
        say: `We have reduced your sentence for ${names[reduced[0].matter.key]}${by} because you pleaded guilty. If you had not, it would have been ${would(reduced[0])}.`,
      },
    ]
  const each = [...new Set(reduced.map(would))]
  if (reduced.length === results.length && fractions.length === 1 && each.length === 1)
    return [{ say: `We have reduced each${activated ? ' new' : ''} sentence${by} because you pleaded guilty. If you had not, each would have been ${each[0]}.` }]
  return [
    { say: `We have reduced the following sentences${by} because you pleaded guilty. If you had not, they would have been:` },
    {
      list: reduced.map(
        (r) => `For ${names[r.matter.key]}: ${would(r)}${by || r.pick?.disposal === 'community' ? '' : `, which we have reduced by ${reductionWords(r.sentence)}`}.`,
      ),
    },
  ]
}

/** Titles with the repeats counted, in words to be read out: "Common assault (two offences)". */
const counting = (titles: string[]): string[] =>
  [...new Set(titles)].map((title) => {
    const n = titles.filter((t) => t === title).length
    return n > 1 ? `${title} (${numberInWords(n)} offences)` : title
  })

/** One of this court's own orders, as the Defendant is told of it: "your community order for Theft". */
function yourOrder({ key, title, offences }: CommittalName): string {
  const kind = orderKept(key)
  const what = kind === 'co' ? 'your community order' : kind === 'cd' ? 'your conditional discharge' : 'the breach of your suspended sentence order'
  return `${what} for ${offences ? listed(counting(offences)) : title}`
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth']
export const ordinal = (i: number): string => ORDINALS[i] ?? `${i + 1}th`

/** What each offence is called where several are spoken of, by key: by its title, as one a prior order was
 * imposed for where it is, and by which of them it is where there is more than one alike. */
function offenceNames(matters: { key: string; offence: { title: string } }[]): Record<string, string> {
  const from = (key: string) => (key.startsWith('co-') ? 'community order' : key.startsWith('cd-') ? 'conditional discharge' : null)
  const alike = (a: (typeof matters)[number], b: (typeof matters)[number], order: boolean) =>
    a.offence.title === b.offence.title &&
    Boolean(from(a.key)) === Boolean(from(b.key)) &&
    (!order || from(a.key) === from(b.key))
  return Object.fromEntries(
    matters.map((m) => {
      const order = from(m.key)
      const same = matters.filter((o) => alike(m, o, true))
      const nth = same.length > 1 ? `${ordinal(same.indexOf(m))} ` : ''
      const under = order && matters.some((o) => alike(m, o, false) && !alike(m, o, true)) ? ` under your ${order}` : ''
      return [
        m.key,
        order
          ? `the ${nth}original offence of ${m.offence.title}${under}`
          : nth
            ? `the ${nth}offence of ${m.offence.title}`
            : m.offence.title,
      ]
    }),
  )
}

/** An offence taking no separate penalty, as it is named: one of those a community order was imposed for by the key it has
 * where it is sentenced, so that it is the original offence here too. */
const passedMatter = ({ key, title }: CommittalName): Named['matter'] => ({ key: key.replace(/^offence-/, ''), offence: { title } })

/** What each offence dealt with here is called, the same wherever it is spoken of: those sentenced and those taking no
 * separate penalty are numbered together, the charges in the order they were entered. */
function namesHere({ assessment, nsp, licence }: PronouncementInput): Record<string, string> {
  const entered = (key: string) => Number(/^charge-(\d+)$/.exec(key)?.[1] ?? Number.MAX_SAFE_INTEGER)
  const here: Named['matter'][] = [
    ...assessment.results.map((r) => r.matter),
    ...nsp.filter((p) => orderKept(p.key) === null).map(passedMatter),
    ...licence.results.map((r) => r.matter),
  ]
  const each = [...new Map(here.map((m) => [m.key, m])).values()]
  return offenceNames(each.sort((a, b) => entered(a.key) - entered(b.key)))
}

/** Whether something sentenced here has another of the same name beside it which takes no separate penalty, so that "the
 * offence" does not say which. */
const likePassed = ({ assessment, nsp }: PronouncementInput): boolean =>
  nsp.some((p) => isNew(p) && assessment.results.some((r) => r.matter.offence.title === p.title))

/** How the custodial terms are served: which of them together, and which after which. Nothing where there is
 * one. Those served together are listed under what they come to, which is the longest of them. */
function termLines(input: PronouncementInput): Line[] {
  const { assessment } = input
  const { runs } = assessment
  const all = runs.flat()
  const names = namesHere(input)
  // A sentence past what the page can take is no term yet.
  if (all.length === 0) return []
  // Which offence it is for, where another takes something else.
  if (all.length < 2) return assessment.results.length > 1 || likePassed(input) ? [{ say: `This sentence is for ${names[all[0].key]}.` }] : []
  // The activated suspended sentence is not an offence, and is not named as one.
  const item = (t: TermItem) => `${t.key === 'sso' ? 'Your activated suspended sentence' : `For ${names[t.key]}`}: ${t.text}.`
  const alone = (t: TermItem) => (t.key === 'sso' ? 'This is your activated suspended sentence.' : `This is for ${names[t.key]}.`)
  const together = (run: TermItem[]): string => {
    const at = `${run.length === 2 ? 'both' : 'all'} to be served at the same time (concurrently):`
    return run.every((t) => t.text === run[0].text)
      ? `covers the following sentences, ${at}`
      : `is the longest of the following sentences, which are ${at}`
  }
  if (runs.length === 1) return [{ say: `The total period ${together(all)}` }, { list: all.map(item) }]
  return [
    {
      say: `The total period is made up of ${numberInWords(runs.length)} parts, to be served one after the other (consecutively).`,
    },
    ...runs.flatMap((run, i): Line[] => {
      const lead = `The ${i === runs.length - 1 && i > 1 ? 'last' : ordinal(i)} part is ${longestOf(run).text}.`
      return run.length === 1 ? [{ lead, say: alone(run[0]) }] : [{ lead, say: `This ${together(run)}` }, { list: run.map(item) }]
    }),
  ]
}

/** Why the presumption to suspend does not apply, in the published alternatives. There is none for sentences
 * which come to more than 12 months. */
function notSuspended(script: Script, { assessment, custody, brokenOrder }: PronouncementInput, several: boolean): string[] {
  const why = () => {
    switch (assessment.exemption) {
      case 'a':
        if (custody.serving) return 'you are serving a custodial sentence'
        return (
          script.choice('exempt-custody', 'Why is the Defendant in custody or detained in hospital?', [
            { value: 'you are serving a custodial sentence', label: 'Serving a custodial sentence on recall' },
            { value: 'you have been remanded in custody', label: 'Remanded in custody for another offence' },
            { value: 'you have been committed to custody by an order of a court', label: 'Committed to custody by an order of a court' },
            { value: 'you are in service custody', label: 'In service custody' },
            { value: 'you are subject to a hospital order', label: 'Detained in hospital under a hospital order or direction' },
          ]) ?? ''
        )
      case 'e':
        return 'you were subject to a relevant court order, and the court is re-sentencing you'
      case 'f':
        return `${several ? 'at least one of the offences' : 'the offence'} was committed whilst you were subject to a relevant court order`
      case 'g':
        // The charge says which, where it is itself the breach. Otherwise it may be one or only be connected with one.
        return brokenOrder
          ? `${several ? 'one of the offences' : 'the offence'} constitutes a breach of a court order, namely ${brokenOrder}`
          : `${several ? 'one of the offences' : 'the offence'} was closely connected with a breach of a court order, namely ${script.text('exempt-order', 'Which court order was breached?', 'e.g. the restraining order made on 3 March 2026')}`
      case 'h':
        return 'suspending it would put a particular individual at significant risk of physical or psychological harm'
      default:
        return ''
    }
  }
  return [why()].filter(Boolean)
}

/** Whether a requirement is electronically monitored: always, or unless it was found to be prevented or
 * inappropriate. */
const isTagged = ({ def, state }: { def: RequirementDef; state: RequirementState }): boolean =>
  def.id === 'whereabouts' ||
  def.id === 'alcoholAbstinence' ||
  ((def.id === 'curfew' || def.id === 'exclusion') && state.values.untagged !== 'yes')

function requirementText(def: RequirementDef, state: RequirementState, suspended: boolean, today: Date): string {
  const v = state.values
  const text = (key: string) => String(v[key] ?? '')
  const tagged = isTagged({ def, state })
  const times = v.timed === 'yes' && Array.isArray(v.when) ? ` ${hoursInWords(v.when)}` : ''
  const months = `for a period of ${counted(v.months, 'months', 'month')}`
  switch (def.id) {
    case 'unpaidWork':
      return `You must carry out ${counted(v.hours, 'hours', 'hour')} of unpaid work in the community as instructed by your responsible officer. These hours must be completed as soon as possible${suspended ? ' and before the end of the order' : ', and the order remains in force until all the hours have been completed'}.`
    case 'probation':
      return 'You will be under the supervision of a responsible officer, during which time you must comply with any instructions given to you to participate in activities and attend appointments.'
    case 'programme':
      return `You must take part in a programme as directed by your supervisor for a period of ${counted(v.days, 'days', 'day')}.`
    case 'prohibitedActivity':
      return `You must not ${text('activity')} until ${dateInWords(text('until'))}.`
    case 'drivingProhibition':
      return `Starting now, you must not drive ${text('vehicle')}${v.placed === 'yes' ? ` in ${text('places')}` : ''}${times} ${months}. This is not the same as being disqualified from driving but it is a requirement of your court order.`
    case 'publicEvent':
      return `This order prevents you from attending public events. Starting now, you must not go to ${text('events')}${times} ${months}.`
    case 'drinkingEstablishment':
      return `Starting now, you must not enter ${text('premises')}${times} ${months}.`
    case 'curfew':
      return `You must remain at ${text('address')} ${Array.isArray(v.when) ? hoursPronounced(v.when) : ''}.${tagged ? ' You will be fitted with an electronic tag which will be fitted by the monitoring company at your address, during curfew hours.' : ''} This requirement will last for ${counted(v.weeks, 'weeks', 'week')}.${tagged ? ' You must not interfere with the tag or the base unit.' : ''}`
    case 'exclusion':
      return `You must not enter ${text('place')}${times} ${months}.${tagged ? ' You will be fitted with an electronic tag and monitored by GPS. The tag must be worn at all times during the term of the requirement. You must not remove or interfere with the equipment in any way, and you must keep the battery charged, as instructed.' : ''}`
    case 'residence':
      return `You must live at ${text('address')} until ${dateInWords(text('until'))} unless your responsible officer agrees you can live at a different address.`
    case 'foreignTravel':
      return `You must not travel to any country outside of the British Islands ${months}.`
    case 'mentalHealth':
      return `You are to have ${text('setting')} treatment under the direction of ${text('direction')} ${months}. Do you agree to this requirement?`
    case 'drugRehabilitation':
      return `We intend you to have ${text('setting')} treatment under the direction of ${text('direction')} and provide samples for testing when required ${months}.${fieldsAsked(def, state).some((f) => f.key === 'review') ? ` This will be reviewed by the court on ${dateInWords(text('review'))} when you must attend.` : ''} Do you agree to this requirement?`
    case 'drugTesting':
      return `You must provide samples for drug testing when your responsible officer instructs you to, ${months}.`
    case 'alcoholTreatment':
      return `You are to have ${text('setting')} treatment under the direction of ${text('direction')} ${months}. Do you agree to this requirement?`
    case 'alcoholAbstinence':
      return `Starting now, and whilst you are waiting for your tag to be fitted, you must not consume alcohol for a period of ${counted(v.days, 'days', 'day')} until ${sayDate(lastOfDays(today, Number(v.days)))}, and during that period you must submit to monitoring to check that you are complying. You will be fitted with a tag by the monitoring company. The tag must be worn at all times during the term of the requirement. You must not remove or interfere with the equipment in any way, and you must keep the battery charged, as instructed.`
    case 'whereabouts':
      return `You will be subject to electronic monitoring ${months}. This means your movements will be electronically monitored by GPS tagging. You will be fitted with a tag by the monitoring company. The tag must be worn at all times during the term of the requirement. You must not remove or interfere with the equipment in any way, and you must keep the battery charged, as instructed.`
  }
}

/** The requirements as they are said, and once after all of them how the tag is fitted, which the published
 * pronouncements repeat with each requirement but a curfew. */
function requirementLines(
  script: Script,
  made: { def: RequirementDef; state: RequirementState }[],
  suspended: boolean,
  today: Date,
): Line[] {
  const said: Line = { list: made.map(({ def, state }) => requirementText(def, state, suspended, today)) }
  const tags = made.filter(isTagged).map((r) => r.def.id)
  const has = (id: RequirementId) => tags.includes(id)
  const alcohol = has('alcoholAbstinence')
  const gps = has('exclusion') || has('whereabouts')
  if (!alcohol && !gps) return [said]
  // Fitted at home where that is where the Defendant is to be for a curfew. A tag for alcohol needs its equipment there.
  const where = has('curfew') || alcohol ? 'home' : whereFitted(script)
  if (where === 'court')
    return [
      said,
      {
        say: 'You will be fitted with the tag here at court today. You must co-operate with the monitoring company staff so they can fit the tag and explain how it works. You must comply with any reasonable instructions given to you.',
      },
    ]
  // One for alcohol is not the one which follows movements, nor the one for a curfew.
  const several = alcohol && tags.length > 1
  const access: Line = {
    say: `You must allow access for the monitoring company staff so they can fit the ${several ? 'tags and explain how they work' : 'tag and explain how it works'}. You must comply with any reasonable instructions given to you.`,
  }
  if (has('curfew') || where === null) return [said, access]
  // The Defendant is already to be there, by another of the requirements.
  const home = ['residence', 'curfew'].map((id) => made.find((r) => r.def.id === id)?.state.values.address).find(Boolean)
  return [
    said,
    access,
    {
      say: `You must remain at ${home ?? tagAddress(script)} between 5pm and midnight until ${sayDate(lastOfDays(today, 3))}, so your ${several ? 'tags' : 'tag'} can be fitted and the monitoring equipment installed. This requirement will end once the equipment has been installed. You must co-operate with the fitting of the ${several ? 'tags' : 'tag'} and installation of the monitoring equipment.`,
    },
  ]
}

/** What every order with a supervisor says about keeping in touch. */
const SUPERVISION: Line[] = [
  { say: 'You must keep in touch with your supervisor, following any instructions you are given.' },
  {
    say: 'You must notify your supervisor if you wish to change your address and get their permission to do so. If your supervisor does not agree that you can change your address, you will need to apply to the court. If you move without the permission of your supervisor or the court, you will be in breach of your order and may be brought back to court.',
  },
  {
    say: 'You must also provide your supervisor with details of any names, telephone numbers and email addresses that you use. You must do this as soon as possible after the order is made or when you first use that name or get the telephone number or email address.',
  },
  {
    say: 'If you cannot attend appointments through illness, your supervisor will need a medical certificate. If you do not provide this, you will break the rules of this order.',
  },
]

const PROBATION_AFTER: Line = {
  say: 'When you leave the courtroom, you will speak to someone from Probation, who will go through everything that has been said. You can also ask them any questions.',
}

// ---- The parts -----------------------------------------------------------------

/** How many of the new offences take no separate penalty. */
const newPassed = (input: PronouncementInput): number => input.nsp.filter(isNew).length

/** Whether what takes none is a new offence, and not a prior order about which nothing is done. */
const isNew = (p: CommittalName): boolean => p.key.startsWith('charge-')

/** One of the sentences a suspended sentence order was made with. */
export interface SsoSentence {
  key: string
  title: string
  text: string
}

/** What an order of several suspended sentences is made up of, and how they run. Nothing for one. */
function madeUpOf(runs: SsoSentence[][]): string {
  const all = runs.flat()
  if (all.length < 2) return ''
  const names = offenceNames(all.map((s) => ({ key: s.key, offence: { title: s.title } })))
  const each = (run: SsoSentence[]) => listed(run.map((s) => `${s.text} for ${names[s.key]}`))
  const atOnce = (run: SsoSentence[]) => `${run.length === 2 ? 'both' : 'all'} to be served at the same time (concurrently)`
  if (runs.length === 1) return ` This is made up of ${each(all)}, ${atOnce(all)}.`
  if (runs.length === all.length) return ` This is made up of ${each(all)}, to be served one after the other (consecutively).`
  const parts = runs.map(
    (run, i) => `${i > 0 ? 'then ' : ''}${each(run)}${run.length > 1 ? `, ${atOnce(run)}` : ''}`,
  )
  return ` This is made up of ${parts.join('; ')}.`
}

/** A more onerous requirement as it is said: hours added to those there already are said to be more. */
const onerousText = (def: RequirementDef, state: RequirementState, today: Date): string =>
  def.id === 'unpaidWork' && state.values.already === 'yes'
    ? `You must carry out ${Number(state.values.more) === 1 ? 'one additional hour' : `an additional ${state.values.more} hours`} of unpaid work in the community as instructed by your responsible officer. ${Number(state.values.more) === 1 ? 'This hour' : 'These hours'} must be completed as soon as possible and before the end of the order.`
    : requirementText(def, state, true, today)

function priorParts(input: PronouncementInput): Part[] {
  const { prior, sso } = input
  const parts: Part[] = []

  const action = sso ? ssoAction(prior, sso) : null
  if (sso && action) {
    const activating = activates(prior)
    const lines: Line[] = [
      { say: 'You have been convicted of a further offence whilst subject to a suspended sentence order.' },
    ]
    if (action === 'full') {
      lines.push({ say: `We are activating the original suspended sentence in full.${madeUpOf(sso.runs)}` })
    } else if (action === 'reduced' && prior.ssoReducedTerm) {
      lines.push({
        say: `We are activating the original suspended sentence but reducing the term to ${formatTerm(prior.ssoReducedTerm)}${prior.ssoRequirements === false ? '' : ' to take into account your previous compliance with the order'}.`,
      })
    }
    if (activating) {
      // Beside a new sentence to be served, when it is served and what they come to are said of them together.
      if (!input.assessment.has.custody)
        lines.push({
          say: `This will be served immediately. This means you will serve a total of ${totalOf(input.assessment.runs)}.`,
        }, ...curfewLines(input.assessment))
    } else {
      // What the new offence requires, or else what was found of the circumstances.
      const because =
        prior.ssoBreach === 'noCustody'
          ? `the new ${sso.fresh > 1 ? 'offences do' : 'offence does'} not require a custodial sentence`
          : listed(UNJUST.filter((u) => prior.ssoUnjustWhy.includes(u.value)).map((u) => u.said))
      lines.push({
        say: `However, we are not activating the original suspended sentence. We are satisfied it would be unjust to do so in all the circumstances because ${because}.`,
      })
      lines.push({ say: 'Your original order will continue.' })
      if (action === 'fine' && prior.ssoFine !== null) {
        lines.push({ say: fining('this breach', input.assessment.breachFine, prior.ssoFine) })
      }
      const more = ssoImposed(prior)
      if (more.length === 1) {
        const [{ def, state }] = more
        const text = onerousText(def, state, input.date)
        const name = `${def.name.toLowerCase()} requirement`
        lines.push({
          say:
            def.id === 'unpaidWork'
              ? `For this breach, ${text.replace(/^You/, 'you')}`
              : `For this breach, we are imposing ${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}. ${text}`,
        })
      }
      if (more.length > 1) {
        lines.push({ say: 'For this breach, we are imposing the following requirements:' })
        lines.push({ list: more.map(({ def, state }) => onerousText(def, state, input.date)) })
      }
      if (action === 'amend' && prior.ssoExtendSupervision > 0) {
        lines.push({ say: `We are extending the supervision period of the order by ${formatMonths(prior.ssoExtendSupervision)}.` })
      }
      if ((action === 'amend' || action === 'extend') && prior.ssoExtendOperational > 0) {
        lines.push({ say: `We are extending the operational period of the order by ${formatMonths(prior.ssoExtendOperational)}.` })
      }
    }
    parts.push({
      title: 'Suspended sentence order',
      source: activating ? CARDS.ssoActivate : CARDS.ssoNotActivate,
      lines,
    })
  }

  if (input.co.length > 0) {
    parts.push({
      title: 'Existing community order',
      own: true,
      lines: [
        { say: 'You have been convicted of a further offence while your community order was in force.' },
        {
          say: `We are revoking the order and re-sentencing you for the original ${input.co.length > 1 ? 'offences' : 'offence'} of ${listed(counting(input.co))}. In doing so we have taken into account how far you have complied with the order.`,
        },
      ],
    })
  }

  if (input.cdsResentenced.length > 0) {
    const several = input.cdsResentenced.length > 1
    const offences = input.cdsResentenced.flat()
    // One is for each offence, so those imposed together do not all end where another of them is left running.
    const of = input.nsp.some((p) => p.apart) ? ` for ${offences.length > 1 ? 'those offences' : 'that offence'}` : ''
    parts.push({
      title: several ? 'Conditional discharges' : 'Conditional discharge',
      own: true,
      lines: [
        {
          say: `You have committed a further offence during the ${several ? 'periods of your conditional discharges' : 'period of your conditional discharge'}. We are re-sentencing you for the original ${offences.length > 1 ? 'offences' : 'offence'} of ${listed(counting(offences))}, and the conditional ${several ? `discharges${of} cease` : `discharge${of} ceases`} to have effect.`,
        },
      ],
    })
  }
  return parts
}

/** What is said to a foreign national given 12 months, whether or not it is suspended: section 38(1)(a) of the UK Borders Act
 * 2007, which left suspended sentences out, was repealed by section 45 of the Sentencing Act 2026 from 22 March 2026. Only a
 * sentence of that length itself counts, and not what several come to (section 38(1)(b)). */
function deportation(script: Script, input: PronouncementInput): Line[] {
  const { terms } = input.assessment
  const passed = terms.some((t) => t.key !== 'sso' && t.days >= 365)
  // For a suspended sentence it is the length it was passed at, however much of it is activated.
  const activated = terms.some((t) => t.key === 'sso') && (input.sso?.longest ?? 0) >= 365
  if (!passed && !activated) return []
  const foreign = script.choice('deport', 'Is the Defendant a foreign national (apart from Ireland)?', [
    { value: 'yes', label: 'Yes' },
    { value: 'no', label: 'No' },
  ])
  if (foreign !== 'yes') return []
  const why = passed
    ? 'who has been sentenced to 12 months’ imprisonment, you are now'
    : 'whose suspended sentence was 12 months’ imprisonment, you are'
  return [
    {
      say: `As a foreign national ${why} liable to deportation. The Home Office makes this decision, not the court, and they will contact you.`,
    },
  ]
}

/** What a tagged curfew on bail counts for, with the days on it and those taken off, which section 325(4) requires to be
 * said. The published words have nothing for a curfew which was broken. */
function curfewLines({ curfew }: CaseAssessment): Line[] {
  const { days, broken, credit } = curfew
  if (days === 0) return []
  const inDays = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
  return [
    {
      say: [
        `You have already spent ${inDays(days)} on a tagged bail curfew and had to stay at a particular address for 9 hours or more each day.`,
        ...(broken > 0 ? [`We reduce this period by ${inDays(broken)} because you broke the conditions of the curfew.`] : []),
        `Because of this, ${credit === 0 ? 'no days count' : `${credit} ${credit === 1 ? 'day counts' : 'days count'}`} towards your sentence.`,
        ...(credit > 0 ? ['The Prison Service will calculate how this affects your date of release.'] : []),
        'If there has been any mistake made in working out this figure, it can be corrected without you having to come back to court.',
      ].join(' '),
    },
  ]
}

function custodyPart(script: Script, input: PronouncementInput): Part {
  const { assessment, defendant, custody } = input
  const where = defendant.adult21 === false ? 'a young offender institution' : 'prison'
  const custodial = assessment.results.filter((r) => r.custody)
  const serious = custodial.filter((r) => !onlyRequired(r))
  const names = namesHere(input)
  const are =
    serious.length < custodial.length
      ? `${offencesOf(names, serious).replace(/^the /, '')} ${serious.length > 1 ? 'are' : 'is'}`
      : custodial.length > 1
        ? 'offences are'
        : 'offence is'
  const made = imposed(input.order.requirements)
  const served = termLines(input)
  const lines: Line[] = []

  if (assessment.suspended) {
    const operational = formatMonths(custody.operationalMonths ?? 0)
    const opening = `We are sending you to ${where} for a total period of ${totalOf(assessment.runs)}. However, the sentence will be suspended on the condition that you are not convicted of another offence during the next ${operational}`
    const onlyUnpaid = made.length === 1 && made[0].def.id === 'unpaidWork'
    if (made.length === 0) {
      lines.push({ say: `${opening}.` })
      lines.push(...served)
      lines.push({ say: 'If you are convicted of another offence while on your order, you can expect to serve this prison sentence.' })
    } else if (onlyUnpaid) {
      lines.push({
        say: `${opening} and you carry out ${counted(made[0].state.values.hours, 'hours', 'hour')} of unpaid work in the community as instructed by your responsible officer.`,
      })
      lines.push(...served)
      lines.push({ say: 'These hours must be completed as soon as possible and before the end of the order.' })
      lines.push({
        say: 'If you are convicted of another offence while on your order, or do not complete all of your unpaid work hours, you can expect to serve this prison sentence.',
      })
      lines.push(...SUPERVISION)
    } else {
      lines.push({ say: `${opening}, which is the operational period.` })
      lines.push(...served)
      lines.push({
        say: `During the next ${formatMonths(custody.supervisionMonths ?? 0)}, the supervision period, you must also comply with the requirements imposed. This period may end earlier if you complete all of the requirements, and where appropriate, achieve any sentencing plan objectives, but will not affect the operational period.`,
      })
      lines.push({ say: `We intend to impose the following ${made.length === 1 ? 'requirement' : 'requirements'}:` })
      lines.push(...requirementLines(script, made, true, input.date))
      lines.push({
        say: 'If you break any of the requirements or are convicted of another offence while on your order, you can expect to serve this prison sentence.',
      })
      lines.push(...SUPERVISION)
    }
    lines.push({ say: 'If your circumstances change you can ask the court to review the order.' })
    const why = reasons(script, input)
    const required = minimums(script, input)
    const because = `We are making this order because the ${are} so serious that custody is the only suitable option.`
    const lead = why.length > 0 ? 'Our reasons are:' : ''
    if (required.length === 0) lines.push({ say: [because, lead].filter(Boolean).join(' ') })
    else lines.push(...(serious.length > 0 ? [{ say: because }] : []), ...required, ...(lead ? [{ say: lead }] : []))
    lines.push(...why)
    lines.push(...uplifts(input), ...domestic(input), ...plea(input))
    lines.push(...deportation(script, input))
    if (made.length > 0) lines.push(PROBATION_AFTER)
    return {
      title: 'Suspended sentence order',
      source: made.length === 0 ? CARDS.ssoNone : onlyUnpaid ? CARDS.ssoUnpaid : CARDS.ssoMany,
      lines,
    }
  }

  lines.push({ lead: `We are sending you to ${where} for a total period of ${totalOf(assessment.runs)}.`, say: '' })
  lines.push(...served)
  if (assessment.withServing) {
    const what = assessment.runs.flat().length > 1 ? 'The total period' : 'This'
    lines.push({
      say:
        assessment.withServing === 'concurrent'
          ? `${what} will be served at the same time as the sentence you are already serving (concurrently).`
          : `${what} will be served after the sentence you are already serving (consecutively).`,
    })
  }
  if (serious.length > 0)
    lines.push({ say: `The ${are} so serious that only an immediate custodial sentence can be justified.` })
  lines.push(...minimums(script, input))
  if (assessment.mustServe) {
    lines.push({ say: 'The sentence must be immediate custody because we are activating your suspended sentence.' })
  } else if (assessment.presumption === 'applies') {
    const circumstances = script.text(
      'exceptional',
      'What are the exceptional circumstances for imposing an immediate sentence?',
      'e.g. the offence was committed within days of release for the same offence',
    )
    lines.push({
      say: `We are satisfied that the requirement to suspend this sentence does not apply because exceptional circumstances exist: ${closed(circumstances)}`,
    })
  } else if (assessment.presumption === 'exempt') {
    const [because] = notSuspended(script, input, assessment.results.length + newPassed(input) > 1)
    if (because) lines.push({ say: `We are satisfied that the requirement to suspend this sentence does not apply because ${because}.` })
  }
  const why = reasons(script, input)
  if (why.length > 0) lines.push({ say: 'Our reasons are:' }, ...why)
  lines.push(...uplifts(input), ...domestic(input), ...plea(input, assessment.mustServe))
  lines.push(...curfewLines(assessment))
  if (script.tick('remand', 'The Defendant has spent time remanded in custody')) {
    lines.push({ say: 'Any time spent on remand will be calculated by the appropriate authority.' })
  }
  lines.push({
    say: 'You will normally be released on licence once you have served up to half of your sentence. The Prison Service will advise you of your release date. Your licence will continue until the end of your sentence and if you are convicted of a further offence, or breach any of the other requirements of your licence, you may be returned to prison.',
  })
  lines.push(...deportation(script, input))
  return { title: 'Custodial sentence', source: CARDS.custody, lines }
}

function communityPart(script: Script, input: PronouncementInput): Part {
  const { assessment, order } = input
  const community = assessment.results.filter((r) => r.pick?.disposal === 'community')
  const several = community.length > 1
  const names = capital(offencesOf(namesHere(input), community))
  const made = imposed(order.requirements)
  const why = reasons(script, input)
  const lines: Line[] = [
    { say: `${names} ${several ? 'are' : 'is'} serious enough for us to make a community order.` },
    {
      say: `This will last for ${formatMonths(order.months ?? 0)} and will expire on ${sayDate(lastDay(input.date, order.months ?? 0))}.`,
    },
    {
      say: 'It may end earlier once you complete all of the requirements, and where appropriate, achieve any sentencing plan objectives.',
    },
    {
      say: `You will have to comply with the following ${made.length === 1 ? 'requirement' : 'requirements'}:`,
    },
    ...requirementLines(script, made, false, input.date),
    {
      say: 'If you break any of the requirements or are convicted of another offence while on your order, your sentence will be increased or you may be re-sentenced and this can include going to prison.',
    },
    ...SUPERVISION,
    { say: 'If your circumstances change, you can ask the court to review the order.' },
    ...minimums(script, input),
    ...(why.length > 0 ? [{ say: 'Our reasons are:' }, ...why] : []),
    ...uplifts(input),
    ...domestic(input),
    ...plea(input),
    PROBATION_AFTER,
  ]
  return { title: 'Community order', source: CARDS.community, lines }
}

/** Fines and discharges for matters not covered by an order above — and, where
 * there is no order, the reasons that go with them. */
/** A fine, or that there is none left of it for a Defendant of limited means. */
const fining = (what: string, now: number, was: number, also = false, excise = false): string => {
  if (excise)
    return now > 0 || was === 0
      ? `For ${what} you must pay an excise penalty of ${pounds(now)}.`
      : `For ${what} we would have ordered you to pay an excise penalty of ${pounds(was)}, but we are not doing so because of your limited means.`
  return now > 0 || was === 0
    ? `For ${what} we are ${also ? 'also ' : ''}fining you ${pounds(now)}.`
    : `For ${what} we would have fined you ${pounds(was)}, but we are not fining you because of your limited means.`
}

function lesserParts(script: Script, input: PronouncementInput, withReasons: boolean): Part[] {
  const { assessment } = input
  const parts: Part[] = []

  const names = namesHere(input)
  const fines = assessment.results.filter((r) => r.pick?.disposal === 'fine' || r.withOrder)
  if (fines.length > 0) {
    parts.push({
      title: fines.length === 1 ? 'Fine' : 'Fines',
      source: CARDS.money,
      lines: fines.map((r) => ({ say: fining(offenceOf(names, r), assessment.due.fines[r.matter.key] ?? 0, (r.fine ?? r.withOrder?.fine)?.afterPlea ?? 0, Boolean(r.withOrder), assessment.excise.includes(r.matter.key)) })),
    })
  }

  const conditional = assessment.results.filter((r) => r.pick?.disposal === 'discharge' && r.pick.kind === 'conditional')
  const periodOf = (r: MatterResult) => (r.pick?.disposal === 'discharge' ? formatMonths(r.pick.months) : '')
  // Those for the same period are said together.
  for (const period of new Set(conditional.map(periodOf))) {
    const its = conditional.filter((r) => periodOf(r) === period)
    parts.push({
      title: 'Conditional discharge',
      source: CARDS.conditional,
      lines: [
        {
          say: `For ${offencesOf(names, its)} we are making a conditional discharge for ${period}. You are not being punished today. However, if you commit any other offence during the next ${period} you can be punished for today’s ${its.length > 1 ? 'offences' : 'offence'} as well as the new offence.`,
        },
      ],
    })
  }

  const absolute = assessment.results.filter((r) => r.pick?.disposal === 'discharge' && r.pick.kind === 'absolute')
  if (absolute.length > 0) {
    const several = absolute.length > 1
    parts.push({
      title: 'Absolute discharge',
      source: CARDS.absolute,
      lines: [
        {
          say: `For ${offencesOf(names, absolute)} we are making an absolute discharge. Although you are guilty of the ${several ? 'offences' : 'offence'}, we do not think that you need to be punished, but a record of your conviction will be kept.`,
        },
      ],
    })
  }

  // The reasons for all of them together. With a heavier sentence passed, they are given with that.
  const why = withReasons ? reasons(script, input) : []
  const rest = withReasons ? [...uplifts(input), ...domestic(input), ...plea(input, assessment.terms.some((t) => t.key === 'sso'))] : []
  const required = withReasons ? minimums(script, input) : []
  if (required.length + why.length + rest.length > 0)
    parts.push({ title: 'Reasons', own: true, lines: [...required, ...(why.length > 0 ? [{ say: 'Our reasons are:' }, ...why] : []), ...rest] })
  return parts
}

/** The words of a disqualification from driving, whatever power it is ordered under. `revoked` is where it ends the licence:
 * at 56 days or more, or at any length for an offence which is not endorsable. */
function disqualifiedLines({ period, extension, revoked }: { period: string; extension: number; revoked: boolean }): { opening: Line[]; extended: Line[] } {
  return {
    opening: [
      {
        say: `You are disqualified from driving for ${period}. This means you cannot drive any motor vehicle on any road used by the public from this moment until the end of your disqualification. If you drive while disqualified, you will commit a serious offence and you may be sent to custody and disqualified again.`,
      },
      {
        say: revoked
          ? 'You must apply to the DVLA for a new photocard licence if you wish to drive once your disqualification has ended. You should not drive until you have received your new photocard licence. Your current photocard licence is no longer valid.'
          : 'The disqualification will be noted on your DVLA driving record. You do not need to hand in your photocard licence, but it is not valid until the disqualification has ended.',
      },
    ],
    extended:
      extension > 0
        ? [{ say: `The period of your disqualification will be extended by ${daysSaid(extension)} to take into account the custodial sentence imposed.` }]
        : [],
  }
}

/** Reasons as they follow "because", the bench's own running on from it. */
const saidBecause = (given: Because, reasons: Reason[]): string =>
  reasonsSaid({ ...given, other: ownFactor((given.other ?? '').trim()) }, reasons)

/** Why the usual consequences do not follow, which has to be said aloud (s.47(1)). Each is said of its offence, unless
 * that is all there is: with a disqualification for the points as well, or an interim one, it is not. */
function licenceReasons(input: PronouncementInput): Line[] {
  const { results, totting } = input.licence
  const names = namesHere(input)
  return results.flatMap((r): Line[] => {
    const what =
      r.action === 'shorter'
        ? 'disqualifying you for less than the usual minimum'
        : r.action === 'points' && r.obligatory
          ? 'not disqualifying you'
          : (r.action === 'none' || r.action === 'unknown') && r.rule.points
            ? r.obligatory
              ? 'not disqualifying you or endorsing your driving record'
              : 'not endorsing your driving record'
            : null
    if (!what) return []
    const why =
      r.action === 'unknown'
        ? `you did not know of the ${r.rule.unknown}, and had no reason to suspect it`
        : saidBecause(r.given, r.reasons ?? [])
    const of = results.length === 1 && !totting?.ban && input.interim.length === 0 ? '' : `For ${offenceOf(names, r)}, `
    return [{ say: `${of}${of ? 'we' : 'We'} are ${what} because ${why}.` }]
  })
}

function drivingParts(script: Script, input: PronouncementInput): Part[] {
  const { licence, driving } = input
  const { results, longest, totting, course, test } = licence
  if (results.length === 0) return []
  const parts: Part[] = []

  // Every disqualification begins today, so the Defendant is told the one that ends last.
  if (longest) {
    const { opening, extended } = disqualifiedLines({
      period: `${longest.ban.text}${longest.key === null ? ` because your penalty points come to ${licence.total}` : ''}`,
      extension: longest.ban.extension,
      revoked: licence.revoked,
    })
    const risk = highRisk(licence, driving)
    const lines = [...opening]
    if (risk === 'yes' || (risk === 'ask' && script.tick('highRisk', 'The Defendant is a high risk offender'))) {
      lines.push({
        say: 'You must satisfy the DVLA that you are medically fit to drive again. You will need to complete, and pay for, a medical assessment including blood tests.',
      })
    }
    parts.push({ title: 'Disqualification', source: CARDS.disqualification, lines: [...lines, ...extended] })

    if (test?.on) {
      parts.push({
        title: 'Disqualification until test passed',
        source: CARDS.untilTest,
        lines: [
          {
            say: `You are also disqualified until you take ${testName(test.kind)}. This means that once your disqualification period has ended, you will be able to apply for a provisional licence only. When you drive with a provisional licence, you must be supervised by a qualified driver and display L plates on your vehicle. If you do not, you will commit an offence of driving whilst disqualified.`,
          },
        ],
      })
    }
    if (course?.on) {
      // Of those it can be offered for, the longest is what is served.
      const { matter, ban } = results
        .filter((r) => course.keys.includes(r.matter.key))
        .reduce((most, r) => (r.ban!.days > most.ban!.days ? r : most))
      const by = courseBy(input.date, ban!)
      const which = longest.key === matter.key ? '' : ` for ${offenceOf(namesHere(input), { matter })}`
      parts.push({
        title: 'Drink-drive rehabilitation course',
        source: CARDS.course,
        lines: [
          {
            say: `We are offering you the opportunity to reduce the period of your disqualification${which} by ${course.text} if you successfully complete a drink-driver rehabilitation course by ${by ? sayDate(by) : ''}.`,
          },
          {
            say: 'This course will last at least 16 hours spread over a number of days. You will have to pay the cost of the course.',
          },
          {
            say: 'If you wish to have the opportunity of reducing your disqualification you must tell us now. It cannot be offered later. You are not forced to attend the course but if you do not attend and complete it, to the satisfaction of the course organisers, you will have to serve the whole disqualification.',
          },
          { say: 'Do you agree to attend the course?' },
        ],
      })
    }
  }

  if (licence.today > 0 && !totting?.ban) {
    parts.push({
      title: 'Penalty points',
      own: true,
      lines: [{ say: `Your driving record will be endorsed with ${licence.today} penalty points.` }],
    })
  }
  const grounds: Line[] = [
    ...licenceReasons(input),
    ...(totting?.action === 'shorter' || totting?.action === 'mitigated'
      ? [
          {
            say: `Your penalty points come to ${licence.total}${
              totting.action === 'shorter'
                ? '. We are disqualifying you for less than the usual minimum'
                : ', but we are not disqualifying you for them'
            } because ${saidBecause(driving.tottingBecause ?? {}, GROUNDS)}.`,
          },
        ]
      : []),
  ]
  if (grounds.length > 0) parts.push({ title: 'Reasons about the licence', own: true, lines: grounds })
  return parts
}

/** What the costs are of: the prosecution's, and those of keeping and destroying a dog. */
function costsOf({ money, ancillary, ancillaryContext: ctx }: PronouncementInput): string {
  const dog = standing(ctx, ancillary).find(({ def }) => def.id === 'dog')?.values
  const keeping = dogCosts(ctx, dog) > 0 ? `keeping and destroying ${(dog?.name ?? '').trim()}` : ''
  if (!keeping) return 'the prosecution'
  return (money.costs ?? 0) > 0 ? `the prosecution and of ${keeping}` : keeping
}

/** The compensation ordered for one offence, as it ends a sentence: "£50 compensation to Tesco, for the goods taken." Null
 * where there is none, or none is left of it for a Defendant of limited means. */
function compensationWords({ assessment, money }: PronouncementInput, key: string): string | null {
  const amount = assessment.due.compensation[key] ?? 0
  return amount > 0 ? `${pounds(amount)} compensation to ${closed(money.compensationFor[key] ?? '')}` : null
}

function moneyParts(input: PronouncementInput): Part[] {
  const { assessment, money } = input
  const parts: Part[] = []
  const names = namesHere(input)
  const { due, full } = assessment
  const compensated = assessment.results.filter((r) => (due.compensation[r.matter.key] ?? 0) > 0)
  if (compensated.length > 0) {
    parts.push({
      title: 'Compensation',
      source: CARDS.money,
      lines: [
        ...compensated.map((r) => ({
          say: `For ${offenceOf(names, r)} we order that you pay ${compensationWords(input, r.matter.key)}`,
        })),
      ],
    })
  }
  // Given offence by offence, so still wanted where others carry compensation.
  const without = [...assessment.results.map((r) => r.matter.key), ...input.nsp.map((p) => p.key).filter((key) => key.startsWith('charge-'))].some((key) => !full.compensation[key])
  if (without && money.noCompensation.trim()) {
    parts.push({
      title: 'Compensation',
      own: true,
      lines: [
        {
          say: `We do not order ${sumOf(full.compensation) > 0 ? 'any other compensation' : 'compensation'} because ${closed(money.noCompensation)}`,
        },
      ],
    })
  }

  const lines: Line[] = []
  if (assessment.surcharge.amount > 0) {
    lines.push({
      say: `You must pay a surcharge of ${pounds(assessment.surcharge.amount)}. This money is used to fund victim services.`,
    })
  }
  if (due.duty > 0) lines.push({ say: `You must pay ${pounds(due.duty)} in unpaid vehicle excise duty.` })
  if (due.costs > 0) {
    lines.push({ say: `You must pay ${pounds(due.costs)} towards the cost of ${costsOf(input)}.` })
  }
  if (lines.length > 0) parts.push({ title: 'Surcharge and costs', source: CARDS.costs, lines })

  const penalties = finesPayable(assessment).filter((p) => p.label !== 'Fines')
  const fined = finesPayable(assessment).find((p) => p.label === 'Fines')
  // In the order they are met in: what is least protected loses most.
  const cut = (
    [
      ['Compensation', sumOf(due.compensation), sumOf(full.compensation)],
      ['Surcharge', due.surcharge.amount, full.surcharge.amount],
      ['Fines', (fined?.now ?? 0) + due.breach, (fined?.was ?? 0) + full.breach],
      ...penalties.map(({ label, now, was }) => [label, now, was]),
      ['Costs', due.costs, full.costs],
    ] as [string, number, number][]
  ).filter(([, now, was]) => now < was)
  const amount = (n: number) => (n > 0 ? pounds(n) : 'nil')
  const limited: Line[] = assessment.reduced
    ? [
        {
          say: `The total would have been ${pounds(full.total)}. We have reduced it to ${amount(due.total)} because of your limited means, as follows:`,
        },
        { list: cut.map(([what, now, was]) => `${what}: reduced from ${pounds(was)} to ${amount(now)}.`) },
      ]
    : []
  if (due.total === 0 && limited.length > 0) parts.push({ title: 'Limited means', own: true, lines: limited })
  if (assessment.totalToPay > 0) {
    const payment: Line[] = [
      ...limited,
      // Taken from their earnings or benefits, how soon they can pay is not theirs to say. If the order
      // fails, the reserve terms in the collection order take its place (Courts Act 2003, Sch 5, para 15).
      ...(assessment.payment === 'earnings' || assessment.payment === 'benefits'
        ? [
            { say: `You have a total of ${pounds(assessment.totalToPay)} to pay.` },
            {
              say: `We are making ${assessment.payment === 'earnings' ? 'an attachment of earnings order' : 'a deduction from benefits order'}, which means that this amount will be taken from your ${assessment.payment === 'earnings' ? 'earnings' : 'benefits'}. If for any reason the order fails, you must pay what is left under reserve terms.`,
            },
          ]
        : [
            {
              say: `You have a total of ${pounds(assessment.totalToPay)} to pay. This amount is now due. How soon can you pay this?`,
            },
          ]),
      {
        say: 'We make a collection order, which allows court staff to make sure that the sum is paid as ordered. You must pay on the day(s) when ordered to do so and you must notify the court of any change in your financial circumstances or address.',
      },
      {
        say: 'If you do not make the payments as ordered, you will be brought back to court and you could be sent to prison.',
      },
    ]
    parts.push({ title: 'Payment', source: CARDS.money, lines: payment })
  }
  return parts
}

/** Prohibitions or requirements, as they follow "you must" or "you must not": one in the sentence, several in a list. */
const orderTerms = (lead: string, terms: string[]): Line[] =>
  terms.length === 0 ? [] : terms.length === 1 ? [{ say: `${lead} ${closed(terms[0])}` }] : [{ say: `${lead}:` }, { list: terms.map(closed) }]

/** What is said of a requirement's supervisor, whom two of the orders have to name. */
const supervised = (v: Values): Line[] => {
  const many = must(v).length > 1
  return must(v).length === 0
    ? []
    : [
        {
          say: `${capital((v.supervisor ?? '').trim())} will supervise your compliance with ${many ? 'these requirements' : 'this requirement'}. You must keep in touch with them in line with any instructions given by them from time to time, and notify them of any change of your home address.`,
        },
      ]
}

/** What two of the orders have the police told, unless another duty to tell them takes its place. */
const TELL_POLICE =
  'you must go to a police station and tell the police your full name, including all other names you may use, and your home address.'

/** A disqualification from driving for an offence which is not endorsable, in the words of the Driving section's. It ends
 * the licence whatever its length (Road Traffic Offenders Act 1988, s.37(1A)). */
const disqualified = (period: string, extension: number): Line[] => [
  {
    say: `You are disqualified from driving for ${period}. This means you cannot drive any motor vehicle on any road used by the public from this moment until the end of your disqualification. If you drive while disqualified, you will commit a serious offence and you may be sent to custody and disqualified again.`,
  },
  {
    say: 'You must apply to the DVLA for a new photocard licence if you wish to drive once your disqualification has ended. You should not drive until you have received your new photocard licence. Your current photocard licence is no longer valid.',
  },
  ...(extension > 0
    ? [{ say: `The period of your disqualification will be extended by ${extension} ${extension === 1 ? 'day' : 'days'} to take into account the custodial sentence imposed.` }]
    : []),
]

/** The Defendant leaves court for custody: immediate custody passed today, or a suspended sentence activated. */
const inCustody = ({ assessment }: PronouncementInput): boolean => assessment.terms.length > 0 && !assessment.suspended

function ancillaryParts(script: Script, input: PronouncementInput): Part[] {
  const ctx = input.ancillaryContext
  const orders = new Map(standing(ctx, input.ancillary).map(({ def, values }) => [def.id, values]))
  const parts: Part[] = []
  const has = (id: AncillaryId, say: (v: Values) => Omit<Part, 'title'>, title: string) => {
    const v = orders.get(id)
    if (v) parts.push({ title, ...say(v) })
  }
  const at = (v: Values, key: string) => (v[key] ?? '').trim()
  const notified = notify(script, input).months > 0

  has('restraining', (v) => ({
    source: CARDS.restraining,
    lines: [
      { say: `We are making a restraining order for the purpose of protecting ${at(v, 'who')} ${lasts(v, FURTHER)}.` },
      ...orderTerms('During this period you must not', mustNot(v)),
      { say: 'If you do any of these things, you commit a serious offence and could be sent to prison.' },
    ],
  }), 'Restraining order')

  has('stalking', (v) => ({
    own: true,
    lines: [
      { say: `We are making a stalking protection order for the purpose of protecting ${at(v, 'who')} ${lasts(v, TWO_YEARS)}.` },
      ...orderTerms('During this period you must not', mustNot(v)),
      ...orderTerms('During this period you must', must(v)),
      ...(notified
        ? []
        : [
            {
              say: `Within 3 days of being given this order, ${TELL_POLICE} If you change your name or home address, you must tell the police within 3 days of it happening.`,
            },
          ]),
      { say: 'If you do not comply with this order, you commit a serious offence and could be sent to prison.' },
    ],
  }), 'Stalking protection order')

  has('dapo', (v) => {
    // Nobody already bound to notify is bound again by this order (Domestic Abuse Act 2021, s.41(8)).
    const tells = !notified && !orders.has('stalking')
    return {
      source: CARDS.dapo,
      lines: [
        { say: `We are making a domestic abuse protection order for the purpose of protecting ${at(v, 'who')} ${lasts(v, FURTHER)}.` },
        ...orderTerms('During this period you must not', mustNot(v)),
        ...orderTerms('During this period you must', must(v)),
        ...(tells
          ? [
              {
                say: `As part of this order, within 3 days of the order being made, ${TELL_POLICE} If you change your name or home address or if you no longer have a home address, you must tell the police within 3 days of it happening.`,
              },
            ]
          : []),
        {
          say: `We make the order because you have been abusive towards ${at(v, 'who')}, and it is necessary and proportionate to protect them from domestic abuse or the risk of it.`,
        },
        {
          say: `If you do not comply with this order${tells ? ', including the notification requirement' : ''}, you will commit a serious offence and could be sent to prison. If your circumstances change, you can ask the court to review the order.`,
        },
      ],
    }
  }, 'Domestic abuse protection order')

  has('cbo', (v) => {
    const [nots, musts] = [mustNot(v), must(v)]
    return {
      source: CARDS.cbo,
      lines: [
        { say: `We are making a criminal behaviour order in this case ${lasts(v, TWO_YEARS)}.` },
        {
          say: `We find that you have taken part in behaviour that has caused or is likely to cause harassment, alarm or distress and that making an order will help prevent you taking part in this behaviour. We believe this because ${closed(because(v, CBO_REASONS))}`,
        },
        ...orderTerms('While you are on this order you must not', nots),
        ...orderTerms('While you are on this order you must', musts),
        ...supervised(v),
        {
          say: `If you ${[...(nots.length > 0 ? ['do any of the things prohibited'] : []), ...(musts.length > 0 ? [`do not carry out the ${musts.length > 1 ? 'requirements' : 'requirement'}`] : [])].join(', or ')}, you will commit an offence and may be sent to custody.`,
        },
      ],
    }
  }, 'Criminal behaviour order')

  has('binding', (v) => {
    const [who, period] = [at(v, 'who'), lasts(v, YEAR)]
    return {
      source: CARDS.binding,
      lines: [
        { say: 'We are thinking of binding you over to keep the peace.' },
        {
          say: `This means that ${period.replace('for ', 'for a period of ')} you must keep the peace${who ? `, especially towards ${who}` : ''}. You must refrain from ${closed(at(v, 'refrain'))}`,
        },
        { say: `If you break the order you will have to pay up to ${pounds(Number(v.sum) || 0)}. Do you agree to be bound over?` },
        { say: `You are bound over in the sum of ${pounds(Number(v.sum) || 0)} ${period}.` },
      ],
    }
  }, 'Bind over')

  has('deprivation', (v) => ({ own: true, lines: [{ say: `We order that you be deprived of ${closed(property(v))}` }] }), 'Deprivation order')

  has('restitution', (v) => ({
    own: true,
    lines: [{ say: `We order that ${at(v, 'what')} be returned to ${closed(at(v, 'who'))}` }],
  }), 'Restitution order')

  has('drugs', (v) => {
    const { destroyed, kept } = forfeited(ctx, v)
    return {
      own: true,
      lines: [
        {
          say: `We order the ${destroyed ? `forfeiture and destruction of ${destroyed}` : ''}${destroyed && kept ? ', and the ' : ''}${kept ? `forfeiture of ${kept}` : ''}.`,
        },
      ],
    }
  }, 'Forfeiture')

  has('driving', (v) => {
    const term = drivingTerm(v)
    return { source: CARDS.disqualification, lines: disqualified(term ? formatTerm(term) : '', drivingExtension(ctx)) }
  }, 'Disqualification')

  has('forfeiture', (v) => ({ own: true, lines: [{ say: `We order that you be deprived of ${closed(vehicleOf(v))}` }] }), 'Forfeiture of vehicle')

  has('football', (v) =>
    footballSpared(ctx, v)
      ? { own: true, lines: [{ say: `We do not make a football banning order, because ${closed(because(v, FOOTBALL_REASONS))}` }] }
      : {
          source: CARDS.football,
          lines: [
            {
              say: `We are banning you from entering any premises for the purpose of attending any regulated football match in the UK, ${lasts(v, footballLimits(ctx)).replace('for ', 'for a period of ')}. This is to help prevent violence or disorder connected with football matches.`,
            },
            {
              say: `Within 5 days of ${inCustody(input) ? 'your release from custody' : 'today'} you must report to ${/police|station|office|centre|counter/i.test(at(v, 'station')) ? at(v, 'station') : `${at(v, 'station')} police station`}. The officer will inform you of exactly what you are required to do.`,
            },
            {
              say: 'You will be directed by the Football Orders Banning Authority to surrender your passport to a police station when certain football matches are being played outside the UK.',
            },
            {
              say: 'You will be committing an offence if you break any of the requirements and you could be sent to prison. Once two thirds of the order is complete, you can ask the court to consider ending the order.',
            },
          ],
        }, 'Football banning order')

  has('premises', (v) => ({
    source: CARDS.premises,
    lines: [
      {
        say: `Your offending involved violence, or threats of violence, in a public house. Therefore, you are banned from going to ${at(v, 'where')}${at(v, 'where').includes(',') ? ',' : ''} ${lasts(v, PUB).replace('for ', 'for the next ')}${at(v, 'where').includes(',') ? ',' : ''} unless the landlord gives you express permission.`,
      },
      { say: 'If you disobey the order, you commit an offence and could go to prison.' },
    ],
  }), 'Exclusion from licensed premises')

  has('shpo', (v) => {
    const period = lasts(v, FIVE_YEARS)
    const lead = period.startsWith('until') ? 'Until then' : 'For that period'
    const sexual = sexualOffences(ctx)
    return {
      source: CARDS.shpo,
      lines: [
        { say: `We are making a sexual harm prevention order ${period.replace('for ', 'for a total period of ')}.` },
        {
          say: `${sexual > 0 ? `You have been dealt with for ${sexual > 1 ? 'sexual offences' : 'a sexual offence'} and it` : 'It'} is necessary to protect the public from sexual harm from you.`,
        },
        ...orderTerms(`${lead} you must not`, mustNot(v)),
        ...orderTerms(`${lead} you must`, must(v)),
        ...supervised(v),
        { say: 'If you breach this order, you commit a serious offence and could be sent to prison.' },
      ],
    }
  }, 'Sexual harm prevention order')

  has('animal', (v) => {
    const made = animalOrder(ctx, v)
    const kept = v.deprived === 'no'
    return {
      source: CARDS.animal,
      lines: [
        ...(made.banned
          ? [
              { say: 'You have been convicted of an offence under the Animal Welfare Act.' },
              {
                say: `We are making an order that you are disqualified from owning or keeping ${animals(v)} ${lasts(v, LIFE).replace(/^for (?=\d)/, 'for a period of ')}. If you do not comply with this order you will be committing a further offence.`,
              },
            ]
          : [
              {
                say: `We do not disqualify you from keeping animals${kept ? ', or deprive you of the animal' : ''}, because ${closed(because(v, ANIMAL_REASONS))}`,
              },
            ]),
        ...(made.deprived ? [{ say: `We order that you be deprived of ownership of ${at(v, 'animal')}, which will be disposed of.` }] : []),
      ],
    }
  }, 'Animals')

  has('dog', (v) => {
    const name = at(v, 'name')
    const order = dogOrder(ctx, v)
    const safe = [
      { say: `We are making a contingent destruction order in respect of ${name}. We are satisfied that ${aside(name)} does not constitute a danger to public safety.` },
    ]
    const conditions = dogConditions(v)
    return {
      source: order === 'exempt' ? CARDS.dogBannedType : order === 'control' ? CARDS.dogControl : CARDS.dogCustody,
      lines: [
        ...(order === 'destroy' ? [{ say: `We order that ${aside(name)} be destroyed.` }] : []),
        ...(v.danger === 'no' && order === null
          ? [{ say: `We do not order that ${aside(name)} be destroyed, because we are satisfied that ${aside(name)} does not constitute a danger to public safety.` }]
          : []),
        ...(order === 'exempt'
          ? [
              ...safe,
              {
                say: 'This dog is a banned type and you must now obtain a certificate of exemption. You must do this within two months of this order being made. You will be notified of the steps you need to take to obtain a certificate; this will include that the dog is neutered, micro-chipped and insured. You will also be notified of any additional requirements attached to the certificate.',
              },
              { say: 'When in a public place you must also keep the dog muzzled and held securely on a lead by a person aged 16 years or more.' },
              {
                say: 'If you do not comply with this order, fail to obtain a certificate of exemption in the required time, or fail to comply with the requirements attached to the certificate, you commit an offence. This may result in you being sent to prison, the dog may be seized and destroyed and you may be ordered to pay the costs of its keep until it is destroyed and for the costs of the destruction.',
              },
            ]
          : []),
        ...(order === 'control'
          ? [
              ...safe,
              { say: `${capital(aside(name))} must therefore be kept under proper control.` },
              ...(conditions.length === 1
                ? [{ say: `In addition we impose the following condition: ${conditions[0]}` }]
                : conditions.length > 1
                  ? [{ say: 'In addition we impose the following conditions:' }, { list: conditions }]
                  : []),
              {
                say: 'If this order is not complied with, the dog may be seized and destroyed and you may be ordered to pay the costs of its keep until it is destroyed and for the costs of the destruction.',
              },
            ]
          : []),
        ...(dogBanned(ctx, v)
          ? [
              {
                say: `We are making an order that you are disqualified from having custody of any dog ${lasts(v, LIFE).replace(/^for (?=\d)/, 'for a period of ')}. If you do not comply with this order you will be committing a further offence.`,
              },
            ]
          : []),
      ],
    }
  }, 'Dangerous dog')

  has('hygiene', (v) => ({
    own: true,
    lines: [
      { say: 'We are making a hygiene prohibition order.' },
      ...hygieneBans(v).map((ban) => ({ say: `You must not ${closed(ban)}` })),
    ],
  }), 'Hygiene prohibition order')

  has('parenting', (v) => ({
    source: CARDS.parenting,
    lines: [
      { say: `We are making a parenting order ${lasts(v, YEAR)}. This is to help prevent you committing another offence of failing to send your child to school.` },
      {
        say: `The responsible officer is ${at(v, 'who')} and they will give you instructions about the sessions you must attend to help you to provide better care, protection and support to your child. You must attend these and do as instructed. If you do not, you could be brought back to court and fined.`,
      },
      { say: 'You or the officer can ask to review this order at any time.' },
    ],
  }), 'Parenting order')

  return parts.filter((part) => part.lines.length > 0)
}

const YES_NO = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
]

/** What each fact is asked as. */
const FACT_ASKED: Record<Fact, (name: string) => string> = {
  victim: (name) => `Was the victim of ${name} under 18 at the time?`,
  intended: (name) => `Was the sexual offence intended in ${name} against a person under 18?`,
  image: (name) => `Did any image in ${name} show a person under 16?`,
  goods: (name) => `Did the goods in ${name} include an indecent photograph of a person under 16?`,
  purpose: (name) => `Was ${name} committed for the purpose of sexual gratification?`,
  young: (name) => `Was the Defendant under 18 at the time of ${name}?`,
}

/** How long a sexual harm prevention order made today lasts, which the requirements last with. */
function shpoMonths({ today, ancillary, ancillaryContext: ctx }: PronouncementInput): number {
  if (!['sentence', 'hospital', 'guardianship'].includes(today)) return 0
  const shpo = standing(ctx, ancillary).find(({ def }) => def.id === 'shpo')
  return shpo ? (periodOf(shpo.values, FIVE_YEARS) ?? 0) : 0
}

/** Where the answer to one is kept. */
export const factKey = (of: Convicted, fact: Fact): string => `notify-${of.key}-${fact}`

/** Whether notification follows, and for how long. What only the bench can say of it is asked, one question at a time,
 * the answer to one often leaving no other to ask. */
function notify(script: Script, input: PronouncementInput): Notification {
  const said = new Map<string, boolean>()
  for (;;) {
    const found = notification(input.notification, shpoMonths(input), (of, fact) => said.get(factKey(of, fact)))
    if (!found.ask) return found
    const { of, fact } = found.ask
    const answer = script.choice(factKey(of, fact), FACT_ASKED[fact](of.name), YES_NO)
    if (answer === null) return found
    said.set(factKey(of, fact), answer === 'yes')
  }
}

const TOLD_POLICE: Line = {
  list: [
    'your full name, including all other names you may use',
    'your date of birth',
    'your national insurance number',
    'your bank account, credit and debit card, passport and identity document details',
    'your main address and any other addresses you may reside at. If you have no main address, every 7 days, you must provide an address or location in the UK where you can regularly be found. You must also notify the police if you stay at an address where anyone under the age of 18 lives.',
  ],
}

/** Sexual offences notification, wherever it follows. Nobody orders it: the Defendant is told of it. `next` is when, and
 * where, they are to be sentenced, where that is not today. */
function notificationParts(script: Script, input: PronouncementInput, next?: string): Part[] {
  const { from, perhaps, months } = notify(script, input)
  if (months === 0) return []
  const held =
    input.today === 'hospital' ||
    input.today === 'remandHospital' ||
    input.today === 'detain' ||
    input.bail?.granted === false ||
    inCustody(input)
  const within = `ithin 3 days${held ? ' of your release' : ''}`
  const changes =
    'If you change your name or use an address for more than a total of 7 days in a year, you must tell the police within 3 days of it happening. If you intend to travel abroad regardless of the length of the trip, you must give the police 7 days advance notice of your plans.'
  const failing = {
    say: 'If you do not provide the correct information to the police on time, you will commit an offence and could be sent to prison.',
  }
  if (next !== undefined) {
    // One that turns on the victim's age is a sexual offence, still to be sentenced, whatever the age was.
    const several = from.length + perhaps.length > 1
    return [
      {
        title: 'Notification requirements',
        source: CARDS.notificationMeanwhile,
        lines: [
          {
            say: `You have been convicted of ${several ? 'sexual offences' : 'a sexual offence'}. You are required w${within} to go to a police station and tell them:`,
          },
          TOLD_POLICE,
          { say: changes },
          failing,
          {
            say: `You will be sentenced for the ${several ? 'offences' : 'offence'} ${next}. At that time you will be told how long these requirements will last.`,
          },
        ],
      },
    ]
  }
  const several = from.length > 1
  return [
    {
      title: 'Notification requirements',
      source: CARDS.notification,
      // The builder has no wording for one which follows from the order alone.
      own: from.length === 0,
      lines: [
        {
          say:
            from.length === 0
              ? `Because of the sexual harm prevention order, w${within} you must also go to a police station and tell them:`
              : `You have been convicted and sentenced for ${several ? 'sexual offences that are' : 'a sexual offence that is'} listed in Schedule 3 of the Sexual Offences Act 2003. W${within} you must also go to a police station and tell them:`,
        },
        TOLD_POLICE,
        { say: `${changes} You must confirm your details to the police every 12 months even if they are the same.` },
        { say: `You must comply with these notification requirements ${months === Infinity ? 'until further order' : `for ${formatMonths(months)}`}.` },
        failing,
      ],
    },
  ]
}

/** The interim disqualification, where the court does not sentence today. */
function interimPart(input: PronouncementInput): Part[] {
  return input.interim.length > 0 ? interimFor(input.interim) : []
}

function interimFor(offences: string[]): Part[] {
  return [
    {
      title: 'Interim disqualification',
      source: CARDS.interim,
      lines: [
        {
          say: `For the ${offences.length === 1 ? 'offence' : 'offences'} of ${listed(counting(offences))} we are imposing an interim disqualification. This starts now and will last for a period of six months or until you are sentenced, whichever comes first. When you are sentenced you will be told exactly how long your disqualification will be. Today’s disqualification will count towards any final disqualification that may be imposed.`,
        },
        {
          say: 'You cannot drive any motor vehicle on any road used by the public from this moment. If you drive whilst disqualified, you will commit a serious offence and you may be sent to prison and disqualified again.',
        },
      ],
    },
  ]
}

const reasonsContext = (bail: BailDecision): ReasonsContext => ({ several: bail.several, without: bail.withoutReasons })

/** The Crown Court the Defendant is committed to, as it follows "sitting at". */
const crownCourtPick = (script: Script, how: 'committed' | 'sent' = 'committed'): string =>
  script.pick(
    'crownCourt',
    `To which Crown Court is the Defendant being ${how}?`,
    'Search Crown Courts…',
    CROWN_COURTS,
  )

/** Each risk the conditions of bail are for, as it is said to the Defendant. */
const REAL_RISK: Record<Purpose, string> = {
  surrender: 'you will not come back to court',
  offend: 'you will commit an offence on bail',
  interfere: 'you will interfere with witnesses or obstruct the course of the case',
  protection: 'you will come to harm',
  reports: 'you will not be available for inquiries or a report to be made',
  interview: 'you will not attend an interview with your legal representative',
}

const RULE_14_2 = 'https://www.legislation.gov.uk/uksi/2025/909/rule/14.2'
const REASONS_FOR_GRANTING_BAIL: Basis = {
  lead: 'Under',
  cite: { text: 'Rule 14.2(5)(b) of the Criminal Procedure Rules 2025', href: RULE_14_2 },
  rest: ', you must give reasons for granting bail where the prosecution opposed it',
}
const REASONS_FOR_CONDITIONS: Basis = {
  lead: 'Under',
  cite: { text: 'Rule 14.2(5)(a) of the Criminal Procedure Rules 2025', href: RULE_14_2 },
  rest: ', you must give reasons for imposing conditions of bail',
}

/** Reasons ticked from a list, with one of the bench's own where none of them is it. */
function reasonsGiven(
  script: Script,
  key: string,
  label: string,
  options: { value: string; label: string }[],
  basis: Basis | undefined,
  example: string,
): string[] {
  const chosen = script.ticks(key, label, [...options, { value: 'other', label: 'Other' }], false, basis)
  const other = chosen.includes('Other') ? script.text(`${key}Other`, 'Specify the other reason', example) : ''
  return [...chosen.filter((c) => c !== 'Other'), ...(other ? [other] : [])]
}

/** Each risk as the question about it puts it, following "the Defendant will". */
const RISK_ASKED: Record<Purpose, string> = {
  surrender: 'fail to surrender to custody',
  offend: 'commit an offence on bail',
  interfere: 'interfere with the course of justice',
  protection: 'come to harm',
  reports: 'be unavailable for inquiries or a report',
  interview: 'fail to attend an interview with their legal representative',
}

/** Why the court believes the risks it has found to be real, from the reasons there would be for believing the
 * like on a remand. */
function reasonsForRisks(script: Script, bail: BailDecision): Line[] {
  const { risks } = bail
  const asked = risks.map((r) => RISK_ASKED[r])
  const all = asked.length > 1 ? `${asked.slice(0, -1).join(', ')} or ${asked[asked.length - 1]}` : asked[0]
  const { options, example } = reasonsFor(risks, reasonsContext(bail))
  const reasons = reasonsGiven(
    script,
    'riskReasons',
    `What are your reasons for believing that there is a real risk that the Defendant will ${all}?`,
    options,
    REASONS_FOR_CONDITIONS,
    example,
  )
  return reasons.length > 0 ? [{ say: 'We believe this because:' }, { list: reasons }] : []
}

/** Why bail is granted though the prosecution opposed it: what was said against it is met by the
 * conditions, or where there are none was not made out. */
function despiteOpposition(script: Script, bail: BailDecision): Line[] {
  // The exceptional circumstances are the reasons, and are given already.
  if (bail.exceptional) return []
  const opposed = script.choice(
    'prosecutionOpposed',
    'Did the prosecution want you to remand the Defendant into custody?',
    [
      { value: 'yes', label: 'Yes' },
      { value: 'no', label: 'No' },
    ],
    REASONS_FOR_GRANTING_BAIL,
  )
  if (opposed !== 'yes') return []
  const count = bail.conditions.length + bail.compulsory.length
  const answer =
    count > 0
      ? `adequately addressed by the bail ${count > 1 ? 'conditions' : 'condition'} we have specified`
      : 'not sufficiently made out'
  return [{ say: `We believe that the concerns raised by the prosecution in opposing bail are ${answer}.` }]
}

/** The power electronic monitoring is imposed under and everything that makes it out, in the one
 * sentence. Section 3AAB rests first on the sentence in prospect. */
function monitoringPower({ under, suspended, because }: Monitored): string {
  const prospect = 'there is a real prospect of a suspended sentence being imposed but not of immediate custody'
  const reasons = !suspended ? because : because.includes(', and ') ? `${prospect}, ${because}` : `${prospect}, and ${because}`
  return `We have imposed electronic monitoring under ${under} because ${reasons}.`
}

/** Whether a GPS tag, which needs nothing installed at home, is fitted before the Defendant leaves. */
const whereFitted = (script: Script) =>
  script.choice('tagWhere', 'Where is the GPS tag to be fitted?', [
    { value: 'court', label: 'At court' },
    { value: 'home', label: 'At home' },
  ])

const tagAddress = (script: Script): string =>
  script.text('tagAddress', 'At what address is the tag to be fitted?', 'e.g. 12 High Road, Wood Green, London, N22 6BX')

/** Being tagged, as the published pronouncement explains it. */
function tagging(script: Script, monitored: Monitored, date: Date): Line[] {
  const { conditions, gps, curfew } = monitored
  const where = gps ? whereFitted(script) : 'home'
  const atCourt = where === 'court'
  const lines: Line[] = [
    { say: `The following ${conditions.length === 1 ? 'condition' : 'conditions'} will be electronically monitored:` },
    { list: conditions },
    {
      say: `You will be fitted with ${gps ? 'a GPS' : 'an electronic'} tag ${atCourt ? 'here at court today' : 'at your address'} by the monitoring company. The tag must be worn at all times during the term of the bail condition. You must not remove or interfere with the tagging equipment in any way${gps ? ', and you must keep the battery charged' : ''}. You must ${atCourt ? 'co-operate with' : 'allow access for'} the monitoring company staff so they can fit the tag and explain how it works. You must comply with any reasonable instructions given to you.`,
    },
  ]
  // Without a tagged curfew there is no time the Defendant has to be in for it to be fitted.
  if (!curfew && where === 'home') {
    const address = monitored.address || tagAddress(script)
    const until = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 2)
    lines.push({
      say: `You must remain at ${address} between 5pm and midnight until ${sayDate(until)}, so your tag can be fitted and the monitoring equipment installed. This condition will end once the tag has been fitted. You must co-operate with the fitting of the tag and installation of the monitoring equipment.`,
    })
  }
  return lines
}

/** The next hearing here, which can be put off only so far after conviction: 3 weeks in custody, 4 on bail, or the
 * 28 days of a remand to hospital (Magistrates' Courts Act 1980, s.10(3); Powers of Criminal Courts (Sentencing)
 * Act 2000, s.11(2); Mental Health Act 1983, s.35(7)). */
const nextHearing = (script: Script, input: PronouncementInput): string =>
  script.when(
    'nextHearing',
    'When is the next hearing?',
    dayAfter(input.today === 'remandHospital' || input.bail?.granted ? 28 : 21, ukToday(input.date)),
  )

/** Why bail is granted to a Defendant who tested positive and refused to be assessed, where that is so. */
function despiteDrugs(script: Script, bail: BailDecision): Line[] {
  if (!bail.drugsRefused) return []
  const why = reasonsGiven(
    script,
    'noRiskReasons',
    'What are your reasons for believing that there is no significant risk of the Defendant committing an offence while on bail?',
    reasonsForNoRisk(reasonsContext(bail)),
    undefined,
    'e.g. you are due to start a residential rehabilitation programme',
  )
  return [
    {
      say: 'We are satisfied that even though you have tested positive for Class A drugs and refused treatment there is no significant risk of you committing further offences because:',
    },
    { list: why },
  ]
}

/** Why each thing for which bail is refused is believed. */
function reasonsForBelief(script: Script, bail: BailDecision, beliefs: Belief[], protection: boolean): Line[] {
  if (beliefs.length === 0 && !protection) return []
  const { options, example } = reasonsFor([...beliefs, ...(protection ? (['protection'] as const) : [])], reasonsContext(bail))
  const reasons = reasonsGiven(
    script,
    beliefs.length > 0 ? 'remandBasis' : 'protectionReasons',
    whyBelieved(beliefs, protection),
    options,
    // With no right to bail, the question before this has said so.
    bail.right ? reasonsForWithholdingBail(true) : undefined,
    example,
  )
  return reasons.length > 0 ? [{ say: 'We believe this because:' }, { list: reasons }] : []
}

/** Bail, or the remand, where the Defendant leaves court with the case
 * unfinished. */
function bailPart(
  script: Script,
  input: PronouncementInput,
  crownCourt: string | null,
  crownOrder = false,
  /** What else the Defendant is to appear for: the trial of what is sent for it. */
  too = '',
  /** The offences it is for, where the Defendant is held from today for something else. */
  only: string[] = [],
): Part[] {
  const bail = input.bail
  if (!bail) return []
  const crown = crownCourt !== null
  const when = crown
    ? script.when('crownHearing', 'When is the Defendant to appear at the Crown Court?')
    : nextHearing(script, input)
  // Named in full each time it is said: which court, on what date, at what time and
  // in which courtroom.
  const where = crown ? `the Crown Court sitting at ${crownCourt}` : 'this court'
  const youAre = only.length > 0 ? `For the ${only.length === 1 ? 'offence' : 'offences'} of ${listed(counting(only))}, you are` : 'You are'
  // Said first where it is so, since it is the footing the decision that follows is
  // made on. The only Defendant without the right here is one already convicted and
  // not being adjourned for a report.
  // Where section 25 applies, that is the footing instead, and why bail is granted all the same.
  const noRight: Line[] = bail.exceptional
    ? [
        {
          say: `Because of the offence before us and your previous conviction, we can grant you bail only if there are exceptional circumstances. We find that there are, because ${closed(
            script.text(
              'bailExceptional',
              'What are the exceptional circumstances which justify granting bail?',
              'e.g. you are seriously ill and receiving treatment in hospital',
            ),
          )}`,
        },
      ]
    : bail.right
    ? []
    : [
        {
          say: crownOrder
            ? 'In these circumstances, you do not have a general right to bail.'
            : 'Because you have been convicted, you do not have a general right to bail.',
        },
      ]
  if (!bail.granted) {
    const remanded: Line = {
      say: crown
        ? `${youAre} remanded ${crownOrder ? 'into' : 'in'} custody to appear before ${where} on ${when}.`
        : `${youAre} remanded in custody ${too ? `to appear before ${where} on ${when}${too}` : `until ${when}`}.`,
    }
    // Not where a judge of the Crown Court is to decide about bail first.
    if (bail.barred)
      return [
        {
          title: 'Remand in custody',
          own: true,
          lines: [
            { say: BARRED[bail.barred] },
            bail.barred === 'murder'
              ? {
                  say: `${youAre} remanded in custody to be brought before a judge of the Crown Court, who must decide about bail by the end of ${dayInWords(lastCourtDay(2, ukToday(input.date)))}.`,
                }
              : remanded,
          ],
        },
      ]
    // With no right to bail, no exception to it has been found and none is recited:
    // bail is refused in the court's discretion, for the reasons the court gives.
    if (!bail.right || bail.grounds.length === 0) {
      const { options, example } = reasonsFor(['surrender', 'offend', 'interfere', 'protection'], reasonsContext(bail))
      const why = reasonsGiven(
        script,
        'refusalReasons',
        'What are your reasons for refusing bail?',
        options,
        reasonsForWithholdingBail(bail.right),
        example,
      )
      const refused: Line[] = [{ say: 'We are not granting you bail because:' }, { list: why }]
      return [
        {
          title: 'Remand in custody',
          own: true,
          // On a committal of the Crown Court's own order the reasons come first and
          // the remand closes the pronouncement.
          lines: crownOrder
            ? [...noRight, ...refused, remanded]
            : [...noRight, remanded, ...refused],
        },
      ]
    }
    // With the right to bail, the reasons are the exceptions the bail decision found
    // made out — said to the Defendant, not asked for again. Only what was believed has reasons
    // to be given: a fact is its own.
    const believed = believedOf(bail.grounds)
    const associated = believed.includes('associated')
      ? script.text('associatedPerson', 'Who is the associated person?', 'e.g. Jane Smith')
      : ''
    const said = exceptionsSaid(bail.grounds, { ...bail, associated })
    const basis = reasonsForBelief(script, bail, believed, bail.grounds.some((g) => g.key === 'protection'))
    return [
      {
        title: 'Remand in custody',
        source: CARDS.remand,
        lines: [
          ...(crownOrder ? [] : [remanded]),
          { say: said.lead },
          { list: said.list },
          ...basis,
          ...(crownOrder ? [remanded] : []),
        ],
      },
    ]
  }
  const offence = `If you do not come back to court at ${too ? 'those dates and times' : 'that date and time'}, you may commit an offence. You could be arrested, fined or sent to prison. If you commit an offence while on bail, your sentence will be greater.`
  const { compulsory, conditions } = bail
  if (conditions.length + compulsory.length === 0) {
    return [
      {
        title: 'Unconditional bail',
        source: CARDS.bailUnconditional,
        lines: [
          ...noRight,
          { say: `${youAre} granted unconditional bail to appear before ${where} on ${when}${too}. ${offence}` },
          ...despiteDrugs(script, bail),
          ...despiteOpposition(script, bail),
        ],
      },
    ]
  }
  // A condition the Act requires is not for any risk, so with no other there is no risk to be said.
  const risks = conditions.length > 0 ? bail.risks : []
  const { monitored } = bail
  const believed = risks.length > 0 ? reasonsForRisks(script, bail) : []
  // Asked before anything about a tag, though it is said last.
  const drugs = despiteDrugs(script, bail)
  const opposition = despiteOpposition(script, bail)
  const these = (list: string[]) => (list.length > 1 ? 'conditions' : 'condition')
  const otherwise = 'If you do not, you could be arrested and brought back to court, where your bail will be reconsidered.'
  return [
    {
      title: 'Conditional bail',
      source: CARDS.bailConditional,
      lines: [
        ...noRight,
        { say: `${youAre} granted bail with conditions to appear before ${where} on ${when}${too}. ${offence}` },
        ...(compulsory.length > 0
          ? [
              {
                say: `You must comply with the following ${these(compulsory)}${conditions.length > 0 ? ':' : `. ${otherwise}`}`,
              },
              { list: compulsory },
            ]
          : []),
        // Not in the published words, which go straight to the conditions.
        ...(risks.length === 1
          ? [{ say: `We are satisfied that there is a real risk that ${REAL_RISK[risks[0]]}.` }]
          : risks.length > 1
            ? [{ say: 'We are satisfied that there is a real risk that:' }, { list: risks.map((r) => REAL_RISK[r]) }]
            : []),
        ...believed,
        ...(conditions.length > 0
          ? [
              {
                say: `Because of that, we ${compulsory.length > 0 ? 'also ' : ''}find the following ${these(conditions)} necessary. You must comply with ${
                  compulsory.length > 0 ? 'all of your conditions' : conditions.length > 1 ? 'them' : 'it'
                }. ${otherwise}`,
              },
              { list: conditions },
            ]
          : []),
      ],
    },
    ...(monitored
      ? [{ title: 'Electronic monitoring', source: CARDS.bailMonitoring, lines: tagging(script, monitored, input.date) }]
      : []),
    {
      title: 'Reasons for conditional bail',
      source: CARDS.bailConditional,
      lines: [
        ...(monitored ? [{ say: monitoringPower(monitored) }] : []),
        ...drugs,
        ...opposition,
      ],
    },
  ].filter((part) => part.lines.length > 0)
}

/** How each kind of Crown Court order is spoken of, one and several. */
const CROWN_ORDER_WORDS: Record<
  string,
  {
    imposed: [string, string]
    /** When it was committed, as a further offence breaches it; null where it is enough that the Defendant is
     * convicted while the order is in force. */
    during: [string, string] | null
    /** The order as a further offence breaches it; null where it does not. */
    breached: [string, string] | null
    /** What it now lays the Defendant open to, by whether it was for several offences. */
    liable: (several: boolean) => string
    your: [string, string]
  }
> = {
  SSO: {
    imposed: ['a suspended custodial sentence', 'suspended custodial sentences'],
    during: [
      'during the operational period of the suspended sentence order',
      'during the operational periods of the suspended sentence orders',
    ],
    breached: ['the suspended sentence order', 'the suspended sentence orders'],
    liable: () => 'The custodial period of your suspended sentence is now liable to be activated.',
    your: ['your suspended sentence', 'your suspended sentences'],
  },
  CO: {
    imposed: ['a community order', 'community orders'],
    during: null,
    breached: null,
    liable: (several) =>
      `The community order is now liable to be revoked, and you may be re-sentenced for the original ${several ? 'offences' : 'offence'}.`,
    your: ['your community order', 'your community orders'],
  },
  CD: {
    imposed: ['a conditional discharge', 'conditional discharges'],
    during: [
      'during the period of the conditional discharge',
      'during the periods of the conditional discharges',
    ],
    breached: ['the conditional discharge', 'the conditional discharges'],
    liable: (several) =>
      `You are now liable to be sentenced for the ${several ? 'offences' : 'offence'} for which you were conditionally discharged.`,
    your: ['your conditional discharge', 'your conditional discharges'],
  },
}

/** The committal of an order the Crown Court made, explained to the Defendant: what
 * the order was, how the new offences bear on it, and why it has to go up. */
function crownOrderCommittal(
  c: NonNullable<PronouncementInput['committal']>,
  sitting: string,
): string {
  // One entry for each kind of order, in the order they are before the court.
  const kinds = [...new Set(c.crownOrders.map((o) => o.short))].flatMap((short) => {
    const words = CROWN_ORDER_WORDS[short]
    if (!words) return []
    const orders = c.crownOrders.filter((o) => o.short === short)
    return [
      {
        words,
        n: orders.length > 1 ? 1 : 0,
        convictions: orders.length > 1 || orders[0].several,
        title: listed(counting(orders.flatMap((o) => o.offences))),
      },
    ]
  })
  const severalOrders = c.crownOrders.length > 1
  const s15 = c.dangerous?.offences ?? []
  const fresh = [...c.s14, ...s15, ...c.s18, ...c.s20]
  const convicted = [...fresh, ...c.notSent]
  const also = `We are also committing your new ${fresh.length === 1 ? 'conviction' : 'convictions'}${c.notSent.length > 0 ? ` for ${listed(counting(fresh))}` : ''} to the Crown Court to be sentenced at the same time`
  // Each new offence goes up under the power that reaches it, and is named only
  // where several divide them.
  const powers = [
    { offences: c.s14, law: 'Section 14 of the Sentencing Act 2020' },
    { offences: s15, law: 'Section 15 of the Sentencing Act 2020' },
    { offences: c.s18, law: 'Section 18 of the Sentencing Act 2020' },
    { offences: c.s20, law: c.alongside },
  ].filter((p) => p.offences.length > 0)
  const under =
    powers.length < 2
      ? `${also} under ${powers[0]?.law ?? c.alongside}.`
      : `${also}: ${listed(powers.map((p) => `${listed(counting(p.offences))} under ${p.law}`))}.`

  const imposed = listed(
    kinds.map(
      (k) => `${k.words.imposed[k.n]} for your ${k.convictions ? 'convictions' : 'conviction'} of ${k.title}`,
    ),
  )
  // Named only where some of the orders are breached and some are not; otherwise
  // "the order" says it.
  const breached = kinds.filter((k) => k.words.breached)
  const during = listed(kinds.flatMap((k) => (k.words.during ? [k.words.during[k.n]] : [])))
  const breaching =
    breached.length === 0
      ? ''
      : breached.length === kinds.length
        ? `, thus breaching the ${severalOrders ? 'orders' : 'order'}`
        : `, thus breaching ${listed(breached.map((k) => k.words.breached![k.n]))}`
  const provisions = listed([...new Set(c.crownOrders.map((o) => o.provision))])

  return [
    `The Crown Court previously imposed ${imposed}.`,
    `You are now convicted of ${convicted.length === 1 ? 'a new offence' : 'new offences'} of ${listed(counting(convicted))} ${during ? `committed ${during}` : 'while the community order is in force'}${breaching}.`,
    ...kinds.map((k) => k.words.liable(k.convictions)),
    `Because the Crown Court imposed the ${severalOrders ? 'orders' : 'order'}, only they can decide what should happen regarding ${listed(kinds.map((k) => k.words.your[k.n]))}.`,
    `We are therefore committing you to ${sitting} under ${provisions}.`,
    ...(fresh.length > 0 ? [under] : []),
    ...(c.s14.length > 0
      ? [
          `The ${c.s14.length === 1 ? 'offence' : 'offences'} of ${listed(counting(c.s14))} ${c.s14.length === 1 ? 'is' : 'are'} so serious that you need greater punishment than we can give.`,
        ]
      : []),
    ...(c.dangerous ? [dangerousWords(c.dangerous.kinds)] : []),
  ].join(' ')
}

/** Why the Defendant goes to the Crown Court as a dangerous offender. */
const dangerousWords = (kinds: string): string =>
  `We believe that you pose a significant risk of serious harm to members of the public by the commission of further ${kinds} offences. Only the Crown Court can decide whether you should be given an extended sentence.`

/** The committal for a restriction order, the Defendant detained in hospital or in
 * custody in the meantime. The builder has no wording for it: this follows its hospital order, and
 * its adjournment for medical reports for the hospital the Defendant is taken to. */
const noSeparateWords = (offences: string[]): string =>
  `For the ${offences.length === 1 ? 'offence' : 'offences'} of ${listed(counting(offences))} there will be no separate penalty.`

/** What becomes of the prior orders a hospital or guardianship order does not take in. */
function besideOrder(input: PronouncementInput): Part[] {
  return [
    ...(input.cdsLeft.length > 0
      ? [{ title: 'Conditional discharge', own: true, lines: passedLines(input.cdsLeft) }]
      : []),
    ...(input.ssoAdjourned
      ? [
          {
            title: 'Suspended sentence order',
            own: true,
            lines: [
              {
                say: 'We are adjourning the matter of your suspended sentence order without fixing a date. You will be told if you need to come back to court for it.',
              },
            ],
          },
        ]
      : []),
  ]
}

/** Everything taking no separate penalty. A prior order then goes on, but that a community order can be
 * revoked for all that its offences are not sentenced again. `input` is given where there are sentences beside it, and its
 * offences are then named among all of those dealt with. */
function passedLines(passed: CommittalName[], input?: PronouncementInput): Line[] {
  const named = (p: CommittalName) => (p.offences ? listed(counting(p.offences)) : p.title)
  const taken = passed.filter((p) => orderKept(p.key) === null).map((p): Named => ({ matter: passedMatter(p) }))
  const names = input ? namesHere(input) : offenceNames(taken.map((p) => p.matter))
  // One for which compensation is ordered is spoken of by itself, with what is to be paid.
  const paying = (p: Named) => input && compensationWords(input, p.matter.key)
  const plain = taken.filter((p) => !paying(p))
  const co = passed.find((p) => orderKept(p.key) === 'co')
  // A discharge is named by its offence where the others it was imposed with are dealt with.
  const cds = passed.filter((p) => orderKept(p.key) === 'cd' && !p.apart).length
  const apart = passed.filter((p) => p.apart).map(named)
  const left = [
    ...(co && co.co !== 'revoke' ? ['community order'] : []),
    ...(cds > 0 ? [`conditional ${cds > 1 ? 'discharges' : 'discharge'}`] : []),
    ...(apart.length > 0 ? [`conditional discharge for ${listed(apart)}`] : []),
  ]
  return [
    ...(plain.length > 0 ? [{ say: `For ${offencesOf(names, plain)} there will be no separate penalty.` }] : []),
    ...taken
      .filter(paying)
      .map((p) => ({ say: `For ${offenceOf(names, p)} there will be no separate penalty, but we order that you pay ${paying(p)}` })),
    ...(co?.co === 'revoke'
      ? [{ say: `We are revoking the community order you were given for ${named(co)}, with no separate penalty.` }]
      : []),
    ...(left.length > 0
      ? [{ say: `We are taking no action on your ${listed(left)}, which ${left.length > 1 || cds > 1 ? 'stay' : 'stays'} in force.` }]
      : []),
  ]
}

/** Where the Defendant is held until a hospital admits them, as the end of a sentence:
 * nothing where the court gives no direction. */
function untilAdmission(admission: Admission | null): string {
  return admission?.safety ? ` and until then you will be kept in a place of safety at ${admission.safety}` : ''
}

/** Why a case goes up for a restriction order, whichever power commits it. */
const RESTRICTION =
  'We have considered your medical reports and all the circumstances. We think that you should be detained in hospital for treatment and that a Restriction Order should also be made. Only the Crown Court can make a Restriction Order.'

function detainedParts(script: Script, input: PronouncementInput): Part[] {
  const d = input.detained
  if (!d) return []
  const court = crownCourtPick(script)
  const when = script.when('crownHearing', 'When is the Defendant to appear at the Crown Court?')
  const sitting = `the Crown Court sitting at ${court} on ${when}`
  const s43 = 'Section 43 of the Mental Health Act 1983'
  const hospital = d.admission?.hospital ?? ''
  return [
    {
      title: 'Committal for a restriction order',
      own: true,
      lines: [
        { say: RESTRICTION },
        d.crownOrders.length > 0
          ? {
              say: crownOrderCommittal(
                {
                  s14: [],
                  s18: [],
                  s20: [...d.offences, ...d.along],
                  orders: d.orders,
                  combined: false,
                  crownOrders: d.crownOrders,
                  noSeparate: [],
                  notSent: [],
                  alongside: d.along.length > 0 ? `${s43} and Section 20(2) of the Sentencing Act 2020` : s43,
                },
                sitting,
              ),
            }
          : {
              say: `You are therefore committed to ${sitting} to be dealt with for the ${d.offences.length + d.along.length === 1 ? 'offence' : 'offences'} of ${listed(counting([...d.offences, ...d.along]))}.`,
            },
        ...(d.orders.length > 0
          ? [
              { say: 'The following will also be dealt with at the same time by the Crown Court:' } as Line,
              { list: d.orders.map(yourOrder) } as Line,
            ]
          : []),
        {
          say:
            d.place === 'hospital'
              ? d.admission?.today
                ? `You will be taken today to ${hospital}, where arrangements have been made to admit you. You will be detained there until the Crown Court has dealt with your case.`
                : `You will be taken to ${hospital} as soon as it is able to admit you${untilAdmission(d.admission)}. You will then be detained in the hospital until the Crown Court has dealt with your case.`
              : `You are remanded in custody to appear before ${sitting}.`,
        },
        ...(d.noSeparate.length > 0 ? [{ say: noSeparateWords(d.noSeparate) }] : []),
      ],
    },
    ...(d.interim.length > 0 ? interimFor(d.interim) : []),
  ]
}

/** The sending of what can only be tried in the Crown Court, and of what is related to it. */
function sendingPart(sent: PronouncementInput['sent'], sitting: string): Part {
  const own = sent.filter((c) => !c.related).map((c) => c.title)
  const related = sent.filter((c) => c.related).map((c) => c.title)
  return {
    title: 'Sending for trial',
    own: true,
    lines: [
      {
        say: `The ${own.length === 1 ? 'offence' : 'offences'} of ${listed(counting(own))} can only be dealt with by the Crown Court. We are therefore sending you to ${sitting} for trial for ${own.length === 1 ? 'that offence' : 'those offences'}.`,
      },
      ...(related.length > 0
        ? [
            {
              say: `We are also sending you there for trial for the related ${related.length === 1 ? 'offence' : 'offences'} of ${listed(counting(related))}.`,
            },
          ]
        : []),
    ],
  }
}

const UNDERSTAND: Part = { title: 'Conclusion', lines: [{ say: 'Do you understand?' }] }

const HOSPITAL_WHEN = [
  { value: 'today', label: 'Today' },
  {
    value: 'within the next 28 days and until then you will be kept in a place of safety',
    label: 'Within 28 days, kept in a place of safety until then',
  },
]

export interface Pronouncement {
  parts: Part[]
  /** Every question the text depends on, in the order the text uses them. */
  asks: Ask[]
  /** Those that must be answered and have not been. The text is complete, and is
   * shown, only when there are none. */
  open: Ask[]
}

/** The whole pronouncement for the outcome of the hearing. */
export function pronounce(input: PronouncementInput, details: Details): Pronouncement {
  const script = new Script(details)
  const { assessment } = input
  const imprisonable =
    input.sent.length > 0 ||
    input.committal?.custodial === true ||
    input.sso !== null ||
    assessment.results.some((r) => r.matter.offence.classification?.kind !== 'summary_non_imprisonable')
  // Where something is sent for trial and the rest is not committed with it, that is said first,
  // with the sitting it is sent to.
  const sentAlone = input.sent.length > 0 && input.today !== 'commit'
  const trialCourt = sentAlone
    ? crownCourtPick(script, 'sent')
    : null
  const trialDate = sentAlone ? script.when('crownHearing', 'When is the Defendant to appear at the Crown Court?') : ''
  const trialToo = sentAlone ? ` and before the Crown Court sitting at ${trialCourt} on ${trialDate}` : ''
  const trial = sentAlone
    ? [
        sendingPart(
          input.sent,
          `the Crown Court sitting at ${trialCourt} on ${trialDate}`,
        ),
      ]
    : []
  // What the Defendant is told of a pre-sentence report, wherever sentencing is adjourned for one.
  const probation = (kind: string, meeting: string): Line[] => [
    {
      say: `You must see and co-operate with a probation officer who will prepare ${kind} which will give us more information about you. You may be asked questions to help them consider whether you are suitable for a particular sentence. This is not an indication of the sentence you may be given. The court may impose any sentence that the law allows${imprisonable ? ', including a custodial sentence' : ''}.`,
    },
    ...(meeting ? [{ say: meeting }] : []),
    ...(assessment.canCommit
      ? [{ say: 'We could still commit you to the Crown Court for a greater sentence than we can impose.' }]
      : []),
  ]
  // How the Defendant is held until the trial, where everything else is dealt with today.
  const untilTrial = (): Part[] => (sentAlone ? bailPart(script, input, trialCourt, false, '', input.heldToday ? input.sent.map((c) => c.title) : []) : [])
  const done = (parts: Part[]): Pronouncement => ({ parts: [...trial, ...parts], asks: script.asks, open: script.open })

  // When a Defendant told of notification in the meantime is to be sentenced, as the hearing itself is asked for.
  const adjourned = () => `on ${nextHearing(script, input)}`
  const atCrownCourt = () =>
    `at the Crown Court sitting at ${crownCourtPick(script)} on ${script.when('crownHearing', 'When is the Defendant to appear at the Crown Court?')}`

  switch (input.today) {
    case 'psr': {
      const until = input.psrToday
        ? `${script.time('psrTime', 'Until what time today is the case put back?')} today`
        : nextHearing(script, input)
      // Not where the report is made today: the Defendant is seen at court, at once.
      const meeting = input.psrToday ? '' : probationMeeting(script, input)
      return done([
        {
          title: 'Adjournment for a pre-sentence report',
          source: CARDS.psr,
          lines: [
            { say: `We are putting your case back until ${until}.` },
            ...probation(input.psrToday ? 'an oral report' : 'a written report', meeting),
          ],
        },
        ...interimPart(input),
        ...(input.psrToday ? [] : notificationParts(script, input, `on ${until}`)),
        // With the report made today, only what is sent for trial is still to be bailed for.
        ...(input.psrToday ? untilTrial() : bailPart(script, input, null, false, trialToo)),
      ])
    }

    case 'medical': {
      const { bail } = input
      // The examination is a condition of bail, so it is said with the others and, on a
      // remand in custody, not at all.
      const examination = () => {
        const at = script.text('examAt', 'Where must the Defendant attend for examination?', 'e.g. Chase Farm Hospital')
        return [
          `Undergo medical examination by ${input.doctors === 'one' ? 'a doctor' : 'two doctors'}, and attend at ${at} for this to take place`,
          'Comply with any directions that are given to you for that examination',
        ]
      }
      return done([
        {
          title: 'Adjournment for medical reports',
          source: CARDS.medical,
          lines: [
            { say: `We need ${input.doctors === 'one' ? 'a medical report from a doctor' : 'medical reports from two doctors'} before we decide how to deal with you for your ${assessment.results.length === 1 ? 'offence' : 'offences'}.` },
            {
              say: `Your case will be heard on ${nextHearing(script, input)}.`,
            },
            ...(input.withPsr ? probation('a written report', probationMeeting(script, input)) : []),
          ],
        },
        ...interimPart(input),
        ...notificationParts(script, input, adjourned()),
        ...bailPart(
          script,
          bail?.granted
            ? {
                ...input,
                bail: { ...bail, compulsory: [...examination(), ...bail.compulsory.filter((c) => c !== examinationCondition(input.doctors))] },
              }
            : input,
          null,
          false,
          trialToo,
        ),
      ])
    }

    case 'hospital':
      return done([
        {
          title: 'Hospital order',
          source: CARDS.hospital,
          lines: [
            {
              say: 'We have considered your medical reports and all the circumstances and are making a hospital order so that you get the treatment you need.',
            },
            {
              say: `You will be taken to ${input.hospitalOrder ? (input.hospitalOrder.admission?.hospital ?? '') : script.text('hospital', 'Which hospital?', 'e.g. Chase Farm Hospital')} ${
                // Settled by the Mental Health questions where they led to the order.
                input.hospitalOrder
                  ? input.hospitalOrder.admission?.today
                    ? 'today'
                    : `within the next 28 days${untilAdmission(input.hospitalOrder.admission)}`
                  : (script.choice('hospitalWhen', 'When is the Defendant to be admitted?', HOSPITAL_WHEN) ?? '')
              }.`,
            },
            { say: 'How long you stay in hospital will depend upon how well you respond to your treatment.' },
            ...(input.hospitalOrder
              ? [
                  {
                    say: `The hospital order is made for the ${input.hospitalOrder.offences.length === 1 ? 'offence' : 'offences'} of ${listed(counting(input.hospitalOrder.offences))}.`,
                  },
                  ...(input.hospitalOrder.noSeparate.length > 0
                    ? [
                        {
                          say: noSeparateWords(input.hospitalOrder.noSeparate),
                        },
                      ]
                    : []),
                ]
              : []),
          ],
        },
        ...(input.hospitalOrder
          ? [
              ...priorParts(input),
              ...besideOrder(input),
              ...drivingParts(script, input),
              ...moneyParts(input),
              ...ancillaryParts(script, input),
            ]
          : []),
        ...notificationParts(script, input),
        ...untilTrial(),
        UNDERSTAND,
      ])

    // The builder has no wording for this order: it opens as its hospital order does, and
    // says what section 8(1) lets a guardian require.
    case 'guardianship': {
      const g = input.guardianship
      const offences = g?.offences ?? []
      return done([
        {
          title: 'Guardianship order',
          own: true,
          lines: [
            {
              say: 'We have considered your medical reports and all the circumstances and are making a guardianship order so that you get the care and support you need.',
            },
            {
              say: `Your guardian will be ${g?.name ?? ''}.`,
            },
            {
              say: 'Your guardian can decide where you live. Your guardian can also require you to attend places for medical treatment, work, education or training, and to allow a doctor, an approved mental health professional or another specified person to see you where you live.',
            },
            {
              say: `The guardianship order is made for the ${offences.length === 1 ? 'offence' : 'offences'} of ${listed(counting(offences))}.`,
            },
            ...(g && g.noSeparate.length > 0 ? [{ say: noSeparateWords(g.noSeparate) }] : []),
          ],
        },
        ...priorParts(input),
        ...besideOrder(input),
        ...drivingParts(script, input),
        ...moneyParts(input),
        ...ancillaryParts(script, input),
        ...notificationParts(script, input),
        ...untilTrial(),
        UNDERSTAND,
      ])
    }

    case 'detain':
      return done([
        ...detainedParts(script, input),
        ...drivingParts(script, input),
        ...notificationParts(script, input, atCrownCourt()),
        ...untilTrial(),
        UNDERSTAND,
      ])

    // The builder has no wording for this adjournment: it opens as the one for a
    // pre-sentence report does.
    case 'hospitalEvidence':
      return done([
        {
          title: input.awaiting === 'medical' ? 'Adjournment for further medical evidence' : input.awaiting === 'guardian' ? 'Adjournment for evidence of a willing guardian' : 'Adjournment for evidence of hospital admission arrangements',
          own: true,
          lines: [
            {
              say: `We are putting your case back until ${nextHearing(script, input)}.`,
            },
            {
              say: input.awaiting === 'crownPlace'
                ? 'We think that your case should go to the Crown Court so that it can consider detaining you in hospital for treatment, with a Restriction Order. Before we decide, we need evidence about whether a hospital can admit you until the Crown Court has dealt with your case.'
                : input.awaiting === 'reportPlace'
                  ? 'We are considering remanding you to hospital for reports from two doctors on your mental condition. Before we decide, we need evidence about whether a hospital can admit you within 7 days.'
                  : `We are considering making a ${input.sought} order so that you get the ${input.sought === 'guardianship' ? 'care and support' : 'treatment'} you need. Before we decide, we need ${
                      input.awaiting === 'medical'
                        ? `further medical evidence about you from ${input.doctors === 'one' ? 'a doctor' : 'two doctors'}`
                        : input.awaiting === 'guardian'
                          ? 'evidence about whether a local authority or another person is willing to be your guardian'
                          : 'evidence about whether a hospital can admit you within 28 days'
                    }.`,
            },
            ...(input.informant
              ? [{ say: `We are also requesting information from ${inSentence(input.informant)} about hospitals which could admit you.` }]
              : []),
            ...(input.authority
              ? [{ say: `We are also requesting information from the local social services authority for ${input.authority} about whether it, or someone it approves, is willing to be your guardian.` }]
              : []),
          ],
        },
        ...interimPart(input),
        ...notificationParts(script, input, adjourned()),
        ...bailPart(script, input, null, false, trialToo),
      ])

    // The builder has no wording for this remand: it opens as its adjournment for medical
    // reports does, and takes the Defendant to hospital as its hospital order does.
    case 'remandHospital': {
      const admission = input.remandAdmission
      const hospital = admission?.hospital ?? ''
      return done([
        {
          title: 'Remand to hospital for reports',
          own: true,
          lines: [
            {
              say: `We need reports from two doctors on your mental condition before we decide how to deal with you for your ${assessment.results.length === 1 ? 'offence' : 'offences'}. We think that it would not be practicable for those reports to be made if you were released on bail.`,
            },
            {
              say: `You are therefore remanded to hospital. You will be taken to ${hospital} ${admission?.today ? 'today' : `within the next 7 days${untilAdmission(admission)}`}.`,
            },
            {
              say: `Your case will be heard on ${nextHearing(script, input)}. You will be detained in the hospital until then, unless the court ends the remand sooner.`,
            },
          ],
        },
        ...interimPart(input),
        ...notificationParts(script, input, adjourned()),
        ...untilTrial(),
        UNDERSTAND,
      ])
    }

    case 'interimHospital':
      return done([
        {
          title: 'Interim hospital order',
          source: CARDS.interimHospital,
          lines: [
            {
              say: `We are making an interim hospital order until ${script.date('interimUntil', 'Until what date is the interim hospital order made?')}. We have considered two medical reports and are satisfied that you are suffering from ${script.text('disorder', 'What is the Defendant suffering from?', 'e.g. paranoid schizophrenia')}.`,
            },
            {
              say: `You will be admitted to ${script.text('hospital', 'Which hospital?', 'e.g. Chase Farm Hospital')} ${script.choice('hospitalWhen', 'When is the Defendant to be admitted?', HOSPITAL_WHEN) ?? ''}.`,
            },
            {
              say: 'While you are in hospital further reports will be prepared to help us make a decision on how we should deal with you.',
            },
          ],
        },
      ])

    case 'commit': {
      const c = input.committal
      const also = c ? [...counting([...(c.dangerous ? c.s18 : []), ...c.s20]), ...c.orders.map(yourOrder)] : []
      const many = (c?.s14.length ?? 0) !== 1 || c?.combined === true
      // Everything is sent for trial, and nothing is committed with it.
      const onlySent =
        c !== null && !c.dangerous && [c.s14, c.s18, c.s20, c.crownOrders].every((list) => list.length === 0)
      const court = crownCourtPick(script, onlySent ? 'sent' : 'committed')
      const when = script.when('crownHearing', 'When is the Defendant to appear at the Crown Court?')
      const sitting = `the Crown Court sitting at ${court} on ${when}`
      // Where a report is requested for the Crown Court, the Defendant is told of it
      // in the words of the adjournment for a pre-sentence report, turned to the
      // court that will have the report.
      const meeting = input.committalPsr ? probationMeeting(script, input) : ''
      const report: Part[] = input.committalPsr
        ? [
            {
              title: 'Pre-sentence report',
              own: true,
              lines: [
                { say: 'We are requesting a pre-sentence report for the Crown Court.' },
                {
                  say: `You must see and co-operate with a probation officer who will prepare a written report which will give the Crown Court more information about you. You may be asked questions to help them consider whether you are suitable for a particular sentence. This is not an indication of the sentence you may be given. The Crown Court may impose any sentence that the law allows${imprisonable ? ', including a custodial sentence' : ''}.`,
                },
                ...(meeting ? [{ say: meeting }] : []),
              ],
            },
          ]
        : []
      // The Crown Court made an order only it can deal with: the committal is
      // explained from that order, and the new offences follow it up.
      const sending = input.sent.length > 0 ? [sendingPart(input.sent, sitting)] : []
      if (onlySent) {
        // The Crown Court has its own power over each prior order, but only on a conviction.
        const priors: Line[] =
          c.orders.length > 0
            ? [{ say: 'If you are convicted there, the Crown Court can also deal with the following:' }, { list: c.orders.map(yourOrder) }]
            : []
        return done([
          ...sending.map((part) => ({ ...part, lines: [...part.lines, ...priors] })),
          ...report,
          ...bailPart(script, input, court),
        ])
      }
      if (c && c.crownOrders.length > 0) {
        return done([
          ...sending,
          {
            title: 'Committal to the Crown Court',
            own: true,
            lines: [
              { say: crownOrderCommittal(c, sitting) },
              ...(c.orders.length > 0
                ? [
                    { say: 'The following will also be dealt with at the same time by the Crown Court:' } as Line,
                    { list: c.orders.map(yourOrder) } as Line,
                  ]
                : []),
              ...passedLines(c.noSeparate),
            ],
          },
          ...report,
          ...drivingParts(script, input),
          ...interimPart(input),
          ...notificationParts(script, input, atCrownCourt()),
          ...bailPart(script, input, court, true),
        ])
      }
      // The published wording is for a committal because the offence is too serious
      // for this court.
      const opening =
        c?.dangerous
          ? `You are committed to ${sitting} for sentence for the ${c.dangerous.offences.length === 1 ? 'offence' : 'offences'} of ${listed(counting(c.dangerous.offences))}. ${dangerousWords(c.dangerous.kinds)}`
          : c && c.s18.length > 0
          ? `You are committed to ${sitting} for sentence for the ${c.s18.length === 1 ? 'offence' : 'offences'} of ${listed(counting(c.s18))}.`
          : c && c.s14.length > 0
          ? `You are ${input.restriction ? 'therefore ' : ''}committed to ${sitting} for sentence. The ${many ? 'offences are' : 'offence is'} ${input.restriction ? 'also ' : ''}so serious that you need greater punishment than we can give.`
          : `You are committed to ${sitting} for sentence.`
      return done([
        ...sending,
        {
          title: 'Committal for sentence',
          source: c?.dangerous ? CARDS.dangerous : CARDS.committal,
          lines: [
            ...(input.restriction ? [{ say: RESTRICTION }] : []),
            { say: opening },
            ...(also.length > 0
              ? [
                  { say: 'The following will also be dealt with at the same time by the Crown Court:' } as Line,
                  { list: also } as Line,
                ]
              : []),
            ...passedLines(c?.noSeparate ?? []),
          ],
        },
        ...report,
        ...drivingParts(script, input),
        ...interimPart(input),
        ...notificationParts(script, input, atCrownCourt()),
        ...bailPart(script, input, court),
      ])
    }

    case 'sentence': {
      const parts: Part[] = [...detainedParts(script, input), ...priorParts(input)]
      const main = assessment.has.custody ? 'custody' : assessment.has.community ? 'community' : 'lesser'
      if (main === 'custody') parts.push(custodyPart(script, input))
      if (main === 'community') parts.push(communityPart(script, input))
      parts.push(...lesserParts(script, input, main === 'lesser'))
      // A suspended sentence can be activated with no new custody to say it with.
      if (main !== 'custody') {
        const liable = deportation(script, input)
        if (liable.length > 0) parts.push({ title: 'Liability to deportation', own: true, lines: liable })
      }
      if (input.nsp.length > 0) {
        parts.push({
          title: 'No separate penalty',
          own: true,
          lines: passedLines(input.nsp, input),
        })
      }
      parts.push(
        ...drivingParts(script, input),
        ...moneyParts(input),
        ...ancillaryParts(script, input),
        ...notificationParts(script, input),
        ...untilTrial(),
        UNDERSTAND,
      )
      return done(parts)
    }
  }
}

/** The appointment with the Probation Service for a pre-sentence report, where the
 * court has one to give: asked wherever a written report is ordered, and said only so
 * far as it is answered. Its date, time and place are each optional, so the sentence
 * is built from whichever are given and is not said at all where none is. A Defendant
 * remanded in custody can go to none, and one which is a condition of bail is said with it. */
function probationMeeting(script: Script, input: PronouncementInput): string {
  if (!input.bail?.granted || input.bail.probation) return ''
  const meeting = script.meeting(
    'psrMeeting',
    'When and where is the Defendant to meet the Probation Service for the report?',
  )
  return meeting ? `You must attend an appointment with the Probation Service for the report${meeting}.` : ''
}

/** The pronouncement as plain text, to be copied out. */
export function pronouncementText(parts: Part[]): string {
  return parts
    .flatMap((part) =>
      part.lines.map((line) =>
        'say' in line ? [line.lead, line.say].filter(Boolean).join(' ') : line.list.map((item) => `  • ${item}`).join('\n'),
      ),
    )
    .join('\n\n')
}
