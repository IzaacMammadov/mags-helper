import Guide from './Guide'
import HoursField from './HoursField'
import Law from './Law'
import NumberSlider from './NumberSlider'
import Section, { Field, Options, Text } from './Section'
import BandShare from './BandShare'
import Notice from './Notice'
import Upcoming from './Upcoming'
import type { MatterResult, OrderAnswers } from '../caseSentence'
import type { Hours } from '../hours'
import { IMPOSITION, IMPOSITION_REQUIREMENTS } from '../guidance'
import type { SliderBand, SliderMark } from './MarkedSlider'
import {
  CURFEW_BY_LEVEL,
  daysOf,
  EXCLUSION_BY_LEVEL,
  FINE_BY_LEVEL,
  fieldsAsked,
  fits,
  mostOf,
  onlyOne,
  REQUIREMENTS,
  requirementTarget,
  UNPAID_WORK_BY_LEVEL,
  type RequirementDef,
  type RequirementId,
  type RequirementState,
  type Span,
} from '../requirements'
import { BANDS, CO_LEVEL_LABEL, CO_LEVELS, formatMonths, type CoLevel } from '../sentence'
import { CO_MAX_MONTHS, LAW } from '../sentencingLaw'

const UNPAID_WORK_BANDS = CO_LEVELS.map((level) => ({
  from: UNPAID_WORK_BY_LEVEL[level][0],
  to: UNPAID_WORK_BY_LEVEL[level][1],
  label: CO_LEVEL_LABEL[level],
}))

const CURFEW_BANDS = CO_LEVELS.map((level) => ({
  from: CURFEW_BY_LEVEL[level].weeks[0],
  to: CURFEW_BY_LEVEL[level].weeks[1],
  label: CO_LEVEL_LABEL[level],
  // Too short a stretch to hold its own name.
  raised: level === 'low',
}))
const LEVEL_BANDS: Partial<Record<RequirementId, SliderBand[]>> = { unpaidWork: UNPAID_WORK_BANDS, curfew: CURFEW_BANDS }
const EXCLUSION_MARKS: SliderMark[] = CO_LEVELS.map((level) => ({
  at: EXCLUSION_BY_LEVEL[level],
  label: CO_LEVEL_LABEL[level],
  tone: 'start',
  raised: level === 'medium',
}))
const ONLY_ONE = '(if set as only requirement for punishment)'

const NOT_SET: RequirementState = { on: false, values: {} }

/** A tick, in the conditions' idiom: the box, then what it is. */
function Tick({ on, onToggle, children }: { on: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} className="mh-cond__toggle" onClick={onToggle}>
      <span className={'mh-nsp__box' + (on ? ' mh-nsp__box--on' : '')} aria-hidden="true">
        ✓
      </span>
      <span className="mh-cond__label">{children}</span>
    </button>
  )
}

/** One requirement: a tick that opens to what the Act limits it to and what the
 * order has to say about it. */
export function Requirement({
  def,
  state,
  onChange,
  level,
  span,
  within,
}: {
  def: RequirementDef
  state: RequirementState
  onChange: (state: RequirementState) => void
  /** The level of the order, which is what the guideline's example ranges go by. */
  level: CoLevel | null
  /** The order it is part of, which nothing but unpaid work can go on after. */
  span: Span
  /** What its fields' ids begin with, where another order's requirements can be on the page too. */
  within?: string
}) {
  const set = (key: string, value: string | number | Hours[]) =>
    onChange({ ...state, values: { ...state.values, [key]: value } })
  const limited = def.limit && !(def.communityLimit && span.kind === 'suspended')
  const asked = fieldsAsked(def, state).filter((field) => !onlyOne(field, state.values, span))

  return (
    <div className={'mh-cond' + (state.on ? ' mh-cond--on' : '')}>
      <Tick
        on={state.on}
        onToggle={() => onChange({ ...state, on: !state.on })}
      >
        {def.name}
        <span className="mh-req__gist"> — {def.gist}</span>
      </Tick>
      {/* One with nothing to be set or said of it is only a tick. */}
      {state.on && (limited || asked.length > 0) && (
        <div className="mh-cond__body">
          {limited && (
            <p className="mh-hint mh-cond__note">
              {def.limit}, as per <Law href={def.cite.href}>{def.cite.text}</Law>.
            </p>
          )}

          {asked.map((field) => {
            const fieldId = requirementTarget(def.id, field.key, within)
            const value = state.values[field.key]
            const days = field.kind === 'date' ? daysOf(field, state.values, span) : null
            if (field.kind === 'tick') {
              return (
                <Tick key={field.key} on={value === 'yes'} onToggle={() => set(field.key, value === 'yes' ? '' : 'yes')}>
                  {field.label}
                </Tick>
              )
            }
            if (field.kind === 'choice') {
              return (
                <Options
                  key={field.key}
                  id={fieldId}
                  label={field.label}
                  options={field.options}
                  value={typeof value === 'string' ? value : null}
                  onChange={(next) => set(field.key, next)}
                />
              )
            }
            return (
              <div className="mh-cond__field" key={field.key}>
                <span className="mh-cond__fieldlabel" id={fieldId}>
                  {field.label}
                </span>
                {field.kind === 'number' && (
                  <NumberSlider
                    id={fieldId}
                    value={typeof value === 'number' ? value : null}
                    onChange={(n) => set(field.key, n)}
                    min={field.min}
                    max={def.id === 'curfew' && level ? field.max : mostOf(field, span)}
                    step={field.step}
                    unit={field.unit}
                    format={(n) => `${n} ${n === 1 ? field.one : field.unit}`}
                    // What the guideline suggests for each level, whichever the order is.
                    bands={(level && LEVEL_BANDS[def.id]) || undefined}
                    marks={level && def.id === 'exclusion' ? EXCLUSION_MARKS : undefined}
                    bandsNote={level && (LEVEL_BANDS[def.id] || def.id === 'exclusion') ? ONLY_ONE : undefined}
                  />
                )}
                {field.kind === 'text' && (
                  <Text
                    id={`${fieldId}-box`}
                    value={typeof value === 'string' ? value : ''}
                    onChange={(text) => set(field.key, text)}
                    placeholder={field.placeholder}
                    labelledBy={fieldId}
                  />
                )}
                {field.kind === 'date' && days && (
                  <div className="mh-when">
                    <Upcoming
                      type="date"
                      className="mh-input mh-input--compact mh-when__input"
                      from={days.from}
                      // One after the end of the order is kept, and listed as having to be shortened.
                      {...(field.to ? { to: days.to } : { max: days.to })}
                      // One within the requirement's own period is picked again where that is made shorter.
                      value={typeof value === 'string' && (!field.to || fits(field, state.values, span)) ? value : ''}
                      onChange={(day) => set(field.key, day)}
                      aria-labelledby={fieldId}
                    />
                  </div>
                )}
                {field.kind === 'hours' && (
                  <HoursField
                    labelId={fieldId}
                    value={Array.isArray(value) ? value : undefined}
                    onChange={(hours) => set(field.key, hours)}
                    overnight
                  />
                )}
                {field.kind === 'hours' && def.id === 'curfew' && level && (
                  <p className="mh-cond__levels">
                    {CO_LEVELS.map((l) => (
                      <span key={l}>
                        {CO_LEVEL_LABEL[l]}: up to {CURFEW_BY_LEVEL[l].hours} hours in any day
                      </span>
                    ))}
                    <span>{ONLY_ONE}</span>
                  </p>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** The order of requirements: a community order, with its length, or the
 * requirements of a suspended sentence order.
 *
 * Every requirement the Act allows is listed, in the order of the Act's own table,
 * so the bench works down them rather than choosing from a shortlist someone else
 * drew up. Each opens to its limits and to what the order has to specify. */
export default function OrderSection({
  kind,
  value,
  onChange,
  level,
  fined,
  fineGone,
  offences,
  only,
  span,
}: {
  kind: 'community' | 'suspended'
  value: OrderAnswers
  onChange: (patch: Partial<OrderAnswers>) => void
  /** The highest level of community order chosen among the offences. */
  level: CoLevel | null
  /** Another of the offences is fined, which stands in for a punitive requirement. */
  fined: boolean
  /** There is a fine, with it or for another offence, of which nothing is left for a Defendant of limited means. */
  fineGone: boolean
  /** What the community order is made for. */
  offences: MatterResult[]
  /** The only requirements it can have, where its guideline allows no others. */
  only: RequirementId[] | null
  /** The length of the order, or a suspended sentence order's supervision period, which its requirements run
   * within. */
  span: Span
}) {
  const community = kind === 'community'
  const made = REQUIREMENTS.filter((def) => value.requirements[def.id]?.on)
  const punitive = made.some((def) => def.punitive)
  const both = value.requirements.alcoholTreatment?.on && value.requirements.alcoholAbstinence?.on

  return (
    <Section
      id="sentence-order"
      title={community ? 'Community order' : 'Requirements of the suspended sentence order'}
      guideline={{ label: 'View overarching guideline', href: IMPOSITION }}
    >
      {community && (
        <>
          <div className="mh-gridwrap">
            <table className="mh-grid mh-sums">
              <thead>
                <tr>
                  <th scope="col">Offence</th>
                  <th scope="col">Level</th>
                  <th scope="col">Guilty plea credit</th>
                </tr>
              </thead>
              <tbody>
                {offences.map((r) => (
                  <tr key={r.matter.key}>
                    <th scope="row">
                      {r.matter.label} — {r.matter.offence.title}
                    </th>
                    <td>{r.pick?.disposal === 'community' && CO_LEVEL_LABEL[r.pick.level]}</td>
                    <td>
                      <strong>
                        {r.sentence.plea?.byType
                          ? 'Already taken into account by changing type of sentence'
                          : `${r.sentence.plea?.percent ?? 0}%`}
                      </strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {offences.length > 1 && (
            <Notice more="Otherwise, the community order requirements should be set commensurate with all of the above offences.">
              Consider whether the combination of all of the offences is so serious that only a custodial sentence
              would be appropriate for the offending.
            </Notice>
          )}
        </>
      )}
      {!community && (
        <p className="mh-hint">
          Under <Law href={LAW.s286.href}>{LAW.s286.text}</Law> and{' '}
          <Guide href={IMPOSITION_REQUIREMENTS}>Section 7 of the Imposition guideline</Guide>, a
          suspended sentence order may impose requirements, but need not: it is itself the
          punishment, so any requirements are more likely to be rehabilitative. If onerous ones
          are wanted, reconsider whether a community order is the right sentence.
        </p>
      )}

      {community && (
        <Field
          id="order-months"
          label="How long is the order to last?"
          hint={
            <>
              Under{' '}
              <Law href={LAW.s209.href}>{LAW.s209.text}</Law>, the end date must not be more than 3
              years after the order is made.
            </>
          }
        >
          <NumberSlider
            id="order-months"
            value={value.months}
            onChange={(months) => onChange({ months })}
            min={1}
            max={CO_MAX_MONTHS}
            unit="months"
            format={formatMonths}
            marks={[{ at: 12, label: '12 months', tone: 'start' }]}
          />
        </Field>
      )}

      <div className="mh-conds">
        <h3 className="mh-conds__group" id="order-requirements">Requirements</h3>

        {REQUIREMENTS.filter((def) => !only || only.includes(def.id)).map((def) => (
          <Requirement
            key={def.id}
            def={def}
            state={value.requirements[def.id] ?? NOT_SET}
            onChange={(state) => onChange({ requirements: { ...value.requirements, [def.id]: state } })}
            level={community ? level : null}
            span={span}
          />
        ))}

        {both && (
          <div className="mh-notice mh-cd__stop" role="alert" id="order-alcohol">
            <p className="mh-notice__title">
              <span aria-hidden="true">⚠</span>
              <span>
                An alcohol treatment requirement and an alcohol abstinence and monitoring
                requirement cannot be imposed together.
              </span>
            </p>
          </div>
        )}

        {/* s.208(10): the punitive element, or what stands in for it. */}
        {community && made.length > 0 && !punitive && (
          <div className="mh-notice mh-orderfine" role="status" id="order-punishment">
            <p className="mh-notice__title">
              <span aria-hidden="true">⚠</span>
              <span>No requirement is yet imposed for the purpose of punishment.</span>
            </p>
            <p>
              Under <Law href={LAW.s208_10.href}>{LAW.s208_10.text}</Law>, the order “must include at
              least one community order requirement imposed for the purpose of punishment”, unless you also impose a fine or there are exceptional circumstances which would make
              both unjust.
              {(fined || value.fine) && !fineGone && <> A fine is being imposed, so the order may stand as it is.</>}
            </p>
            {!fined && (
              <Options
                id="order-fine"
                label="Impose a fine"
                options={CO_LEVELS.map((l) => ({
                  value: FINE_BY_LEVEL[l],
                  label: `Band ${FINE_BY_LEVEL[l]} Fine (${CO_LEVEL_LABEL[l]})`,
                }))}
                value={value.fine ?? null}
                // Pressed again, there is none.
                onChange={(fine) => onChange({ fine: value.fine === fine ? null : fine, finePercent: null, noPunishment: false })}
              />
            )}
            {!fined && value.fine && (
              <BandShare
                id="order-fine-percent"
                band={value.fine}
                percent={value.finePercent ?? BANDS[value.fine].start}
                onChange={(finePercent) => onChange({ finePercent })}
              />
            )}
            {(!fined || fineGone) && (
              <Tick
                on={value.noPunishment}
                onToggle={() => onChange({ noPunishment: !value.noPunishment, fine: null, finePercent: null })}
              >
                Exceptional circumstances make it unjust to impose either a requirement for
                punishment or a fine
              </Tick>
            )}
          </div>
        )}

      </div>
    </Section>
  )
}
