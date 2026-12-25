import { useCallback, useEffect, useRef, useState } from 'react'
import AboutTab from './tabs/AboutTab'
import SentencingTab from './tabs/SentencingTab'
import Brand from './components/Brand'
import { CopyrightLine } from './components/Copyright'
import Guard from './components/Guard'
import { Plus } from './components/Icons'
import MissingMarks from './components/MissingMarks'
import ThemeToggle from './components/ThemeToggle'
import { flushSync } from 'react-dom'
import Typed from './components/Typed'
import {
  activeSlot,
  caseNames,
  CaseProvider,
  forgetPart,
  rememberActiveSlot,
  rememberCaseNames,
  savedSlots,
  slotsInUse,
} from './saved'

interface TabDef {
  id: string
  label: string
  disabled?: boolean
}

const TABS: TabDef[] = [
  { id: 'sentencing', label: 'Adults Criminal Sentencing' },
  { id: 'about', label: 'About' },
]

const TAB_KEY = 'mh-tab'

/** The tab last open, so a refresh comes back to it. */
function rememberedTab(): string {
  try {
    const id = localStorage.getItem(TAB_KEY)
    if (TABS.some((t) => t.id === id && !t.disabled)) return id!
  } catch {
    // Fall through to the first.
  }
  return TABS[0].id
}

function App() {
  const [active, setActive] = useState(rememberedTab)
  // A question gone to from the list at the foot of the page stops below the masthead, not under it. How tall that
  // is depends on how its rows wrap.
  const masthead = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = masthead.current
    if (!el) return
    const root = document.documentElement
    const watch = new ResizeObserver(() => {
      root.style.scrollPaddingTop = `${el.offsetHeight + 16}px`
      root.style.setProperty('--masthead', `${el.offsetHeight}px`)
    })
    watch.observe(el)
    return () => {
      watch.disconnect()
      root.style.scrollPaddingTop = ''
    }
  }, [])
  // How far down each tab was when it was left, so that coming back to a case finds the same place in it.
  const left = useRef<Record<string, number>>({})
  function open(tab: string) {
    if (tab === active) return
    left.current[active] = window.scrollY
    try {
      localStorage.setItem(TAB_KEY, tab)
    } catch {
      // Private browsing can refuse storage; the tab still opens for this visit.
    }
    flushSync(() => setActive(tab))
    window.scrollTo({ top: left.current[tab] ?? 0, behavior: 'instant' })
  }
  const about = active === 'about'
  // As many cases as are wanted can be in progress at once. Each keeps its own state, saved in the
  // browser, so switching between them — or refreshing — loses nothing.
  const [slot, setSlot] = useState(activeSlot)
  const [inUse, setInUse] = useState(slotsInUse)
  const markInUse = useCallback(
    (used: Record<string, boolean>) => setInUse((prev) => ({ ...prev, [slot]: used })),
    [slot],
  )
  // The switcher speaks for the tab on screen: a case is marked as in progress, and
  // can be cleared, by what it holds on this tab — not by what it holds on another.
  const used = (n: number) => Boolean(inUse[n]?.[active])
  // Which saved names are this tab's. With one tab, all of them — which also sweeps
  // up anything an earlier version of the site saved under a tab it no longer has.
  const ownedByTab = () => true
  // Whether the other cases are listed, where the page is too narrow for them to stand beside it.
  const [listed, setListed] = useState(false)
  function switchTo(next: number) {
    setListed(false)
    rememberActiveSlot(next)
    setSlot(next)
  }
  // Bumped to start the case on screen again from nothing, once what it had saved
  // has been forgotten.
  const [fresh, setFresh] = useState(0)
  // What the bench calls each case, which it is then shown by in place of its number.
  const [names, setNames] = useState(caseNames)
  const nameCases = (changes: Record<number, string>) => {
    // As typed, a space at the end included: more may be on its way.
    const next = Object.fromEntries(Object.entries({ ...names, ...changes }).filter(([, name]) => name.trim()))
    rememberCaseNames(next)
    setNames(next)
  }
  const started = (n: number) => used(n) || Boolean(names[n])
  // The cases to be shown: every one with something in it, and the one on screen, which may have nothing yet.
  const known = [...new Set([...Object.keys(inUse), ...Object.keys(names)].map(Number))].sort((a, b) => a - b)
  const begun = known.filter(started)
  const shown = begun.includes(slot) ? begun : [...begun, slot].sort((a, b) => a - b)
  // Another, after the last. One with nothing in it yet is already that.
  const nameBox = useRef<HTMLElement>(null)
  const toName = () => nameBox.current?.querySelector<HTMLInputElement>('.mh-case--name')?.focus()
  function begin() {
    if (started(slot)) {
      const next = Math.max(...shown) + 1
      // Whatever a case of that number once left behind is no part of this one.
      forgetPart([next], active, ownedByTab)
      flushSync(() => switchTo(next))
    }
    toName()
  }
  // Both clear this tab only. What the same case number holds on another tab is a
  // separate piece of work, and stays.
  function clear() {
    forgetPart([slot], active, ownedByTab)
    setInUse((prev) => ({ ...prev, [slot]: { ...prev[slot], [active]: false } }))
    nameCases({ [slot]: '' })
    setFresh((n) => n + 1)
  }
  function clearAll() {
    // Several cases can go at once and cannot be brought back, so this one asks.
    const what = begun.length === 1 ? 'the 1 case' : `all ${begun.length} cases`
    if (!window.confirm(`Clear ${what}? This cannot be undone.`)) return
    const every = [...new Set([...savedSlots(), ...known])]
    forgetPart(every, active, ownedByTab)
    nameCases(Object.fromEntries(every.map((n) => [n, ''])))
    setInUse((prev) => Object.fromEntries(every.map((n) => [n, { ...prev[n], [active]: false }])))
    switchTo(1)
    setFresh((n) => n + 1)
  }

  return (
    <>
      <div className="mh-content-wrap">
        {/* Masthead and tabs, which stay at the top of the window as the page scrolls under them */}
        <div className="mh-masthead" ref={masthead}>
          <header className="mh-header">
            <div className="mh-container mh-header__inner">
              <Brand />
              <ThemeToggle />
            </div>
          </header>

          {/* Section tabs */}
          <nav className="mh-tabs" aria-label="Sections">
            <div className="mh-container mh-tabs__inner">
              <ul className="mh-tabs__list">
                {TABS.map((tab) => (
                  <li key={tab.id}>
                    <button
                      type="button"
                      className={
                        'mh-tab' + (active === tab.id ? ' mh-tab--active' : '')
                      }
                      aria-current={active === tab.id ? 'page' : undefined}
                      disabled={tab.disabled}
                      onClick={() => !tab.disabled && open(tab.id)}
                    >
                      {tab.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </nav>

          {/* The cases, one under another beside the page. Where there is no room there, they are under the tabs: the
              one on screen, and the rest when they are asked for. */}
          {!about && (
            <aside className={'mh-cases' + (listed ? ' mh-cases--open' : '')} aria-label="Cases in progress" ref={nameBox}>
              <h2 className="mh-cases__label">Cases</h2>
              <ul className="mh-cases__list">
                {shown.map((n) => (
                  <li key={n} className={n === slot ? 'mh-cases__now' : undefined}>
                    {n === slot ? (
                      // The case on screen is named where it stands.
                      <Typed
                        className="mh-case mh-case--name"
                        value={names[n] ?? ''}
                        onChange={(name) => nameCases({ [n]: name })}
                        placeholder="Defendant’s name"
                        aria-label={`Name of case ${n}, on screen`}
                        maxLength={60}
                        autoComplete="off"
                      />
                    ) : (
                      <button type="button" className="mh-case" title={names[n]} onClick={() => switchTo(n)}>
                        {names[n] ?? `Case ${n}`}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <button type="button" className="mh-case mh-case--new" aria-label="New case" title="New case" onClick={begin}>
                <Plus />
              </button>
              {shown.length > 1 && (
                <button
                  type="button"
                  className="mh-clear mh-cases__more"
                  aria-expanded={listed}
                  onClick={() => setListed(!listed)}
                >
                  {listed ? 'Hide other cases' : `${shown.length - 1} other ${shown.length === 2 ? 'case' : 'cases'}`}
                </button>
              )}
              <div className="mh-cases__clears">
                <button type="button" className="mh-clear" disabled={!started(slot)} onClick={clear}>
                  Clear current case
                </button>
                <button type="button" className="mh-clear" disabled={begun.length === 0} onClick={clearAll}>
                  Clear all cases
                </button>
              </div>
            </aside>
          )}
        </div>

        {about && (
          <main className="mh-container mh-main">
            <AboutTab onSentencing={() => open('sentencing')} />
          </main>
        )}
        {/* Kept while another tab is open, only out of sight, so that nothing on it is disturbed. */}
        <main className="mh-container mh-main" id="main-content" hidden={about}>
          {/* Keyed by the case, so switching starts the page again from what that
              case has saved rather than carrying anything across. */}
          <MissingMarks>
            <Guard key={`${slot}-${fresh}`}>
              <CaseProvider slot={slot} onInUse={markInUse}>
                <SentencingTab />
              </CaseProvider>
            </Guard>
          </MissingMarks>
        </main>
        <CopyrightLine />
      </div>
    </>
  )
}

export default App
