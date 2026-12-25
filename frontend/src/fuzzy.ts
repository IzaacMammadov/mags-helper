/** Finding a place by a name which may be misspelt, half typed or run together. */

const FILLER = new Set(['and', 'of', 'the', 'upon', 'on', 'city', 'council', 'borough', 'district', 'county'])

/** Lower case, without accents or punctuation, and with the silent part of "-cester"
 * dropped, since Leicester and Gloucester are misspelt as they are said. */
const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’.]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/cester/g, 'ster')
    .trim()

const words = (text: string): string[] => {
  const all = plain(text).split(' ').filter(Boolean)
  const telling = all.filter((w) => !FILLER.has(w))
  return telling.length > 0 ? telling : all
}

/** How many letters are wrong in `typed`, as the beginning of `word`: added, missing,
 * changed, or two the wrong way round. */
function slips(typed: string, word: string): number {
  let before: number[] = []
  let last = Array.from({ length: word.length + 1 }, (_, j) => j)
  for (let i = 1; i <= typed.length; i++) {
    const row = [i]
    for (let j = 1; j <= word.length; j++) {
      const same = typed[i - 1] === word[j - 1]
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (same ? 0 : 1))
      if (i > 1 && j > 1 && typed[i - 1] === word[j - 2] && typed[i - 2] === word[j - 1])
        row[j] = Math.min(row[j], before[j - 2] + 1)
    }
    before = last
    last = row
  }
  return Math.min(...last)
}

const allowed = (length: number) => (length < 4 ? 0 : length < 6 ? 1 : length < 9 ? 2 : 3)

/** How far the text is from what was typed: 0 or a little over for a match as spelt,
 * 10 and up for a misspelt one, null for none. */
function distance(typed: string, label: string): number | null {
  const sought = plain(typed)
  const name = plain(label)
  if (name.startsWith(sought)) return 0
  const names = words(label)
  let total = 0
  for (const part of words(typed)) {
    let best: number | null = null
    for (const [i, word] of names.entries()) {
      let score: number | null = null
      if (word.startsWith(part)) score = 1 + i / 10
      else if (part.length > 2 && word.includes(part)) score = 2 + i / 10
      else {
        const wrong = slips(part, word)
        const start = part[0] === word[0]
        if (wrong <= allowed(part.length) && (start || (part.length > 5 && wrong < 3)))
          // A word of about the same length is likelier than the start of a longer one.
          score = 10 + wrong * 3 + (start ? 0 : 2) + Math.abs(word.length - part.length) / 10 + i / 10
      }
      if (score !== null && (best === null || score < best)) best = score
    }
    if (best === null) {
      // Or the words were run together.
      const joined = sought.replace(/ /g, '')
      return joined.length > 3 && name.replace(/ /g, '').includes(joined) ? 3 : null
    }
    total += best
  }
  return total
}

/** The items whose label matches, best first. Misspelt matches are given only where
 * nothing matches as spelt, and only if they are wanted. */
export function fuzzyFind<T extends { label: string }>(items: T[], typed: string, misspelt = true): T[] {
  if (!plain(typed)) return items
  const scored = items
    .map((item) => ({ item, score: distance(typed, item.label) }))
    .filter((s): s is { item: T; score: number } => s.score !== null)
    .sort((a, b) => a.score - b.score || a.item.label.localeCompare(b.item.label))
  const spelt = scored.filter((s) => s.score < 10)
  return (spelt.length > 0 || !misspelt ? spelt : scored.slice(0, 8)).map((s) => s.item)
}
