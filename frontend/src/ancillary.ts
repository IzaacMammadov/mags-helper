import { STATION_BOX } from './places'
import type { Cite } from './sentencingLaw'
import { SA_2020 } from './orders'
import { formatMonths } from './sentence'
import { formatTerm, type TermUnit } from './sso'
import { aside, creature, lowered, named, ownWords, thing } from './ownWords'
import type { Offence } from './types'

/** One offence, so far as it decides which orders are raised and what they can be. */
interface OffenceContext {
  code: string
  /** Its title, legislation and guideline, in lower case, with every space an ordinary one. */
  text: string
  /** Its guideline is one with automatic orders, which the sexual offences have. */
  sexual: boolean
  /** The immediate custody passed for it, in days. */
  immediate: number | null
  /** It has an absolute discharge. */
  absolute: boolean
  /** What an earlier order was made for, which was convicted of and dealt with then. */
  again: boolean
  /** The disqualification from driving its guideline gives, in days, where it gives one. */
  ban?: { fromDays: number; toDays: number } | null
}

/** What the case is, so far as it decides which orders are worth raising. */
export interface AncillaryContext {
  /** Every offence being dealt with, those given no separate penalty among them. */
  offences: OffenceContext[]
  /** The bench has found a domestic abuse context. */
  domestic: boolean
  /** The licence has a section of its own. */
  driving: boolean
  /** How long sexual offences notification lasts, in months, Infinity being until further order: null where none
   * follows, or that is not known. */
  notified?: number | null
}

export type AncillaryId =
  | 'restraining'
  | 'stalking'
  | 'dapo'
  | 'cbo'
  | 'binding'
  | 'deprivation'
  | 'restitution'
  | 'drugs'
  | 'driving'
  | 'forfeiture'
  | 'football'
  | 'premises'
  | 'shpo'
  | 'animal'
  | 'dog'
  | 'hygiene'
  | 'parenting'

/** What an order says, by the key of each question. Several answers to one are on a line each. */
export type Values = Record<string, string>

export const linesOf = (value: string | undefined): string[] =>
  (value ?? '').split('\n').map((line) => line.trim()).filter(Boolean)

/** The least and the most a period can be, in months, and whether it can be left open. */
export interface Limits {
  least?: number
  most?: number
  open?: 'further' | 'life'
  /** Counted in months only. */
  months?: boolean
}

interface AskedOf {
  key: string
  label: string
  /** What is still to be done where it has no answer. */
  todo: string
  /** The order is whole without it. */
  optional?: boolean
}

export type AncillaryField = AskedOf &
  (
    | { kind: 'text' | 'station'; placeholder: string }
    /** One or more, each in a box of its own. */
    | { kind: 'several'; placeholder: string; add: string }
    | { kind: 'number' }
    /** `none` names the answer that there is nothing to pay, where that can be the answer. */
    | { kind: 'money'; none?: string }
    | { kind: 'choice'; options: { value: string; label: string }[] }
    /** Any number, but `alone` with none of the rest, and those in `fixed` whatever is picked. */
    | { kind: 'picks'; options: { value: string; label: string }[]; alone?: string; fixed?: string[] }
    | { kind: 'period'; limits: Limits }
    /** `band` is the guideline's range, in days. */
    | { kind: 'term'; band?: { fromDays: number; toDays: number } | null }
  )

export interface AncillaryDef {
  id: AncillaryId
  name: string
  /** When the order can be made, in a line. */
  test: string
  /** How long it lasts, where the Act says. */
  duration?: string
  cites: (ctx: AncillaryContext, v: Values) => Cite[]
  /** Whether this case is one that raises it. */
  relevant: (ctx: AncillaryContext) => boolean
  /** Whether it is among the orders at all, where it is not for every case. */
  offered?: (ctx: AncillaryContext) => boolean
  /** The law requires it, or requires it to be decided, so it is asked about and is not a tick that can be
   * missed. */
  required?: (ctx: AncillaryContext) => boolean
  /** What has to be answered, no further than the first question the rest turn on. */
  fields: (ctx: AncillaryContext, v: Values) => AncillaryField[]
  /** What was ordered, a line to each order made: none where it comes to no order. */
  made: (ctx: AncillaryContext, v: Values) => { text: string; cites?: Cite[] }[]
}

const LEGISLATION = 'https://www.legislation.gov.uk'
const cite = (text: string, href: string): Cite => ({ text, href })

// ---- What raises each order ----------------------------------------------------

/** Some one offence is of the kind. Never the words of two of them together. */
const any = (ctx: AncillaryContext, yes: RegExp, no?: RegExp): boolean =>
  ctx.offences.some(({ text }) => yes.test(text) && !no?.test(text))

const DOG = /dangerous dogs act 1991/
/** Under section 1: a dog of a prohibited type. */
const prohibitedDog = (text: string) => DOG.test(text) && !/3\(1\)|4\(8\)/.test(text)
/** Under section 3(1), and aggravated: someone, or an assistance dog, was injured. */
const injuringDog = (text: string) => DOG.test(text) && /3\(1\)/.test(text) && !/no injury/.test(text)

/** Those section 34 of the Animal Welfare Act 2006 applies to, section 13(6) being about a licence, for which nobody
 * is deprived of an animal. */
const WELFARE = /(?:sections?|,|and) (?:4|5|6\([12]\)|7|8|9|13\(6\)|34\(9\))(?![0-9])[^.]*animal welfare act 2006/
const LICENCE = /13\(6\)/

/** Those a football banning order must follow, unless it would be unjust. Whether alcohol at a sporting event was at a
 * football match, only the bench can say. */
const FOOTBALL = /football \(offences\) act 1991|section (?:14j\b|19\(6\)|20\(10\)|21c\(2\))[^.]*football spectators act 1989|ticket for a designated football match/

const PSYCHOACTIVE = /sections? (?:[4-9]|26)\b[^.]*psychoactive substances act 2016/
/** An offer to supply, or breach of an order, need involve no substance to forfeit. */
const NO_SUBSTANCE = /offer to supply|prohibition \/ premises order/

/** The deposit or disposal of waste, for which the vehicle is forfeited under a section of its own and cannot be under the
 * general power (Environmental Protection Act 1990, s.33C(1) and (8)). */
const TIPPING = /section 33\(1\)\([ab]\)[^.]*environmental protection act 1990|dispose of[^.]*section 33\(1\)\(c\)[^.]*environmental protection act 1990|regulations? 12\(1\)[^.]*environmental permitting \(england and wales\)/

const FOOD_ENGLAND = /food safety and hygiene \(england\) regulations 2013/
const FOOD_WALES = /food hygiene \(wales\) regulations 2006/
const FOOD = new RegExp(`${FOOD_ENGLAND.source}|${FOOD_WALES.source}`)

const SCHOOL = /sections? 44[34]\b[^.]*education act 1996/
const CONTROLLED = /misuse of drugs act 1971|(?<!specified )controlled drug|(?:import|export|evad|carry|possess)[^.]*(?:khat|class [abc] drug|drug of class)/
const NOT_CONTROLLED = /road traffic|police reform|other than a controlled|air traffic|drug precursors/

const SEXUAL = /sexual offences act 2003|soa 2003|sexual(?:ly)? assault|extreme pornographic|protection of children act 1978|indecent photograph of (?:a )?child|section 160[^.]*criminal justice act 1988/
const NOT_SEXUAL = /notif|register|prevention order|prohibited from doing|risk order|brothel|sections? ?(?:53a|66b\([124]\)|66e|66f|71|103i|122h|136g)(?![0-9a-z])/

/** The offences goods can have come by: theft in the wider sense, and fraud. */
const STOLEN = /(?:theft(?! act)|steal|burglary|stolen goods|robbery|blackmail).*theft act 1968|fraud act 2006/
const NOTHING_TAKEN = /^attempt|advertis|article for use|electricity|with intent to|fraudulent business|obtain services|going equipped|grievous/

// ---- What the orders have in common --------------------------------------------

const who = (label: string, todo: string): AncillaryField => ({
  key: 'who', kind: 'text', label, placeholder: 'e.g. Jane Smith', todo,
})
const PROTECTS = who('Whom does it protect?', 'say whom it protects.')

const period = (limits: Limits, key = 'period', label = 'For how long?'): AncillaryField => ({
  key, kind: 'period', label, limits, todo: 'set how long it lasts.',
})

/** The unit a period is counted in until another is picked. */
export const unitOf = (v: Values, key: string, limits: Limits): 'months' | 'years' =>
  limits.months ? 'months' : v[`${key}Unit`] === 'months' ? 'months' : v[`${key}Unit`] === 'years' || (limits.least ?? 12) >= 12 ? 'years' : 'months'

/** The period in months, Infinity where it is left open, and null until it is set within what the Act allows. */
export function periodOf(v: Values, limits: Limits, key = 'period'): number | null {
  if (limits.open && v[key] === limits.open) return Infinity
  if (limits.open && v[key] !== 'fixed') return null
  const count = Number(v[`${key}Count`] ?? '')
  const months = count * (unitOf(v, key, limits) === 'years' ? 12 : 1)
  return months > 0 && months >= (limits.least ?? 1) && months <= (limits.most ?? Infinity) ? months : null
}

/** The period as it follows what lasts so long: "for 2 years", "until further order", "for life". */
export function lasts(v: Values, limits: Limits, key = 'period'): string {
  const months = periodOf(v, limits, key)
  if (months === null) return ''
  if (months !== Infinity) return `for ${formatMonths(months)}`
  return limits.open === 'life' ? 'for life' : 'until further order'
}

const picked = (v: Values, key: string): string[] => (v[key] ?? '').split(',').filter(Boolean)

/** What was picked, each as it is said, with what was typed in under Other. */
function said(v: Values, key: string, words: Record<string, string>, more: string[] = []): string[] {
  const chosen = [...more, ...picked(v, key).filter((k) => !more.includes(k))]
  return [
    ...Object.keys(words).filter((k) => chosen.includes(k)).map((k) => words[k]).filter(Boolean),
    ...(chosen.includes('other') ? linesOf(v[`${key}Other`]): []),
  ]
}

const OTHER = { value: 'other', label: 'Other' }

/** What is typed in under Other, asked only once it is picked. */
const specify = (v: Values, key: string, label: string, placeholder: string, add: string): AncillaryField[] =>
  picked(v, key).includes('other')
    ? [{ key: `${key}Other`, kind: 'several', label, placeholder, add, todo: `${label.charAt(0).toLowerCase()}${label.slice(1)}.` }]
    : []

/** The usual prohibitions, by what an order lets each be about. */
const PROHIBITIONS = {
  contact: { value: 'contact', label: 'Contact a person' },
  place: { value: 'place', label: 'Go to a place' },
  within: { value: 'within', label: 'Go within a distance of a place' },
  drunk: { value: 'drunk', label: 'Be drunk in a public place' },
  beg: { value: 'beg', label: 'Beg in a public place' },
  child: { value: 'child', label: 'Have unsupervised contact with any child under 16' },
  internet: { value: 'internet', label: 'Use a device which can access the internet, unless it is made available to the police on request' },
}
type Prohibition = keyof typeof PROHIBITIONS

/** What the Defendant must not do. The person contact is forbidden with is the one the order protects, where it
 * protects one. */
function prohibitions(v: Values, usual: Prohibition[], placeholder: string): AncillaryField[] {
  const has = (k: Prohibition) => picked(v, 'not').includes(k)
  const person = named(v.who ?? '')
  const protects = !usual.includes('drunk') && !usual.includes('child')
  return [
    {
      key: 'not', kind: 'picks', label: 'What must the Defendant not do?', todo: 'say what the Defendant must not do.',
      options: [
        ...usual.map((k) => (k === 'contact' && protects ? { value: k, label: `Contact ${person || 'the person protected'}` } : PROHIBITIONS[k])),
        OTHER,
      ],
    },
    ...(has('contact') && !protects
      ? [{ ...who('Whom must the Defendant not contact?', 'say whom the Defendant must not contact.'), key: 'contactWhom' }]
      : []),
    ...(has('place')
      ? [{ key: 'places', kind: 'several' as const, label: 'Where must the Defendant not go?', placeholder: 'e.g. 12 Acacia Avenue, Wood Green, London, N22 6BX', add: '+ Add another place', todo: 'say where the Defendant must not go.' }]
      : []),
    ...(has('within')
      ? [
          { key: 'withinMetres', kind: 'number' as const, label: 'How many metres away must the Defendant stay?', todo: 'set the distance.' },
          { key: 'withinWhere', kind: 'text' as const, label: 'Which place must the Defendant stay away from?', placeholder: 'e.g. 12 Acacia Avenue, Wood Green, London, N22 6BX', todo: 'say which place the Defendant must stay away from.' },
        ]
      : []),
    ...specify(v, 'not', 'Specify what else the Defendant must not do', placeholder, '+ Add another prohibition'),
  ]
}

/** What the Defendant must do, where the order can require anything: none of it has to be. */
function requirements(v: Values, usual: { value: string; label: string }[], placeholder: string, supervised: boolean): AncillaryField[] {
  return [
    { key: 'must', kind: 'picks', label: 'What must the Defendant do? (optional)', optional: true, options: [...usual, usual.length > 0 ? OTHER : { value: 'other', label: 'Specify a requirement' }], todo: '' },
    ...(picked(v, 'must').includes('leave')
      ? [{ key: 'leaveWhere', kind: 'text' as const, label: 'Which address must the Defendant leave?', placeholder: 'e.g. 12 Acacia Avenue, Wood Green, London, N22 6BX', todo: 'say which address the Defendant must leave.' }]
      : []),
    ...specify(v, 'must', usual.length > 0 ? 'Specify what else the Defendant must do' : 'Specify what the Defendant must do', placeholder, '+ Add another requirement'),
    ...(supervised && picked(v, 'must').length > 0
      ? [{ key: 'supervisor', kind: 'text' as const, label: 'Who will supervise the requirement?', placeholder: 'e.g. Sarah Jones of Haringey Council', todo: 'say who will supervise the requirement.' }]
      : []),
  ]
}

const places = (list: string[]): string => (list.some((p) => p.includes(',')) ? list.join('; or ') : inWords(list, 'or'))

/** "a, b and c". */
const inWords = (items: string[], last = 'and'): string =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} ${last} ${items[items.length - 1]}`

/** Everything the Defendant must not do, each as it follows "you must not". */
export function mustNot(v: Values): string[] {
  const person = (v.contactWhom ?? v.who ?? '').trim()
  return said(v, 'not', {
    contact: `contact ${person} directly or indirectly`,
    place: `go to ${places(linesOf(v.places))}`,
    within: `go within ${Number(v.withinMetres)} ${Number(v.withinMetres) === 1 ? 'metre' : 'metres'} of ${(v.withinWhere ?? '').trim()}`,
    drunk: 'be drunk in a public place',
    beg: 'beg in a public place',
    child: 'have unsupervised contact with any child under 16',
    internet: 'use any device which can access the internet, unless you make it available to the police on request',
  })
}

/** Everything they must do, each as it follows "you must". */
export const must = (v: Values): string[] =>
  said(v, 'must', {
    leave: `leave ${(v.leaveWhere ?? '').trim()}`,
    assess: 'attend an assessment, and any programme of activities which it finds you should attend',
  })

/** Why something was found, each as it follows "because". */
export const FOOTBALL_REASONS = { isolated: 'this was an isolated incident', minor: 'the offence was minor' }
export const CBO_REASONS = {
  before: 'you have behaved in this way before',
  despite: 'your behaviour has continued despite earlier warnings or orders',
}
export const ANIMAL_REASONS = {
  care: 'you are able to care for animals',
  insight: 'you have insight into the welfare of animals',
  uncalled: 'the offence does not call for it',
}
export const because = (v: Values, words: Record<string, string>): string => inWords(said(v, 'why', words))

const why = (v: Values, label: string, options: { value: string; label: string }[], placeholder: string): AncillaryField[] => [
  { key: 'why', kind: 'picks', label, options: [...options, OTHER], todo: `answer “${label}”` },
  ...specify(v, 'why', 'Specify the other reason', placeholder, '+ Add another reason'),
]

const YES_NO = [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]
const yesNo = (key: string, label: string): AncillaryField => ({
  key, kind: 'choice', label, options: YES_NO, todo: `answer “${label}”`,
})

/** The vehicle as it is said, by its registration number. */
export const vehicleOf = (v: Values): string => `the vehicle with registration number ${(v.registration ?? '').trim().toUpperCase()}`
const REGISTRATION: AncillaryField = {
  key: 'registration', kind: 'text', label: 'Registration number of the vehicle', placeholder: 'e.g. LK21 ABC', todo: 'give the registration number of the vehicle.',
}

/** What a hygiene prohibition order forbids, each as it follows "you must not". */
export const hygieneBans = (v: Values): string[] =>
  said(v, 'what', {
    premises: 'use the premises for any food business',
    equipment: `use ${v.equipment ?? ''} for any food business`,
    process: `use ${v.process ?? ''} in your business`,
    manage: 'take part in the management of any food business',
  })

/** Property as it is said, by what was picked. */
const PROPERTY = {
  knife: 'the knife', weapon: 'the weapon', vehicle: '', phone: 'the mobile telephone', computer: 'the computer', tools: 'the tools',
}
export const property = (v: Values): string =>
  inWords(said(v, 'what', { ...PROPERTY, vehicle: vehicleOf(v) }))

/** What is forfeited, that which is destroyed apart from that which is not. */
export function forfeited(ctx: AncillaryContext, v: Values): { destroyed: string; kept: string; all: string } {
  const fixed = substance(ctx) ? ['drugs'] : []
  const destroyed = said(v, 'what', { drugs: 'the drugs', scales: 'the scales', gear: 'the drug paraphernalia' }, fixed)
  const kept = said({ what: v.what ?? '' }, 'what', { cash: 'the cash', phone: 'the mobile telephone' })
  return { destroyed: inWords(destroyed), kept: inWords(kept), all: inWords([...destroyed, ...kept]) }
}
const substance = (ctx: AncillaryContext) => any(ctx, PSYCHOACTIVE, NO_SUBSTANCE)

/** The animals a disqualification covers. */
export const animals = (v: Values): string =>
  picked(v, 'which').includes('all')
    ? 'any animal'
    : inWords(said(v, 'which', { dogs: 'dogs', cats: 'cats', horses: 'horses', farm: 'farm animals' }))

// ---- Limits, each from its own Act ---------------------------------------------

export const FURTHER: Limits = { open: 'further' }
export const TWO_YEARS: Limits = { least: 24, open: 'further' }
export const FIVE_YEARS: Limits = { least: 60, open: 'further' }
export const LIFE: Limits = { open: 'life' }
export const PUB: Limits = { least: 3, most: 24 }
export const YEAR: Limits = { least: 1, most: 12, months: true }
/** With immediate imprisonment for the football offence itself, 6 to 10 years, and otherwise 3 to 5 (Football Spectators
 * Act 1989, s.14F). Where it was at a match but is not one of those, whatever the custody is for. */
export function footballLimits(ctx: AncillaryContext): Limits {
  const its = ctx.offences.filter((o) => FOOTBALL.test(o.text) || /sporting event/.test(o.text))
  return (its.length > 0 ? its : ctx.offences).some((o) => o.immediate !== null) ? { least: 72, most: 120 } : { least: 36, most: 60 }
}

/** What a sexual harm prevention order would normally last, which is as long as notification does, where that is not less
 * than the least it can be. */
const shpoUsual = (notified: number): string =>
  notified >= (FIVE_YEARS.least ?? 0)
    ? ` (normally ${notified === Infinity ? 'until further order' : formatMonths(notified)}, the same as the notification period)`
    : ''

/** The length of a disqualification from driving, as it was entered. */
export const drivingTerm = (v: Values): { value: number; unit: TermUnit } | null =>
  Number(v.termCount) > 0 ? { value: Number(v.termCount), unit: (v.termUnit as TermUnit) || 'months' } : null

/** With immediate custody for the offence, it is extended by a third of the term (Sentencing Act 2020, s.166), in days
 * rounded up. */
export const drivingExtension = (ctx: AncillaryContext): number =>
  Math.ceil(Math.max(0, ...ctx.offences.map((o) => o.immediate ?? 0)) / 3)

/** Which of what the dog's owner has to do is ordered, each as the Council's pronouncement has it. */
export const DOG_CONDITIONS = [
  { value: 'muzzle', label: 'Muzzled in public' },
  { value: 'lead', label: 'On a lead in public' },
  { value: 'place', label: 'Kept out of a place' },
  { value: 'neuter', label: 'Neutered' },
]

/** Those conditions as they are read out. */
export const dogConditions = (v: Values): string[] =>
  said(v, 'conditions', {
    muzzle: 'When in a public place, the dog must be muzzled.',
    lead: 'When in a public place, the dog must be held securely on a lead by a person aged 16 years or more.',
    place: `The dog must not enter ${(v.keepOut ?? '').trim().replace(/\.$/, '')}.`,
    neuter: 'The dog must be neutered.',
  })

export type DogOrder = 'destroy' | 'exempt' | 'control' | null
/** What becomes of the dog, once that is settled. */
export function dogOrder(ctx: AncillaryContext, v: Values): DogOrder {
  if (!dogRequired(ctx)) return v.order === 'destroy' || v.order === 'control' ? v.order : null
  if (v.danger === 'yes') return 'destroy'
  if (v.danger !== 'no') return null
  if (ctx.offences.some((o) => prohibitedDog(o.text))) return 'exempt'
  return v.control === 'yes' ? 'control' : null
}
const dogRequired = (ctx: AncillaryContext) => ctx.offences.some((o) => prohibitedDog(o.text) || injuringDog(o.text))
export const dogBanned = (ctx: AncillaryContext, v: Values): boolean =>
  v.banned === 'yes' || (!dogRequired(ctx) && v.order === 'banned')
/** What the Defendant pays for keeping and destroying the dog, in pounds. */
export const dogCosts = (ctx: AncillaryContext, v: Values | undefined): number =>
  v && dogOrder(ctx, v) === 'destroy' ? Number(v.costs) || 0 : 0

const DDA_4 = cite('Section 4 of the Dangerous Dogs Act 1991', `${LEGISLATION}/ukpga/1991/65/section/4`)
const DDA_4A = cite('Section 4A of the Dangerous Dogs Act 1991', `${LEGISLATION}/ukpga/1991/65/section/4A`)
const AWA_33 = cite('Section 33 of the Animal Welfare Act 2006', `${LEGISLATION}/ukpga/2006/45/section/33`)
const AWA_34 = cite('Section 34 of the Animal Welfare Act 2006', `${LEGISLATION}/ukpga/2006/45/section/34`)
const MDA_27 = cite('Section 27 of the Misuse of Drugs Act 1971', `${LEGISLATION}/ukpga/1971/38/section/27`)
const PSA_54 = cite('Section 54 of the Psychoactive Substances Act 2016', `${LEGISLATION}/ukpga/2016/2/section/54`)

const welfare = (ctx: AncillaryContext) => any(ctx, WELFARE)
/** Someone can only be deprived of an animal the offence was about. */
const deprivable = (ctx: AncillaryContext) => any(ctx, WELFARE, LICENCE)
/** What is done about the animals, as far as the case lets it be. */
export const animalOrder = (ctx: AncillaryContext, v: Values): { banned: boolean; deprived: boolean } => ({
  banned: !welfare(ctx) || v.banned === 'yes',
  deprived: deprivable(ctx) && v.deprived === 'yes',
})
const footballRequired = (ctx: AncillaryContext) => ctx.offences.some((o) => FOOTBALL.test(o.text) && !o.absolute)

/** No banning order is made, though it is for the bench to say why not. */
export const footballSpared = (ctx: AncillaryContext, v: Values): boolean => footballRequired(ctx) && v.unjust === 'yes'

/** The ancillary orders a magistrates' court can make on conviction, each with the
 * kind of case that raises it. Compensation, the surcharge, costs and the licence
 * are not here: they are asked of every case, in sections of their own. Nor is sexual
 * offences notification, which nobody orders (see notification.ts). */
export const ANCILLARY: AncillaryDef[] = [
  {
    id: 'restraining',
    name: 'Restraining order',
    test: 'To protect the victim, or any other person named, from conduct which amounts to harassment or will cause a fear of violence.',
    duration: 'For a specified period or until further order.',
    cites: () => [cite('Section 360 of the Sentencing Act 2020', `${SA_2020}/section/360`)],
    relevant: (c) =>
      c.domestic ||
      any(
        c,
        /harass|stalk|assault|wounding|to wound|unlawful wound|bodily harm|strangl|suffocat|threat|coercive|malicious communications|sections? 127\b[^.]*communications act 2003|online safety act|intimate state|voyeur|exposure - soa 2003|photograph or film of genitals|criminal damage|non-molestation|restraining order|sections? ?(?:2|3|4a?|4b|5)\([^.]*public order act 1986|affray|violent disorder|burglary dwelling|cruelty to a child/,
        /road traffic|touting|ticket|hatred|byelaw|airport|licensing act|immigration service|contaminat|play involving|legal proceeding|election|pornographic/,
      ),
    fields: (_, v) => [PROTECTS, period(FURTHER), ...prohibitions(v, ['contact', 'place', 'within'], 'e.g. post anything about Jane Smith on the internet')],
    made: (_, v) => [{ text: `Restraining order protecting ${v.who} ${lasts(v, FURTHER)}` }],
  },
  {
    id: 'stalking',
    name: 'Stalking protection order',
    test: 'The Defendant has carried out acts associated with stalking and poses a risk of stalking to a person, and the order is necessary to protect that person.',
    duration: 'A fixed period of not less than 2 years, or until further order.',
    cites: () => [cite('Section 364B of the Sentencing Act 2020', `${SA_2020}/section/364B`)],
    relevant: (c) =>
      any(
        c,
        /stalk|protection from harassment act 1997|coercive|non-molestation|restraining order/,
        /notif|fingerprint|immigration/,
      ),
    fields: (_, v) => [
      PROTECTS,
      period(TWO_YEARS),
      ...prohibitions(v, ['contact', 'place', 'within'], 'e.g. post anything about Jane Smith on the internet'),
      ...requirements(v, [], 'e.g. attend a programme for people who stalk', false),
    ],
    made: (_, v) => [{ text: `Stalking protection order protecting ${v.who} ${lasts(v, TWO_YEARS)}` }],
  },
  {
    id: 'dapo',
    name: 'Domestic abuse protection order',
    test: 'The Defendant has been abusive towards a person aged 16 or over to whom they are personally connected, and the order is necessary and proportionate to protect that person.',
    duration: 'For a specified period or until further order.',
    cites: () => [cite('Section 31 of the Domestic Abuse Act 2021', `${LEGISLATION}/ukpga/2021/17/section/31#section-31-3`)],
    relevant: (c) => c.domestic || any(c, /coercive|non-molestation|domestic abuse act 2021/),
    fields: (_, v) => [
      PROTECTS,
      period(FURTHER),
      ...prohibitions(v, ['contact', 'place', 'within'], 'e.g. post anything about Jane Smith on the internet'),
      ...requirements(
        v,
        [
          { value: 'leave', label: 'Leave an address' },
          { value: 'assess', label: 'Attend an assessment, and any programme it finds suitable' },
        ],
        'e.g. return the keys of the home to Jane Smith',
        false,
      ),
    ],
    made: (_, v) => [{ text: `Domestic abuse protection order protecting ${v.who} ${lasts(v, FURTHER)}` }],
  },
  {
    id: 'cbo',
    name: 'Criminal behaviour order',
    test: 'On the prosecution’s application only: the offender has engaged in behaviour that caused or was likely to cause harassment, alarm or distress, and the order will help in preventing it.',
    duration: 'For an adult, a fixed period of not less than 2 years, or until further order.',
    cites: () => [cite('Section 331 of the Sentencing Act 2020', `${SA_2020}/section/331`)],
    relevant: (c) =>
      any(
        c,
        /drunk and disorderly|disorderly|sections? ?(?:2|3|4a?|4b|5)\([^.]*public order act 1986|affray|violent disorder|harass|theft from a shop|shoplift|criminal damage|begging|anti-social manner|engaging in anti-social|direction excluding|directed to do so|community protection notice|public spaces protection|surrender alcohol|closure (?:order|notice).*anti-social behaviour|under a closure order|closed premises|criminal behaviour order|threatening/,
        /hatred|licensing act|byelaw|airport|touting|contaminat|play involving|legal proceeding|election|obstruct/,
      ),
    fields: (_, v) => [
      period(TWO_YEARS),
      ...prohibitions(v, ['contact', 'place', 'within', 'drunk', 'beg'], 'e.g. enter any shop in Wood Green High Road'),
      ...requirements(v, [], 'e.g. attend an alcohol awareness course', true),
      ...why(
        v,
        'Why do you believe that the order will help to prevent harassment, alarm or distress?',
        [
          { value: 'before', label: 'The Defendant has behaved in this way before' },
          { value: 'despite', label: 'The behaviour has continued despite earlier warnings or orders' },
        ],
        'e.g. this is the fourth such offence in the same shop',
      ),
    ],
    made: (_, v) => [{ text: `Criminal behaviour order ${lasts(v, TWO_YEARS)}` }],
  },
  {
    id: 'binding',
    name: 'Binding over to keep the peace',
    test: 'There is a real risk of violence, or of a threat of it, and the Defendant agrees to be bound over.',
    duration: 'Ordinarily for no more than 12 months.',
    cites: () => [cite('Section 1(7) of the Justices of the Peace Act 1968', `${LEGISLATION}/ukpga/1968/69/section/1`)],
    relevant: (c) =>
      any(
        c,
        /common assault|assault by beating|affray|violent disorder|sections? ?(?:4a?|5)\([^.]*public order act 1986|protection from harassment act 1997/,
        /hatred|restraining order/,
      ),
    fields: () => [
      period(YEAR),
      { key: 'sum', kind: 'money', label: 'In what sum is the Defendant bound over?', todo: 'set the sum.' },
      { ...who('Whom does it protect? (optional)', ''), optional: true },
      { key: 'refrain', kind: 'text', label: 'From what must the Defendant refrain?', placeholder: 'e.g. threatening or approaching Jane Smith', todo: 'say from what the Defendant must refrain.' },
    ],
    made: (_, v) => [{ text: `Bound over to keep the peace ${lasts(v, YEAR)} in the sum of £${Number(v.sum).toLocaleString('en-GB')}` }],
  },
  {
    id: 'deprivation',
    name: 'Deprivation order',
    test: 'Property lawfully seized from the offender, or in their possession or control when apprehended or summonsed, which was used or intended for any offence or was unlawfully possessed. Regard must be had to its value and the financial effect of the order.',
    cites: () => [cite('Section 153 of the Sentencing Act 2020', `${SA_2020}/section/153`)],
    relevant: (c) =>
      any(
        c,
        /weapon|bladed|knife|knives|firearm|going equipped|theft act 1968|fraud act 2006|criminal damage|misuse of drugs act|psychoactive|indecent photograph|voyeur|intimate state|dangerous driving|serious injury by|whilst disqualified|causing (?:of )?death by|cause death by|alcohol level above|sections? 94a\b[^.]*road traffic act 1988|after a road accident|identity documents act 2010|forgery and counterfeiting act 1981|computer misuse act 1990|excess alcohol|unfit through|specified (?:controlled )?drug|fail to provide specimen|report road accident/,
        /byelaw|disqualified from (?:acting|keeping)|animal|whilst disqualified from manag|charity|transport worker|transport system|name \/ address to cso|dog whilst disqualified|custody of a dog/,
      ),
    fields: (c, v) => [
      {
        key: 'what', kind: 'picks', label: 'What property?', todo: 'say what property.',
        options: [
          { value: 'knife', label: 'The knife' },
          { value: 'weapon', label: 'The weapon' },
          ...(c.offences.every(({ text }) => TIPPING.test(text)) ? [] : [{ value: 'vehicle', label: 'The vehicle' }]),
          { value: 'phone', label: 'The mobile telephone' },
          { value: 'computer', label: 'The computer' },
          { value: 'tools', label: 'The tools' },
          OTHER,
        ],
      },
      ...(picked(v, 'what').includes('vehicle')
        ? [REGISTRATION]
        : []),
      ...specify(v, 'what', 'Specify the other property', 'e.g. the spray paint', '+ Add other property'),
    ],
    made: (_, v) => [{ text: `Deprived of ${property(v)}` }],
  },
  {
    id: 'restitution',
    name: 'Restitution order',
    test: 'Goods which were stolen, or obtained by blackmail or fraud, are to be returned to the person entitled to them.',
    cites: () => [cite('Section 148 of the Sentencing Act 2020', `${SA_2020}/section/148`)],
    relevant: (c) => any(c, STOLEN, NOTHING_TAKEN),
    offered: (c) => any(c, STOLEN, NOTHING_TAKEN),
    fields: () => [
      { key: 'what', kind: 'text', label: 'What is to be returned?', placeholder: 'e.g. the bicycle', todo: 'say what is to be returned.' },
      { ...who('To whom is it to be returned?', 'say to whom it is to be returned.') },
    ],
    made: (_, v) => [{ text: `Return of ${v.what} to ${v.who}` }],
  },
  {
    id: 'drugs',
    name: 'Forfeiture of drugs',
    test: 'Anything shown to your satisfaction to relate to the offence. An owner who applies must be heard.',
    cites: (c) => [
      ...(any(c, PSYCHOACTIVE) ? [PSA_54] : []),
      ...(any(c, CONTROLLED, NOT_CONTROLLED) || !any(c, PSYCHOACTIVE) ? [MDA_27] : []),
    ],
    relevant: (c) => any(c, CONTROLLED, NOT_CONTROLLED) || any(c, PSYCHOACTIVE),
    required: substance,
    fields: (c, v) => [
      {
        key: 'what', kind: 'picks', label: 'What is forfeited?', todo: 'say what is forfeited.',
        fixed: substance(c) ? ['drugs'] : [],
        options: [
          { value: 'drugs', label: 'The drugs' },
          { value: 'scales', label: 'The scales' },
          { value: 'gear', label: 'The drug paraphernalia' },
          { value: 'cash', label: 'The cash' },
          { value: 'phone', label: 'The mobile telephone' },
          OTHER,
        ],
      },
      ...specify(v, 'what', 'Specify what else is forfeited', 'e.g. the grow lights', '+ Add another'),
    ],
    made: (c, v) => [{ text: `Forfeiture of ${forfeited(c, v).all}` }],
  },
  {
    id: 'driving',
    name: 'Disqualification from driving',
    test: 'A vehicle was used for the offence.',
    cites: () => [cite('Section 163 of the Sentencing Act 2020', `${SA_2020}/section/163`)],
    relevant: (c) => any(c, /(?:deposit|disposal?|dispose)[^.]*(?:controlled|extractive)[^.]*waste|vehicle interference|solicit[^.]*motor vehicle|touting for hire|section 44\(1\)[^.]*vehicle excise and registration act/),
    offered: (c) => !c.driving,
    fields: (c) => [
      {
        key: 'term', kind: 'term', label: 'For how long?', todo: 'set the period of disqualification.',
        // The gravest, where there are several.
        band: c.offences.reduce<OffenceContext['ban']>((most, { ban }) => (ban && ban.toDays > (most?.toDays ?? 0) ? ban : most), null),
      },
    ],
    made: (c, v) => {
      const extra = drivingExtension(c)
      return [{ text: `Disqualified from driving for ${formatTerm(drivingTerm(v)!)}${extra > 0 ? `, extended by ${extra} ${extra === 1 ? 'day' : 'days'}` : ''}` }]
    },
  },
  {
    id: 'forfeiture',
    name: 'Forfeiture of vehicle',
    test: 'A vehicle in which the Defendant has rights was used in or for the purposes of the offence. Regard must be had to its value, the effect of the order on the Defendant and their need to use it lawfully.',
    cites: () => [cite('Section 33C of the Environmental Protection Act 1990', `${LEGISLATION}/ukpga/1990/43/section/33C`)],
    relevant: (c) => any(c, TIPPING),
    offered: (c) => any(c, TIPPING),
    fields: () => [REGISTRATION],
    made: (_, v) => [{ text: `Deprived of ${vehicleOf(v)}` }],
  },
  {
    id: 'football',
    name: 'Football banning order',
    test: 'On conviction of a relevant offence you must make one, unless there are particular circumstances which would make it unjust — and must say why if you do not.',
    duration: 'With immediate imprisonment, 6 to 10 years; otherwise 3 to 5 years.',
    cites: () => [cite('Section 14A of the Football Spectators Act 1989', `${LEGISLATION}/ukpga/1989/37/section/14A`)],
    relevant: (c) => any(c, /football|sporting event/, /football pools|sections? ?1a\([2-4]\)|section 9 of the football spectators|section 10\(13\)|scottish football/),
    required: footballRequired,
    fields: (c, v) => {
      const order: AncillaryField[] = [
        period(footballLimits(c)),
        { key: 'station', kind: 'station', ...STATION_BOX, todo: 'give the police station.' },
      ]
      if (!footballRequired(c)) return order
      return [
        yesNo('unjust', 'Would a football banning order be unjust?'),
        ...(v.unjust === 'no' ? order : []),
        ...(v.unjust === 'yes'
          ? why(
              v,
              'Why would a football banning order be unjust?',
              [
                { value: 'isolated', label: 'This was an isolated incident' },
                { value: 'minor', label: 'The offence was minor' },
              ],
              'e.g. you have since given up your season ticket',
            )
          : []),
      ]
    },
    made: (c, v) => (footballRequired(c) && v.unjust !== 'no' ? [] : [{ text: `Football banning order ${lasts(v, footballLimits(c))}` }]),
  },
  {
    id: 'premises',
    name: 'Exclusion from licensed premises',
    test: 'The offence was committed on licensed premises and the offender resorted to, offered or threatened violence.',
    duration: 'Not less than three months or more than two years.',
    cites: () => [
      cite(
        'Section 1 of the Licensed Premises (Exclusion of Certain Persons) Act 1980',
        `${LEGISLATION}/ukpga/1980/32/section/1`,
      ),
    ],
    relevant: (c) =>
      any(
        c,
        /assault|affray|violent disorder|wounding|to wound|unlawful wound|bodily harm|strangl|suffocat|fear or provocation of violence|fear \/ provocation of violence|threaten a person with|threats to kill/,
        /sexual|burglary|custody officer|prisoner|fishery|cruelty to a child|airport|indecent|hatred|pornographic|child|school|further education|byelaw/,
      ),
    fields: () => [
      { key: 'where', kind: 'text', label: 'Which premises?', placeholder: 'e.g. The Red Lion, High Road, Wood Green', todo: 'say which premises.' },
      period(PUB),
    ],
    made: (_, v) => [{ text: `Excluded from ${v.where}${v.where.includes(',') ? ',' : ''} ${lasts(v, PUB)}` }],
  },
  {
    id: 'shpo',
    name: 'Sexual harm prevention order',
    test: 'On conviction of a listed sexual or violent offence, where necessary to protect the public from sexual harm.',
    duration: 'A fixed period of not less than 5 years, or until further order.',
    cites: () => [cite('Section 345 of the Sentencing Act 2020', `${SA_2020}/section/345`)],
    relevant: (c) => sexualOffences(c) > 0,
    fields: (c, v) => [
      period(FIVE_YEARS, 'period', `For how long?${shpoUsual(c.notified ?? 0)}`),
      ...prohibitions(v, ['child', 'internet', 'contact', 'place', 'within'], 'e.g. work with children'),
      ...requirements(v, [], 'e.g. attend a sex offender treatment programme', true),
    ],
    made: (_, v) => [{ text: `Sexual harm prevention order ${lasts(v, FIVE_YEARS)}` }],
  },
  {
    id: 'animal',
    name: 'Disqualification from keeping animals',
    test: 'On conviction of an animal welfare offence, instead of or as well as any other sentence. If you do not make it, you must give your reasons in open court.',
    duration: 'For such period as you think fit.',
    cites: (c, v) => [AWA_34, ...(deprivable(c) && v.deprived === 'yes' ? [AWA_33] : [])],
    relevant: (c) => welfare(c),
    required: welfare,
    fields: (c, v) => {
      const banned = !welfare(c) || v.banned === 'yes'
      const settled = v.banned === 'yes' || v.banned === 'no'
      return [
        ...(welfare(c) ? [yesNo('banned', 'Is the Defendant disqualified from keeping animals?')] : []),
        ...(banned
          ? [
              {
                key: 'which', kind: 'picks' as const, label: 'Which animals?', alone: 'all', todo: 'say which animals.',
                options: [
                  { value: 'all', label: 'All animals' },
                  { value: 'dogs', label: 'Dogs' },
                  { value: 'cats', label: 'Cats' },
                  { value: 'horses', label: 'Horses' },
                  { value: 'farm', label: 'Farm animals' },
                  OTHER,
                ],
              },
              ...specify(v, 'which', 'Specify the other animals', 'e.g. rabbits', '+ Add another kind'),
              period(LIFE),
            ]
          : []),
        ...(settled && deprivable(c)
          ? [
              {
                key: 'deprived', kind: 'choice' as const, label: 'Is the Defendant deprived of the animal?',
                options: [...YES_NO, { value: 'owner', label: 'The Defendant is not the owner' }],
                todo: 'answer “Is the Defendant deprived of the animal?”',
              },
              ...(v.deprived === 'yes'
                ? [{ key: 'animal', kind: 'text' as const, label: 'Which animal?', placeholder: 'e.g. the dog called Bella', todo: 'say which animal.' }]
                : []),
            ]
          : []),
        // Only the decision not to disqualify has to be explained, or neither to do that nor to deprive.
        ...(v.banned === 'no' && welfare(c) && (!deprivable(c) || v.deprived)
          ? why(
              v,
              'Why is the Defendant not disqualified from keeping animals?',
              [
                { value: 'care', label: 'The Defendant is able to care for animals' },
                { value: 'insight', label: 'The Defendant has insight into the welfare of animals' },
                { value: 'uncalled', label: 'The offence does not call for it' },
              ],
              'e.g. the animal was in the care of somebody else',
            )
          : []),
      ]
    },
    made: (c, v) => [
      ...(!welfare(c) || v.banned === 'yes'
        ? [{ text: `Disqualified from keeping ${animals(v)} ${lasts(v, LIFE)}`, cites: [AWA_34] }]
        : []),
      ...(deprivable(c) && v.deprived === 'yes' ? [{ text: `Deprived of ownership of ${v.animal}`, cites: [AWA_33] }] : []),
    ],
  },
  {
    id: 'dog',
    name: 'Destruction or control of a dog',
    test: 'On conviction of a dangerous dog offence: destruction, a contingent destruction order, or disqualification from having custody of a dog.',
    cites: (c, v) => (['exempt', 'control'].includes(dogOrder(c, v) ?? '') ? (dogBanned(c, v) ? [DDA_4A, DDA_4] : [DDA_4A]) : [DDA_4]),
    relevant: (c) => any(c, DOG, /4\(8\)/),
    required: dogRequired,
    fields: (c, v) => {
      const order = dogOrder(c, v)
      const settled = dogRequired(c) ? order !== null || v.control === 'no' : v.order === 'destroy' || v.order === 'control'
      return [
        { key: 'name', kind: 'text', label: 'What is the dog’s name or description?', placeholder: 'e.g. Rex', todo: 'give the dog’s name or description.' },
        ...(dogRequired(c)
          ? [
              yesNo('danger', 'Would the dog be a danger to public safety, even if kept under proper control?'),
              ...(v.danger === 'no' && order !== 'exempt'
                ? [yesNo('control', 'Is the dog to be destroyed unless it is kept under proper control?')]
                : []),
            ]
          : [
              {
                key: 'order', kind: 'choice' as const, label: 'What is ordered?', todo: 'say what is ordered.',
                options: [
                  { value: 'destroy', label: 'Destruction' },
                  { value: 'control', label: 'Destruction unless kept under proper control' },
                  { value: 'banned', label: 'Disqualification from having custody of a dog only' },
                ],
              },
            ]),
        ...(order === 'control'
          ? [
              { key: 'conditions', kind: 'picks' as const, label: 'On what conditions? (optional)', optional: true, options: DOG_CONDITIONS, todo: '' },
              ...(picked(v, 'conditions').includes('place')
                ? [{ key: 'keepOut', kind: 'text' as const, label: 'Which place must the dog be kept out of?', placeholder: 'e.g. Ducketts Common, Wood Green', todo: 'say which place the dog must be kept out of.' }]
                : []),
            ]
          : []),
        ...(order === 'destroy'
          ? [{ key: 'costs', kind: 'money' as const, none: 'Nothing', label: 'What must the Defendant pay for keeping and destroying the dog?', todo: 'say what the Defendant must pay for keeping and destroying the dog, or that it is nothing.' }]
          : []),
        ...(settled ? [yesNo('banned', 'Is the Defendant disqualified from having custody of a dog?')] : []),
        ...(settled ? v.banned === 'yes' : dogBanned(c, v)) ? [period(LIFE)] : [],
      ]
    },
    made: (c, v) => {
      const order = dogOrder(c, v)
      return [
        ...(order === 'destroy'
          ? [{ text: `Destruction of ${v.name}`, cites: [DDA_4] }]
          : []),
        ...(order === 'exempt' ? [{ text: `Destruction of ${aside(v.name)} unless exempted within two months`, cites: [DDA_4A] }] : []),
        ...(order === 'control' ? [{ text: `Destruction of ${aside(v.name)} unless kept under proper control`, cites: [DDA_4A] }] : []),
        ...(dogBanned(c, v) ? [{ text: `Disqualified from having custody of a dog ${lasts(v, LIFE)}`, cites: [DDA_4] }] : []),
      ]
    },
  },
  {
    id: 'hygiene',
    name: 'Hygiene prohibition order',
    test: 'You must make one where the premises, the equipment or any process used involves a risk of injury to health.',
    cites: (c) => [
      ...(any(c, FOOD_ENGLAND)
        ? [cite('Regulation 7 of the Food Safety and Hygiene (England) Regulations 2013', `${LEGISLATION}/uksi/2013/2996/regulation/7`)]
        : []),
      ...(any(c, FOOD_WALES)
        ? [cite('Regulation 7 of the Food Hygiene (Wales) Regulations 2006', `${LEGISLATION}/wsi/2006/31/regulation/7`)]
        : []),
    ],
    relevant: (c) => any(c, FOOD),
    offered: (c) => any(c, FOOD),
    fields: (_, v) => [
      {
        key: 'what', kind: 'picks', label: 'What is prohibited?', todo: 'say what is prohibited.',
        options: [
          { value: 'premises', label: 'Using the premises' },
          { value: 'equipment', label: 'Using the equipment' },
          { value: 'process', label: 'Using the process or treatment' },
          { value: 'manage', label: 'Taking part in the management of any food business' },
        ],
      },
      ...(picked(v, 'what').includes('equipment')
        ? [{ key: 'equipment', kind: 'text' as const, label: 'Specify the equipment', placeholder: 'e.g. the meat slicer', todo: 'specify the equipment.' }]
        : []),
      ...(picked(v, 'what').includes('process')
        ? [{ key: 'process', kind: 'text' as const, label: 'Specify the process or treatment', placeholder: 'e.g. vacuum packing', todo: 'specify the process or treatment.' }]
        : []),
    ],
    made: (_, v) => [{ text: `Hygiene prohibition order: must not ${inWords(hygieneBans(v).map((ban) => ban.replace('your business', 'the business')), 'or')}` }],
  },
  {
    id: 'parenting',
    name: 'Parenting order',
    test: 'Desirable in the interests of preventing a further offence of failing to secure a child’s attendance at school.',
    duration: 'For no more than 12 months.',
    cites: () => [cite('Section 369 of the Sentencing Act 2020', `${SA_2020}/section/369`)],
    relevant: (c) => any(c, SCHOOL),
    offered: (c) => any(c, SCHOOL),
    fields: () => [
      period(YEAR),
      { ...who('Who is the responsible officer?', 'say who the responsible officer is.'), placeholder: 'e.g. Sarah Jones of Haringey Council' } as AncillaryField,
    ],
    made: (_, v) => [{ text: `Parenting order ${lasts(v, YEAR)}` }],
  },
]

/** How many of the offences are sexual ones for which a sexual harm prevention order can be made. */
export const sexualOffences = (ctx: AncillaryContext): number =>
  ctx.offences.filter((o) => (o.sexual || SEXUAL.test(o.text)) && !NOT_SEXUAL.test(o.text)).length

// ---- The answers ---------------------------------------------------------------

export interface AncillaryAnswers {
  /** The orders made, each with what it says. One saved before its questions were what they are now keeps what
   * still answers one of them, and the rest are asked. */
  made: Partial<Record<AncillaryId, Values>>
  /** What was answered of an order which the law requires, or requires to be decided. Kept apart, so that it is no
   * tick left behind where the offence is taken away. */
  required?: Partial<Record<AncillaryId, Values>>
}

export const NO_ANCILLARY: AncillaryAnswers = { made: {} }

export function ancillaryContext(
  offences: ({ offence: Offence } & Omit<OffenceContext, 'code' | 'text'>)[],
  domestic: boolean,
  driving: boolean,
): AncillaryContext {
  return {
    offences: offences.map(({ offence, ...rest }) => ({
      code: offence.code,
      text: `${offence.title} ${offence.legislation} ${offence.guidelineName}`.replace(/\s+/g, ' ').toLowerCase(),
      ...rest,
    })),
    domestic,
    driving,
  }
}

export const NO_CONTEXT: AncillaryContext = { offences: [], domestic: false, driving: false }

/** The orders this case has, each with what it says, or undefined while it is not being made. */
export function ordersOf(ctx: AncillaryContext, answers: AncillaryAnswers) {
  const today = { ...ctx, offences: ctx.offences.filter((o) => !o.again) }
  return ANCILLARY.filter((def) => def.offered?.(ctx) ?? true).map((def) => {
    const required = def.required?.(today) ?? false
    return { def, required, values: required ? (answers.required?.[def.id] ?? {}) : answers.made[def.id] }
  })
}

/** What an order says, without what was picked and is no longer offered. That is kept where it was picked, for it may be
 * offered again. */
function offeredOf(def: AncillaryDef, ctx: AncillaryContext, v: Values): Values {
  const now = { ...v }
  for (const field of def.fields(ctx, v))
    if (field.kind === 'picks' && v[field.key])
      now[field.key] = picked(v, field.key).filter((k) => field.options.some((o) => o.value === k)).join(',')
  return now
}

/** The questions of an order, by what it says. */
export const fieldsOf = (def: AncillaryDef, ctx: AncillaryContext, v: Values): AncillaryField[] => def.fields(ctx, offeredOf(def, ctx, v))

/** How what is typed is fitted to the sentence it is said in, by the key of its question. */
const FITTED: Record<string, (text: string) => string> = {
  who: named, contactWhom: named, places: named, withinWhere: named, leaveWhere: named, supervisor: named, where: named, keepOut: named, station: named,
  notOther: lowered, mustOther: lowered, refrain: lowered, process: lowered,
  whyOther: ownWords, whichOther: ownWords,
  what: thing, whatOther: thing, equipment: thing,
  name: creature, animal: creature,
}
function fitted(def: AncillaryDef, ctx: AncillaryContext, v: Values): Values {
  const said = { ...v }
  for (const { key, kind } of fieldsOf(def, ctx, v))
    if ((kind === 'text' || kind === 'several' || kind === 'station') && v[key] && FITTED[key]) said[key] = linesOf(v[key]).map(FITTED[key]).join('\n')
  return said
}

/** Those being made or decided, with what each says, in the words it is said in. */
export const standing = (ctx: AncillaryContext, answers: AncillaryAnswers) =>
  ordersOf(ctx, answers).flatMap(({ def, values }) => (values ? [{ def, values: fitted(def, ctx, offeredOf(def, ctx, values)) }] : []))

/** What the Defendant pays for keeping and destroying a dog, in pounds. */
export function dogExpenses(offences: { offence: Offence; again: boolean }[], answers: AncillaryAnswers): number {
  const ctx = ancillaryContext(offences.map((o) => ({ ...o, sexual: false, immediate: null, absolute: false })), false, false)
  return dogCosts(ctx, standing(ctx, answers).find(({ def }) => def.id === 'dog')?.values)
}

/** Whether a question has its answer. */
export function answered(field: AncillaryField, v: Values): boolean {
  const value = (v[field.key] ?? '').trim()
  switch (field.kind) {
    case 'picks':
      return (field.fixed?.length ?? 0) > 0 || value.split(',').some((k) => field.options.some((o) => o.value === k))
    case 'choice':
      return field.options.some((o) => o.value === value)
    case 'period':
      return periodOf(v, field.limits, field.key) !== null
    case 'term':
      return drivingTerm(v) !== null
    case 'several':
      return linesOf(value).length > 0
    case 'number':
      return Number(value) > 0
    case 'money':
      return Number(value) > 0 || (field.none !== undefined && value === '0')
    default:
      return value !== ''
  }
}

/** What the orders are still waiting on, a question each. */
export const ancillaryGaps = (ctx: AncillaryContext, answers: AncillaryAnswers) =>
  standing(ctx, answers).flatMap(({ def, values }) =>
    fieldsOf(def, ctx, values)
      .filter((field) => !field.optional && !answered(field, values))
      // An order need not forbid anything where it requires something.
      .filter((field) => field.key !== 'not' || !must(values).length)
      .map((field) => ({ key: `anc-${def.id}-${field.key}`, name: def.name, todo: field.todo })),
  )

/** What is ordered, a line to each, and the provision it is made under. */
export const ancillaryResult = (ctx: AncillaryContext, answers: AncillaryAnswers) =>
  standing(ctx, answers).flatMap(({ def, values }) =>
    def.made(ctx, values).map(({ text, cites }, i) => ({
      key: `anc-${def.id}-${i}`,
      text: `${text.charAt(0).toUpperCase()}${text.slice(1)}`,
      cites: cites ?? def.cites(ctx, values),
    })),
  )
