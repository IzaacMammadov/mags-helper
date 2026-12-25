import { useEffect, useRef, useState } from 'react'
import { searchGrows, searchOffences, SEARCH_PAGE_SIZE } from '../api'
import type { SearchResult } from '../types'
import { onMoved } from '../moved'

interface Props {
  onSelect: (code: string) => void
  /** Base for this instance's DOM ids, so more than one can share a page. */
  id?: string
  /** The field label; the default names the charges before the court. */
  label?: string
  /** Put on the page to be typed in at once. */
  autoFocus?: boolean
}

export default function OffenceSearch({
  onSelect,
  id = 'offence-search',
  label = 'Add an offence — by CJS code or title',
  autoFocus = false,
}: Props) {
  const [value, setValue] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [hasMore, setHasMore] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  // Guards for the infinite scroll: the query the current results belong to,
  // and whether a next-page request is already in flight.
  const queryRef = useRef('')
  const loadingMoreRef = useRef(false)

  // Debounced first-page search whenever the query changes.
  useEffect(() => {
    const q = value.trim()
    queryRef.current = q
    if (!q) {
      setResults([])
      setOpen(false)
      setHasMore(false)
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const r = await searchOffences(q, 0, controller.signal)
        setResults(r)
        setOpen(r.length > 0)
        setHasMore(r.length === SEARCH_PAGE_SIZE)
        setActiveIndex(-1)
        listRef.current?.scrollTo({ top: 0 })
        // Typed as the page opened, before every offence could be looked through.
        if (!(await searchGrows()) || controller.signal.aborted) return
        const all = await searchOffences(q, 0, controller.signal)
        setResults(all)
        // The one picked out with the keyboard may have moved.
        setActiveIndex((i) => (i < 0 ? i : all.findIndex((o) => o.code === r[i]?.code)))
        setHasMore(all.length === SEARCH_PAGE_SIZE)
      } catch {
        /* aborted or failed — ignore */
      }
    }, 150)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [value])

  // Fetch the next page and append it (infinite scroll).
  async function loadMore() {
    if (!hasMore || loadingMoreRef.current) return
    loadingMoreRef.current = true
    const q = queryRef.current
    try {
      const page = await searchOffences(q, results.length)
      // Discard if the user has typed something else meanwhile.
      if (queryRef.current !== q) return
      setResults((prev) => [...prev, ...page])
      setHasMore(page.length === SEARCH_PAGE_SIZE)
    } catch {
      /* network hiccup — allow a later scroll to retry */
    } finally {
      loadingMoreRef.current = false
    }
  }

  function onListScroll() {
    const el = listRef.current
    if (!el) return
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 60) {
      loadMore()
    }
  }

  // Keep the keyboard-highlighted option in view.
  useEffect(() => {
    if (activeIndex < 0) return
    const el = listRef.current?.children[activeIndex] as HTMLElement | undefined
    el?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  // Close the dropdown when clicking outside.
  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  function choose(result: SearchResult) {
    setOpen(false)
    setValue('') // clear so the next offence can be added
    onSelect(result.code)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (open && e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((i) => {
        const next = Math.min(i + 1, results.length - 1)
        // Nearing the end of the loaded list — pull in the next page.
        if (next >= results.length - 3) loadMore()
        return next
      })
    } else if (open && e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (open && activeIndex >= 0 && results[activeIndex]) {
        choose(results[activeIndex])
      } else if (value.trim()) {
        const code = value.trim()
        setOpen(false)
        setValue('')
        onSelect(code)
      }
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className="mh-field">
      <label className="mh-label" htmlFor={id}>
        {label}
      </label>
      <p id={`${id}-hint`} className="mh-hint">
        For example, TH68001, or start typing
        “theft”.
      </p>

      <div className="mh-combobox" ref={wrapRef}>
        <input
          id={id}
          className="mh-input"
          type="text"
          autoFocus={autoFocus}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-controls={`${id}-listbox`}
          aria-describedby={`${id}-hint`}
          autoComplete="off"
          spellCheck={false}
          value={value}
          placeholder="Search offences…"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => results.length > 0 && setOpen(true)}
        />

        {open && (
          <ul
            id={`${id}-listbox`}
            className="mh-suggestions"
            role="listbox"
            ref={listRef}
            onScroll={onListScroll}
          >
            {results.map((r, i) => (
              <li
                key={r.code}
                role="option"
                aria-selected={i === activeIndex}
                className={
                  'mh-suggestion' + (i === activeIndex ? ' mh-suggestion--active' : '')
                }
                onMouseDown={(e) => {
                  e.preventDefault()
                  choose(r)
                }}
                onMouseMove={onMoved(() => setActiveIndex(i))}
              >
                <span className="mh-suggestion__top">
                  <span className="mh-suggestion__code">{r.code}</span>
                  {r.hasGuideline && (
                    <span className="mh-sugg-tag">Guideline</span>
                  )}
                </span>
                <span className="mh-suggestion__title">{r.title}</span>
              </li>
            ))}
            {hasMore && (
              <li className="mh-suggestion mh-suggestion--more" aria-hidden="true">
                Loading more…
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  )
}
