/** A labelled choose-one question, in the same style as the Yes/No that opens
 * each section. */
export default function Choice<T extends string>({
  id,
  question,
  options,
  value,
  onChange,
}: {
  id: string
  question: string
  options: { value: T; label: string }[]
  value: T | null
  onChange: (value: T) => void
}) {
  return (
    <div className="mh-ask">
      <p className="mh-label" id={id}>
        {question}
      </p>
      <div className="mh-yn" role="radiogroup" aria-labelledby={id}>
        {options.map((o) => (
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
    </div>
  )
}
