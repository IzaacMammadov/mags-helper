import { useEffect, useRef, useState } from 'react'
import { Field } from './Section'
import { fuzzyFind } from '../fuzzy'
import type { Pick } from '../healthBody'
import { onMoved } from '../moved'

/** One answer out of a long list, found by typing part of it, near enough. The box holds the answer
 * once it is picked, and typing over it takes the answer back. */
export default function PickField({
  id,
  label,
  placeholder,
  items,
  value,
  onChange,
  otherwise,
  settles,
}: {
  id: string
  label: React.ReactNode
  placeholder: string
  items: Pick[]
  value: string | null
  onChange: (value: string | null) => void
  /** Offered under whatever is found, for when none of it is the answer. */
  otherwise?: Pick
  /** What the answer comes to, stated under the box. */
  settles?: string | null
}) {
  const all = otherwise ? [...items, otherwise] : items
  const picked = all.find((i) => i.value === value)?.label ?? null
  const [text, setText] = useState(picked ?? '')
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

  const sought = picked ? '' : text.trim()
  const shown = [...fuzzyFind(items, sought), ...(otherwise ? [otherwise] : [])]

  // Keep the highlighted option in view.
  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  function choose(item: Pick) {
    setText(item.label)
    setOpen(false)
    onChange(item.value)
  }

  return (
    <Field id={id} label={label}>
      <div className="mh-combobox" ref={wrap}>
        <input
          id={`${id}-box`}
          className="mh-input"
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-controls={`${id}-list`}
          aria-labelledby={id}
          autoComplete="off"
          spellCheck={false}
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            setText(e.target.value)
            setActive(0)
            list.current?.scrollTo({ top: 0 })
            setOpen(true)
            if (value !== null) onChange(null)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setOpen(true)
              setActive((n) => Math.max(0, Math.min(shown.length - 1, n + (e.key === 'ArrowDown' ? 1 : -1))))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              if (open && shown[active]) choose(shown[active])
            } else if (e.key === 'Escape' || e.key === 'Tab') setOpen(false)
          }}
        />
        {open && shown.length > 0 && (
          <ul id={`${id}-list`} className="mh-suggestions" role="listbox" ref={list}>
            {shown.map((item, i) => (
              <li
                key={item.value}
                role="option"
                aria-selected={i === active}
                className={'mh-suggestion' + (i === active ? ' mh-suggestion--active' : '')}
                onMouseDown={(e) => {
                  e.preventDefault()
                  choose(item)
                }}
                onMouseMove={onMoved(() => setActive(i))}
              >
                <span className="mh-suggestion__title">{item.label}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {settles && (
        <div className="mh-notice mh-cd__proceed mh-pick__settles" role="status">
          <p className="mh-notice__title">
            <span aria-hidden="true">✓</span>
            <span>{settles}</span>
          </p>
        </div>
      )}
    </Field>
  )
}
