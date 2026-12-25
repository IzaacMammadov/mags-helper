import { categoryCode, categoryWords } from './category'
import FACTOR_WORDS from './factorWords.json'
import { ordinary } from './ownWords'
import { pounds } from './fines'
import { type Pick, type Scale, sayPick } from './sentence'
import type { Category } from './category'

// How a sentence was reached for one offence, in words to be read out: what it was categorised as and what that starts
// from, what aggravated and mitigated it, and what is then taken off. Every piece has to read correctly whatever is
// chosen, so nothing is put in a sentence as a guideline lists it unless it is known to fit there.

/** "a, b and c". */
export function listed(items: string[]): string {
  if (items.length < 2) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/** The same for things in the words they are listed in, some of which have commas of their own, other than in a figure. */
export function itemised(items: string[]): string {
  if (items.length < 2 || !items.some((i) => /,(?!\d{3})/.test(i))) return listed(items)
  return `${items.slice(0, -1).join('; ')}; and ${items[items.length - 1]}`
}

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

/** As it runs on in a sentence: not taken down where it opens with initials, and without a full stop of its own. */
const running = (text: string): string => {
  const words = text.replace(/[.;,]+$/, '')
  return /^[A-Z](?![a-z ])/.test(words) ? words : words.charAt(0).toLowerCase() + words.slice(1)
}

/** The same of what the bench has typed, which can open with a name: "Jane Smith has been repaid", "Tesco is insured". */
export function ownFactor(factor: string): string {
  const [first, next = ''] = factor.trim().split(/\s+/)
  const name =
    /^[A-Z]/.test(first) &&
    !/(ed|ing)$/.test(first) &&
    !ordinary(first) &&
    (/^[A-Z]/.test(next) || /^(has|have|had|is|are|was|were|will|would|does|do|did|can|could|may|says|said|wants?)$/.test(next))
  return name ? factor.trim().replace(/[.;,]+$/, '') : running(factor)
}

/** A factor as it is said in the reasons: its opening words, without the gloss the
 * guideline hangs on it. */
export function shortFactor(factor: string): string {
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
  return running(cut.replace(/\s*\(.*$/, '').replace(/\s+([,.;])/g, '$1').trim())
}

const KNOWN: Record<string, string> = FACTOR_WORDS

/** What a finding is called after "aggravated by" or "mitigated by". Each factor in the guidelines has its words in
 * factorWords.json. A new one, or one of the bench's own, is turned by its form:
 * "offence planned over weeks" as "the offence being planned over weeks". */
export function asCause(short: string): string {
  const known = KNOWN[short]
  if (known) return known
  const t = short
    .replace(/\s*\band\s*\/\s*or\b/gi, ' or')
    .replace(/([a-z])\s*\/\s*(?=[a-z])/gi, '$1 or ')
    .replace(/\bby (the )?offender\b/gi, 'by you')
  const his = /^(?:the )?offender[’']s (.*)$/i.exec(t)
  if (his) return `your ${his[1]}`
  const he = /^(?:the )?(?:offender|defendant) (\S+)(.*)$/i.exec(t)
  if (he) {
    const [, verb, rest] = he
    if (/^(is|was)$/i.test(verb)) return `your being${rest}`
    if (/^(has|had)$/i.test(verb)) return `your having${rest}`
    return `the fact that you ${verb.replace(/ies$/, 'y').replace(/(ch|sh|ss|x|o)es$/, '$1').replace(/([^s])s$/, '$1')}${rest}`
  }
  const it =
    /^(?:the )?(offences?|offending|breach|incident|attack|victims?|vehicle|child|children|animals?|dog|article|firearm|weapon|property|goods|damage|harm|injury) (\S+)(.*)$/i.exec(t)
  if (it) {
    const [, noun, verb, rest] = it
    const what = /^(damage|harm|injury)$/i.test(noun) ? noun : `the ${noun}`
    if (/^(is|was|are|were)$/i.test(verb)) return `${what} being${rest}`
    if (/^(has|had|have)$/i.test(verb)) return `${what} having${rest}`
    if (/^involve[sd]?$/i.test(verb)) return `${what} involving${rest}`
    if (/^(not|particularly|made|left|put|set|sent|kept|held|taken|driven|stolen|hidden)$|[^e]ed$/i.test(verb)) return `${what} ${verb === 'not' ? 'not being' : `being ${verb}`}${rest}`
  }
  if (/^(no|little or no) /i.test(t)) return `there being ${t}`
  // Anything else which is a sentence of its own: "CCTV was disabled".
  const own = /^(\S+(?: \S+){0,4}?) (is|was|are|were|has|have|had) (.+)$/i.exec(t)
  return own ? `${own[1]} ${/^ha/i.test(own[2]) ? 'having' : 'being'} ${own[3]}` : t
}

/** The two kinds of finding, each said by what it was. */
export interface Found {
  aggravated: string[]
  mitigated: string[]
}

/** A starting point, or an end of a range, as it falls in a sentence: "a Band C fine", "26 weeks’ custody". Null for what is
 * none of these. */
function sayPoint(text: string): string | null {
  const each = text.split(/ or /i).map((part) => {
    const t = part.trim()
    const band = /^Band ([A-F]) (Fine|Excise Penalty)$/i.exec(t)
    if (band) return `a Band ${band[1].toUpperCase()} ${band[2].toLowerCase()}`
    if (/^(low|medium|high) level community order$/i.test(t)) return `a ${t.toLowerCase()}`
    if (/^absolute discharge$/i.test(t)) return 'an absolute discharge'
    if (/^conditional discharge$/i.test(t)) return 'a conditional discharge'
    if (/^\d.*custody$/i.test(t)) return t.toLowerCase()
    return null
  })
  return each.length > 0 && each.every((t) => t !== null) ? each.join(' or ') : null
}

/** What the guideline gives for the category, as it follows "with": "a starting point of a Band C fine and a range from a
 * Band B fine to a low level community order". */
function givenBy({ startText, rangeText }: Scale): string | null {
  const start = sayPoint(startText)
  const ends = rangeText.split(' – ').map(sayPoint)
  const range = ends.every((e) => e !== null) ? (ends.length === 2 ? `from ${ends[0]} to ${ends[1]}` : `of ${ends[0]}`) : null
  if (start && range) return startText === rangeText ? `a starting point and range of ${start}` : `a starting point of ${start} and a range ${range}`
  return start ? `a starting point of ${start}` : range ? `a range ${range}` : null
}

/** "For the first offence of Theft, we …", or "We …" where there is only the one offence to speak of. */
const forIt = (what: string, rest: string): string => (what === ONLY ? capital(rest) : `For ${what}, ${rest}`)

/** What an offence is called where it is the only one. */
export const ONLY = 'the offence'

/** How the offence was categorised, and what that gives. Null where neither can be said. */
export function categorisedAs(what: string, categories: Category[], scale: Scale): string | null {
  const given = givenBy(scale)
  const by = given ? `, with ${given}` : ''
  const code = categoryCode(categories)
  if (code) return `We categorised ${what} as ${code.startsWith('A') ? 'an' : 'a'} ${code}${by}.`
  const words = categoryWords(categories)
  if (words) return forIt(what, `we ${words}${by}.`)
  return given ? forIt(what, `the guideline gives ${given}.`) : null
}

/** What was found of the offence, and the sentence it came to: "This was aggravated by your previous convictions, landing us with
 * a final sentence of a Band C fine." `after` is that something has been said of it already. */
export function cameTo(what: string, { aggravated, mitigated }: Found, sentence: string, after: boolean): string {
  const by = [
    ...(aggravated.length > 0 ? [`aggravated by ${itemised(aggravated)}`] : []),
    ...(mitigated.length > 0 ? [`mitigated by ${itemised(mitigated)}`] : []),
  ].join(aggravated.length > 1 ? ', and ' : ' and ')
  if (by) {
    // Where the offence has only just been named, it is not named again.
    const its = after ? by : by.replace(/\bthe offence (?=(being|involving|tying|having) )/g, 'its ')
    return `${after ? 'This' : capital(what)} was ${its}, landing us with ${sentence}.`
  }
  return after ? `This landed us with ${sentence}.` : forIt(what, `we reached ${sentence}.`)
}

/** A sentence as it is set, a fine with what it comes to. */
export function saySentence(pick: Pick, fine: { beforePlea: number; capped: boolean } | null, excise: boolean): string {
  if (pick.disposal !== 'fine') return sayPick(pick)
  const kind = excise ? 'excise penalty' : 'fine'
  if (!fine) return `a Band ${pick.band} ${kind}`
  return fine.capped
    ? `${excise ? 'an' : 'a'} ${kind} of ${pounds(fine.beforePlea)}, which is the maximum for the offence`
    : `a Band ${pick.band} ${kind} of ${pounds(fine.beforePlea)}`
}

/** What is taken off a sum of money, for each reason in turn, as the end of a sentence which starts "We have reduced this". */
export const reducedBy = (cuts: (string | false)[]): string | null => {
  const each = cuts.filter((c) => c !== false)
  return each.length > 0 ? `We have reduced this ${each.join(', and then ')}.` : null
}

const YOUR_VERB: Record<string, string> = { has: 'have', is: 'are', was: 'were', does: 'do' }

/** What is typed of the Defendant, as it is said to them: "the Defendant has no means" as "you have no means". Left as it is
 * where it goes on to speak of them as "they", since who that is cannot be told. */
export function toYou(text: string): string {
  if (/\b(they|them|their|he|him|his|she|her)\b/i.test(text)) return text
  return text
    .replace(/\bthe (?:defendant|offender)[’']s\b/gi, 'your')
    .replace(/\bthe (?:defendant|offender) (has|is|was|does)(n[’']t)?\b/gi, (_, verb: string, not = '') => `you ${YOUR_VERB[verb.toLowerCase()]}${not}`)
    .replace(/\bthe (?:defendant|offender)\b/gi, 'you')
}
