import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import OpeningTimes from './OpeningTimes'
import { fuzzyFind } from '../fuzzy'
import { likePostcode, loadPostcodes, milesBetween, placeOf, postcodeIn, type Place } from '../places'
import stations from '../policeStations.json'
import { onMoved } from '../moved'

// Every police station in the UK whose details could be had, as at 23 December 2026: the
// forces' shared station finder, Police Scotland, Avon and Somerset Police, the Metropolitan
// Police and nidirect; and for Northern Ireland, names, and some addresses there, in London and in Scotland, © OpenStreetMap contributors (ODbL).
// The same list, with each source, is police_stations.csv.
// Found by name, town, street or postcode alike.
const plain = (text: string) => text.toLowerCase().replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const STATIONS = stations.map((s) => ({
  name: s.name,
  address: s.address,
  hours: s.hours,
  at: s.at as Place,
  shut: 'shut' in s,
  label: s.name,
  byName: ` ${plain(s.name)}`,
  byAll: ` ${plain(`${s.name} ${s.address}`)}`,
}))

/** The stations that match, by name before address. Only what matches nothing as spelt is
 * put to the slower search that allows for a misspelling. */
function find(typed: string) {
  const parts = plain(typed).split(' ').filter(Boolean).map((w) => ` ${w}`)
  if (parts.length === 0) return []
  const named = STATIONS.filter((s) => parts.every((w) => s.byName.includes(w)))
  const first = named.filter((s) => s.byName.startsWith(parts[0]))
  const placed = STATIONS.filter((s) => !named.includes(s) && parts.every((w) => s.byAll.includes(w)))
  const found = [...first, ...named.filter((s) => !first.includes(s)), ...placed]
  return (found.length > 0 ? found : fuzzyFind(STATIONS, typed)).slice(0, 30)
}

/** The stations nearest a place, those open to the public or not. */
const nearest = (from: Place) =>
  STATIONS.map((s) => ({ ...s, miles: milesBetween(from, s.at) }))
    .sort((a, b) => a.miles - b.miles)
    .slice(0, 12)

type Shown = (typeof STATIONS)[number] & { miles?: number }

/** A police station: found by typing part of its name or address, or
 * the nearest found by typing a postcode, or typed in where it is not listed.
 * One that is listed shows when it is open. */
export default function StationField({
  id,
  labelId,
  label,
  placeholder,
  value,
  onChange,
}: {
  id: string
  /** Where the question is marked while it waits on an answer. */
  labelId?: string
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
}) {
  // What is typed stays in the box until typing pauses: the whole page is redrawn when it
  // is handed on.
  const [text, setText] = useState(value)
  const handed = useRef(value)
  const waiting = useRef<number | undefined>(undefined)
  const latest = useRef(onChange)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const wrap = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  useEffect(() => {
    latest.current = onChange
  })

  // Changed from outside, as when the case is cleared.
  useEffect(() => {
    if (value !== handed.current) {
      handed.current = value
      setText(value)
    }
  }, [value])

  function hand(typed: string) {
    window.clearTimeout(waiting.current)
    // A postcode is only for finding the station, and is not kept.
    const next = likePostcode(typed) ? '' : typed
    if (next === handed.current) return
    handed.current = next
    latest.current(next)
  }

  const sought = useDeferredValue(text)
  const picked = useMemo(() => STATIONS.find((s) => s.name === text.trim()), [text])
  const [near, setNear] = useState<{ typed: string; stations: Shown[] | null; failed?: boolean } | null>(null)
  const postcode = postcodeIn(text) !== null
  const begun = likePostcode(text)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    // What fails here is said once there is a whole postcode to look up.
    if (begun) loadPostcodes().then(() => setLoaded(true), () => {})
  }, [begun])
  useEffect(() => {
    if (!postcode) return
    let current = true
    placeOf(text).then(
      (at) => {
        if (!current) return
        const stations = at && nearest(at)
        setNear({ typed: text, stations })
        // Enter takes the nearest that is open to the public.
        setActive(Math.max(0, stations?.findIndex((s) => !s.shut) ?? 0))
      },
      () => current && setNear({ typed: text, stations: null, failed: true }),
    )
    return () => {
      current = false
    }
  }, [text, postcode])
  const nearby = postcode && near?.typed === text ? near : null
  const named = useMemo<Shown[]>(() => (sought.trim().length > 1 ? find(sought) : []), [sought])
  const found = postcode ? (nearby?.stations ?? []) : named
  const shown = open && !picked ? found : []

  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active])

  function choose(name: string) {
    setText(name)
    hand(name)
    setOpen(false)
  }

  return (
    <div className="mh-cond__field">
      <label className="mh-cond__fieldlabel" id={labelId} htmlFor={id}>
        {label}
      </label>
      <div className="mh-combobox" ref={wrap}>
        <input
          id={id}
          className="mh-input mh-input--compact"
          type="text"
          role="combobox"
          aria-expanded={shown.length > 0}
          aria-autocomplete="list"
          aria-controls={`${id}-list`}
          autoComplete="off"
          spellCheck={false}
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            const next = e.target.value
            setText(next)
            window.clearTimeout(waiting.current)
            waiting.current = window.setTimeout(() => hand(next), 400)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => hand(text)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((n) => Math.max(0, Math.min(shown.length - 1, n + (e.key === 'ArrowDown' ? 1 : -1))))
            } else if (e.key === 'Enter' && open && !picked && text.trim().length > 1) {
              e.preventDefault()
              // The list on screen may be a letter behind what has been typed.
              const now = postcode || sought === text ? found : find(text)
              if (now[active]) choose(now[active].name)
            } else if (e.key === 'Escape' || e.key === 'Tab') setOpen(false)
          }}
        />
        {shown.length > 0 && (
          <ul id={`${id}-list`} className="mh-suggestions" role="listbox" ref={list}>
            {shown.map((s, i) => (
              <li
                key={s.name}
                role="option"
                aria-selected={i === active}
                className={'mh-suggestion' + (i === active ? ' mh-suggestion--active' : '')}
                onMouseDown={(e) => {
                  e.preventDefault()
                  choose(s.name)
                }}
                onMouseMove={onMoved(() => setActive(i))}
              >
                <span className="mh-suggestion__title">{s.name}</span>
                <span className="mh-hint">
                  {s.miles !== undefined && `${s.miles.toFixed(1)} miles · `}
                  {s.address}
                </span>
                {s.shut && <span className="mh-station__shut">Not open to the public</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {postcode && !nearby && !loaded && <p className="mh-hint mh-cond__note">Loading postcodes…</p>}
      {nearby && !nearby.stations && (
        <p className="mh-hint mh-cond__note" role="alert">
          {nearby.failed
            ? 'The postcodes could not be loaded. Check the internet connection and try again.'
            : 'Postcode not recognised.'}
        </p>
      )}
      {picked && <OpeningTimes text={picked.hours} shut={picked.shut} />}
    </div>
  )
}
