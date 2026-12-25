import { Fragment, useState } from 'react'
import { Adds, Info } from './Icons'

/** Things to choose, any number of them: the factors found, the requirements imposed, the
 * orders made, the risks on bail. Each is a box of its own, side by side with the others
 * for as far as there is room, and filled once chosen as an answer button is, so that
 * whatever is chosen on the page looks chosen the same way.
 *
 * With icons they are tiles of one size. An answer that rules out the rest, `none`, stands
 * apart beneath them. */
export interface TickItem {
  key: string
  label: React.ReactNode
  note?: React.ReactNode
  icon?: React.ReactNode
  /** More about it, opened from a button beside it. */
  info?: React.ReactNode
}

export default function TickList({
  items,
  selected,
  onToggle,
  compact = false,
  none,
  add,
  labelledBy,
}: {
  items: TickItem[]
  selected: string[]
  onToggle: (key: string) => void
  /** Closer together and lighter, for a long list read down rather than weighed. */
  compact?: boolean
  none?: TickItem
  /** Something further of the bench's own, added from a bar beneath the rest. */
  add?: { label: string; onAdd: () => void }
  labelledBy?: string
}) {
  // One at a time, some of them running to a page.
  const [open, setOpen] = useState<string | null>(null)
  const tick = (item: TickItem, extra = '') => {
    const on = selected.includes(item.key)
    return (
      <button
        type="button"
        key={item.key}
        role="checkbox"
        aria-checked={on}
        className={'mh-tick' + (on ? ' mh-tick--on' : '') + extra}
        onClick={() => onToggle(item.key)}
      >
        {item.icon && <span className="mh-tick__icon">{item.icon}</span>}
        <span className="mh-tick__text">
          <span className="mh-tick__label">{item.label}</span>
          {item.note && <span className="mh-tick__note">{item.note}</span>}
        </span>
      </button>
    )
  }
  const tiles = items.some((i) => i.icon)
  return (
    <div
      className={'mh-ticks' + (compact ? ' mh-ticks--compact' : '') + (tiles ? ' mh-ticks--tiles' : '')}
      role="group"
      aria-labelledby={labelledBy}
    >
      {items.map((item) => {
        if (!item.info) return tick(item)
        const shown = open === item.key
        return (
          <Fragment key={item.key}>
            <div
              className={
                'mh-tickinfo' +
                (selected.includes(item.key) ? ' mh-tickinfo--on' : '') +
                (shown ? ' mh-tickinfo--open' : '')
              }
            >
              {tick(item)}
              <button
                type="button"
                className={'mh-tickinfo__btn' + (shown ? ' mh-tickinfo__btn--open' : '')}
                aria-expanded={shown}
                aria-label={`About: ${typeof item.label === 'string' ? item.label : item.key}`}
                onClick={() => setOpen(shown ? null : item.key)}
              >
                <Info />
              </button>
            </div>
            {shown && <div className="mh-tickinfo__panel">{item.info}</div>}
          </Fragment>
        )
      })}
      {add && (
        <button type="button" className="mh-tick mh-tick--bar" onClick={add.onAdd}>
          <Adds>{add.label}</Adds>
        </button>
      )}
      {none && tick(none, ' mh-tick--bar mh-tick--none')}
    </div>
  )
}
