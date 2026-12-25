/** Where a postcode is, looked up in a file kept with the site, so that nobody's postcode is sent
 * anywhere. The file has every postcode there has been in it, and is loaded whole the first time one
 * is typed: loading only the part wanted would say where the postcode was. It is written by
 * backend/build_postcodes.py, which says how it is laid out.
 * Generated from the Office for National Statistics' Postcode Directory, November 2026.
 * Contains OS data © Crown copyright and database right 2026. Contains Royal Mail data
 * © Royal Mail copyright and database right 2026. Source: Office for National Statistics
 * licensed under the Open Government Licence v3.0. */

export type Place = [latitude: number, longitude: number]

interface Outward {
  south: number
  west: number
  /** How many postcodes it has, and where in the file they begin. */
  count: number
  from: number
}

interface Postcodes {
  bytes: Uint8Array
  outward: Map<string, Outward>
}

let loading: Promise<Postcodes> | null = null

/** Loads the postcodes, once. Called as soon as one is begun, so that they are the sooner there. */
export function loadPostcodes(): Promise<Postcodes> {
  loading ??= read().catch((e) => {
    loading = null
    throw e
  })
  return loading
}

async function read(): Promise<Postcodes> {
  const sent = await fetch(`${import.meta.env.BASE_URL}data/postcodes.bin`)
  if (!sent.ok || !sent.body) throw new Error(`The postcodes could not be loaded (${sent.status})`)
  const whole = new Response(sent.body.pipeThrough(new DecompressionStream('gzip')))
  const bytes = new Uint8Array(await whole.arrayBuffer())
  const listed = 4 + new DataView(bytes.buffer).getUint32(0, true)
  const outward = new Map<string, Outward>()
  let from = listed
  for (const line of new TextDecoder().decode(bytes.subarray(4, listed)).split('\n')) {
    const [name, south, west, count, size] = line.split(' ')
    outward.set(name, { south: Number(south), west: Number(west), count: Number(count), from })
    from += Number(size)
  }
  return { bytes, outward }
}

/** The two halves of a whole postcode, or null where that is not what was typed. */
export function postcodeIn(typed: string): { outward: string; inward: string } | null {
  const plain = typed.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const m = /^([A-Z]{1,2}\d[A-Z\d]?)([\dO][A-Z]{2})$/.exec(plain)
  return m && { outward: m[1], inward: m[2].replace(/^O/, '0') }
}

/** Whether what has been typed is a postcode, or on the way to one. */
export const likePostcode = (typed: string) => /^\s*[a-z]{1,2}\d/i.test(typed)

/** Where a postcode is, or null where there is no such postcode. */
export async function placeOf(typed: string): Promise<Place | null> {
  const code = postcodeIn(typed)
  if (!code) return null
  const { bytes, outward } = await loadPostcodes()
  const its = outward.get(code.outward)
  if (!its) return null
  let next = its.from
  const number = () => {
    let n = 0
    for (let shift = 0; ; shift += 7) {
      const byte = bytes[next++]
      n |= (byte & 127) << shift
      if (byte < 128) return n
    }
  }
  const letter = (i: number) => code.inward.charCodeAt(i) - 65
  const sought = Number(code.inward[0]) * 676 + letter(1) * 26 + letter(2)
  // Three runs, a number in each to each postcode: which it is, how far north, and how far east.
  let which = -1
  let place = -1
  for (let i = 0; i < its.count; i++) {
    which += number() + 1
    if (which === sought) place = i
  }
  if (place < 0) return null
  const along = () => {
    let at = 0
    let there = 0
    for (let i = 0; i < its.count; i++) {
      const n = number()
      at += n & 1 ? -(n + 1) / 2 : n / 2
      if (i === place) there = at
    }
    return there
  }
  const north = along()
  const east = along()
  return [(its.south + north) / 1e4, (its.west + east) / 1e4]
}

/** Miles between two places, in a straight line. */
export function milesBetween(a: Place, b: Place): number {
  const rad = (d: number) => (d * Math.PI) / 180
  const h =
    Math.sin(rad(b[0] - a[0]) / 2) ** 2 +
    Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2
  return 2 * 3958.8 * Math.asin(Math.sqrt(h))
}

/** What a box for a police station asks for, wherever there is one. */
export const STATION_BOX = {
  label: 'Police Station name, or enter in a postcode to search for nearest police stations',
  placeholder: 'e.g. Tottenham Police Station, or N17 9ES',
}
