import Law from './Law'
import Listed from './Listed'
import PartFields from './PartFields'
import PeriodField from './PeriodField'
import Section, { Money } from './Section'
import TermSlider from './TermSlider'
import {
  drivingTerm,
  fieldsOf,
  ordersOf,
  type AncillaryAnswers,
  type AncillaryContext,
  type AncillaryDef,
  type AncillaryField,
  type Values,
} from '../ancillary'
import { ANCILLARY_ORDERS } from '../guidance'

/** One question of an order, in the control its kind calls for. */
function Asked({
  id,
  field,
  values,
  onSet,
}: {
  /** The id its label carries. */
  id: string
  field: AncillaryField
  values: Values
  onSet: (patch: Values) => void
}) {
  const value = values[field.key] ?? ''
  const label = (
    <span className="mh-cond__fieldlabel" id={id}>
      {field.label}
    </span>
  )
  switch (field.kind) {
    case 'period':
      return <PeriodField id={id} name={field.key} label={field.label} limits={field.limits} value={values} onChange={onSet} />
    case 'term':
      return (
        <div className="mh-cond__field">
          {label}
          <TermSlider
            id={id}
            value={drivingTerm(values)}
            onChange={(term) => onSet({ termCount: String(term.value), termUnit: term.unit })}
            minDays={1}
            maxDays={1826.25}
            longer
            start="months"
            band={field.band ? { ...field.band, label: 'Guideline' } : null}
          />
        </div>
      )
    case 'several':
      return (
        <Listed
          id={id}
          label={field.label}
          placeholder={field.placeholder}
          add={field.add}
          value={value === '' ? [''] : value.split('\n')}
          onChange={(list) => onSet({ [field.key]: list.join('\n') })}
        />
      )
    case 'picks': {
      const chosen = [...(field.fixed ?? []), ...value.split(',').filter((k) => k && !field.fixed?.includes(k))]
      const toggle = (key: string) => {
        if (field.fixed?.includes(key)) return
        const next = chosen.includes(key)
          ? chosen.filter((k) => k !== key)
          : key === field.alone
            ? [key]
            : [...chosen.filter((k) => k !== field.alone), key]
        onSet({ [field.key]: next.join(',') })
      }
      return (
        <div className="mh-cond__field">
          {label}
          <div className="mh-chips" role="group" aria-labelledby={id}>
            {field.options.map((o) => (
              <button
                type="button"
                key={o.value}
                role="checkbox"
                aria-checked={chosen.includes(o.value)}
                aria-disabled={field.fixed?.includes(o.value) || undefined}
                className={'mh-chip' + (chosen.includes(o.value) ? ' mh-chip--on' : '')}
                onClick={() => toggle(o.value)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      )
    }
    case 'money':
      return (
        <div className="mh-cond__field">
          {label}
          <Money
            id={`${id}-box`}
            value={value === '' ? null : Number(value)}
            onChange={(next) => onSet({ [field.key]: next === null ? '' : String(next) })}
            presets={field.none ? [{ value: 0, label: field.none }] : []}
            labelledBy={id}
          />
        </div>
      )
    default:
      return (
        <PartFields
          id={id.slice(0, -field.key.length - 1)}
          defs={[field]}
          value={{ [field.key]: value }}
          onChange={onSet}
        />
      )
  }
}

/** One order: a tick that opens to when it can be made and what it has to say. One the law requires, or requires to be
 * decided, is open from the start, and has no tick to leave clear. */
function Order({
  def,
  context,
  required,
  values,
  onToggle,
  onSet,
}: {
  def: AncillaryDef
  context: AncillaryContext
  required: boolean
  /** What the order says, or undefined while it is not being made. */
  values: Values | undefined
  onToggle: () => void
  onSet: (patch: Values) => void
}) {
  const on = values !== undefined
  const name = (
    <span className="mh-cond__label">
      {def.name}
      <span className="mh-req__gist"> — {def.test}</span>
    </span>
  )
  const cites = def.cites(context, values ?? {})
  return (
    <div className={'mh-cond' + (on ? ' mh-cond--on' : '')}>
      {required ? (
        <div className="mh-cond__head">{name}</div>
      ) : (
        <button type="button" role="checkbox" aria-checked={on} className="mh-cond__toggle" onClick={onToggle}>
          <span className={'mh-nsp__box' + (on ? ' mh-nsp__box--on' : '')} aria-hidden="true">
            ✓
          </span>
          {name}
        </button>
      )}
      {on && (
        <div className="mh-cond__body">
          <p className="mh-hint mh-cond__note">
            {def.duration && <>{def.duration} </>}
            This order is made under{' '}
            {cites.map((cite, i) => (
              <span key={cite.href}>
                {i > 0 && ' and '}
                <Law href={cite.href}>{cite.text}</Law>
              </span>
            ))}
            .
          </p>
          {fieldsOf(def, context, values).map((field) => (
            <Asked key={field.key} id={`anc-${def.id}-${field.key}`} field={field} values={values} onSet={onSet} />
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
  const orders = ordersOf(context, value)
  const raised = orders.filter(({ def, required }) => required || def.relevant(context))
  const rest = orders.filter((order) => !raised.includes(order))

  const toggle = (def: AncillaryDef) => {
    const made = { ...value.made }
    if (made[def.id]) delete made[def.id]
    else made[def.id] = {}
    onChange({ ...value, made })
  }
  const set = (def: AncillaryDef, required: boolean, patch: Values) => {
    const part = required ? 'required' : 'made'
    onChange({ ...value, [part]: { ...value[part], [def.id]: { ...value[part]?.[def.id], ...patch } } })
  }

  const list = (some: typeof orders) =>
    some.map(({ def, required, values }) => (
      <Order
        key={def.id}
        def={def}
        context={context}
        required={required}
        values={values}
        onToggle={() => toggle(def)}
        onSet={(patch) => set(def, required, patch)}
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
            <h3 className="mh-conds__group">Other orders</h3>
          </>
        )}
        {list(rest)}
      </div>
    </Section>
  )
}
