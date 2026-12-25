import Guide from './Guide'
import Law from './Law'
import NumberSlider from './NumberSlider'
import Section, { Field, Options } from './Section'
import TermSlider from './TermSlider'
import TickList from './TickList'
import { formatDays, type MatterResult, type TermItem } from '../caseSentence'
import {
  courseReduction,
  custodyExtensionDays,
  mustDisqualify,
  pointsRange,
  pointsToday,
  termMonths,
  type DrivingAnswers,
  type LicenceAction,
} from '../driving'
import { DISQUALIFICATION, DRINK_DRIVE_CALCULATOR } from '../guidance'
import { formatMonths } from '../sentence'
import { LAW } from '../sentencingLaw'

const ACTIONS: { value: LicenceAction; label: string }[] = [
  { value: 'points', label: 'Endorse with penalty points' },
  { value: 'disqualify', label: 'Disqualify' },
  { value: 'none', label: 'Neither — special reasons' },
]

/** The licence, for every offence that carries endorsement: points or
 * disqualification on each, then what the points come to with those already on the
 * licence, and what follows a disqualification — the course that can shorten it,
 * the test that can be required after it, the extension custody adds to it. */
export default function DrivingSection({
  results,
  value,
  onChange,
  immediateDays,
  terms,
}: {
  /** The endorsable matters. Never empty: the section is not shown without one. */
  results: MatterResult[]
  value: DrivingAnswers
  onChange: (patch: Partial<DrivingAnswers>) => void
  /** Immediate custody imposed, in days, where it is — which extends a
   * disqualification. */
  immediateDays: number | null
  /** The terms it is made up of. */
  terms: TermItem[]
}) {
  const keys = results.map((r) => r.matter.key)
  const set = (key: string, patch: Partial<DrivingAnswers['matters'][string]>) =>
    onChange({
      matters: {
        ...value.matters,
        [key]: { ...(value.matters[key] ?? { action: null, points: null, term: null }), ...patch },
      },
    })
  const today = pointsToday(value, keys)
  const total = today + value.existingPoints
  const disqualified = results.filter((r) => value.matters[r.matter.key]?.action === 'disqualify')
  const anyDisqualified = disqualified.length > 0 || value.totting === 'disqualify'
  // The longest disqualification among them, which is what a course shortens.
  const longest = Math.max(
    0,
    ...disqualified.map((r) => {
      const term = value.matters[r.matter.key]?.term
      return term ? termMonths(term) : 0
    }),
  )
  const drink = disqualified.some((r) =>
    /alcohol|drink|drug|unfit|specimen/i.test(r.matter.offence.title),
  )
  const reduction = courseReduction(longest)

  return (
    <Section id="sentence-driving" title="Driving">
      <p className="mh-hint">
        Under <Law href={LAW.rtoa44.href}>{LAW.rtoa44.text}</Law>,{' '}
        <Law href={LAW.rtoa34.href}>{LAW.rtoa34.text}</Law> and the{' '}
        <Guide href={DISQUALIFICATION}>Road traffic offences: disqualification guidance</Guide>, you must endorse the licence unless there are special reasons not to, and may or must
        disqualify. A reduction
        for a guilty plea does not apply to points or disqualification.
      </p>

      {results.map((r) => {
        const key = r.matter.key
        const state = value.matters[key]
        const stated = r.matter.outcome.find(([k]) => /disqual|points/i.test(k))?.[1] ?? ''
        const range = pointsRange(stated)
        const must = mustDisqualify(stated)
        return (
          <div className="mh-sec__row" key={key}>
            <Options
              id={`driving-${key}`}
              label={`${r.matter.label} — ${r.matter.offence.title}`}
              hint={
                <>
                  {stated ? <>The guideline gives: {stated}. </> : null}
                  {must && (
                    <>
                      Disqualification is obligatory, for not less than twelve months, unless there
                      are special reasons.
                    </>
                  )}
                </>
              }
              options={ACTIONS}
              value={state?.action ?? null}
              onChange={(action) => set(key, { action })}
            />
            {state?.action === 'points' && (
              <Field id={`driving-${key}-points`} label="How many points?">
                <NumberSlider
                  id={`driving-${key}-points`}
                  value={state.points}
                  onChange={(points) => set(key, { points })}
                  min={1}
                  max={11}
                  unit="points"
                  format={(n) => `${n} ${n === 1 ? 'point' : 'points'}`}
                  band={range ? { from: range[0], to: range[1], label: 'Guideline' } : null}
                />
              </Field>
            )}
            {state?.action === 'disqualify' && (
              <Field id={`driving-${key}-term`} label="For how long?">
                <TermSlider
                  id={`driving-${key}-term`}
                  value={state.term}
                  onChange={(term) => set(key, { term })}
                  minDays={1}
                  maxDays={1826.25}
                  marks={must ? [{ days: 365.25, label: 'Minimum (12 months)', tone: 'start' }] : []}
                />
              </Field>
            )}
          </div>
        )
      })}

      {results.some((r) => value.matters[r.matter.key]?.action === 'points') && (
        <>
          <Field
            id="driving-existing"
            label="How many points already on the licence are to be taken into account?"
            hint="Points for offences committed within three years of this one. Where several offences are dealt with together, only the highest number of new points counts."
          >
            <NumberSlider
              id="driving-existing"
              value={value.existingPoints}
              onChange={(existingPoints) => onChange({ existingPoints })}
              min={0}
              max={11}
              unit="points"
              format={(n) => (n === 0 ? 'None' : `${n} ${n === 1 ? 'point' : 'points'}`)}
            />
          </Field>

          {total >= 12 && (
            <>
              <div className="mh-notice" role="status">
                <p className="mh-notice__title">
                  <span aria-hidden="true">⚠</span>
                  <span>
                    The points come to {total}: you must disqualify for at least 6 months.
                  </span>
                </p>
                <p>
                  Under <Law href={LAW.rtoa35.href}>{LAW.rtoa35.text}</Law>, you must do so unless “satisfied, having regard to all the circumstances, that there are grounds for
                  mitigating the normal consequences of the conviction” — and hardship counts only if
                  it is exceptional. The minimum is one year if one earlier disqualification of 56
                  days or more falls within the last three years, and two years if more than one
                  does.
                </p>
              </div>
              <Options
                id="driving-totting"
                label="Is the Defendant disqualified for the points?"
                options={[
                  { value: 'disqualify' as const, label: 'Disqualify' },
                  { value: 'mitigated' as const, label: 'No — grounds for mitigating found' },
                ]}
                value={value.totting}
                onChange={(totting) => onChange({ totting })}
              />
              {value.totting === 'disqualify' && (
                <Field id="driving-totting-months" label="For how long?">
                  <NumberSlider
                    id="driving-totting-months"
                    value={value.tottingMonths}
                    onChange={(tottingMonths) => onChange({ tottingMonths })}
                    min={6}
                    max={60}
                    unit="months"
                    format={formatMonths}
                    marks={[
                      { at: 12, label: 'One earlier', tone: 'start' },
                      { at: 24, label: 'More than one', tone: 'limit' },
                    ]}
                  />
                </Field>
              )}
            </>
          )}
        </>
      )}

      {anyDisqualified && (
        <>
          <h3 className="mh-sec__sub">Orders accompanying disqualification</h3>
          <TickList
            compact
            items={[
              {
                key: 'test',
                label: 'Disqualify until a driving test is passed',
                note: (
                  <>
                    Under <Law href={LAW.rtoa36.href}>{LAW.rtoa36.text}</Law>, you must have regard to the safety of road users.
                  </>
                ),
              },
              ...(drink && reduction
                ? [
                    {
                      key: 'course',
                      label: `Offer a drink-drive rehabilitation course — reducing the disqualification by ${reduction.text}`,
                      note: (
                        <>
                          Under <Law href={LAW.rtoa34A.href}>{LAW.rtoa34A.text}</Law>, the Defendant must
                          agree, and must be told now. The dates are given by the{' '}
                          <Guide href={DRINK_DRIVE_CALCULATOR}>drink-driving calculator</Guide>.
                        </>
                      ),
                    },
                  ]
                : []),
            ]}
            selected={[...(value.untilTest ? ['test'] : []), ...(value.course ? ['course'] : [])]}
            onToggle={(key) =>
              onChange(key === 'test' ? { untilTest: !value.untilTest } : { course: !value.course })
            }
          />
          {immediateDays !== null && (
            <p className="mh-hint mh-sec__after">
              Under <Law href={LAW.rtoa35A.href}>{LAW.rtoa35A.text}</Law>, with immediate custody for
              the same offence, the disqualification is extended by one-third of the custodial term
              — {formatDays(custodyExtensionDays(immediateDays), terms)} on {formatDays(immediateDays, terms)}.
            </p>
          )}
        </>
      )}
    </Section>
  )
}
