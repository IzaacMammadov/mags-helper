import { LAW, type Cite, type Ground, type OpenException } from './bailLaw'
import { hoursGaps, hoursInWords, type Hours } from './hours'
import {
  APPOINTMENT_PARTS,
  appointmentShort,
  appointmentStated,
  oneOpen,
  partsMissing,
  SECURITY_PARTS,
  securityStated,
  SURETY_PARTS,
  suretyStated,
  TRAVEL_PARTS,
  travelStated,
  withSet,
  type PartDef,
  type Parts,
} from './bailParts'
import { STATION_BOX } from './places'

// The conditions of bail. Section 3 of the Bail Act 1976 is a closed list: nothing
// may be required of a person granted bail except as it provides (section 3(3)). So
// what follows is every kind of condition it allows — sureties, security, the
// requirements of subsection (6), electronic monitoring of them, and the two it
// makes compulsory — and no others.
//
// Subsection (6) does not say what a requirement may be, only what it must be
// necessary for. The requirements named here are the ones courts commonly impose
// under it, each left open to be worded for the case, with room for any other.

/** What a requirement under section 3(6) may be necessary for. Each answers to the risk of
 * the same name which the court is asked about before it comes to conditions. */
export type Purpose = 'surrender' | 'offend' | 'interfere' | 'protection' | 'reports' | 'interview'

export const PURPOSES: { value: Purpose; clause: string; short: string; full: string }[] = [
  {
    value: 'surrender',
    clause: '(a)',
    short: 'Surrender to custody',
    full: 'to secure that the Defendant surrenders to custody',
  },
  {
    value: 'offend',
    clause: '(b)',
    short: 'No offence on bail',
    full: 'to secure that the Defendant does not commit an offence while on bail',
  },
  {
    value: 'interfere',
    clause: '(c)',
    short: 'No interference with witnesses',
    full: 'to secure that the Defendant does not interfere with witnesses or otherwise obstruct the course of justice',
  },
  {
    value: 'protection',
    clause: '(ca)',
    short: 'Own protection',
    full: 'for the Defendant’s own protection',
  },
  {
    value: 'reports',
    clause: '(d)',
    short: 'Available for inquiries or a report',
    full: 'to secure that the Defendant is available for inquiries or a report to be made',
  },
  {
    value: 'interview',
    clause: '(e)',
    short: 'Interview with a legal representative',
    full: 'to secure that the Defendant attends an interview with a legal representative',
  },
]

/** What a requirement stands as necessary for: of what the bench chose, only the risks
 * still found; and where one risk alone is found, that one, without asking. */
export function purposesOf(state: { purposes: Purpose[] }, risks: Purpose[]): Purpose[] {
  return risks.length === 1 ? risks : state.purposes.filter((p) => risks.includes(p))
}

/** One of several under the same condition — a person not to be contacted, an appointment to
 * attend — each a condition of its own, with what it is necessary for. */
export interface Entry {
  /** The person's name, or the place. */
  name: string
  /** What it is given by, where that is more than one thing. */
  parts?: Parts
  purposes: Purpose[]
  /** What contact with the person is allowed all the same. */
  except?: Exception
}

/** Contact allowed with somebody who is otherwise not to be contacted: how, through whom and
 * about what, any of which limits it. */
export interface Exception {
  on: boolean
  means: string[]
  /** A means not among those listed, where OTHER_MEANS is one of them. */
  other: string
  /** Whoever it may go through, each on their own. */
  intermediaries?: string[]
  /** Whatever it may be about, each on its own. */
  topics?: string[]
  /** The same two, as cases saved when each was one line have them. */
  through?: string
  about?: string
}

/** The intermediaries or the topics, one of them at least though still blank. */
export const listedOf = (except: Exception, which: 'intermediaries' | 'topics'): string[] => {
  const listed = except[which]
  return listed?.length ? listed : [(which === 'topics' ? except.about : except.through) ?? '']
}

export const NO_EXCEPTION: Exception = { on: false, means: [], other: '' }
export const OTHER_MEANS = 'other'
/** The means of communication offered, and how the condition words each. */
export const MEANS: { value: string; label: string; worded: string }[] = [
  { value: 'text', label: 'Text message', worded: 'by text message' },
  { value: 'phone', label: 'Telephone', worded: 'by telephone' },
  { value: 'email', label: 'Email', worded: 'by email' },
  { value: 'letter', label: 'Letter', worded: 'by letter' },
  { value: 'person', label: 'In person', worded: 'in person' },
  { value: OTHER_MEANS, label: 'Other', worded: '' },
]

/** "except by text message or by email, only indirectly via Sarah Jones and only about
 * child contact arrangements": as much of it as has been given. */
function excepted(except: Exception): string {
  if (!except.on) return ''
  const joined = (words: string[], last: string) =>
    words.length > 1 ? `${words.slice(0, -1).join(', ')} ${last} ${words[words.length - 1]}` : (words[0] ?? '')
  const given = (which: 'intermediaries' | 'topics') =>
    joined(
      listedOf(except, which)
        .map((x) => x.trim())
        .filter(Boolean),
      'or',
    )
  const how = joined(
    MEANS.filter((m) => except.means.includes(m.value))
      .map((m) => (m.value === OTHER_MEANS ? except.other.trim() && `via ${except.other.trim()}` : m.worded))
      .filter(Boolean),
    'or',
  )
  const [through, about] = [given('intermediaries'), given('topics')]
  const parts = [how, through && `indirectly via ${through}`, about && `about ${about}`]
    .filter(Boolean)
    .map((limit, i) => (i > 0 ? `only ${limit}` : limit))
  return parts.length > 0 ? `except ${joined(parts, 'and')}` : ''
}

/** All of those under a condition, one of them at least though still to be filled in. A case
 * saved when they were typed together has them as the first. */
export const entriesOf = (state: ConditionState): Entry[] =>
  apart(
    state.entries?.length
      ? state.entries
      : state.people?.length
        ? state.people
        : [{ name: state.detail, purposes: state.purposes }],
  )

/** The same with no appointment there twice over, the one just `changed` giving way to another. */
export const apart = (entries: Entry[], changed?: number): Entry[] => {
  const parts = oneOpen(entries.map(entryParts), changed)
  return entries.map((entry, i) => (entry.parts && parts[i].set !== entry.parts.set ? { ...entry, parts: parts[i] } : entry))
}

/** One condition as the bench has set it. */
export interface ConditionState {
  on: boolean
  /** The particulars: the address, the hours, the people, the sum. */
  detail: string
  /** The particulars, where they are more than one thing. */
  parts?: Parts
  /** The police station, where the condition is to report to one. */
  station?: string
  /** The days and hours, where the condition runs to any. */
  hours?: Hours[]
  /** Where the condition may be imposed several times over, each of them. */
  entries?: Entry[]
  /** The same, as cases saved before 25 December 2026 have it. */
  people?: Entry[]
  /** What it is necessary for — asked of a requirement under section 3(6). */
  purposes: Purpose[]
}

/** How electronic monitoring is justified, which the Act asks before it allows it. */
export interface MonitoringState {
  /** Whether it is wanted at all. Null until asked and answered. */
  on: boolean | null
  /** The conditions it monitors compliance with, each by the key it is listed under. */
  monitors?: string[]
  /** Whether there is a real prospect of immediate custody. Null until asked and answered. */
  immediate?: 'yes' | 'no' | null
  /** Where there is not, whether there is one of a suspended sentence: section 3AAB(1). Null
   * until asked and answered. */
  suspended: 'yes' | 'no' | null
  /** Whether bail would still be granted without it. Null until asked and answered. */
  without?: 'grant' | 'remand' | null
  /** The answers about the risks and the history that goes with them. */
  answers?: Partial<Record<MonitoringStep, 'yes' | 'no'>>
}

export interface Conditions {
  items: Record<string, ConditionState>
  /** Further requirements under section 3(6), worded by the bench. */
  others: number[]
  nextOther: number
  /** Section 3(6ZA): where the address to live at is a hostel, comply with its rules. */
  hostelRules: boolean
  monitoring: MonitoringState
  /** The court has said that none is necessary, so no requirement, surety or security is on. */
  none?: boolean
}

export const NO_CONDITIONS: Conditions = {
  items: {},
  others: [],
  nextOther: 1,
  hostelRules: false,
  monitoring: { on: null, monitors: [], suspended: null },
}

const OFF: ConditionState = { on: false, detail: '', purposes: [] }

export function conditionOf(conditions: Conditions, id: string): ConditionState {
  return conditions.items[id] ?? OFF
}

export interface ConditionDef {
  id: string
  /** The condition as the result states it. */
  label: string
  /** What the particulars box asks for, where there is one. */
  detailLabel?: string
  /** Its particulars, where they are more than one thing. */
  parts?: PartDef[]
  /** May be imposed several times over: what it is called for one, what adds another, and
   * whether something may be excepted from it. */
  each?: { label: string; add: string; except?: boolean }
  placeholder?: string
  /** The condition with its particulars worked in, as the result states it once
   * any of them have been given. */
  stated: (detail: string, hours: string, station: string, parts: Parts) => string
  /** The condition in a few words, as what electronic monitoring monitors. A surety and a security have none. */
  short?: (detail: string, parts: Parts) => string
  /** Asked before the particulars: which police station. */
  station?: { label: string; placeholder: string }
  /** Asked after them: which days and hours. */
  hours?: {
    label: string
    overnight?: boolean
    /** One time will do, without hours. */
    single?: boolean
  }
}

/** The requirements commonly imposed under section 3(6). */
export const REQUIREMENTS: ConditionDef[] = [
  {
    id: 'residence',
    label: 'Live and sleep each night at a specified address',
    detailLabel: 'Address',
    placeholder: 'e.g. 12 High Road, Wood Green, London, N22 6BX',
    stated: (d) => `Live and sleep each night at ${d}`,
    short: () => 'Live and sleep each night at the specified address',
  },
  {
    id: 'curfew',
    label: 'Remain indoors at a specified address during specified hours (curfew)',
    detailLabel: 'Address',
    placeholder: 'e.g. 12 High Road, Wood Green, London, N22 6BX',
    hours: { label: 'Days and hours', overnight: true },
    stated: (d, hours) =>
      `Remain indoors at ${d ? `${d},` : 'a specified address'} ${hours || 'during specified hours'} (curfew)`,
    short: () => 'Curfew',
  },
  {
    id: 'reporting',
    label: 'Report to a police station at specified times',
    station: STATION_BOX,
    hours: { label: 'Days and times', single: true },
    stated: (_, hours, station) =>
      `Report to ${station || 'a police station'} ${hours || 'at specified times'}`,
    short: () => 'Report to the police station',
  },
  {
    id: 'contact',
    label: 'Not contact specified people, directly or indirectly',
    each: {
      label: 'Not contact a specified person, directly or indirectly',
      add: '+ Add another person',
      except: true,
    },
    detailLabel: 'Name',
    placeholder: 'e.g. Jane Smith',
    stated: (d) => `Not contact, directly or indirectly, ${d}`,
    short: (d) => `Not contact ${d || 'a specified person'}`,
  },
  {
    id: 'exclusion',
    label: 'Not enter a specified place or area',
    each: { label: 'Not enter a specified place or area', add: '+ Add another place or area' },
    detailLabel: 'Place or area',
    placeholder: 'e.g. Station Road, Wood Green',
    stated: (d) => `Not enter ${d}`,
    short: (d) => `Not enter ${d || 'a specified place or area'}`,
  },
  {
    id: 'travel',
    label: 'Surrender all travel documents (e.g. passport) and not apply for any travel documents',
    parts: TRAVEL_PARTS,
    stated: (_d, _h, _s, parts) => travelStated(parts),
    short: () => 'Surrender all travel documents and not apply for any',
  },
  {
    id: 'interview',
    label: 'Attend a specified appointment or interview',
    each: { label: 'Attend a specified appointment or interview', add: '+ Add another appointment or interview' },
    parts: APPOINTMENT_PARTS,
    stated: (_d, _h, _s, parts) => appointmentStated(parts),
    short: (_d, parts) => appointmentShort(parts),
  },
]

/** The id a further requirement is held under. */
export const otherId = (n: number) => `other-${n}`

/** The two conditions that secure surrender by putting something at stake. */
export const SURETY: ConditionDef = {
  id: 'surety',
  label: 'Provide a surety or sureties before release',
  parts: SURETY_PARTS,
  stated: (_d, _h, _s, parts) => suretyStated(parts),
}
export const SECURITY: ConditionDef = {
  id: 'security',
  label: 'Give security before release',
  parts: SECURITY_PARTS,
  stated: (_d, _h, _s, parts) => securityStated(parts),
}

/** What a surety or security is said to be necessary for: any of the risks found. It is asked
 * even where one risk alone is found. */
export const askedPurposes = (state: ConditionState, risks: Purpose[]): Purpose[] =>
  state.purposes.filter((p) => risks.includes(p))

/** What the monitoring section has to know about the case. */
export interface MonitoringContext {
  /** Bail is granted for exceptional circumstances under section 25, so whether there is a right to
   * it does not arise. */
  exceptional: boolean
  /** Whether there is a real prospect of immediate custody, where the court has already
   * said, so that it is not asked again. */
  prospect: 'yes' | 'no' | null
  /** An offence was committed during a suspended sentence order, which answers it. */
  duringSso: boolean
  /** An offence is indictable or triable either way, for section 3AAB(2) and (3). */
  indictable: boolean
  /** The risks found, which are all that need be asked about again. */
  risks: Purpose[]
  /** What has been answered already, before monitoring came into it, which is not asked again. */
  settled: Partial<Record<MonitoringStep, 'yes' | 'no'>>
  /** Where there is the general right to bail: the exceptions to it already made out, and
   * those to be asked about again supposing no electronic monitoring. Null where there is no
   * such right, and bail is in the court's discretion. */
  right: { found: Ground[]; open: OpenException[] } | null
}

/** Whether there is a real prospect of immediate custody: as already said, or as answered here,
 * or because a suspended sentence order was in force. Null while it is unanswered. */
export const immediateCustody = (monitoring: MonitoringState, context: MonitoringContext): 'yes' | 'no' | null =>
  context.prospect ?? monitoring.immediate ?? (context.duringSso ? 'yes' : null)

/** A question put about electronic monitoring. */
export type MonitoringStep =
  | 'immediate'
  | 'suspended'
  | 'surrender'
  | 'offend'
  | 'interfere'
  | 'failed'
  | 'onBail'
  | 'arrested'
  | 'grounds'
  | 'inView'
  | 'anyRisk'
  | 'associated'
  | 'protection'
  | 'without'

const WOULD = 'Do you have substantial grounds for believing that without electronic monitoring the Defendant would'
const QUESTIONS: Record<MonitoringStep, string> = {
  immediate: 'Is there a real prospect of an immediate custodial sentence?',
  suspended: 'Is there a real prospect of a suspended custodial sentence?',
  surrender: `${WOULD} fail to surrender to custody?`,
  offend: `${WOULD} commit an offence while on bail?`,
  interfere: `${WOULD} interfere with witnesses or otherwise obstruct the course of justice?`,
  failed: 'Has the Defendant previously failed to surrender to custody when on bail in any criminal proceedings in their lifetime?',
  onBail: 'Was the Defendant on bail in criminal proceedings on the date of any of the offences?',
  arrested: 'Has the Defendant been arrested in these proceedings for not surrendering to bail or breaching bail conditions?',
  grounds: `${WOULD} fail to surrender to custody?`,
  inView:
    'Do you believe, in view of the previous failure to surrender, that without electronic monitoring the Defendant would fail to surrender to custody?',
  anyRisk: `${WOULD} fail to surrender to custody, commit an offence while on bail, or interfere with witnesses or otherwise obstruct the course of justice?`,
  associated: `${WOULD} commit an offence while on bail that would, or would be likely to, cause physical or mental injury to an associated person, or cause an associated person to fear it?`,
  protection: 'Without electronic monitoring, should the Defendant be kept in custody for their own protection?',
  without:
    'Without electronic monitoring, would you still grant bail to the Defendant, or would you remand to custody?',
}
/** Each question as it is put. Where every offence is summary, belief alone will do for failing
 * to surrender, with a previous failure (section 3AAB(5)); every other ground asks for
 * substantial grounds. */
export const monitoringQuestion = (step: MonitoringStep, context: MonitoringContext): string =>
  step === 'surrender' && !context.indictable
    ? 'Do you believe that without electronic monitoring the Defendant would fail to surrender to custody?'
    : QUESTIONS[step]

/** The questions about electronic monitoring as far as they have got, each only where the
 * answers before it leave it to matter, and whether the Act then lets it be imposed: null while
 * the last of them is unanswered.
 *
 * Under section 3AB there is one ground, that bail would not be granted without it. Section
 * 3AAB, where a suspended sentence is in prospect and immediate custody is not, has others,
 * and they come first: that one of the risks found would come about without it, which is
 * enough where any offence is indictable or triable either way, and otherwise needs the
 * history that goes with it. Whether bail would be granted without it is asked last, and only
 * where it could be refused: with the general right to bail, an exception has to be made out,
 * whether before or on these answers. `last` is where that part begins. */
export function monitoringSteps(
  monitoring: MonitoringState,
  context: MonitoringContext,
): { asked: MonitoringStep[]; allowed: boolean | null; last?: number; barred?: boolean; under?: Cite; because?: string } {
  const asked: MonitoringStep[] = []
  const answers = monitoring.answers ?? {}
  const ask = (step: Exclude<MonitoringStep, 'immediate' | 'suspended' | 'without'>) => {
    const settled = context.settled[step]
    if (settled) return settled
    asked.push(step)
    return answers[step] ?? null
  }
  /** Allowed, by which subsection, and why, as it is said to the Defendant. */
  const met = (section: '3AB' | '3AAB', subsection: number, because: string, last?: number) => ({
    asked,
    allowed: true,
    last,
    because,
    under: {
      text: `Section ${section}(${subsection}) of the Bail Act 1976`,
      href: (section === '3AB' ? LAW.s3AB : LAW.s3AAB).href,
    },
  })
  const lastly = (section: '3AB' | '3AAB') => {
    const last = asked.length
    const { right } = context
    if (right && right.found.length === 0) {
      let made = false
      for (const { step } of right.open) {
        // No offence at all would be committed, so none against an associated person.
        if (step === 'associated' && asked.includes('offend') && answers.offend === 'no') continue
        const answer = ask(step)
        if (answer === null) return { asked, allowed: null, last }
        made = answer === 'yes'
        if (made) break
      }
      if (!made) return { asked, allowed: false, last, barred: true }
    }
    asked.push('without')
    const without = monitoring.without ?? null
    if (without === 'remand') return met(section, section === '3AB' ? 2 : 8, 'without it we would have remanded you in custody', last)
    return { asked, allowed: without && false, last }
  }

  if (context.prospect === null) asked.push('immediate')
  const immediate = immediateCustody(monitoring, context)
  if (immediate === null) return { asked, allowed: null }
  if (immediate === 'yes') return lastly('3AB')
  asked.push('suspended')
  if (monitoring.suspended === null) return { asked, allowed: null }
  if (monitoring.suspended === 'no') return lastly('3AB')

  const history = { surrender: 'failed', offend: 'onBail', interfere: null } as const
  let arrested: 'yes' | 'no' | null = null
  const grounds = 'there are substantial grounds to believe that without it you would'
  const wouldDo = {
    surrender: 'not come back to court',
    offend: 'commit an offence on bail',
    interfere: 'interfere with witnesses or obstruct the course of the case',
  }
  const onArrest = (risk: keyof typeof wouldDo) =>
    `you have been arrested in these proceedings for absconding or breaking conditions of bail, and ${grounds} ${wouldDo[risk]}`
  for (const risk of ['surrender', 'offend', 'interfere'] as const) {
    if (!context.risks.includes(risk)) continue
    // With only the arrest to go on, and none, this risk could not be a ground.
    if (!context.indictable && history[risk] === null && arrested === 'no') continue
    const would = ask(risk)
    if (would === null) return { asked, allowed: null }
    if (would === 'no') continue
    if (context.indictable) return met('3AAB', 4, `${grounds} ${wouldDo[risk]}`)
    // An arrest already given is enough with this risk, whatever its own history.
    if (arrested === 'yes' && risk !== 'surrender') return met('3AAB', 7, onArrest(risk))
    const its = history[risk]
    if (its) {
      const had = ask(its)
      if (had === null) return { asked, allowed: null }
      if (had === 'yes') {
        return risk === 'surrender'
          ? met('3AAB', 5, 'you have previously failed to come back to court when on bail, and we believe that without it you would do so again')
          : met('3AAB', 6, `you were on bail on the date of an offence, and ${grounds} ${wouldDo[risk]}`)
      }
    }
    // Goes with any of the risks, so it is asked the once.
    if (arrested === null) {
      arrested = ask('arrested')
      if (arrested === null) return { asked, allowed: null }
    }
    if (arrested === 'yes') {
      if (risk !== 'surrender') return met('3AAB', 7, onArrest(risk))
      // With an arrest, failing to surrender needs the substantial grounds not yet asked for.
      const believed = ask('grounds')
      if (believed === null) return { asked, allowed: null }
      if (believed === 'yes') return met('3AAB', 7, onArrest(risk))
    }
  }
  return lastly('3AAB')
}

/** "(a) and (b)", for citing the limbs of section 3(6) a requirement rests on. */
function clauses(purposes: Purpose[]): string {
  const cs = PURPOSES.filter((p) => purposes.includes(p.value)).map((p) => p.clause)
  if (cs.length < 2) return cs[0] ?? ''
  return `${cs.slice(0, -1).join(', ')} and ${cs[cs.length - 1]}`
}

/** One condition as the result lists it. */
export interface ConditionLine {
  key: string
  text: string
  cite?: Cite
}

/** A condition as the result states it: with its particulars worked in where they
 * have been given, and as its bare label where they have not. */
function worded(def: ConditionDef, state: ConditionState): string {
  if (def.parts) {
    const parts = state.parts ?? {}
    return partsMissing(def.parts, parts).length > 0 ? def.label : def.stated('', '', '', parts)
  }
  const detail = def.detailLabel ? state.detail.trim() : ''
  const station = def.station ? (state.station ?? '').trim() : ''
  const hours = def.hours ? hoursInWords(state.hours ?? [], def.hours.single) : ''
  return detail || station || hours ? def.stated(detail, hours, station, {}) : def.label
}

/** The particulars of one of several, as given one by one. A case saved when they were typed
 * together has them as an appointment of another kind. */
export const entryParts = (entry: Entry): Parts =>
  entry.parts ? withSet(entry.parts) : (entry.name.trim() ? { kind: 'other', what: entry.name.trim() } : {})

/** One of several under a condition as the result states it, or empty until it can be. */
function entryWorded(def: ConditionDef, entry: Entry): string {
  if (def.parts) {
    const parts = entryParts(entry)
    return partsMissing(def.parts, parts).length > 0 ? '' : def.stated('', '', '', parts)
  }
  return entry.name.trim() && def.stated(entry.name.trim(), '', '', {})
}

/** What may be electronically monitored: every requirement chosen, and what the Act makes compulsory. */
export function monitorable(conditions: Conditions, compulsory: Compulsory): { key: string; label: string; named: string }[] {
  const out: { key: string; label: string; named: string }[] = []
  const add = (key: string, label: string) =>
    out.push({
      key,
      label,
      named:
        label === 'Curfew'
          ? 'the curfew'
          : label.startsWith('Not ')
            ? `the requirement not to ${label.slice(4)}`
            : `the requirement to ${label[0].toLowerCase()}${label.slice(1)}`,
    })
  if (compulsory.examination) add('examination', 'Undergo the medical examination')
  if (compulsory.drugs) add('drugs', 'Undergo the relevant assessment and participate in any relevant follow-up')
  for (const { id, def } of requirementsOn(conditions)) {
    const state = conditionOf(conditions, id)
    if (!def) {
      const words = state.detail.trim() || 'Different requirement'
      out.push({ key: id, label: words, named: `the requirement “${words}”` })
    } else if (!def.short) {
      continue
    } else if (def.each) {
      for (const [i, entry] of entriesOf(state).entries()) add(`${id}-${i}`, def.short(entry.name.trim(), entryParts(entry)))
    } else add(id, def.short(state.detail.trim(), state.parts ?? {}))
  }
  return out
}

/** Whether an appointment with the Probation Service is a condition, as it directs or at a specified time. */
export const meetsProbation = (conditions: Conditions): boolean => {
  const state = conditionOf(conditions, 'interview')
  return state.on && entriesOf(state).map(entryParts).some((p) => p.kind === 'probation')
}

/** What electronic monitoring is to monitor: those chosen, or the only one there is, which
 * leaves nothing to choose. */
export function monitoredOf(conditions: Conditions, compulsory: Compulsory): ReturnType<typeof monitorable> {
  const all = monitorable(conditions, compulsory)
  return all.length === 1 ? all : all.filter((m) => conditions.monitoring.monitors?.includes(m.key))
}

/** The conditions the Act makes compulsory in the case. */
export interface Compulsory {
  drugs: boolean
  examination: boolean
}

/** Every requirement under section 3(6) that is switched on, named or the bench's
 * own. */
function requirementsOn(conditions: Conditions): { id: string; def: ConditionDef | null }[] {
  return [
    ...REQUIREMENTS.filter((d) => conditionOf(conditions, d.id).on).map((d) => ({
      id: d.id,
      def: d,
    })),
    ...conditions.others
      .map((n) => otherId(n))
      .filter((id) => conditionOf(conditions, id).on)
      .map((id) => ({ id, def: null })),
  ]
}

/** What bail must require on an adjournment for a medical examination. */
export const examinationCondition = (doctors: 'one' | 'two'): string =>
  `Undergo the medical examination, attend where directed and comply with all directions for the medical examination and medical ${doctors === 'one' ? 'report' : 'reports'}`
export const EXAMINATION_LAW: Cite = {
  text: 'Section 11(3) of the Powers of Criminal Courts (Sentencing) Act 2000',
  href: 'https://www.legislation.gov.uk/ukpga/2000/6/section/11#section-11-3',
}

/** What the Act makes a condition of bail in the case, whatever else is imposed. */
export function compulsoryLines(
  drugCondition: boolean,
  /** The case is adjourned for a medical examination, by this many doctors. */
  examination: 'one' | 'two' | null,
): ConditionLine[] {
  const lines: ConditionLine[] = []
  if (examination) lines.push({ key: 'examination', text: examinationCondition(examination), cite: EXAMINATION_LAW })
  if (drugCondition) {
    lines.push({
      key: 'drugs',
      text: 'Undergo the relevant assessment and participate in any relevant follow-up proposed',
      cite: LAW.s3_6D,
    })
  }
  return lines
}

/** The conditions as they stand, in the order the result lists them. */
export function conditionLines(
  conditions: Conditions,
  risks: Purpose[],
  drugCondition: boolean,
  /** The case is adjourned for a medical examination, by this many doctors. */
  examination: 'one' | 'two' | null = null,
  /** What decides whether electronic monitoring can be imposed at all. */
  context?: MonitoringContext,
): ConditionLine[] {
  const lines = compulsoryLines(drugCondition, examination)

  for (const { id, def } of requirementsOn(conditions)) {
    const state = conditionOf(conditions, id)
    if (def?.each) {
      for (const [i, entry] of entriesOf(state).entries()) {
        const why = purposesOf(entry, risks)
        lines.push({
          key: `${id}-${i}`,
          text: entryWorded(def, entry)
            ? [entryWorded(def, entry), excepted(entry.except ?? NO_EXCEPTION)].filter(Boolean).join(', ')
            : def.each.label,
          cite: { text: `Section 3(6)${clauses(why)} of the Bail Act 1976`, href: LAW.s3_6.href },
        })
      }
      continue
    }
    const purposes = purposesOf(state, risks)
    lines.push({
      key: id,
      // A requirement of the bench's own is its wording and nothing else.
      text: def ? worded(def, state) : state.detail.trim(),
      cite: {
        text: `Section 3(6)${clauses(purposes)} of the Bail Act 1976`,
        href: LAW.s3_6.href,
      },
    })
    if (id === 'residence' && conditions.hostelRules) {
      lines.push({
        key: 'hostel-rules',
        text: 'Comply with the rules of the bail hostel or probation hostel',
        cite: LAW.s3_6ZA,
      })
    }
  }

  // With nothing to monitor, or no ground for it, it is not imposed, and the page says so where it is chosen.
  const steps = context && monitoringSteps(conditions.monitoring, context)
  const allowed = steps?.allowed !== false
  const compulsory = { drugs: drugCondition, examination: examination !== null }
  if (allowed && conditions.monitoring.on && canMonitor(conditions, compulsory)) {
    const monitored = monitoredOf(conditions, compulsory).map((m) => m.named)
    lines.push({
      key: 'monitoring',
      text: `Electronic monitoring of compliance with ${
        monitored.length > 1
          ? `${monitored.slice(0, -1).join(', ')} and ${monitored[monitored.length - 1]}`
          : (monitored[0] ?? 'another requirement')
      }`,
      // The subsection whose ground is met.
      cite: steps?.under,
    })
  }

  const surety = conditionOf(conditions, SURETY.id)
  if (surety.on) {
    lines.push({
      key: SURETY.id,
      text: worded(SURETY, surety),
      cite: LAW.s3_4,
    })
  }
  const security = conditionOf(conditions, SECURITY.id)
  if (security.on) {
    lines.push({
      key: SECURITY.id,
      text: worded(SECURITY, security),
      cite: LAW.s3_5,
    })
  }

  return lines
}

/** Electronic monitoring as the pronouncement needs it, where it is imposed. */
export interface Monitored {
  /** The conditions monitored, each in a few words. */
  conditions: string[]
  /** Going to a place, or keeping away from one, which takes a tag that knows where it is. */
  gps: boolean
  /** A curfew is among them. */
  curfew: boolean
  /** Where the tag can be fitted, where an address has been given. */
  address: string
  /** There is a real prospect of a suspended sentence, on which it rests. */
  suspended: boolean
  /** The subsection it is imposed under, and what makes that out. */
  under: string
  because: string
}

export function monitoredBy(conditions: Conditions, compulsory: Compulsory, context: MonitoringContext): Monitored | null {
  const { monitoring } = conditions
  if (!monitoring.on || !canMonitor(conditions, compulsory)) return null
  const steps = monitoringSteps(monitoring, context)
  if (!steps.allowed || !steps.because || !steps.under) return null
  const chosen = monitoredOf(conditions, compulsory)
  const at = (id: string) => (conditionOf(conditions, id).on ? conditionOf(conditions, id).detail.trim() : '')
  return {
    conditions: chosen.map((m) => m.label),
    gps: chosen.some((m) => /^(exclusion-|interview-|reporting$)/.test(m.key)),
    curfew: chosen.some((m) => m.key === 'curfew'),
    address: at('residence') || at('curfew'),
    suspended: immediateCustody(monitoring, context) === 'no' && monitoring.suspended === 'yes',
    under: steps.under.text,
    because: steps.because,
  }
}

/** What the box that rules out every condition says. */
export const NONE_NECESSARY = 'No conditions are necessary'
/** The same where the Act has already made one a condition. */
export const NO_OTHERS_NECESSARY = 'No other conditions are necessary'
export const noneNecessary = (required: boolean): string => (required ? NO_OTHERS_NECESSARY : NONE_NECESSARY)

/** The conditions once the court has said that none is necessary, or taken that back. What
 * was typed for each is kept, should it be chosen again. */
export const withNone = (conditions: Conditions): Conditions =>
  conditions.none
    ? { ...conditions, none: false }
    : {
        ...conditions,
        none: true,
        items: Object.fromEntries(Object.entries(conditions.items).map(([id, state]) => [id, { ...state, on: false }])),
        others: [],
      }

/** The DOM id of one field of a condition, so what is missing can be marked level with it. */
export const fieldId = (id: string, field: string) =>
  `bail-${id}-${field}`
export const MONITORING_FIELD = 'bail-q-monitoring'

export interface ConditionGap {
  /** What has to be done, as an instruction. */
  todo: string
  /** The field it is done in, where it is one field. */
  field?: string
}

/** Whether there is anything for electronic monitoring to monitor. It is asked about all the same. */
export const canMonitor = (conditions: Conditions, compulsory: Compulsory): boolean => monitorable(conditions, compulsory).length > 0

/** What the conditions still need before they can be stated. Empty when they are
 * complete — including where the bench has chosen none and is told so. */
export function conditionGaps(
  conditions: Conditions,
  risks: Purpose[],
  /** What the court must impose whatever it chooses. */
  compulsory: Compulsory,
  context: MonitoringContext,
): ConditionGap[] {
  const required = compulsory.drugs || compulsory.examination
  const gaps: ConditionGap[] = []
  const need = (field: string, todo: string) => gaps.push({ field, todo })

  // In the order the page sets them out: the named conditions, then the bench's own.
  for (const def of [...REQUIREMENTS, SURETY, SECURITY]) {
    const state = conditionOf(conditions, def.id)
    if (!state.on) continue
    if (def.each) {
      const entries = entriesOf(state)
      for (const [i, entry] of entries.entries()) {
        const stated = entryWorded(def, entry)
        const said = stated
          ? `“${stated}”`
          : `“${def.each.label}”${entries.length > 1 ? ` (${i + 1} of ${entries.length})` : ''}`
        for (const part of def.parts ? partsMissing(def.parts, entryParts(entry)) : []) {
          need(fieldId(`${def.id}-${i}`, part.key), `answer “${part.label}” for ${said}.`)
        }
        if (def.detailLabel && !entry.name.trim()) need(fieldId(`${def.id}-${i}`, 'detail'), `answer “${def.detailLabel}” for ${said}.`)
        const except = entry.except ?? NO_EXCEPTION
        if (except.on && except.means.includes(OTHER_MEANS) && !except.other.trim()) {
          need(fieldId(`${def.id}-${i}`, 'other'), `give the other form of communication for ${said}.`)
        } else if (except.on && !excepted(except)) {
          need(fieldId(`${def.id}-${i}`, 'except'), `say what is excepted from ${said}.`)
        }
        if (purposesOf(entry, risks).length === 0) {
          need(fieldId(`${def.id}-${i}`, 'purposes'), `say what ${said} is necessary for.`)
        }
      }
      continue
    }
    if (def.station && !state.station?.trim()) {
      need(fieldId(def.id, 'station'), `give the police station for “${def.label}”.`)
    }
    for (const part of def.parts ? partsMissing(def.parts, state.parts ?? {}) : []) {
      need(fieldId(def.id, part.key), `answer “${part.label}” for “${def.label}”.`)
    }
    if (def.detailLabel && !state.detail.trim()) {
      need(fieldId(def.id, 'detail'), `answer “${def.detailLabel}” for “${def.label}”.`)
    }
    if (def.hours) {
      for (const { at, what } of hoursGaps(state.hours, fieldId(def.id, 'hours'), def.hours.single)) {
        need(at, `answer “${what}” for “${def.label}”.`)
      }
    }
    if ((REQUIREMENTS.includes(def) ? purposesOf(state, risks) : askedPurposes(state, risks)).length === 0) {
      need(fieldId(def.id, 'purposes'), `say what “${def.label}” is necessary for.`)
    }
  }
  // Told apart where there are several, so that each is listed and marked.
  const others = conditions.others.map(otherId)
  for (const [i, id] of others.entries()) {
    const which = others.length > 1 ? ` (${i + 1} of ${others.length})` : ''
    const state = conditionOf(conditions, id)
    if (!state.on) continue
    const said = state.detail.trim()
    if (!said) need(fieldId(id, 'detail'), `specify the different requirement${which}, or remove it.`)
    if (purposesOf(state, risks).length === 0) {
      need(fieldId(id, 'purposes'), `say what ${said ? `“${said}”` : `the different requirement${which}`} is necessary for.`)
    }
  }

  const { monitoring } = conditions
  // With nothing to monitor, or no ground for it, it is not imposed, so nothing about it is waited on.
  if (monitoring.on && canMonitor(conditions, compulsory) && monitoringSteps(monitoring, context).allowed !== false) {
    if (monitoredOf(conditions, compulsory).length === 0) {
      need(fieldId('monitoring', 'monitors'), 'say what conditions the electronic monitoring should track.')
    }
    const { asked, allowed } = monitoringSteps(monitoring, context)
    const waiting = asked[asked.length - 1]
    if (allowed === null) {
      need(`bail-q-monitoring-${waiting}`, `answer “${monitoringQuestion(waiting, context)}” for electronic monitoring.`)
    }
  }

  if (monitoring.on === null) {
    need(MONITORING_FIELD, 'say whether Electronic Monitoring of Bail Conditions is to be ordered.')
  }

  if (!conditions.none && conditionLines(conditions, risks, false, null, context).length === 0) {
    gaps.unshift({ todo: `choose the conditions to impose, or answer “${noneNecessary(required)}”.` })
  }
  return gaps
}
