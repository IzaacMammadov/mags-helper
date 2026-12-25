import { useEffect, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type KeyboardEvent, type TextareaHTMLAttributes } from 'react'
import { flushSync } from 'react-dom'

/** How long typing has to pause before what is typed is handed on. */
const PAUSE = 400

/** A box for words, used wherever there is one. What is typed stays in the box until typing
 * pauses or the box is left, since the whole page is redrawn when it is handed on, and doing
 * that at every letter holds the letters up. */
export default function Typed({
  value,
  onChange,
  onEnter,
  wraps = false,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'onBlur' | 'onKeyDown'> & {
  value: string
  onChange: (value: string) => void
  /** Enter was pressed, once what was typed has been handed on. */
  onEnter?: () => void
  /** What is typed runs on to further lines where it is longer than the box, which grows to
   * show all of it. It is still one line of words: Enter does not break it. */
  wraps?: boolean
}) {
  const [text, setText] = useState(value)
  const handed = useRef(value)
  const waiting = useRef<number | undefined>(undefined)
  // As they are on the latest render, for a pause that ends after it.
  const change = useRef(onChange)
  const enter = useRef(onEnter)
  useLayoutEffect(() => {
    change.current = onChange
    enter.current = onEnter
  })

  // Changed from outside, as when the case is cleared or one of several is removed.
  useEffect(() => {
    if (value !== handed.current) {
      window.clearTimeout(waiting.current)
      handed.current = value
      setText(value)
    }
  }, [value])

  function hand(next: string) {
    window.clearTimeout(waiting.current)
    if (next === handed.current) return
    handed.current = next
    change.current(next)
  }

  const box = {
    value: text,
    onChange: (e: { target: { value: string } }) => {
      const next = wraps ? e.target.value.replace(/\s*\n\s*/g, ' ') : e.target.value
      setText(next)
      window.clearTimeout(waiting.current)
      waiting.current = window.setTimeout(() => hand(next), PAUSE)
    },
    onBlur: () => hand(text),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== 'Enter') return
      if (wraps) e.preventDefault()
      if (!onEnter) return hand(text)
      e.preventDefault()
      // Handed on and drawn first, so that what Enter does starts from it.
      flushSync(() => hand(text))
      enter.current?.()
    },
  }
  if (wraps) {
    const { className = '', ...others } = rest as TextareaHTMLAttributes<HTMLTextAreaElement>
    return <textarea rows={1} {...others} className={`${className} mh-input--wraps`} {...box} />
  }
  return <input type="text" {...rest} {...box} />
}
