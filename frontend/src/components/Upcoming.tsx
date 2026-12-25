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

/** Whether it has gone by. A time has only on today's date. */
function passed(type: 'date' | 'time', value: string, on?: string): boolean {
  const now = present()
  return value !== '' && (type === 'date' ? value < now.date : on === now.date && value < now.time)
}

/** A date or a time for something still to come, used wherever there is one: none that has
 * passed is taken. A year being typed reads as one long gone until its last figure, so what is
 * in the box is left alone until the box is, and only then cleared if it has passed. */
export default function Upcoming({
  type,
  value,
  onChange,
  on,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'onBlur' | 'min'> & {
  type: 'date' | 'time'
  value: string
  onChange: (value: string) => void
  /** The date a time falls on: only today's can have passed. */
  on?: string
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

  return (
    <input
      {...rest}
      type={type}
      min={type === 'date' ? present().date : undefined}
      value={text}
      onChange={(e) => {
        const next = e.target.value
        setText(next)
        hand(passed(type, next, on) ? '' : next)
      }}
      onBlur={() => {
        // One saved before today came is left as it was given.
        if (text !== handed.current) setText(handed.current)
      }}
    />
  )
}
