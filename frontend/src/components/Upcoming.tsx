import { useEffect, useLayoutEffect, useRef, useState, type InputHTMLAttributes } from 'react'

const two = (n: number) => String(n).padStart(2, '0')

/** Today, and the time now, as date and time boxes give them. */
function present(): { date: string; time: string } {
  const now = new Date()
  return {
    date: `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`,
    time: `${two(now.getHours())}:${two(now.getMinutes())}`,
  }
}

/** Whether it has gone by, or is outside the days it can be. A time has gone by only on today's date. */
function passed(type: 'date' | 'time', value: string, on?: string, from?: string, to?: string): boolean {
  const now = present()
  if (value === '') return false
  if (type === 'time') return on === now.date && value < now.time
  return value < (from ?? now.date) || (to !== undefined && value > to)
}

/** A date or a time for something still to come, used wherever there is one: none that has
 * passed is taken. A year being typed reads as one long gone until its last figure, so what is
 * in the box is left alone until the box is, and only then cleared if it has passed. */
export default function Upcoming({
  type,
  value,
  onChange,
  on,
  from,
  to,
  max,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'onBlur' | 'min'> & {
  type: 'date' | 'time'
  value: string
  onChange: (value: string) => void
  /** The date a time falls on: only today's can have passed. */
  on?: string
  /** The first day a date can be, where that is not today, and the last where there is one. Given as `max` instead, the
   * last is only where the calendar stops, and a later date typed in is kept, for the page to say what is wrong with it. */
  from?: string
  to?: string
}) {
  const [text, setText] = useState(value)
  const handed = useRef(value)
  const day = useRef(on)
  // As it is on the latest render, for the effect below.
  const change = useRef(onChange)
  useLayoutEffect(() => {
    change.current = onChange
  })

  function hand(next: string) {
    if (next === handed.current) return
    handed.current = next
    onChange(next)
  }

  // Changed from outside, as when the case is cleared.
  useEffect(() => {
    if (value !== handed.current) {
      handed.current = value
      setText(value)
    }
  }, [value])

  // A time already given may have passed on the date it is now given for.
  useEffect(() => {
    if (day.current === on) return
    day.current = on
    if (!passed(type, handed.current, on)) return
    handed.current = ''
    setText('')
    change.current('')
  }, [type, on])

  // Nor one past the last there can be, which may have come nearer since it was given.
  const late = type === 'date' && to !== undefined && value > to
  useEffect(() => {
    if (!late) return
    handed.current = ''
    setText('')
    change.current('')
  }, [late])

  return (
    <input
      {...rest}
      type={type}
      min={type === 'date' ? (from ?? present().date) : undefined}
      max={to ?? max}
      value={text}
      onChange={(e) => {
        const next = e.target.value
        setText(next)
        hand(passed(type, next, on, from, to) ? '' : next)
      }}
      onBlur={() => {
        // One saved before today came is left as it was given.
        if (text !== handed.current) setText(handed.current)
      }}
    />
  )
}
