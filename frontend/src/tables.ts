import { hasAreas, takeAreas } from './areas'
import { takeHolidays } from './courtDays'
import { takeFigures } from './figures'
import { hasStations, takeStations } from './stations'

/** Those only a box or two look things up in, which the page is drawn without. */
export type Late = 'areas.json' | 'stations.json'

interface Table<Name = string> {
  name: Name
  take: (sent: unknown) => void
}

// What the page looks things up in that changes without a new version of the page: kept up to date
// each night by the scripts in backend/, and loaded whole every time the page is opened, whatever is
// then entered.

/** These are taken before the page is drawn where they can be, so that nothing is worked out from what is
 * built in and then again from what was loaded. They are small, and index.html asks for them first. The page
 * has them built in as well, as they were when it was made, for when one cannot be had. */
const FIRST: Table[] = [
  { name: 'figures.json', take: takeFigures },
  { name: 'bank_holidays.json', take: takeHolidays },
]
/** These are a hundred times the size and are not built in. The page is drawn, and then again as each comes. */
const LATER: (Table<Late> & { missing: () => boolean })[] = [
  { name: 'areas.json', take: takeAreas, missing: () => !hasAreas() },
  { name: 'stations.json', take: takeStations, missing: () => !hasStations() },
]

const failed = new Set<string>()
/** Whether a file has been asked for and could not be had, rather than being on its way. */
export const couldNotLoad = (name: Late) => failed.has(name)

/** How long the page waits for the first before it is drawn without what has not come. */
const LONGEST = 5_000
/** When what is missing is looked for again. */
const BACK = ['online', 'focus', 'focusin']

async function load({ name, take }: Table): Promise<void> {
  for (let tries = 3; tries > 0; tries--) {
    try {
      const sent = await fetch(`${import.meta.env.BASE_URL}data/${name}`, { signal: AbortSignal.timeout(60_000) })
      if (sent.ok) {
        take(await sent.json())
        failed.delete(name)
        return
      }
    } catch {
      // Tried again.
    }
  }
  failed.add(name)
}

/** Loads the first tables and draws the page, then loads the rest and draws it again as each comes. One
 * that could not be had is looked for again when the connection comes back, or the page or a box in it is
 * come back to. */
export async function withTables(draw: () => void): Promise<void> {
  let drawn = false
  const first = Promise.all(FIRST.map((t) => load(t).then(() => drawn && draw())))
  await Promise.race([first, new Promise((late) => setTimeout(late, LONGEST))])
  drawn = true
  draw()
  await Promise.all([first, ...LATER.map((t) => load(t).then(draw))])
  const left = () => LATER.filter((t) => t.missing())
  let looking = false
  const again = async () => {
    if (looking) return
    looking = true
    const before = left().length
    await Promise.all(left().map(load))
    looking = false
    if (left().length < before) draw()
    if (left().length === 0) for (const back of BACK) window.removeEventListener(back, again)
  }
  if (left().length > 0) for (const back of BACK) window.addEventListener(back, again)
}
