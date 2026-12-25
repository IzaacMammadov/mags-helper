import Law from './Law'
import Section, { Text } from './Section'
import StationField from './StationField'
import { ANCILLARY, type AncillaryAnswers, type AncillaryContext, type AncillaryDef } from '../ancillary'
import { ANCILLARY_ORDERS } from '../guidance'

/** One order: a tick that opens to when it can be made and what it has to say. */
function Order({
  def,
  values,
  onToggle,
  onSet,
}: {
  def: AncillaryDef
  /** What the order says, or undefined while it is not being made. */
  values: Record<string, string> | undefined
  onToggle: () => void
  onSet: (key: string, value: string) => void
}) {
  const on = values !== undefined
  return (
    <div className={'mh-cond' + (on ? ' mh-cond--on' : '')}>
      <button type="button" role="checkbox" aria-checked={on} className="mh-cond__toggle" onClick={onToggle}>
        <span className={'mh-nsp__box' + (on ? ' mh-nsp__box--on' : '')} aria-hidden="true">
          ✓
        </span>
        <span className="mh-cond__label">
          {def.name}
          <span className="mh-req__gist"> — {def.test}</span>
        </span>
      </button>
      {on && (
        <div className="mh-cond__body">
          <p className="mh-hint mh-cond__note">
            {def.duration && <>{def.duration} </>}
            This order is made under <Law href={def.cite.href}>{def.cite.text}</Law>.
          </p>
          {def.fields.map((field) => field.key === 'station' ? (
            <StationField
              key={field.key}
              id={`anc-${def.id}-${field.key}-box`}
              labelId={`anc-${def.id}-${field.key}`}
              label={field.label}
              placeholder={field.placeholder}
              value={values[field.key] ?? ''}
              onChange={(text) => onSet(field.key, text)}
            />
          ) : (
            <div className="mh-cond__field" key={field.key}>
              <span className="mh-cond__fieldlabel" id={`anc-${def.id}-${field.key}`}>
                {field.label}
              </span>
              <Text
                id={`anc-${def.id}-${field.key}-box`}
                value={values[field.key] ?? ''}
                onChange={(text) => onSet(field.key, text)}
                placeholder={field.placeholder}
                labelledBy={`anc-${def.id}-${field.key}`}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** The ancillary orders: those the offences before the court raise first, then the
 * rest, so nothing relevant has to be hunted for and nothing is hidden. */
export default function AncillarySection({
  context,
  value,
  onChange,
}: {
  context: AncillaryContext
  value: AncillaryAnswers
  onChange: (value: AncillaryAnswers) => void
}) {
  const raised = ANCILLARY.filter((def) => def.relevant(context))
  const rest = ANCILLARY.filter((def) => !def.relevant(context))

  const toggle = (def: AncillaryDef) => {
    const made = { ...value.made }
    if (made[def.id]) delete made[def.id]
    else made[def.id] = {}
    onChange({ made })
  }
  const set = (def: AncillaryDef, key: string, text: string) =>
    onChange({ made: { ...value.made, [def.id]: { ...value.made[def.id], [key]: text } } })

  const list = (defs: AncillaryDef[]) =>
    defs.map((def) => (
      <Order
        key={def.id}
        def={def}
        values={value.made[def.id]}
        onToggle={() => toggle(def)}
        onSet={(key, text) => set(def, key, text)}
      />
    ))

  return (
    <Section
      id="sentence-ancillary"
      title="Ancillary orders"
      guideline={{ label: 'View supplementary information', href: ANCILLARY_ORDERS }}
    >
      <div className="mh-conds">
        {raised.length > 0 && (
          <>
            <h3 className="mh-conds__group">Raised by these offences</h3>
            {list(raised)}
          </>
        )}
        <h3 className="mh-conds__group">{raised.length > 0 ? 'Other orders' : 'Orders'}</h3>
        {list(rest)}
      </div>
    </Section>
  )
}
