import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { flushSync } from 'react-dom'
import type { Missing } from '../missing'

/** Hands a list of what is still missing to the margin, under the name of the box
 * that shows it; null withdraws it. Stable, so reporting never re-renders the page. */
type Report = (source: string, items: Missing[] | null) => void

const ReportContext = createContext<Report>(() => {})

/** Every list handed in, by the name it came under. */
const ListsContext = createContext<Record<string, Missing[]>>({})

/** The parts of the page that wait on answers, in the order they come down it. */
const SOURCES = ['tab', 'sentence', 'committal', 'bail', 'pronouncement']

/** Everything the page is still waiting on, once each, in the order it is met going
 * down the page. Only what can be answered now is ever handed in, so every line of it
 * names a question that is on the page. */
function everything(lists: Record<string, Missing[]>): Missing[] {
  const seen = new Set<string>()
  // The bail decision as a whole is one line until its questions are listed, and
  // then they stand for it.
  const bailListed = (lists.bail?.length ?? 0) > 0
  return Object.keys(lists)
    .sort((a, b) => SOURCES.indexOf(a) - SOURCES.indexOf(b))
    .flatMap((source) => lists[source])
    .filter((item) => {
      if (bailListed && item.key === 'bail') return false
      const said = `${item.label}|${item.title ?? ''}|${item.todo}`
      if (seen.has(said)) return false
      seen.add(said)
      return true
    })
}

/** Everything the page is still waiting on, for the one box that lists it. */
export function useAllMissing(): Missing[] {
  return everything(useContext(ListsContext))
}

/** Hands in the answers one part of the page is still waiting on, for as long as that
 * part is on the page. They are marked in the left margin and listed in the page's one
 * missing-answers box, both from this — so the margin and the list are the same
 * answers and cannot disagree. Only what can be answered now should be handed in. */
export function useMissingMarks(source: string, items: Missing[]) {
  const report = useContext(ReportContext)
  // The list is built afresh on every render, so it is told by what it says.
  const said = JSON.stringify(items)
  useEffect(() => {
    report(source, JSON.parse(said) as Missing[])
    return () => report(source, null)
  }, [report, source, said])
}

interface Mark {
  key: string
  /** Down the margin, in pixels from its top, to the middle of the line marked. */
  y: number
  /** What is waited on there, one answer to a line. */
  said: string
}

/** Marks closer together than this would overlap, and are shown as one. */
const APART = 14

/** Where an answer is given: the narrowest of its places that is on the page. A
 * question folded away, or not yet asked, has no place of its own, and the answer is
 * then marked at whatever holds it. */
function placeOf(item: Missing): HTMLElement | null {
  for (const id of [...(item.at ?? []), item.target]) {
    const el = document.getElementById(id)
    if (!el || el.getClientRects().length === 0) continue
    // A step waited on as a whole is marked where its contents begin: its heading
    // is level with its number, which already stands on the line there.
    const step = el.classList.contains('mh-step') ? el : el.querySelector(':scope > .mh-step')
    if (step) return step.querySelector<HTMLElement>('.mh-step__body') ?? el
    return el
  }
  return null
}

/** The first line of text in an element, which is the line its asterisk sits beside.
 * Read from the text itself, since an element's own box can begin well above its
 * first words. */
function firstLine(el: HTMLElement): DOMRect {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim()) continue
    range.selectNodeContents(node)
    const line = [...range.getClientRects()].find((r) => r.height > 0)
    if (line) return line
  }
  return el.getBoundingClientRect()
}

const CONTROL =
  'input:not([type=hidden]), textarea, select, [role=radio], [role=checkbox]'

const shown = (el: Element | null | undefined): el is HTMLElement =>
  !!el && el.getClientRects().length > 0

/** What is filled in or pressed to give an answer, from the place it is waited on: the
 * box or button itself, or the first of those the place holds or names. */
function controlOf(el: HTMLElement): HTMLElement | null {
  const within = (box: Element | null) => [...(box?.querySelectorAll(CONTROL) ?? [])].find(shown)
  // A whole section, or a warning, is waited on for no one box in it.
  if (el.matches('section, .mh-step__body, .mh-notice')) return null
  const own = el.closest<HTMLElement>(CONTROL) ?? within(el)
  if (own) return own
  for (const named of el.id ? document.querySelectorAll(`[aria-labelledby~="${CSS.escape(el.id)}"]`) : []) {
    const found = named.matches(CONTROL) && shown(named) ? named : within(named)
    if (found) return found
  }
  return within(el.closest('label, .mh-cond__field, .mh-ask')) ?? null
}

/** Takes the bench to where an answer is given, opening what it is folded away in, and puts them
 * in the box or on the button. Says whether it is on the page. */
export function goTo(item: Missing): boolean {
  const holder = document.getElementById(item.target)
  if (!holder) return false
  flushSync(() => {
    for (const shut of holder.querySelectorAll<HTMLElement>('.mh-ga__toggle[aria-expanded=false]'))
      if (shut.querySelector('.mh-ga__todo')) shut.click()
  })
  const place = placeOf(item)
  if (!place) return false
  place.scrollIntoView({ block: 'start', behavior: 'instant' })
  controlOf(place)?.focus({ preventScroll: true })
  return true
}

/** Where on the page the asterisk for a place is level with: the middle of a box, or the
 * first line of a button. Where nothing is filled in there, the first line of the place. */
function levelOf(el: HTMLElement): number {
  const control = controlOf(el)
  const line =
    control && !control.matches('[role]') ? control.getBoundingClientRect() : firstLine(control ?? el)
  return line.top + line.height / 2
}

/** The questions a place holds that are still unanswered, where it holds several and is
 * waited on as one; otherwise the place itself. */
function asksIn(el: HTMLElement): HTMLElement[] {
  const asks = [...el.querySelectorAll<HTMLElement>('[data-ask]')].filter(
    (ask) => shown(ask) && !ask.querySelector('[aria-checked=true]'),
  )
  return asks.length > 0 ? asks : [el]
}

function measure(rail: HTMLElement, lists: Record<string, Missing[]>): Mark[] {
  // One place can be waited on for several answers, and one answer can be listed by
  // more than one box.
  const places = new Map<HTMLElement, Map<string, string>>()
  for (const item of everything(lists)) {
    const el = placeOf(item)
    if (!el) continue
    const said = `${item.label}${item.title ? ` (${item.title})` : ''} — ${item.todo}`
    if (!places.has(el)) places.set(el, new Map())
    places.get(el)!.set(`${item.label}|${item.title ?? ''}|${item.todo}`, said)
  }

  const top = rail.getBoundingClientRect().top
  const marks = [...places]
    // A place that holds another marked place stands for it — the whole bail
    // decision, for each of its questions — and is not marked a second time.
    .filter(([el]) => ![...places.keys()].some((other) => other !== el && el.contains(other)))
    .flatMap(([el, said], i) =>
      asksIn(el).map((ask, n) => ({
        key: `${el.id || i}-${n}`,
        y: levelOf(ask) - top,
        said: [...said.values()].join('\n'),
      })),
    )
    .sort((a, b) => a.y - b.y)

  const merged: Mark[] = []
  for (const mark of marks) {
    const last = merged[merged.length - 1]
    if (last && mark.y - last.y < APART) last.said += `\n${mark.said}`
    else merged.push(mark)
  }
  return merged
}

const same = (a: Mark[], b: Mark[]) =>
  a.length === b.length &&
  a.every((m, i) => m.key === b[i].key && m.y === b[i].y && m.said === b[i].said)

/** The page, with a red asterisk in its left margin wherever an answer is still to be
 * given.
 *
 * The asterisks are the answers the missing-answers box lists, each placed level with
 * where it is given, so the margin shows at a glance down the page what that box says
 * in words. They add nothing to what is read out: the box is already the list, with a
 * link to each. */
export default function MissingMarks({ children }: { children: React.ReactNode }) {
  const [lists, setLists] = useState<Record<string, Missing[]>>({})
  const report = useCallback<Report>((source, items) => {
    setLists((prev) => {
      if (items === null) {
        if (!(source in prev)) return prev
        const { [source]: _gone, ...rest } = prev
        return rest
      }
      return { ...prev, [source]: items }
    })
  }, [])

  const rail = useRef<HTMLDivElement>(null)
  const [marks, setMarks] = useState<Mark[]>([])
  const listsRef = useRef(lists)
  const place = useCallback(() => {
    if (!rail.current) return
    const next = measure(rail.current, listsRef.current)
    setMarks((prev) => (same(prev, next) ? prev : next))
  }, [])

  // Placed again whenever what is waited on changes…
  useLayoutEffect(() => {
    listsRef.current = lists
    place()
  }, [lists, place])

  // …and whenever the page under it moves: a panel folding, a guideline arriving, the
  // window narrowing. Any of those changes the height of the page, which the margin
  // runs the length of.
  useEffect(() => {
    const page = rail.current?.parentElement
    if (!page) return
    let frame = 0
    const later = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(place)
    }
    const watch = new ResizeObserver(later)
    watch.observe(page)
    // What moves without the page changing height: one panel opening as another shuts.
    const changes = new MutationObserver(later)
    changes.observe(page, { childList: true, subtree: true, attributeFilter: ['aria-checked'] })
    window.addEventListener('resize', later)
    return () => {
      cancelAnimationFrame(frame)
      watch.disconnect()
      changes.disconnect()
      window.removeEventListener('resize', later)
    }
  }, [place])

  return (
    <ReportContext.Provider value={report}>
      <ListsContext.Provider value={lists}>{children}</ListsContext.Provider>
      <div className="mh-marks" ref={rail} aria-hidden="true">
        {marks.map((mark) => (
          <span
            key={mark.key}
            className="mh-marks__mark"
            style={{ top: mark.y }}
            title={mark.said}
          >
            {/* The asterisk a form puts against a field it needs. Drawn, so it sits on
                the middle of its line whatever the typeface would have done with it. */}
            <svg viewBox="0 0 20 20" focusable="false">
              <path d="M10 2v16M3.1 6l13.8 8M3.1 14l13.8-8" />
            </svg>
          </span>
        ))}
      </div>
    </ReportContext.Provider>
  )
}
