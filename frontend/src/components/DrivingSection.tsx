import DisqualificationPeriod from './DisqualificationPeriod'
import Law from './Law'
import Notice from './Notice'
import NumberSlider from './NumberSlider'
import Section, { Field, Options, Text, YesNo } from './Section'
import TickList from './TickList'
import { listed } from '../committal'
import {
  daysSaid,
  extensionFraction,
  GROUNDS,
  MOST_POINTS,
  NOT_GIVEN,
  picked,
  testName,
  type Because,
  type DrivingAnswers,
  type Licence,
  type LicenceGiven,
  type LicenceResult,
  type Reason,
} from '../driving'
import { DRIVING_DISQUALIFICATION } from '../guidance'
import { LAW } from '../sentencingLaw'

/** Why the usual consequences do not follow: ticked, or in words where it is none of those. */
function Reasons({
  id,
  label,
  reasons,
  placeholder,
  value,
  onChange,
}: {
  id: string
  label: string
  reasons: Reason[]
  placeholder: string
  value: Because
  onChange: (value: Because) => void
}) {
  const chosen = picked(value, reasons)
  return (
    <Field id={id} label={label}>
      {reasons.length > 0 && (
        <TickList
          compact
          labelledBy={id}
          items={reasons.map((r) => ({ key: r.value, label: r.label }))}
          selected={chosen}
          onToggle={(key) => onChange({ ...value, why: chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key] })}
        />
      )}
      {(reasons.length === 0 || chosen.includes('other')) && (
        <Text
          id={`${id}-other`}
          value={value.other ?? ''}
          onChange={(other) => onChange({ ...value, other })}
          placeholder={placeholder}
          labelledBy={id}
        />
      )}
    </Field>
  )
}

/** How many times the Defendant was disqualified before, which can raise the least there has to be. */
function EarlierBans({
  before = 'this offence',
  value,
  onChange,
}: {
  before?: string
  value: DrivingAnswers
  onChange: (patch: Partial<DrivingAnswers>) => void
}) {
  return (
    <Options
      id="driving-bans"
      label={`How many disqualifications of 56 days or more were imposed in the 3 years before ${before}?`}
      options={[
        { value: '0' as const, label: 'None' },
        { value: '1' as const, label: 'One' },
        { value: '2' as const, label: 'Two or more' },
      ]}
      value={value.bans === null || value.bans === undefined ? null : (String(value.bans) as '0' | '1' | '2')}
      onChange={(bans) => onChange({ bans: Number(bans) as 0 | 1 | 2 })}
    />
  )
}

/** One offence: what is done about the licence for it, and how much. */
function Offence({
  result,
  value,
  onChange,
}: {
  result: LicenceResult
  value: DrivingAnswers
  onChange: (patch: Partial<DrivingAnswers>) => void
}) {
  const { matter, rule, given, obligatory, action, guideline, limits, reasons } = result
  const id = `driving-${matter.key}`
  const set = (patch: Partial<LicenceGiven>) =>
    onChange({ matters: { ...value.matters, [matter.key]: { ...NOT_GIVEN, ...value.matters[matter.key], ...patch } } })
  const [low, high] = rule.points ?? [0, 0]
  const range = guideline?.points
  const least = result.least ?? rule.least
  return (
    <div className="mh-sec__row">
      {result.asksAgain && (
        <YesNo
          id={`${id}-again`}
          label={`${matter.label} — was the Defendant convicted of using a vehicle in a dangerous condition in the 3 years before this offence?`}
          value={given.again ?? null}
          onChange={(again) => set({ again })}
        />
      )}
      {!(result.asksAgain && (given.again ?? null) === null) && (
        <Options
          id={id}
          label={`${matter.label} — ${matter.offence.title}`}
          hint={
            (guideline || obligatory) && (
              <>
                {guideline && <>The guideline gives: {guideline.text}. </>}
                {obligatory && least && <>Disqualification is obligatory, for not less than {least} months.</>}
              </>
            )
          }
          options={result.actions}
          // However many there are, so that each offence is laid out as the next.
          under
          value={action}
          onChange={(next) => set({ action: next })}
        />
      )}
      {action === 'points' && low < high && (
        <Field id={`${id}-points`} label="How many points?">
          <NumberSlider
            id={`${id}-points`}
            value={result.points}
            onChange={(points) => set({ points })}
            min={low}
            max={high}
            unit="points"
            format={(n) => `${n} points`}
            band={range && range[0] < range[1] && range[1] - range[0] < high - low ? { from: range[0], to: range[1], label: 'Guideline' } : null}
            marks={range && range[0] === range[1] ? [{ at: range[0], label: 'Guideline', tone: 'start' }] : []}
          />
        </Field>
      )}
      {result.asksTenYears && (
        <YesNo
          id="driving-ten-years"
          label="Was the Defendant convicted of drink or drug driving, or failing to provide a specimen when driving, in the 10 years before this offence?"
          value={value.tenYears ?? null}
          onChange={(tenYears) => onChange({ tenYears })}
        />
      )}
      {result.asksBans && <EarlierBans value={value} onChange={onChange} />}
      {limits && (
        <Field id={`${id}-term`} label="For how long?">
          <DisqualificationPeriod
            id={`${id}-term`}
            value={result.ban?.term ?? null}
            onChange={(term) => set({ term })}
            limits={limits}
            guideline={action === 'disqualify' && !guideline?.adds ? guideline?.period : null}
          />
        </Field>
      )}
      {reasons && !(action === 'shorter' && !limits) && (
        <Reasons
          id={`${id}-why`}
          label="What are the special reasons?"
          reasons={reasons}
          placeholder="e.g. a police officer asked for the vehicle to be moved"
          value={given}
          onChange={set}
        />
      )}
    </div>
  )
}

/** The licence, for every offence the law gives a power or a duty over it: points or disqualification on each, then
 * what the points come to with those already on the licence, and what follows a disqualification — the course that
 * can shorten it, the test that is to be passed after it, the extension custody adds to it.
 *
 * What there is to ask, and what of it is still open, is worked out in one place: see assessLicence. */
export default function DrivingSection({
  licence,
  value,
  onChange,
  custodyBeside,
}: {
  /** Of at least one offence: the section is not shown without one. */
  licence: Licence
  value: DrivingAnswers
  onChange: (patch: Partial<DrivingAnswers>) => void
  /** Immediate custody is imposed, whatever it is for. */
  custodyBeside: boolean
}) {
  const { results, totting, clash, test, course, extensions } = licence
  const labelOf = (key: string) => results.find((r) => r.matter.key === key)?.matter.label ?? ''
  const same = (round: number, left: string[], keys: string[]) =>
    onChange({ occasions: [...(value.occasions ?? []).slice(0, round), { of: left, same: left.filter((k) => keys.includes(k)) }] })
  const tottingLeast = totting?.least ?? null

  return (
    <Section
      id="sentence-driving"
      title="Driving"
      guideline={{ label: 'View overarching guideline', href: DRIVING_DISQUALIFICATION }}
    >
      <p className="mh-hint">
        {licence.endorsable ? (
          <>
            Under <Law href={LAW.rtoa44.href}>{LAW.rtoa44.text}</Law> and{' '}
            <Law href={LAW.rtoa34.href}>{LAW.rtoa34.text}</Law>, you must{' '}
            {licence.must === 'all'
              ? 'endorse the licence and disqualify, unless there are special reasons not to.'
              : `endorse the licence unless there are special reasons not to, and may ${licence.must === 'some' ? 'or must ' : ''}disqualify.`}{' '}
            A reduction for a guilty plea does not apply to points or disqualification.
          </>
        ) : (
          <>
            Under <Law href={LAW.rtoa34.href}>{LAW.rtoa34.text}</Law>, you may disqualify.
          </>
        )}
      </p>

      {results.map((r) => (
        <Offence key={r.matter.key} result={r} value={value} onChange={onChange} />
      ))}

      {licence.occasions.map(({ left, same: ticked }, i) =>
        left.length === 2 ? (
          <YesNo
            key={i}
            id={`driving-occasion-${i}`}
            label={`Were ${listed(left.map(labelOf))} committed on the same occasion?`}
            value={ticked && ticked.length !== 1 ? ticked.length === 2 : null}
            onChange={(yes) => same(i, left, yes ? left : [])}
          />
        ) : (
          <Field
            key={i}
            id={`driving-occasion-${i}`}
            label={i === 0 ? 'Which of these were committed on the same occasion?' : 'Which of the others were committed on the same occasion?'}
          >
            <TickList
              compact
              labelledBy={`driving-occasion-${i}`}
              items={left.map((key) => ({ key, label: `${labelOf(key)} — ${results.find((r) => r.matter.key === key)?.matter.offence.title}` }))}
              none={{ key: 'none', label: 'None of them' }}
              selected={ticked?.length === 0 ? ['none'] : (ticked ?? [])}
              onToggle={(key) =>
                same(
                  i,
                  left,
                  key === 'none' ? [] : ticked?.includes(key) ? ticked.filter((k) => k !== key) : [...(ticked ?? []), key],
                )
              }
            />
          </Field>
        ),
      )}

      {licence.asksExisting && (
        <Field
          id="driving-existing"
          label="How many points already on the licence are to be taken into account?"
          hint={`Points for offences committed within three years of ${results.length > 1 ? 'these' : 'this one'}.`}
        >
          <NumberSlider
            id="driving-existing"
            value={value.existingPoints}
            onChange={(existingPoints) => onChange({ existingPoints })}
            min={0}
            max={MOST_POINTS}
            unit="points"
            format={(n) => (n === 0 ? 'None' : `${n} ${n === 1 ? 'point' : 'points'}`)}
          />
        </Field>
      )}

      {(totting?.asksBans || clash?.asksBans) && (
        <EarlierBans before={results.length > 1 ? 'the latest offence' : undefined} value={value} onChange={onChange} />
      )}

      {clash && clash.least !== null && (
        <Notice>
          Points for {listed(clash.labels)} would bring the total to {clash.atLeast && 'at least '}
          {clash.total}: endorse with points unless the disqualification is to be longer than {clash.least} months.
        </Notice>
      )}

      {totting && tottingLeast !== null && (
        <>
          <Notice
            more={
              <>
                Under <Law href={LAW.rtoa35.href}>{LAW.rtoa35.text}</Law>, hardship is a ground for mitigating this only if it
                is exceptional.
              </>
            }
          >
            The points come to {licence.total}: you must disqualify for at least {tottingLeast} months.
          </Notice>
          <Options
            id="driving-totting"
            label="Is the Defendant disqualified for the points?"
            under
            options={[
              { value: 'disqualify' as const, label: 'Disqualify' },
              { value: 'shorter' as const, label: 'Disqualify for a shorter period — grounds for mitigating found' },
              { value: 'mitigated' as const, label: 'Do not disqualify — grounds for mitigating found' },
            ]}
            value={totting.action}
            onChange={(action) => onChange({ totting: action })}
          />
          {totting.limits && (
            <Field id="driving-totting-term" label="For how long?">
              <DisqualificationPeriod
                key={totting.action}
                id="driving-totting-term"
                value={totting.ban?.term ?? null}
                onChange={(tottingTerm) => onChange({ tottingTerm })}
                limits={totting.limits}
              />
            </Field>
          )}
          {totting.action && totting.action !== 'disqualify' && (
            <Reasons
              id="driving-totting-why"
              label="What are the grounds for mitigating?"
              reasons={GROUNDS}
              placeholder="e.g. a family business would have to close"
              value={value.tottingBecause ?? {}}
              onChange={(tottingBecause) => onChange({ tottingBecause })}
            />
          )}
        </>
      )}

      {(test || course) && (
        <>
          <h3 className="mh-sec__sub">Orders accompanying disqualification</h3>
          {test?.must && (
            <p className="mh-said">
              Under <Law href={LAW.rtoa36.href}>{LAW.rtoa36.text}</Law>, the Defendant must also be disqualified until{' '}
              {testName(test.kind)} is passed.
            </p>
          )}
          {(course || (test && !test.must)) && (
            <TickList
              compact
              items={[
                ...(test && !test.must
                  ? [
                      {
                        key: 'test',
                        label: `Disqualify until ${testName(test.kind)} is passed`,
                        note: (
                          <>
                            Under <Law href={LAW.rtoa36.href}>{LAW.rtoa36.text}</Law>, you must have regard to the safety of road users.
                          </>
                        ),
                      },
                    ]
                  : []),
                ...(course
                  ? [
                      {
                        key: 'course',
                        label: `Offer a drink-drive rehabilitation course — reducing the disqualification by ${course.text}`,
                        note: (
                          <>
                            Under <Law href={LAW.rtoa34A.href}>{LAW.rtoa34A.text}</Law>, the Defendant must agree, and must be told now.
                          </>
                        ),
                      },
                    ]
                  : []),
              ]}
              selected={[...(test?.on && !test.must ? ['test'] : []), ...(course?.on ? ['course'] : [])]}
              onToggle={(key) => onChange(key === 'test' ? { untilTest: !value.untilTest } : { course: !value.course })}
            />
          )}
        </>
      )}

      {[false, true].map((half) => {
        const of = extensions.filter((e) => e.half === half)
        return (
          of.length > 0 && (
            <p className="mh-hint mh-sec__after" key={String(half)}>
              Under <Law href={LAW.rtoa35A.href}>{LAW.rtoa35A.text}</Law>, with immediate custody for the same offence, the
              disqualification is extended by {extensionFraction(half)} of the custodial term —{' '}
              {listed(of.map((e) => `${daysSaid(e.days)} on ${e.custody}${extensions.length > 1 ? ` for ${e.label}` : ''}`))}.
            </p>
          )
        )
      })}
      {licence.longest && custodyBeside && extensions.length === 0 && (
        <p className="mh-hint mh-sec__after">
          Under <Law href={LAW.rtoa35B.href}>{LAW.rtoa35B.text}</Law>, take the time to be spent in custody for another offence into
          account in the period.
        </p>
      )}
    </Section>
  )
}
