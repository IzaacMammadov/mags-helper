/** How alike two lines of words are, out of 100, however the words are ordered and allowing for
 * misspelling: the "weighted ratio" of the RapidFuzz library,
 * worked out here so that what is searched for need not be sent anywhere to be. */

/*! The scoring follows RapidFuzz (https://github.com/rapidfuzz/RapidFuzz), whose licence is:
 *
 * Copyright © 2020-present Max Bachmann
 * Copyright © 2011 Adam Cohen
 *
 * Permission is hereby granted, free of charge, to any person obtaining
 * a copy of this software and associated documentation files (the
 * "Software"), to deal in the Software without restriction, including
 * without limitation the rights to use, copy, modify, merge, publish,
 * distribute, sublicense, and/or sell copies of the Software, and to
 * permit persons to whom the Software is furnished to do so, subject to
 * the following conditions:
 *
 * The above copyright notice and this permission notice shall be
 * included in all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
 * EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
 * MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
 * NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
 * LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
 * OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
 * WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */

/** Letters as numbers below this, so that a table can be kept of them. */
const LETTERS = 512
const beyond = new Map<number, number>()
function number(letter: number): number {
  if (letter < 256) return letter
  let n = beyond.get(letter)
  if (n === undefined) beyond.set(letter, (n = Math.min(256 + beyond.size, LETTERS - 1)))
  return n
}

/** Some words, letter by letter. */
interface Letters {
  each: Uint16Array
  /** Where each letter stands, a bit to a place, 32 places to a number. */
  places?: Uint32Array
  /** How many there are of each letter. */
  many?: Int16Array
}

function letters(text: string): Letters {
  const each = new Uint16Array(text.length)
  for (let i = 0; i < text.length; i++) each[i] = number(text.charCodeAt(i))
  return { each }
}

function placesOf(a: Letters): Uint32Array {
  if (a.places) return a.places
  const size = Math.ceil(a.each.length / 32)
  const places = (a.places = new Uint32Array(LETTERS * size))
  for (let i = 0; i < a.each.length; i++) places[a.each[i] * size + (i >> 5)] |= 1 << (i & 31)
  return places
}

function manyOf(a: Letters): Int16Array {
  if (a.many) return a.many
  const many = (a.many = new Int16Array(LETTERS))
  for (const letter of a.each) many[letter]++
  return many
}

/** A line as the comparing needs it. */
export interface Line {
  text: Letters
  words: Set<string>
  /** Its words in alphabetical order. */
  sorted: Letters
  /** As that, with a word that is there twice given once. */
  distinct: Letters
}

const inOrder = (words: Iterable<string>) => [...words].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join(' ')

export function line(text: string): Line {
  const all = text.split(/\s+/).filter(Boolean)
  const words = new Set(all)
  const sorted = letters(inOrder(all))
  return { text: letters(text), words, sorted, distinct: words.size < all.length ? letters(inOrder(words)) : sorted }
}

function bits(n: number): number {
  n -= (n >>> 1) & 0x55555555
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333)
  return (((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
}

/** How many letters of `a` are in part of `b`, in the same order. */
function common(a: Letters, b: Uint16Array, from: number, to: number): number {
  const n = a.each.length
  if (n === 0) return 0
  const places = placesOf(a)
  if (n <= 32) {
    let s = -1
    for (let i = from; i < to; i++) {
      const u = s & places[b[i]]
      s = (s + u) | (s - u)
    }
    return bits(~s & (n === 32 ? -1 : (1 << n) - 1))
  }
  const size = Math.ceil(n / 32)
  const s = new Uint32Array(size).fill(0xffffffff)
  for (let i = from; i < to; i++) {
    const at = b[i] * size
    let carry = 0
    for (let w = 0; w < size; w++) {
      const u = (s[w] & places[at + w]) >>> 0
      const sum = s[w] + u + carry
      carry = sum > 0xffffffff ? 1 : 0
      s[w] = sum | (s[w] - u)
    }
  }
  let found = 0
  for (let w = 0; w < size; w++) {
    const last = n - w * 32
    found += bits(~s[w] & (last >= 32 ? -1 : (1 << last) - 1))
  }
  return found
}

/** Out of 1: twice the letters in common, over the letters there are. */
const share = (alike: number, all: number) => (all === 0 ? 1 : 1 - (all - 2 * alike) / all)

const ratio = (a: Letters, b: Letters) =>
  share(common(a, b.each, 0, b.each.length), a.each.length + b.each.length) * 100

const left = new Int16Array(LETTERS)

/** The best of the shorter against every stretch of the longer that is no longer than it, out of 1; or
 * no more than `floor`, where none is better than that. A stretch is only compared where it has enough
 * of the right letters in it, in whatever order, to be the best yet. */
function within(short: Letters, long: Uint16Array, floor: number): number {
  const n = short.each.length
  const m = long.length
  const many = manyOf(short)
  left.set(many)
  let best = floor
  // How many letters of the stretch are the shorter's, each of its letters counting once.
  let right = 0
  const add = (letter: number) => {
    if (left[letter]-- > 0) right++
  }
  const compare = (from: number, to: number) => {
    const all = n + to - from
    if (share(right, all) <= best) return
    const got = share(common(short, long, from, to), all)
    if (got > best) best = got
  }
  for (let i = 0; i < n; i++) {
    add(long[i])
    if (i < n - 1 && many[long[i]]) compare(0, i + 1)
  }
  for (let i = 0; i < m; i++) {
    if (i < m - n ? many[long[i + n - 1]] : many[long[i]]) compare(i, Math.min(i + n, m))
    if (best >= 1) return best
    if (left[long[i]]++ >= 0) right--
    if (i + n < m) add(long[i + n])
  }
  return best
}

function partial(a: Letters, b: Letters, floor: number): number {
  const n = a.each.length
  const m = b.each.length
  if (!n || !m) return n === m ? 100 : 0
  const least = floor / 100
  if (n < m) return within(a, b.each, least) * 100
  if (n > m) return within(b, a.each, least) * 100
  return within(b, a.each, within(a, b.each, least)) * 100
}

/** Compared by the words they share and the words they do not. */
function byWords(a: Line, b: Line): number {
  if (a.words.size === 0 || b.words.size === 0) return 0
  const shared = [...a.words].filter((w) => b.words.has(w))
  if (shared.length === a.words.size || shared.length === b.words.size) return 100
  const onlyA = shared.length ? letters(inOrder([...a.words].filter((w) => !b.words.has(w)))) : a.distinct
  const onlyB = shared.length ? letters(inOrder([...b.words].filter((w) => !a.words.has(w)))) : b.distinct
  const restA = onlyA.each.length
  const restB = onlyB.each.length
  const s = shared.join(' ').length
  const gap = s ? 1 : 0
  const lengthA = s + gap + restA
  const lengthB = s + gap + restB
  const outOf = (apart: number, all: number) => (all ? 100 - (100 * apart) / all : 100)
  const best = outOf(restA + restB - 2 * common(onlyA, onlyB.each, 0, restB), lengthA + lengthB)
  if (!s) return best
  return Math.max(best, outOf(gap + restA, s + lengthA), outOf(gap + restB, s + lengthB))
}

/** How alike `a` is to `b`. Where it is less than `floor`, all that is sure of the answer is that. */
export function likeness(a: Line, b: Line, floor = 0): number {
  const n = a.text.each.length
  const m = b.text.each.length
  if (!n || !m) return 0
  const apart = Math.max(n, m) / Math.min(n, m)
  const whole = ratio(a.text, b.text)
  if (apart < 1.5) return Math.max(whole, Math.max(byWords(a, b), ratio(a.sorted, b.sorted)) * 0.95)
  const scale = apart <= 8 ? 0.9 : 0.6
  if (100 * scale < floor) return whole
  // Just under, so that one that comes to exactly as much is still found.
  const under = (score: number) => Math.max(0, score - 1e-6)
  const better = (score: number, best: number) => (score > best ? score : best)
  let best = better(partial(a.text, b.text, under(Math.max(whole, floor) / scale)) * scale, whole)
  // Words in any order can come to no more than this.
  if (best >= 95 * scale) return best
  for (const word of a.words) if (b.words.has(word)) return Math.max(best, 100 * 0.95 * scale)
  const words = (x: Letters, y: Letters) => partial(x, y, under(Math.max(best, floor) / (0.95 * scale))) * 0.95 * scale
  best = better(words(a.sorted, b.sorted), best)
  if (a.distinct !== a.sorted || b.distinct !== b.sorted) best = better(words(a.distinct, b.distinct), best)
  return best
}
