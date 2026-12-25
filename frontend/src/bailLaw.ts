import { isSmallValue } from './caseSentence'
import type { Offence } from './types'

// The law of bail as a Magistrates' Court applies it to an adult in criminal
// proceedings: the Bail Act 1976 as in force, and the three provisions section 4 of
// it is expressly subject to. Extradition and children are out of this tool's scope.
//
// Everything here follows the text of the Act paragraph by paragraph, and each
// question and each ground carries the provision it comes from — so nothing is asked
// or concluded that the bench cannot check against the statute.

/** A provision, as the page cites it. */
export interface Cite {
  text: string
  href: string
}

const LEG = 'https://www.legislation.gov.uk/ukpga'
const BA = `${LEG}/1976/63`
const cite = (text: string, href: string): Cite => ({ text, href })

/** The Parts of Schedule 1, which set out the exceptions to the right to bail. Which
 * one applies turns on what the offences are punishable with. */
export type Part = 'I' | 'IA' | 'II'

const PART_NAME: Record<Part, string> = { I: 'Part 1', IA: 'Part 1A', II: 'Part 2' }
const PART_HREF: Record<Part, string> = {
  I: `${BA}/schedule/1/part/I`,
  IA: `${BA}/schedule/1/part/1A`,
  II: `${BA}/schedule/1/part/II`,
}

/** A paragraph of one of those Parts. Part 2's paragraphs have no address of their
 * own on legislation.gov.uk, so they point at the Part. */
function para(part: Part, n: string): Cite {
  const base = n.replace(/\(.*$/, '')
  return cite(
    `Paragraph ${n} of ${PART_NAME[part]} of Schedule 1 of the Bail Act 1976`,
    part === 'II' ? PART_HREF.II : `${PART_HREF[part]}/paragraph/${base}`,
  )
}

export const LAW = {
  s3_4: cite('Section 3(4) of the Bail Act 1976', `${BA}/section/3`),
  s3_5: cite('Section 3(5) of the Bail Act 1976', `${BA}/section/3`),
  s3_6: cite('Section 3(6) of the Bail Act 1976', `${BA}/section/3`),
  s3_6ZAB: cite('Section 3(6ZAB) of the Bail Act 1976', `${BA}/section/3`),
  s3_6ZA: cite('Section 3(6ZA) of the Bail Act 1976', `${BA}/section/3`),
  s3_6D: cite('Section 3(6D) of the Bail Act 1976', `${BA}/section/3`),
  s3AAB: cite('Section 3AAB of the Bail Act 1976', `${BA}/section/3AAB`),
  s3AB: cite('Section 3AB of the Bail Act 1976', `${BA}/section/3AB`),
  s4: cite('Section 4 of the Bail Act 1976', `${BA}/section/4`),
  s4_1: cite('Section 4(1) of the Bail Act 1976', `${BA}/section/4`),
  sch1: cite('Schedule 1 of the Bail Act 1976', `${BA}/schedule/1`),
  cjpoa25: cite(
    'Section 25 of the Criminal Justice and Public Order Act 1994',
    `${LEG}/1994/33/section/25`,
  ),
  caja115: cite(
    'Section 115 of the Coroners and Justice Act 2009',
    `${LEG}/2009/25/section/115`,
  ),
  mca41: cite('Section 41 of the Magistrates’ Courts Act 1980', `${LEG}/1980/43/section/41`),
  part: (part: Part): Cite =>
    cite(`${PART_NAME[part]} of Schedule 1 of the Bail Act 1976`, PART_HREF[part]),
  para,
} as const

// ---- The matters bail is considered on ----------------------------------------

/** What an offence is punishable with, where the classification does not say and the
 * bench has to: not with imprisonment, with imprisonment as a summary offence, or
 * with imprisonment as an either-way or indictable one. */
export type Punishable = 'none' | 'summary' | 'indictable'

/** What happens to a matter next, which is where bail on it leads. The first two
 * are open to a charge the Defendant has not been convicted of, and the next three to
 * one they have. The last is not something that happens to a charge at all: it is
 * what a breach of a community order requirement is before the court for, and only
 * a matter entered as one has it. */
export type ChargeNext = 'here' | 'sent' | 'reports' | 'committed' | 'breach' | 'other'

export interface BailCharge {
  id: number
  /** The name its card carries: "Charge 1". */
  label?: string
  offence: Offence
  /** Whether the Defendant has been convicted of this charge yet: null until the
   * bench says. */
  convicted: boolean | null
  /** Where the charge goes from here: null until the bench says. */
  next?: ChargeNext | null
  /** Already found to have been committed on bail, as an aggravating factor. */
  onBail?: boolean
  /** Not a charge but the offence a community order was made for, where the
   * Defendant is before the court for breach of a requirement of that order. Held
   * in the same shape because Schedule 1 treats it the same way — as an offence the
   * Defendant has been convicted of in the proceedings. */
  breach?: boolean
}

/** The options a charge's "what happens next" is chosen from, by whether the
 * Defendant has been convicted of it. */
export const NEXT_OPTIONS: Record<'pre' | 'post', { value: ChargeNext; label: string }[]> = {
  pre: [
    { value: 'here', label: 'Staying in the Magistrates’ Court' },
    { value: 'sent', label: 'Being sent to the Crown Court for trial' },
  ],
  post: [
    { value: 'reports', label: 'Adjourned for inquiries or a report before sentence' },
    { value: 'committed', label: 'Committed to the Crown Court for sentence' },
    { value: 'other', label: 'Neither' },
  ],
}

/** An offence triable only on indictment, which a Magistrates' Court must send to
 * the Crown Court — so where it goes next is not a question. */
export function mustBeSent(offence: Offence): boolean {
  return offence.classification?.kind === 'indictable'
}

/** Whether an offence which can be tried in the Crown Court carries imprisonment, there or in a Magistrates' Court.
 * What is not known the Offence Index says, a blank being read as the ordinary case. */
function carriesCustody({ limits, custodial, classification }: Offence): boolean {
  if (limits?.indictment !== undefined) return limits.indictment !== 0
  // One triable either way carries the general limit unless something else is said of it.
  if (limits && classification?.kind === 'either_way' && limits.months !== 0 && !(limits.unknown?.includes('custody') && limits.months === undefined))
    return true
  return custodial.trim().toUpperCase() !== 'N'
}

/** What the classification says of an offence. */
function classified(offence: Offence): Punishable {
  switch (offence.classification?.kind) {
    case 'summary_non_imprisonable':
      return 'none'
    case 'summary_imprisonable':
      return 'summary'
    case 'either_way':
    case 'indictable':
      return carriesCustody(offence) ? 'indictable' : 'none'
    // Not a criminal charge, and so none that carries imprisonment unless it says so.
    default:
      return offence.custodial.trim().toUpperCase() === 'Y' ? 'summary' : 'none'
  }
}

/** What the offence counts as for Schedule 1. Where the value involved is small, an either-way
 * offence is in Part 1A alongside the summary ones (Part 1, paragraph 1(2)(b)). */
function standing({ offence }: BailCharge): Punishable {
  const kind = classified(offence)
  return kind === 'indictable' && isSmallValue(offence) ? 'summary' : kind
}

/** Either-way or indictable, as paragraph 2A of Part 1 and section 3AAB ask —
 * which is about mode of trial and not about what the offence carries. */
function triableOnIndictment(charge: BailCharge): boolean {
  const kind = charge.offence.classification?.kind
  return kind === 'either_way' || kind === 'indictable'
}

/** Where a charge goes next, with the one answer the law gives already filled in. */
export function nextOf(charge: BailCharge): ChargeNext | null {
  if (charge.breach) return 'breach'
  if (charge.convicted === false && mustBeSent(charge.offence)) return 'sent'
  const next = charge.next ?? null
  if (next === null || charge.convicted === null) return null
  // An answer left over from before the conviction question was changed.
  const allowed = NEXT_OPTIONS[charge.convicted ? 'post' : 'pre'].some((o) => o.value === next)
  return allowed ? next : null
}

// ---- The questions ------------------------------------------------------------

export type QuestionId =
  | 's25Offence'
  | 's25Previous'
  | 's25Exceptional'
  | 'nrp'
  | 'riskSurrender'
  | 'riskOffend'
  | 'riskInterfere'
  | 'riskAssociated'
  | 'onBailAtOffence'
  | 'arrestedS7'
  | 'failedBefore'
  | 'surrenderInView'
  | 'ownProtection'
  | 'servingSentence'
  | 'insufficientInfo'
  | 'reportsImpracticable'
  | 'drugSample'
  | 'drugLinked'
  | 'drugArrangements'
  | 'drugAgrees'
  | 'drugNoRisk'
  | 'withhold'
  | 'grantDiscretion'
  | 'conditionsNeeded'

export type Answers = Partial<Record<QuestionId, string>>

/** The sections of the page a question can sit in, in the order they are worked
 * through. */
export type SectionId = 'bars' | 'prospect' | 'exceptions' | 'decision' | 'conditions'

/** The three things paragraph 2 of Part 1 asks of, and paragraph 7 of Part 1A and 5 of Part 2 on an
 * arrest. */
const BELIEVED = ['riskSurrender', 'riskOffend', 'riskInterfere'] as const

/** Everything asked of the same way, as one question with an answer to each. */
export const TOGETHER = [...BELIEVED, 'riskAssociated'] as const
export type Together = (typeof TOGETHER)[number]

/** What each of the three is, following "the Defendant would". */
const WOULD: Record<(typeof BELIEVED)[number], string> = {
  riskSurrender: 'fail to surrender to custody',
  riskOffend: 'commit an offence while on bail',
  riskInterfere: 'interfere with witnesses or otherwise obstruct the course of justice',
}

/** What a Defendant is believed to be going to do if bailed. */
export type Belief = 'surrender' | 'offend' | 'interfere' | 'associated'
const BELIEF: Record<Together, Belief> = {
  riskSurrender: 'surrender',
  riskOffend: 'offend',
  riskInterfere: 'interfere',
  riskAssociated: 'associated',
}

/** One exception to the right to bail that the answers make out. */
export interface Ground {
  key: string
  /** What is believed of the Defendant for it: none where it is a fact, or where the Act itself says what the
   * belief rests on. */
  beliefs: Belief[]
  /** The ground as the result states it, completing "…because". */
  text: string
  cite: Cite
}

/** What the pronouncement needs of one. */
export type GroundFound = Pick<Ground, 'key' | 'beliefs'>

/** Whether section 4 gives the Defendant the general right to bail. */
export interface Right {
  applies: boolean
}

export type Outcome =
  /** Charged with murder: only a Crown Court judge may grant bail. */
  | { kind: 'murder' }
  /** Charged with treason: only a High Court judge or the Secretary of State may. */
  | { kind: 'treason' }
  /** Section 25, with no exceptional circumstances. */
  | { kind: 'excluded' }
  /** Paragraph 6A: may not be granted bail. */
  | { kind: 'mustRefuse'; ground: Ground }
  /** Bail withheld on the grounds made out, or — with no right to bail — in the
   * court's discretion. */
  | { kind: 'custody'; grounds: Ground[] }
  /** Bail granted. */
  | { kind: 'bail'; overridden: Ground[] }

export interface Assessment {
  /** The questions being asked, in page order, each in its section. */
  asked: { id: QuestionId; section: SectionId; /** Can be left unanswered. */ optional: boolean }[]
  /** Section 4, once the charges say enough to tell. */
  right: Right | null
  /** The Part of Schedule 1 that applies, where section 4 does. */
  part: Part | null
  /** Section 25 applies but the court has found exceptional circumstances. */
  exceptional: boolean
  /** The case is adjourned for inquiries or a report. */
  reports: boolean
  /** The exceptions made out so far. */
  grounds: Ground[]
  /** A drug assessment or follow-up the court must make a condition of any bail. */
  drugCondition: boolean
  /** The sections reached so far; a later one is not shown until the ones before
   * it are answered. */
  reached: SectionId[]
  /** Null until every question asked has its answer. */
  outcome: Outcome | null
  /** Bail is being granted, so its conditions are to be settled. */
  granting: boolean
}

// The offences bail is barred or restricted for, read off the charges by their CJS codes. A letter
// after the number says how the offence was committed: A an attempt, B by aiding and abetting, which is
// charged as the offence itself, and C a conspiracy, which none of these provisions reaches.

const MURDER = ['COML025', 'COML026']
/** Under the Treason Act 1351. */
const TREASON = /^TN51/
const MANSLAUGHTER = ['COML022', 'COML023']
/** Rape, assault by penetration, and the sexual activity s.25(2) lists only where there was
 * penetration, which has a code of its own. */
const PENETRATION = [
  ...['SX03001', 'SX03002', 'SX03003', 'SX03004', 'SX03013', 'SX03014'],
  ...['SX03005', 'SX03006', 'SX03015', 'SX03016'],
  ...['SX03011', 'SX03012', 'SX03080', 'SX03081'],
]
/** Causing or inciting it, of a child under 13 or a person with a mental disorder. Section 25 applies
 * only where it was caused, which the code does not say. */
const CAUSED_OR_INCITED = ['SX03021', 'SX03022', 'SX03084', 'SX03085']

/** What a charge says of bail before anything else is considered. */
function barOf({ offence }: BailCharge): 'murder' | 'treason' | 's25' | 'ifCaused' | null {
  const [, base = '', how = ''] = /^([A-Z]+\d+)([A-Z]?)$/.exec(offence.code.trim().toUpperCase()) ?? []
  if (TREASON.test(base)) return how === '' ? 'treason' : null
  if (how === 'C') return null
  // The list has no aiding and abetting of murder: that letter there is of an attempt.
  if (MURDER.includes(base)) return how === '' ? 'murder' : 's25'
  if (MANSLAUGHTER.includes(base) || PENETRATION.includes(base)) return 's25'
  return CAUSED_OR_INCITED.includes(base) ? 'ifCaused' : null
}

/** What a charge still needs said about it before bail can be considered at all. */
export function chargeGaps(charge: BailCharge): string[] {
  const gaps: string[] = []
  // A breach is before the court for one thing only, so its stage is not asked.
  if (!charge.breach) {
    if (charge.convicted === null) {
      gaps.push('say whether the Defendant has been convicted of it.')
    } else if (nextOf(charge) === null) gaps.push('say what happens to it next.')
  }
  return gaps
}

/** Section 4: the general right to bail. It is for a Defendant accused of an offence (4(2)); once
 * convicted, only for breach of a requirement of a community order (4(3)) or while the case is
 * adjourned for inquiries or a report (4(4)). */
function rightToBail(charges: BailCharge[]): Right {
  return {
    applies: charges.some(
      (c) => c.convicted === false || nextOf(c) === 'breach' || (c.convicted && nextOf(c) === 'reports'),
    ),
  }
}

/** The Part of Schedule 1 the offences bring the Defendant within. */
function partFor(charges: BailCharge[]): Part {
  const all = charges.map(standing)
  if (all.includes('indictable')) return 'I'
  if (all.includes('summary')) return 'IA'
  return 'II'
}

/** The charges the Defendant's having been on bail is asked of, as they are said: an indictable or
 * either-way one under Part 1, and any under Part 1A. Named only where not every charge counts. */
export function onBailOf(charges: BailCharge[]): string {
  const counting = partFor(charges) === 'I' ? charges.filter(triableOnIndictment) : charges
  if (counting.length < charges.length) return counting.map((c) => c.label).join(' or ')
  return charges.length === 1 ? 'the offence' : charges.length === 2 ? 'either offence' : 'any of the offences'
}

/** Failing to surrender, whether at the appointed time or as soon as practicable after it (Bail Act
 * 1976, s.6(1) and (2)). */
const FAILING_TO_SURRENDER = ['BA76001', 'BA76002']

const failing = (c: BailCharge): boolean =>
  c.convicted === true && FAILING_TO_SURRENDER.includes(c.offence.code.trim().toUpperCase())

/** The failure to surrender in view of which it is asked whether there would be another: the one just
 * said, or the charge which is itself of one. */
export function failureOf(charges: BailCharge[]): string {
  const charged = charges.find(failing)
  return charged ? `the failure to surrender in ${charged.label}` : 'that failure'
}

/** Possession of a Class A drug, or possession with intent to supply one: section 5(2) or (3) of the
 * Misuse of Drugs Act 1971. Every Class A drug is a "specified" one since 2 August 2023 (S.I.
 * 2023/784). An attempt or a conspiracy is an offence under another Act. */
const possessesClassA = ({ code, title, legislation }: Offence): boolean =>
  /section\s*5\((2|3)\).*Misuse of Drugs Act 1971/i.test(legislation) &&
  /class a\b/i.test(title) &&
  !/^[A-Z]+\d+[AC]$/.test(code.trim().toUpperCase())

/** What has already been entered answers, which is then not asked: by the charges themselves, by what
 * was found in sentencing them, and by the offences the prior orders were made for. */
export function knownAnswers(charges: BailCharge[], previous: Offence[], /** A custodial sentence passed today starts at once. */ serving = false): Answers {
  const known: Answers = {}
  if (serving) known.servingSentence = 'yes'
  if (charges.some(failing)) known.failedBefore = 'yes'
  // Paragraph 2A of Part 1 is only of an indictable or either-way offence. Nobody can fail to
  // surrender without being on bail.
  const part = partFor(charges)
  if (charges.some((c) => (part !== 'I' || triableOnIndictment(c)) && (c.onBail === true || failing(c))))
    known.onBailAtOffence = 'yes'
  if (charges.some((c) => possessesClassA(c.offence))) known.drugLinked = 'yes'
  // Manslaughter counts only by the sentence passed for it, so that is still asked.
  if (previous.some((o) => barOf({ id: 0, offence: o, convicted: true }) === 's25' && !MANSLAUGHTER.includes(o.code.trim().toUpperCase())))
    known.s25Previous = 'yes'
  return known
}

/** Work the case through, as far as the answers given so far allow. `known` is answered already, and
 * not asked. */
export function assessBail(charges: BailCharge[], answers: Answers, known: Answers = {}): Assessment {
  const result: Assessment = {
    asked: [],
    right: null,
    part: null,
    exceptional: false,
    reports: false,
    grounds: [],
    drugCondition: false,
    reached: [],
    outcome: null,
    granting: false,
  }
  if (charges.length === 0 || charges.some((c) => chargeGaps(c).length > 0)) return result

  // Section 4 is worked out first: whichever way the case goes, what the court has
  // to record and explain turns on whether the Defendant has the right to bail.
  const right = rightToBail(charges)
  result.right = right
  result.reports = charges.some((c) => c.convicted && nextOf(c) === 'reports')

  let section: SectionId = 'bars'
  /** Put a question, and give its answer: null while it has none. They are put one at a time, so
   * nothing comes after one that is still to be answered. */
  const ask = (id: QuestionId, optional = false): string | null => {
    const given = known[id]
    if (given != null) return given
    if (!result.reached.includes(section)) result.reached.push(section)
    result.asked.push({ id, section, optional })
    return answers[id] ?? null
  }

  // ---- Offences for which bail is barred or restricted ----
  // The charges say which these are, so they are not asked about.
  const bars = charges.map(barOf)
  const barred = bars.find((b) => b === 'murder' || b === 'treason')
  if (barred === 'murder' || barred === 'treason') {
    result.outcome = { kind: barred }
    return result
  }
  if (bars.includes('s25') || bars.includes('ifCaused')) {
    const listed = bars.includes('s25') ? 'yes' : ask('s25Offence')
    if (listed === null) return result
    if (listed === 'yes') {
      const previous = ask('s25Previous')
      if (previous === null) return result
      if (previous === 'yes') {
        const exceptional = ask('s25Exceptional')
        if (exceptional === null) return result
        if (exceptional === 'no') {
          result.outcome = { kind: 'excluded' }
          return result
        }
        result.exceptional = true
      }
    }
  }

  // Exceptional circumstances which justify bail are the decision to grant it, so only its conditions
  // are left.
  if (result.exceptional) {
    // Nothing more to ask.
  } else if (right.applies) {
    const part = partFor(charges)
    result.part = part
    const convictedAny = charges.some((c) => c.convicted)

    /** Already serving a sentence, which makes out an exception and leaves no other to ask about. */
    const serving = known.servingSentence === 'yes'

    // ---- No real prospect of custody ----
    let noProspect = false
    if (part !== 'II' && !serving) {
      section = 'prospect'
      const nrp = ask('nrp')
      if (nrp === null) return result
      noProspect = nrp === 'yes'
    }

    // ---- The exceptions ----
    section = 'exceptions'
    const grounds: Ground[] = []
    const add = (key: string, text: string, c: Cite, on: Together[] = []) =>
      grounds.push({ key, beliefs: on.map((id) => BELIEF[id]), text, cite: c })

    const S7 =
      'having been released on bail in these proceedings, the Defendant has been arrested for absconding or breaking conditions of bail'
    const ASSOCIATED =
      'there are substantial grounds for believing the Defendant would commit an offence on bail by conduct that would, or would be likely to, cause physical or mental injury to an associated person, or cause an associated person to fear it'
    /** The one question asked of several things. An exception made out by any of them leaves the
     * others open to be added and not to be waited on. Null while it is still to be answered;
     * otherwise what is believed. */
    const believed = (ids: Together[]): Together[] | null => {
      const found = ids.filter((id) => answers[id] === 'yes')
      for (const id of ids) ask(id, found.length > 0)
      return found.length > 0 || ids.every((id) => answers[id] != null) ? found : null
    }
    /** Those of the three, in words; null where none is believed. */
    const inWords = (found: Together[]): string | null => {
      const would = BELIEVED.filter((id) => found.includes(id)).map((id) => WOULD[id])
      if (would.length === 0) return null
      const last = would[would.length - 1]
      return `there are substantial grounds for believing the Defendant would ${would.length > 1 ? `${would.slice(0, -1).join(', ')} and ${last}` : last}`
    }
    const IN_VIEW =
      'the Defendant has previously failed to surrender to custody when on bail, and you believe, in view of that failure, that they would fail to surrender again'

    /** Goes through the exceptions until one is made out. False while a question is waiting. */
    const settled = (): boolean => {
      /** An exception that turns on the one question. */
      const simple = (id: QuestionId, key: string, text: string, c: Cite): boolean => {
        const answer = ask(id)
        if (answer === 'yes') add(key, text, c)
        return answer !== null
      }
      /** A failure to surrender before, and what is believed in view of it. */
      const failedBefore = (): boolean => {
        const failed = ask('failedBefore')
        if (failed !== 'yes') return failed !== null
        return simple('surrenderInView', 'surrender', IN_VIEW, para(part, '2'))
      }

      const isServing = () =>
        simple('servingSentence', 'serving', 'the Defendant is in custody in pursuance of a sentence', para(part, { I: '4', IA: '6', II: '4' }[part]))
      if (serving) return isServing()

      if (part === 'I') {
        // Paragraph 2A is about an indictable or either-way offence, of which Part 1
        // always has at least one — but the question names it, since a summary
        // offence charged alongside does not count.
        const onBail = () =>
          !charges.some(triableOnIndictment) ||
          simple(
            'onBailAtOffence',
            'onBail',
            'the offence is indictable or triable either way and the Defendant was on bail in criminal proceedings on the date of it',
            para('I', '2A'),
          )
        // Known already, it leaves nothing to ask.
        if (!noProspect && known.onBailAtOffence === 'yes') return onBail()
        const found = believed(noProspect ? ['riskAssociated'] : [...TOGETHER])
        if (found === null) return false
        if (found.includes('riskSurrender')) add('surrender', inWords(['riskSurrender'])!, para('I', '2(1)(a)'), ['riskSurrender'])
        if (found.includes('riskOffend')) add('offend', inWords(['riskOffend'])!, para('I', '2(1)(b)'), ['riskOffend'])
        if (found.includes('riskInterfere')) add('interfere', inWords(['riskInterfere'])!, para('I', '2(1)(c)'), ['riskInterfere'])
        if (found.includes('riskAssociated')) add('associated', ASSOCIATED, para('I', '2ZA'), ['riskAssociated'])
        if (grounds.length > 0) return true
        if (!noProspect) {
          if (!onBail()) return false
          if (grounds.length > 0) return true
          if (!simple('arrestedS7', 's7', S7, para('I', '6'))) return false
        }
      } else if (part === 'IA') {
        let onBail = false
        let arrested = false
        if (!noProspect) {
          if (!failedBefore()) return false
          if (grounds.length > 0) return true
          const bailed = ask('onBailAtOffence')
          if (bailed === null) return false
          const arrest = ask('arrestedS7')
          if (arrest === null) return false
          onBail = bailed === 'yes'
          arrested = arrest === 'yes'
        }
        // Paragraph 7 turns on any of the three on an arrest, and paragraph 3 on the second of them
        // where the Defendant was on bail; it is asked once.
        const found = believed(arrested ? [...TOGETHER] : onBail ? ['riskOffend', 'riskAssociated'] : ['riskAssociated'])
        if (found === null) return false
        if (onBail && found.includes('riskOffend')) {
          add(
            'offend',
            'the Defendant was on bail in criminal proceedings on the date of the offence, and there are substantial grounds for believing they would commit an offence while on bail',
            para('IA', '3'),
            ['riskOffend'],
          )
        }
        const belief = arrested ? inWords(found) : null
        if (belief) add('s7', `${S7}, and ${belief}`, para('IA', '7'), found.filter((id) => id !== 'riskAssociated'))
        if (found.includes('riskAssociated')) add('associated', ASSOCIATED, para('IA', '4'), ['riskAssociated'])
      } else {
        // Part 2. Two of its exceptions reach only a Defendant convicted in the
        // proceedings, so their questions are not put to one who has not been.
        if (convictedAny && !failedBefore()) return false
        if (grounds.length > 0) return true
        const arrest = ask('arrestedS7')
        if (arrest === null) return false
        if (arrest === 'yes') {
          const found = believed(convictedAny ? [...TOGETHER] : ['riskAssociated'])
          if (found === null) return false
          const belief = inWords(found)
          if (belief) add('s7', `${S7}, and ${belief}`, para('II', '5'), found.filter((id) => id !== 'riskAssociated'))
          if (found.includes('riskAssociated')) add('associated', `${S7}, and ${ASSOCIATED}`, para('II', '6'), ['riskAssociated'])
        }
      }
      if (grounds.length > 0) return true

      // In every Part.
      const own = { I: '3', IA: '5', II: '3' }[part]
      if (!simple('ownProtection', 'protection', 'the Defendant should be kept in custody for their own protection', para(part, own)))
        return false
      if (grounds.length > 0) return true
      if (!isServing()) return false
      if (grounds.length > 0 || part === 'II') return true
      const WANT_OF_TIME =
        'it has not been practicable, for want of time since the proceedings were instituted, to obtain sufficient information to take the decisions required'
      if (!simple('insufficientInfo', 'information', WANT_OF_TIME, para(part, part === 'I' ? '5' : '8'))) return false
      if (grounds.length > 0 || part !== 'I' || !result.reports) return true
      const IMPRACTICABLE =
        'it would be impracticable to complete the inquiries or make the report without keeping the Defendant in custody'
      return simple('reportsImpracticable', 'reports', IMPRACTICABLE, para('I', '7'))
    }

    const done = settled()
    result.grounds = grounds
    if (!done) return result

    // ---- The decision ----
    if (grounds.length > 0) {
      section = 'decision'
      const withhold = ask('withhold')
      if (withhold === null) return result
      if (withhold === 'yes') {
        result.outcome = { kind: 'custody', grounds }
        return result
      }
    }

    // Paragraphs 6A to 6C: Class A drug users, in Parts 1 and 1A alike. Not an exception which leaves
    // the choice open but a bar on bail, or a condition of it, so only where bail would be granted.
    if (part !== 'II') {
      const sample = ask('drugSample')
      if (sample === null) return result
      const linked = sample === 'yes' ? ask('drugLinked') : 'no'
      if (linked === null) return result
      const arrangements = linked === 'yes' ? ask('drugArrangements') : 'no'
      if (arrangements === null) return result
      if (arrangements === 'yes') {
        const agrees = ask('drugAgrees')
        if (agrees === null) return result
        if (agrees === 'yes') result.drugCondition = true
        else {
          const noRisk = ask('drugNoRisk')
          if (noRisk === null) return result
          if (noRisk === 'no') {
            result.outcome = {
              kind: 'mustRefuse',
              ground: {
                key: 'drugs',
                beliefs: [],
                text: 'the Defendant tested positive for a specified Class A drug and did not agree to an assessment or follow-up, and there is a significant risk of the Defendant committing an offence while on bail',
                cite: para('I', '6A'),
              },
            }
            return result
          }
        }
      }
    }
  } else {
    // No right to bail, so nothing in Schedule 1 binds: the court decides.
    section = 'decision'
    const grant = ask('grantDiscretion')
    if (grant === null) return result
    if (grant === 'no') {
      result.outcome = { kind: 'custody', grounds: [] }
      return result
    }
  }

  // ---- Conditions ----
  result.granting = true
  section = 'conditions'
  if (ask('conditionsNeeded') === null) return result
  result.outcome = { kind: 'bail', overridden: result.grounds }
  return result
}

/** An exception to the right to bail that was not made out, but turns on what the Defendant
 * would do if released, and so might be were there no electronic monitoring. */
export interface OpenException {
  step: 'surrender' | 'offend' | 'interfere' | 'inView' | 'anyRisk' | 'associated' | 'protection'
  cite: Cite
}

/** Those exceptions, in the order they are asked about. One that turns on a fact — an arrest,
 * a sentence being served — stands as it was answered; and one that turns on a risk of which
 * there is not even a real one is not worth asking about again. */
export function openExceptions(part: Part, answers: Answers, risks: string[]): OpenException[] {
  const out: OpenException[] = []
  const add = (step: OpenException['step'], number: string) => out.push({ step, cite: para(part, number) })
  const risk = (r: string) => risks.includes(r)
  const any = risk('surrender') || risk('offend') || risk('interfere')
  const prospect = answers.nrp !== 'yes'
  if (part === 'I') {
    if (prospect && risk('surrender')) add('surrender', '2(1)(a)')
    if (prospect && risk('offend')) add('offend', '2(1)(b)')
    if (prospect && risk('interfere')) add('interfere', '2(1)(c)')
    if (risk('offend')) add('associated', '2ZA')
  } else if (part === 'IA') {
    if (prospect && risk('surrender') && answers.failedBefore === 'yes') add('inView', '2')
    if (prospect && risk('offend') && answers.onBailAtOffence === 'yes') add('offend', '3')
    if (prospect && any && answers.arrestedS7 === 'yes') add('anyRisk', '7')
    if (risk('offend')) add('associated', '4')
  } else {
    if (risk('surrender') && answers.failedBefore === 'yes') add('inView', '2')
    if (any && answers.arrestedS7 === 'yes') add('anyRisk', '5')
    if (risk('offend') && answers.arrestedS7 === 'yes') add('associated', '6')
  }
  if (risk('protection')) add('protection', { I: '3', IA: '5', II: '3' }[part])
  return out
}

/** Whether any offence is indictable or triable either way for section 3AAB, which
 * sets different conditions for electronic monitoring where one is. An offence whose
 * value has been determined to be small counts as summary (section 3AAB(10)). */
export function indictableForMonitoring(charges: BailCharge[]): boolean {
  return charges.some((c) => triableOnIndictment(c) && !isSmallValue(c.offence))
}

/** Only the answers to questions still being asked. Changing an earlier answer can
 * withdraw later questions, and an answer to one of those must not sit unseen and
 * come back if the question is ever put again. */
export function pruneAnswers(charges: BailCharge[], answers: Answers, known: Answers = {}): Answers {
  const asked = new Set(assessBail(charges, answers, known).asked.map((q) => q.id))
  const kept: Answers = {}
  for (const id of Object.keys(answers) as QuestionId[]) {
    if (asked.has(id)) kept[id] = answers[id]
  }
  return kept
}
