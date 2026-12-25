import type { OutcomeFields } from '../seriousness'

/** The resolved outcome for a matter before the court. */
export default function OutcomeBox({ fields }: { fields: OutcomeFields }) {
  return (
    <div className="mh-outcome" role="status">
      {fields.map(([key, value]) => (
        <div className="mh-outcome__item" key={key}>
          <span className="mh-outcome__key">{key}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  )
}
