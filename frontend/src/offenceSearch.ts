import { EVERYDAY, SAME } from './everyday'

/** Finds the offence a bench means from what it types: an everyday name, initials, a section, part of a word, words in
 * any order, a misspelling, or a code. All of it is worked out here, so what is typed is sent nowhere.
 *
 * Each offence is known by the words of its title, of its everyday names, of its guideline, and by its Act and section.
 * What is typed is taken a word at a time. A word counts for more the fewer offences have it, so that "of" counts for
 * nothing and "restraining" for a good deal, and for less where it is only like the offence's word, not the same. */

export interface Searched {
  code: string
  title: string
  legislation: string
  hasGuideline: boolean
  /** What the Sentencing Council calls its guideline, and the words it files it under. */
  filedUnder: string[]
  /** Whether it is charged as an offence. What is not comes after what is, where both answer equally well. */
  charged: boolean
}

export interface Match {
  code: string
  title: string
  score: number
  hasGuideline: boolean
}

/** A title or a name: its words in order, by number. */
type Text = number[]

interface Entry extends Searched {
  /** Its title first, and then its everyday names. */
  texts: Text[]
  /** The words of its Act, and the sections of it that it is under. */
  law: { sections: number[]; act: number[] }
  /** Added to its score whatever is typed: more for an offence often prosecuted, or with a guideline. */
  standing: number
  /** Whether it is an attempt, a conspiracy, or helping another commit the offence, and which. */
  lesser: Lesser
}

/** The offences that have a word, and how much it counts for in each: one list beside the other. */
interface Has {
  entries: number[]
  weights: number[]
}

export interface Index {
  /** What is charged as an offence, and then what is not. */
  entries: Entry[]
  /** How many are charged. How rare a word is goes by these alone. */
  charged: number
  /** Every word there is, and against each which offences have it. */
  words: string[]
  numbers: Map<string, number>
  byStem: Map<string, number[]>
  has: Has[]
  /** The words that a title, an everyday name or an Act has. The rest are only the Council's, some of them misspelt. */
  own: Set<number>
  /** How much each word tells one offence from another. */
  worth: Float32Array
}

const SMALL = new Set(
  'a an and any at be been being by for from has have in into is it of off on or that the their them this to was were when whilst while with'.split(
    ' ',
  ),
)

/** Left out of what is typed, but it says something in a title: "Harassment without violence" is not all harassment. */
const DENIED = new Set(['no', 'not', 'without'])

type Lesser = 'attempt' | 'conspiracy' | 'help' | null
const LESSER = /^\W*(?:(attempt)|(conspir)|aid\b|aids\b|aiding|abet|incit|encourag)/i
function lesserOf(text: string): Lesser {
  const said = LESSER.exec(text)
  return said && (said[1] ? 'attempt' : said[2] ? 'conspiracy' : 'help')
}
const LOCAL = /bye-?laws?\b/i

/** What an offence's everyday names become for the attempt or the conspiracy that has its code and another letter. */
const ASKED: Record<string, string> = { A: 'attempted', C: 'conspiracy' }
const SUFFIXED: Record<string, Lesser> = { A: 'attempt', B: 'help', C: 'conspiracy' }

/** Letters and figures only, in lower case, with the Index's own short forms written out. A section is one word: "§47". */
function wordsOf(text: string): string[] {
  const lower = text.toLowerCase()
  // Most have nothing in them to be written out, and there are a great many to get through.
  if (!/[\d&'’‘`]|\/|\bclass\b/.test(lower)) return lower.match(/[a-z]+/g) ?? []
  const plain = lower
    .replace(/[‘’`']/g, '')
    .replace(/\bw\s?\/\s?i\b/g, 'with intent')
    .replace(/\bm\s?\/\s?(vehicle|veh|v)\b/g, 'motor vehicle')
    .replace(/\bu\.?\s?(1[0-9])/g, 'under $1 ')
    .replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/\bclass ([abc])\b/g, 'class class$1')
    .replace(/\b([a-z])\s?&\s?([a-z])\b/g, '$1$2')
    .replace(/(\d)(?=mph)/g, '$1 ')
    .replace(/\b(sections?)(?=\d)/g, '$1 ')
    .replace(/\b(?:ss?|secs?|sect|sections?)[\s.]*(\d+[a-z]{0,3})((?:\s?\([0-9a-z]{1,5}\))*)/g, (_, at: string, part: string) => ` §${at}${part.replace(/\s/g, '')} `)
  return plain.match(/§[0-9a-z()]+|[0-9a-z]+/g) ?? []
}

/** A word without its ending, so that "driving", "driver" and "drive" are one. */
function stem(word: string): string {
  if (word.length < 4 || /[0-9]/.test(word)) return word
  let s = word
  if (/ies$/.test(s)) s = s.slice(0, -3) + 'y'
  else if (/[^su]s$/.test(s)) s = s.slice(0, -1)
  if (/ied$/.test(s)) s = s.slice(0, -3) + 'y'
  s = s.replace(/^(.{4,})ly$/, '$1')
  s = s.replace(/(ication)$/, 'y').replace(/(ment|ure)$/, (end) => (s.length - end.length >= 4 ? '' : end))
  const cut = /^(.{3,})(ing|ion|ed|er|or)$/.exec(s)
  if (cut) s = cut[1].replace(/([bdgklmnprt])\1$/, '$1')
  return s.replace(/e$/, '')
}

/** Where a section is of one Act and then "Schedule 2 to" another, only the first is the offence's own. */
function lawOf(legislation: string): { sections: string[]; act: string[] } {
  // Some are run together in the Index: "section 3 RoadTraffic Act", "section5".
  const spaced = legislation.replace(/(sections?)(?=\d)/gi, '$1 ').replace(/([a-z])(?=[A-Z][a-z])/g, '$1 ')
  const own = /^.*?\bact\s*\d{4}/i.exec(spaced)?.[0] ?? spaced
  const sections = new Set<string>()
  for (const [list] of own.matchAll(/sections?\s*\d[^a-z]*(?:(?:[a-z]{1,3}\b|and|or)[^a-z]*)*/gi)) {
    for (const [, at, part] of list.matchAll(/(?<![\w(])(\d+[A-Z]{0,3})((?:\s*\([0-9A-Za-z]{1,5}\))*)/g)) {
      let whole = `§${at.toLowerCase()}`
      sections.add(whole)
      for (const [bit] of part.matchAll(/\([^)]*\)/g)) sections.add((whole += bit.toLowerCase()))
    }
  }
  const name = /([A-Z][A-Za-z'’]*(?:[\s,]+(?:[A-Z][A-Za-z'’]*|and|of|the|from|against|etc\.?|\([^)]*\)))*)\s+Act\s*(\d{4})/.exec(own)
  if (!name) return { sections: [...sections], act: [] }
  const act = wordsOf(name[1]).filter((w) => !SMALL.has(w))
  const initials = act.map((w) => w[0]).join('') + 'a'
  return { sections: [...sections], act: [...act, 'act', name[2], ...(act.length > 1 ? [initials] : [])] }
}

const TITLE = 1
const SECTION = 0.95
const ACT = 0.8
const FILED = 0.6

/** Gets everything ready to be searched. It is a good deal of work for a slow device, so it stops for breath often. */
export async function prepare(all: Searched[], breathe: () => Promise<void>): Promise<Index> {
  const known = new Map<string, { names: string[]; place: number }>()
  EVERYDAY.forEach(([codes, names], row) =>
    codes.split(' ').forEach((code, at) => {
      const held = known.get(code)
      if (held) held.names.push(...(names?.split(', ') ?? []))
      else known.set(code, { names: names?.split(', ') ?? [], place: row / 20 + at / 5 })
    }),
  )

  const namesOf = (code: string): string[] => {
    const names = known.get(code)?.names
    if (names) return names
    const asked = ASKED[code.slice(-1)]
    return asked ? (known.get(code.slice(0, -1))?.names ?? []).map((name) => `${asked} ${name}`) : []
  }

  const numbers = new Map<string, number>()
  const words: string[] = []
  const has: Index['has'] = []
  const number = (word: string) => {
    let n = numbers.get(word)
    if (n === undefined) {
      numbers.set(word, (n = words.length))
      words.push(word)
      has.push({ entries: [], weights: [] })
    }
    return n
  }

  const halves = new Set(['non', 'hand', 'seat'].map(number))
  const entries: Entry[] = []
  const filed = new Map<string, number[]>()
  const laws = new Map<string, Entry['law']>()
  const own = new Set<number>()
  let since = performance.now()
  for (const offence of [...all.filter((o) => o.charged), ...all.filter((o) => !o.charged)]) {
    const at = entries.length
    const everyday = known.get(offence.code)
    const texts = [offence.title, ...namesOf(offence.code)].map((text) => wordsOf(text).map(number))
    const add = (n: number, weight: number) => {
      const { entries: having, weights } = has[n]
      const last = having.length - 1
      if (having[last] !== at) {
        having.push(at)
        weights.push(weight)
      } else if (weights[last] < weight) weights[last] = weight
    }
    for (const text of texts) {
      text.forEach((n, i) => {
        add(n, TITLE)
        // "Non-molestation" is typed as one word as often as two.
        if (i > 0 && halves.has(text[i - 1])) add(number(words[text[i - 1]] + words[n]), TITLE)
      })
    }
    let law = laws.get(offence.legislation)
    if (!law) {
      const { sections, act } = lawOf(offence.legislation)
      laws.set(offence.legislation, (law = { sections: sections.map(number), act: act.map(number) }))
    }
    for (const n of law.sections) add(n, SECTION)
    for (const n of law.act) add(n, ACT)
    for (const n of [...texts.flat(), ...law.act]) own.add(n)
    for (const name of offence.filedUnder) {
      let its = filed.get(name)
      if (!its) filed.set(name, (its = wordsOf(name).filter((w) => !w.startsWith('§')).map(number)))
      for (const n of its) add(n, FILED)
    }
    const lesser = lesserOf(offence.title) ?? (/\d[ABC]$/.test(offence.code) ? SUFFIXED[offence.code.slice(-1)] : null)
    const full = lesser && known.get(offence.code.slice(0, -1))
    entries.push({
      ...offence,
      texts,
      law,
      lesser,
      standing:
        (offence.charged || offence.hasGuideline ? 0 : -0.2) +
        (everyday ? 0.12 + 0.12 * Math.exp(-everyday.place) : full ? 0.1 * Math.exp(-full.place) : LOCAL.test(offence.legislation) ? -0.3 : 0) + (offence.hasGuideline ? 0.06 : 0),
    })
    if (performance.now() - since > 8) {
      await breathe()
      since = performance.now()
    }
  }

  const byStem = new Map<string, number[]>()
  words.forEach((word, n) => {
    const s = stem(word)
    const same = byStem.get(s)
    if (same) same.push(n)
    else byStem.set(s, [n])
  })
  const charged = entries.filter((e) => e.charged).length
  const worth = Float32Array.from(words, (word, n) => {
    const many = has[n].entries.filter((at) => at < charged).length
    return SMALL.has(word) ? 0 : Math.log(1 + charged / ((many || has[n].entries.length) + 5))
  })
  return { entries, charged, words, numbers, byStem, has, own, worth }
}

/** How many letters must be changed, added, left out or swapped to make `typed` into `word`, or into the start of it
 * where it may be only half typed; more than `most` where it is more than that. */
function slips(typed: string, word: string, most: number, half: boolean): number {
  const n = typed.length
  const m = Math.min(word.length, n + most)
  if (word.length < n - most || (!half && word.length > n + most)) return most + 1
  let before: number[] = []
  let last = Array.from({ length: m + 1 }, (_, i) => i)
  for (let i = 1; i <= n; i++) {
    const row = [i]
    let least = i
    for (let j = 1; j <= m; j++) {
      let d = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (typed[i - 1] === word[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && typed[i - 1] === word[j - 2] && typed[i - 2] === word[j - 1]) d = Math.min(d, before[j - 2] + 1)
      row.push(d)
      if (d < least) least = d
    }
    if (least > most) return most + 1
    before = last
    last = row
  }
  return half ? Math.min(...last) : word.length > m ? most + 1 : last[m]
}

/** With its doubled letters made single, which are what is most often got wrong: "harrasment", "posession". */
const undoubled = (word: string) => word.replace(/([a-z])\1/g, '$1')

/** The words an offence may have for one that was typed, and how sure it is that they are what was meant. */
function meant(index: Index, typed: string, half: boolean): Map<number, number> {
  const found = new Map<number, number>()
  const add = (n: number, sure: number) => {
    if ((found.get(n) ?? 0) < sure) found.set(n, sure)
  }
  const { words, numbers, byStem } = index
  const exact = numbers.get(typed)
  if (exact !== undefined) add(exact, 1)
  const root = stem(typed)
  if (!typed.startsWith('§')) for (const n of byStem.get(root) ?? []) add(n, 0.98)
  const alike = (said: string, sure: number) => {
    for (const same of SAME[said]?.split(' ') ?? []) for (const n of byStem.get(stem(same)) ?? []) add(n, sure)
  }
  for (const said of [typed, root, `${root}e`]) alike(said, 0.92)
  if (half && typed.length > 2) {
    // "Punchi" is on its way to "punching", and "pest" to "pester".
    const begun = typed.replace(/in?$/, '')
    alike(begun, 0.9)
    if (begun !== typed) for (const n of byStem.get(stem(begun)) ?? []) add(n, 0.85)
    if (!found.size) for (const said of Object.keys(SAME)) if (said.startsWith(typed)) alike(said, 0.85)
  }
  if (typed.startsWith('§')) {
    // Of section 5(1)(a), section 5(1) and then section 5 are the next best.
    let sure = 1
    for (let at = typed; at.includes('('); ) {
      at = at.slice(0, at.lastIndexOf('('))
      const n = numbers.get(at)
      if (n !== undefined) add(n, (sure -= 0.15))
    }
  } else if (/^\d+[a-z]{0,2}$/.test(typed)) {
    const n = numbers.get(`§${typed}`)
    if (n !== undefined) add(n, 0.9)
  }
  const known = [...found.keys()].some((n) => index.own.has(n) || words[n].startsWith('§'))
  // Only the Council has it, and some of its words are misspelt: "harrasment".
  const filedOnly = !known && found.size > 0
  // "20" is not the beginning of a year.
  const longer = !/^\d{1,2}$/.test(typed)
  words.forEach((word, n) => {
    if (longer && word.length > typed.length && word.startsWith(typed)) {
      if (!word.includes('(')) add(n, (half ? 0.9 : 0.8) - (0.1 * (word.length - typed.length)) / word.length)
    }
  })
  if (known || (found.size > 0 && typed.length < (filedOnly ? 8 : 6))) return found
  // Nothing has it as typed, or only longer words do: it is misspelt, or is the word half typed with another ending.
  if (typed.length < 4 || /\d/.test(typed)) return found
  const most = typed.length < 8 || filedOnly ? 1 : 2
  const near = new Map<number, number>()
  let best = most
  const single = undoubled(typed)
  words.forEach((word, n) => {
    if (word.length < 3 || /\d/.test(word) || (filedOnly && !index.own.has(n))) return
    const wrong = filedOnly ? slips(single, undoubled(word), most, false) : slips(typed, word, most, false)
    const start = half && wrong > 0 ? slips(typed, word, most, true) + 0.5 : wrong
    // The first letter is seldom the one that is wrong, and in a short word it makes another word.
    if (word[0] !== typed[0] && (typed.length < 6 || wrong > 1)) return
    const all = Math.min(wrong, start) + (word[0] === typed[0] ? 0 : 0.5)
    if (all > best + 0.5) return
    near.set(n, all)
    if (all < best) best = all
  })
  for (const [n, wrong] of near) if (wrong <= best + 0.5) add(n, 0.85 - 0.1 * wrong)
  return found
}

/** What was typed as the words to look for: small ones left out, two run together parted, one parted joined. */
function sought(index: Index, typed: string, half: boolean): string[] {
  const all = wordsOf(typed)
  const telling = all.filter((w, i) => !SMALL.has(w) && !DENIED.has(w) && (w.length > 1 || all.length === 1 || i === all.length - 1))
  const words = telling.length ? telling : all.slice(-1)
  const known = (w: string) => index.numbers.has(w) || index.byStem.has(stem(w)) || w in SAME
  const out: string[] = []
  for (let i = 0; i < words.length; i++) {
    const [word, next] = [words[i], words[i + 1]]
    if (next && !(known(word) && known(next)) && index.numbers.has(word + next)) {
      out.push(word + next)
      i++
      continue
    }
    let parted: string[] | null = null
    // One that is a letter out from a word there is, is that word misspelt and not two together.
    if (!known(word) && word.length > 6 && !index.words.some((w) => w.length > 5 && slips(word, w, 1, false) < 2)) {
      for (let at = 3; at <= word.length - 3 && !parted; at++) {
        const [a, b] = [word.slice(0, at), word.slice(at)]
        const whole = index.numbers.has(b) || (half && i === words.length - 1 && index.words.some((w) => w.startsWith(b)))
        if (index.numbers.has(a) && whole && !SMALL.has(a) && !SMALL.has(b)) parted = [a, b]
      }
    }
    out.push(...(parted ?? [word]))
  }
  return [...new Set(out)]
}

/** Two words that came one after the other, small ones and all, so that "theft from" is not "theft of". */
const pairsOf = (words: string[]) => {
  const all = words.filter((w) => !/^(a|an|the|motor)$/.test(w)).map(stem)
  return all.slice(1).map((w, i) => `${all[i]} ${w}`)
}

/** The offences whose code it is or begins, the code itself first. The suffix may be one the Index does not have,
 * a letter O or L may have been typed for a figure, and the letters may be left off. */
function byCode(index: Index, typed: string, figures = /^\d{4,5}[ABC]?$/): Entry[] {
  const order = (found: Entry[]) =>
    found.sort((a, b) => Number(b.charged) - Number(a.charged) || a.code.length - b.code.length || b.standing - a.standing || (a.code < b.code ? -1 : 1))
  const code = typed.toUpperCase().replace(/[\s.\-/]/g, '')
  if (figures.test(code)) return order(index.entries.filter((e) => e.code.slice(2).startsWith(code)))
  const parts = /^(COM[A-Z]|[A-Z]{2})([\dOLI]*\d[\dOLI]*)([A-Z]?)$/.exec(code)
  if (!parts) return []
  const whole = parts[1] + parts[2].replace(/O/g, '0').replace(/[LI]/g, '1')
  for (const at of new Set([whole + parts[3], whole])) {
    const found = index.entries.filter((e) => e.code.startsWith(at))
    if (found.length) return order(found)
  }
  return []
}

const matched = (e: Entry, score: number): Match => ({ code: e.code, title: e.title, score, hasGuideline: e.hasGuideline })

/** Where a section was typed with words of an Act, the offences under that section of that Act which also answer to
 * whatever else was typed. "Section 5 public order, racially aggravated" is not under the Public Order Act, so nothing is. */
function underLaw(entries: Entry[], asked: { word: string; all: Map<number, number> }[]): Set<Entry> {
  const sections = asked.filter((a) => a.word.startsWith('§'))
  const rest = asked.filter((a) => !a.word.startsWith('§'))
  if (sections.length !== 1 || !rest.length) return new Set()
  const surest = (all: Map<number, number>, among: number[]) => among.reduce((sure, n) => Math.max(sure, all.get(n) ?? 0), 0)
  let best = 0.5
  let under: Entry[] = []
  for (const e of entries) {
    const sure = surest(sections[0].all, e.law.sections)
    if (sure < best) continue
    const others = rest.filter((a) => !surest(a.all, e.law.act))
    if (rest.length - others.length < (rest.some((a) => a.word === 'act') ? 2 : 1)) continue
    if (!others.every((a) => e.texts.some((text) => surest(a.all, text)))) continue
    if (sure > best) under = []
    best = sure
    under.push(e)
  }
  return new Set(under)
}

/** Every offence that answers to what was typed, the likeliest first. */
export function find(index: Index, typed: string): Match[] {
  const { entries, has, worth, words, numbers } = index
  const coded = byCode(index, typed)
  if (coded.length && !index.numbers.has(typed.trim())) return coded.map((e) => matched(e, 100))

  const half = !/\s$/.test(typed)
  const looked = sought(index, typed, half)
  const total = new Float32Array(entries.length)
  const answered = new Float32Array(words.length)
  const asked: { word: string; counts: number; all: Map<number, number> }[] = []
  let most = 0
  const here = new Float32Array(entries.length)
  looked.forEach((word, i) => {
    const code = index.numbers.has(word) ? [] : byCode(index, word)
    here.fill(0)
    const all = meant(index, word, half && i === looked.length - 1)
    for (const [n, sure] of all) {
      if (answered[n] < sure) answered[n] = sure
      const { entries: having, weights } = has[n]
      for (let i = 0; i < having.length; i++) if (here[having[i]] < sure * weights[i]) here[having[i]] = sure * weights[i]
    }
    if (code.length) for (const e of code) here[entries.indexOf(e)] = 1
    const having = (above: number) => {
      let many = 0
      for (let e = 0; e < here.length; e++) {
        // Only where nothing charged has the word does what is not charged count.
        if (e === index.charged && many) break
        if (here[e] > above) many++
      }
      return many
    }
    const many = having(0.7) || having(0)
    if (!many) return
    const counts = Math.log(1 + index.charged / (many + 5))
    most += counts
    asked.push({ word, counts, all })
    for (let e = 0; e < here.length; e++) if (here[e]) total[e] += counts * here[e]
  })
  // Fewer figures are more likely a section, and are taken for the start of a code only where they are not.
  if (!most) return byCode(index, typed, /^\d{1,3}$/).map((e) => matched(e, 100))

  let best = 0
  for (const t of total) if (t > best) best = t
  const pairs = new Set(pairsOf(wordsOf(typed)))
  const lesser = lesserOf(typed) ?? looked.map(lesserOf).find((l) => l) ?? null
  const title = wordsOf(typed).map((w) => numbers.get(w))
  const law = underLaw(entries, asked)
  const found: { e: Entry; score: number; first: number }[] = []
  for (let at = 0; at < entries.length; at++) {
    // An offence with much less of what was typed than the best has only a word in common with it.
    const e = entries[at]
    const whole = e.texts[0].length === title.length && e.texts[0].every((n, i) => n === title[i])
    if (total[at] < best * 0.6 && !whole && !law.has(e)) continue
    // How much of its title, or of one of its names, was typed: "theft" is more of "theft from a shop" than of a long title.
    let fullest = 0
    for (const text of e.texts) {
      let its = 0
      let of = 0
      let surest = 0
      for (const n of text) {
        of += worth[n]
        its += worth[n] * answered[n]
        if (answered[n] > surest) surest = answered[n]
      }
      if (!its) continue
      let all = most * surest
      if (asked.length > 1) {
        all = 0
        for (const word of asked) {
          let sure = 0
          for (const n of text) sure = Math.max(sure, word.all.get(n) ?? 0)
          all += word.counts * sure
        }
      }
      let share = (its / of) * (all / most)
      if (pairs.size && share > 0.3) {
        const own = new Set(pairsOf(text.map((n) => words[n])))
        let same = 0
        for (const pair of pairs) if (own.has(pair)) same++
        share += (0.3 * same) / pairs.size
      }
      if (share > fullest) fullest = share
    }
    // The very title comes before all else, and then the offences under the very section and Act.
    const score = total[at] / most + 0.25 * fullest + e.standing - (e.lesser === lesser ? 0 : 0.25)
    found.push({ e, score, first: whole ? 2 : law.has(e) ? 1 : 0 })
  }
  found.sort((a, b) => b.first - a.first || b.score - a.score || a.e.title.length - b.e.title.length || (a.e.code < b.e.code ? -1 : 1))
  return found.map(({ e, score }) => matched(e, Math.round(score * 70)))
}
