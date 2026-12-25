import { ownFactors, type MatterSentence } from './sentence'
import type { Offence } from './types'

/** "Offence committed in a domestic abuse context", "… within a domestic context", "Offence linked to domestic abuse".
 * Not "Victim compelled to leave their home (including victims of domestic abuse)", which is of any victim. */
const LISTED = /^offence (?:committed|linked)\b.*\bdomestic\b/i

// The same as the bench may word it for itself. It is read out as a finding, so it counts only where it says so of this
// offence: one about earlier convictions, a history or another order says nothing of the kind.

const ABUSE = 'domestic (?:abuse|violence)(?! (?:protection|prevention|order|notice|programme|course|refuge|convict|histor|record|victim|charity|worker))'
const SETTING = '(?:(?:a |the )?domestic(?: abuse| violence)? (?:context|setting|relationship)|(?:the |a )?context of (?:a )?domestic (?:abuse|violence|relationship))'
const OF_THIS =
  '(?:(?:the |this |these |present |current )*(?:offen[cs]es?|offending|assaults?|attack|incident|violence|threats?|harassment|damage|conduct|behaviour)|it|this|committed|occurred|took place|happened)\\b'
const SO = `(?:\\b(?:in|within) ${SETTING}|\\b(?:involv(?:ed|es|ing)|(?:linked|related|amount(?:s|ed)) to|is|was|were|aris(?:es|ing) from|arose from) (?:an? )?(?:(?:act|case|form|incident) of )?(?:${ABUSE}|${SETTING}))`

/** Nothing but that: "Domestic violence", "In a domestic setting", "Domestic abuse against his partner". */
const ALONE = new RegExp(`^(?:in |within |linked to |related to |involv(?:ed|es|ing) )?(?:an? )?(?:${SETTING}|${ABUSE}(?: (?:offence|incident|case|related))?)(?: (?:against|towards?|on|upon|of)\\b.*)?$`)
const SAID = new RegExp(`^${OF_THIS}[^.;:]*?${SO}\\b`)
/** Where what is said of this offence can begin, after something else. */
const NEXT = /(?:[.,;:] ?(?:and )?|\band )(?=(?:the|this|these) |offen[cs]e (?:was )?committed)/g
/** Where what is said of it ends. */
const END = /[.,;:]| (?:and|with|while|whilst|when|after|despite) /

const NOT = /\b(?:not|never|neither|nor|cannot)\b|n't\b|\bnon /
const OTHERWISE =
  /\b(?:(?:previous|former|past)(?! (?:partner|wife|husband|spouse|boyfriend|girlfriend))|prior|earlier|last|ago|(?:19|20)\d\d|histor|record|antecedent|convict|caution|sentenced|already|repeat|pattern|bail\b|licen[cs]e|alleg|suspect|claim|said to|possibl|may\b|might\b|no\b|without|den(?:y|ie)|reject|disput|unprove)/

function saysSo(factor: string): boolean {
  const text = factor.toLowerCase().replace(/’/g, "'").replace(/\s[-–—]+\s|[()–—]/g, ', ').replace(/-/g, ' ').replace(/\s+/g, ' ').replace(/ (?=[.,;:])/g, '').replace(/[.,;: ]+$/, '').trim()
  if (NOT.test(text)) return false
  if (ALONE.test(text)) return !OTHERWISE.test(text)
  return [0, ...[...text.matchAll(NEXT)].map((m) => m.index + m[0].length)].some((at) => {
    const from = text.slice(at)
    const said = SAID.exec(from)?.[0]
    return said !== undefined && !OTHERWISE.test(said + from.slice(said.length).split(END)[0])
  })
}

/** Whether the bench has found that an offence involved domestic abuse: by a factor it picked or added which says so, or
 * by the charge, controlling or coercive behaviour being nothing else. The one place the page asks this. */
export const isDomestic = (offence: Offence, s: MatterSentence): boolean =>
  /^SC15004/.test(offence.code) || s.aggravating.some((f) => LISTED.test(f)) || ownFactors(s.ownAggravating).some(saysSo)
