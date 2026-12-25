import { useState } from 'react'
import Law from './Law'
import { useMissingMarks } from './MissingMarks'
import PickField from './PickField'
import Section, { Field, Text } from './Section'
import TickList from './TickList'
import Typed from './Typed'
import Upcoming from './Upcoming'
import type { Missing } from '../missing'
import { pronouncementText, type Ask, type Basis, type Details, type Pronouncement } from '../pronouncement'

/** What stands under a question: the provision it answers to, or that it may be left. */
function askHint({ basis, optional }: { basis?: Basis; optional?: boolean }) {
  if (!basis) return optional ? 'Optional.' : undefined
  return (
    <>
      {basis.lead} <Law href={basis.cite.href}>{basis.cite.text}</Law>
      {basis.rest}.{basis.after && <> {basis.after}</>}
    </>
  )
}

/** One of the details the pronouncement still needs, as the control its kind
 * calls for. */
function Detail({
  ask,
  value,
  onChange,
  details,
  onDetail,
}: {
  ask: Ask
  value: string
  onChange: (value: string) => void
  /** Every answer, and a way to set any of them, for a question answered in more
   * than one part. */
  details: Details
  onDetail: (key: string, value: string) => void
}) {
  const id = `detail-${ask.key}`
  switch (ask.kind) {
    case 'date':
    case 'time':
      return (
        <Field id={id} label={ask.label}>
          <Upcoming
            id={`${id}-box`}
            className="mh-input mh-input--compact mh-when__input"
            type={ask.kind}
            value={value}
            onChange={onChange}
            aria-labelledby={id}
          />
        </Field>
      )
    case 'when': {
      const part = (name: string) => details[`${ask.key}.${name}`] ?? ''
      return (
        <Field id={id} label={ask.label}>
          <div className="mh-when">
            <label className="mh-when__part">
              <span className="mh-cond__fieldlabel">Date</span>
              <Upcoming
                className="mh-input mh-input--compact mh-when__input"
                type="date"
                to={ask.last}
                value={part('date')}
                onChange={(next) => onDetail(`${ask.key}.date`, next)}
              />
            </label>
            <label className="mh-when__part">
              <span className="mh-cond__fieldlabel">Time</span>
              <Upcoming
                className="mh-input mh-input--compact mh-when__input"
                type="time"
                on={part('date')}
                value={part('time')}
                onChange={(next) => onDetail(`${ask.key}.time`, next)}
              />
            </label>
            <label className="mh-when__part">
              <span className="mh-cond__fieldlabel">Court number (optional)</span>
              <Typed
                className="mh-input mh-input--compact mh-when__court"
                inputMode="numeric"
                value={part('court')}
                onChange={(next) => onDetail(`${ask.key}.court`, next)}
              />
            </label>
          </div>
        </Field>
      )
    }
    case 'meeting': {
      const part = (name: string) => details[`${ask.key}.${name}`] ?? ''
      return (
        <Field id={id} label={ask.label} hint="Optional.">
          <div className="mh-when">
            <label className="mh-when__part">
              <span className="mh-cond__fieldlabel">Date</span>
              <Upcoming
                className="mh-input mh-input--compact mh-when__input"
                type="date"
                value={part('date')}
                onChange={(next) => onDetail(`${ask.key}.date`, next)}
              />
            </label>
            {part('date') && (
              <label className="mh-when__part">
                <span className="mh-cond__fieldlabel">Time</span>
                <Upcoming
                  className="mh-input mh-input--compact mh-when__input"
                  type="time"
                  on={part('date')}
                  value={part('time')}
                  onChange={(next) => onDetail(`${ask.key}.time`, next)}
                />
              </label>
            )}
            <label className="mh-when__part mh-when__part--wide">
              <span className="mh-cond__fieldlabel">Place</span>
              <Typed
                className="mh-input mh-input--compact mh-when__place"
                value={part('place')}
                onChange={(next) => onDetail(`${ask.key}.place`, next)}
              />
            </label>
          </div>
        </Field>
      )
    }
    case 'text':
      return (
        <Field
          id={id}
          label={ask.label}
          hint={askHint(ask)}
        >
          <Text id={`${id}-box`} value={value} onChange={onChange} placeholder={ask.placeholder} labelledBy={id} />
        </Field>
      )
    case 'choice':
      return (
        <Field id={id} label={ask.label} hint={askHint(ask)}>
          <div className="mh-yn mh-yn--wrap" role="radiogroup" aria-labelledby={id}>
            {ask.options.map((o) => (
              <button
                type="button"
                key={o.value}
                role="radio"
                aria-checked={value === o.value}
                className={'mh-yn__btn' + (value === o.value ? ' mh-yn__btn--on' : '')}
                onClick={() => onChange(o.value)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </Field>
      )
    case 'pick':
      return (
        <PickField
          id={id}
          label={ask.label}
          placeholder={ask.placeholder}
          items={ask.items}
          value={value || null}
          onChange={(picked) => onChange(picked ?? '')}
        />
      )
    case 'tick':
      return (
        <TickList
          compact
          items={[{ key: 'yes', label: ask.label }]}
          selected={value === 'yes' ? ['yes'] : []}
          onToggle={() => onChange(value === 'yes' ? '' : 'yes')}
        />
      )
    case 'ticks': {
      const chosen = value.split(',').filter(Boolean)
      return (
        <Field id={id} label={ask.label} hint={askHint(ask)}>
          <TickList
            compact
            items={ask.options.map((o) => ({ key: o.value, label: o.label }))}
            selected={chosen}
            onToggle={(key) =>
              onChange(
                (chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key]).join(','),
              )
            }
          />
        </Field>
      )
    }
  }
}

/** The pronouncement: first whatever it still needs to be told, then the complete
 * text to be read out.
 *
 * Shown only once everything above it is answered, since until then its wording is
 * not settled. The text is never shown with a gap in it: a name, a date or a reason
 * that nothing above settles is asked for here, and the text follows once every one
 * is given. What it still waits on is in the list at the foot of the page. */
export default function PronouncementSection({
  pronouncement,
  details,
  onDetails,
}: {
  pronouncement: Pronouncement
  details: Details
  onDetails: (details: Details) => void
}) {
  const [copied, setCopied] = useState(false)
  const { parts, asks, open } = pronouncement
  const waiting: Missing[] = open.map((ask) => ({
    key: `detail-${ask.key}`,
    label: 'Pronouncement',
    todo: `answer “${ask.label.replace(/\s*—$/, '')}”.`,
    target: `detail-${ask.key}`,
  }))
  useMissingMarks('pronouncement', waiting)

  async function copy() {
    try {
      await navigator.clipboard.writeText(pronouncementText(parts))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // The clipboard is refused outside a secure page; the text is on screen to
      // be selected by hand.
    }
  }

  return (
    <Section id="sentence-pronouncement" title="Pronouncement" phase="final" todo={open.length}>
      {asks.length > 0 && (
        <div className="mh-details-form">
          {asks.map((ask) => (
            <Detail
              key={ask.key}
              ask={ask}
              value={details[ask.key] ?? ''}
              onChange={(value) => onDetails({ ...details, [ask.key]: value })}
              details={details}
              onDetail={(key, value) => onDetails({ ...details, [key]: value })}
            />
          ))}
        </div>
      )}

      {waiting.length === 0 && (
        <div className="mh-pron">
          <div className="mh-pron__head">
            <button type="button" className="mh-clear" onClick={copy}>
              {copied ? 'Copied' : 'Copy text'}
            </button>
          </div>
          {parts.map((part, i) => (
            <div className="mh-pron__part" key={`${part.title}-${i}`}>
              {part.lines.map((line, j) =>
                'say' in line ? (
                  <p key={j}>
                    {line.lead && <strong>{line.lead}</strong>}
                    {line.lead && line.say && ' '}
                    {line.say}
                  </p>
                ) : (
                  <ul key={j}>
                    {line.list.map((item, k) => (
                      <li key={k}>{item}</li>
                    ))}
                  </ul>
                ),
              )}
            </div>
          ))}
        </div>
      )}
    </Section>
  )
}
