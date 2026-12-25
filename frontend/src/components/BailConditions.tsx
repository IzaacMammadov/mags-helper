import { Fragment, useState } from 'react'
import BailIcon, { type BailIconName } from './BailIcon'
import { Ask, Cited, NONE, SELECT_ALL } from './BailQuestions'
import HoursField from './HoursField'
import { Adds } from './Icons'
import PartFields from './PartFields'
import Prospect, { type AtStake } from './Prospect'
import StationField from './StationField'
import TickList from './TickList'
import Listed from './Listed'
import Typed from './Typed'
import { LAW } from '../bailLaw'
import { appointmentParts } from '../bailParts'
import {
  apart,
  askedPurposes,
  conditionOf,
  entriesOf,
  entryParts,
  fieldId,
  immediateCustody,
  NO_CONDITIONS,
  NO_EXCEPTION,
  noneNecessary,
  MEANS,
  listedOf,
  monitorable,
  monitoringQuestion,
  monitoringSteps,
  OTHER_MEANS,
  otherId,
  PURPOSES,
  purposesOf,
  REQUIREMENTS,
  SECURITY,
  SURETY,
  withNone,
  type ConditionDef,
  type Conditions,
  type ConditionState,
  type Entry,
  type Exception,
  type MonitoringContext,
  type Purpose,
  type ConditionLine,
} from '../bailConditions'

/** The DOM id of the conditions, for the list of what is still missing. */
export const CONDITIONS_TARGET = 'bail-conditions'

/** The particulars of a condition, typed in. */
function Particulars({
  id,
  label,
  placeholder,
  value,
  onChange,
  focused = false,
  onEnter,
}: {
  id: string
  label: string
  placeholder: string
  /** Ready to be typed in as it appears. */
  focused?: boolean
  onEnter?: () => void
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="mh-cond__field">
      <span className="mh-cond__fieldlabel" id={id}>
        {label}
      </span>
      <Typed
        className="mh-input mh-input--compact"
        value={value}
        placeholder={placeholder}
        onChange={onChange}
        autoFocus={focused}
        onEnter={onEnter}
      />
    </label>
  )
}

/** What a requirement is necessary for. Any number, but at least one: a requirement
 * that is necessary for none of these cannot be imposed under section 3(6) at all. */
function Purposes({
  id,
  risks,
  always = false,
  value,
  onChange,
}: {
  id: string
  /** Asked even where there is one answer. */
  always?: boolean
  /** The risks found, which are all it can be necessary for. */
  risks: Purpose[]
  value: Purpose[]
  onChange: (purposes: Purpose[]) => void
}) {
  // One risk alone leaves nothing to ask.
  if (risks.length === 1 && !always) return null
  return (
    <div className="mh-cond__field">
      <span className="mh-cond__fieldlabel" id={id}>
        Necessary for
      </span>
      <div className="mh-chips" role="group" aria-label="Necessary for">
        {PURPOSES.filter((p) => risks.includes(p.value)).map((p) => {
          const on = value.includes(p.value)
          return (
            <button
              type="button"
              key={p.value}
              role="checkbox"
              aria-checked={on}
              title={`Section 3(6)${p.clause} of the Bail Act 1976: ${p.full}`}
              className={'mh-chip' + (on ? ' mh-chip--on' : '')}
              onClick={() =>
                onChange(on ? value.filter((v) => v !== p.value) : [...value, p.value])
              }
            >
              {p.short}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** A chosen condition, beneath the tiles it was chosen from: what it is, and what it needs. */
function Panel({
  icon,
  label,
  onRemove,
  children,
}: {
  icon: BailIconName
  label: string
  /** Not where the Act makes it a condition. */
  onRemove?: () => void
  /** What there is to say of it, where there is anything. */
  children?: React.ReactNode
}) {
  return (
    <div className={'mh-condpanel' + (children ? '' : ' mh-condpanel--bare')}>
      <div className="mh-condpanel__head">
        <span className="mh-condpanel__icon">
          <BailIcon name={icon} />
        </span>
        <span className="mh-condpanel__label">{label}</span>
        {onRemove ? (
          <button type="button" className="mh-remove" onClick={onRemove}>
            Remove
          </button>
        ) : (
          <span className="mh-condpanel__icon">
            <BailIcon name="lock" />
          </span>
        )}
      </div>
      {children && <div className="mh-condpanel__body">{children}</div>}
    </div>
  )
}

/** The conditions the Act imposes, set out as those chosen are but not to be taken away. */
export function CompulsoryConditions({ lines }: { lines: ConditionLine[] }) {
  return lines.map((line) => <Panel key={line.key} icon={line.key as BailIconName} label={line.text} />)
}

/** Contact allowed with somebody all the same: how, through whom and about what. */
function Except({
  id,
  value,
  onChange,
}: {
  id: string
  value: Exception
  onChange: (value: Exception) => void
}) {
  const set = (next: Partial<Exception>) => onChange({ ...value, ...next })
  return (
    <>
      <TickList
        compact
        items={[{ key: 'except', label: <span id={fieldId(id, 'except')}>... except for:</span> }]}
        selected={value.on ? ['except'] : []}
        onToggle={() => set({ on: !value.on })}
      />
      {value.on && (
        <>
          <div className="mh-cond__field">
            <span className="mh-cond__fieldlabel" id={`bail-${id}-means`}>
              Only via the following forms of communication (optional)
            </span>
            <div className="mh-chips" role="group" aria-labelledby={`bail-${id}-means`}>
              {MEANS.map((m) => {
                const on = value.means.includes(m.value)
                return (
                  <button
                    type="button"
                    key={m.value}
                    role="checkbox"
                    aria-checked={on}
                    className={'mh-chip' + (on ? ' mh-chip--on' : '')}
                    onClick={() =>
                      set({ means: on ? value.means.filter((v) => v !== m.value) : [...value.means, m.value] })
                    }
                  >
                    {m.label}
                  </button>
                )
              })}
            </div>
          </div>
          {value.means.includes(OTHER_MEANS) && (
            <Particulars
              id={fieldId(id, 'other')}
              label="Other form of communication"
              placeholder="e.g. a co-parenting app"
              value={value.other}
              onChange={(other) => set({ other })}
            />
          )}
          <Listed
            id={`bail-${id}-through`}
            label="Only indirectly via the following intermediaries (optional)"
            placeholder="e.g. Sarah Jones, or a solicitor"
            add="+ Add another intermediary"
            value={listedOf(value, 'intermediaries')}
            onChange={(intermediaries) => set({ intermediaries, through: undefined })}
          />
          <Listed
            id={`bail-${id}-about`}
            label="Only about the following topics of communication (optional)"
            placeholder="e.g. arrangements for seeing their children"
            add="+ Add another topic"
            value={listedOf(value, 'topics')}
            onChange={(topics) => set({ topics, about: undefined })}
          />
        </>
      )}
    </>
  )
}

/** A condition that may be imposed several times over: each of its own, added one at a time. */
function Several({
  def,
  state,
  risks,
  onChange,
}: {
  def: ConditionDef
  state: ConditionState
  risks: Purpose[]
  /** Told which of them was taken away, where one was. */
  onChange: (state: ConditionState, gone?: number) => void
}) {
  const entries = entriesOf(state)
  // The one just added, to be typed in at once.
  const [added, setAdded] = useState<number | null>(null)
  const keep = (next: Entry[], gone?: number) =>
    onChange({ ...state, detail: '', purposes: [], people: undefined, entries: next }, gone)
  const change = (i: number, next: Partial<Entry>) =>
    keep(apart(entries.map((p, n) => (n === i ? { ...p, ...next } : p)), i))
  const add = () => {
    setAdded(entries.length)
    keep([...entries, { name: '', purposes: [] }])
  }
  const remove = (i: number) => {
    setAdded(null)
    if (entries.length > 1) keep(
        entries.filter((_, n) => n !== i),
        i,
      )
    // With none left there is no such condition.
    else onChange({ ...state, on: false, detail: '', purposes: [], people: undefined, entries: [] }, i)
  }
  return (
    <>
      {entries.map((entry, i) => (
        <Panel key={i} icon={def.id as BailIconName} label={def.each!.label} onRemove={() => remove(i)}>
          {def.parts ? (
            <PartFields
              id={`bail-${def.id}-${i}`}
              defs={appointmentParts(entries.filter((_, n) => n !== i).map(entryParts), entryParts(entry))}
              value={entryParts(entry)}
              onChange={(parts) => change(i, { name: '', parts })}
            />
          ) : (
            <Particulars
              id={fieldId(`${def.id}-${i}`, 'detail')}
              label={def.detailLabel!}
              placeholder={def.placeholder ?? ''}
              value={entry.name}
              onChange={(name) => change(i, { name })}
              focused={added === i}
              onEnter={() => {
                if (i === entries.length - 1 && entry.name.trim()) add()
              }}
            />
          )}
          {def.each!.except && (
            <Except
              id={`${def.id}-${i}`}
              value={entry.except ?? NO_EXCEPTION}
              onChange={(except) => change(i, { except })}
            />
          )}
          <Purposes
            id={fieldId(`${def.id}-${i}`, 'purposes')}
            risks={risks}
            value={purposesOf(entry, risks)}
            onChange={(purposes) => change(i, { purposes })}
          />
          {i === entries.length - 1 && (
            <button type="button" className="mh-clear mh-cond__more" onClick={add}>
              <Adds>{def.each!.add}</Adds>
            </button>
          )}
        </Panel>
      ))}
    </>
  )
}

/** Whether bail could be refused at all, set above the question whether it would be: it is the
 * court's to decide where there is no right to bail, and otherwise only where an exception to
 * the right is made out. */
function RightToBail({ right }: { right: MonitoringContext['right'] }) {
  if (!right) {
    return (
      <div className="mh-notice" role="status">
        <p className="mh-notice__title">
          <span aria-hidden="true">⚠</span>
          <span>The Defendant has no general right to bail.</span>
        </p>
        <p>Whether to grant bail is entirely at your discretion.</p>
      </div>
    )
  }
  return (
    <div className="mh-notice mh-cd__proceed" role="status">
      <p className="mh-notice__title">
        <span aria-hidden="true">✓</span>
        <span>The Defendant has the general right to bail.</span>
      </p>
      <p>
        Under <Cited cite={LAW.s4} />, bail must be granted unless an exception in{' '}
        <Cited cite={LAW.sch1} /> applies.
        {right.found.length > 0 &&
          ` You have found that ${right.found.length > 1 ? 'these exceptions apply' : 'this exception applies'}:`}
      </p>
      {right.found.length > 0 && (
        <ul className="mh-stake__points">
          {right.found.map((g) => (
            <li key={g.key}>
              Under <Cited cite={g.cite} />, {g.text}.
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** The conditions of bail, set out as section 3 allows them.
 *
 * Every kind the Act permits is here, and nothing it does not: sureties, security,
 * the requirements of subsection (6) with what each is necessary for, and electronic
 * monitoring of them with the conditions the Act sets for it. */
export default function BailConditions({
  conditions,
  onChange,
  compulsory,
  risks,
  monitoring: context,
  stake,
}: {
  conditions: Conditions
  onChange: (conditions: Conditions) => void
  /** What the Act makes a condition whatever is chosen. */
  compulsory: ConditionLine[]
  /** The risks found, which the conditions are to answer. */
  risks: Purpose[]
  monitoring: MonitoringContext
  stake: AtStake
}) {
  const set = (id: string, state: ConditionState) =>
    onChange({ ...conditions, none: false, items: { ...conditions.items, [id]: state } })

  function addOther() {
    const id = otherId(conditions.nextOther)
    onChange({
      ...conditions,
      none: false,
      others: [...conditions.others, conditions.nextOther],
      nextOther: conditions.nextOther + 1,
      items: { ...conditions.items, [id]: { on: true, detail: '', purposes: [] } },
    })
  }

  const { monitoring } = conditions

  /** One of several changed. Where one was taken away, those after it move up, and what is
   * monitored moves with them. */
  function setSeveral(id: string, state: ConditionState, gone?: number) {
    const monitors = monitoring.monitors?.flatMap((key) => {
      const n = gone !== undefined && key.startsWith(`${id}-`) ? Number(key.slice(id.length + 1)) : -1
      if (gone === undefined || n < gone) return [key]
      return n === gone ? [] : [`${id}-${n - 1}`]
    })
    onChange({
      ...conditions,
      none: false,
      items: { ...conditions.items, [id]: state },
      monitoring: { ...monitoring, monitors },
    })
  }

  /** Takes a condition away with everything typed for it. */
  function remove(id: string) {
    const { [id]: _gone, ...items } = conditions.items
    onChange({
      ...conditions,
      items,
      hostelRules: id === 'residence' ? false : conditions.hostelRules,
      monitoring: { ...monitoring, monitors: monitoring.monitors?.filter((key) => key !== id) },
    })
  }

  function removeOther(n: number) {
    const { [otherId(n)]: _gone, ...items } = conditions.items
    onChange({
      ...conditions,
      others: conditions.others.filter((o) => o !== n),
      items,
      monitoring: { ...monitoring, monitors: monitoring.monitors?.filter((key) => key !== otherId(n)) },
    })
  }

  const setMonitoring = (next: Partial<typeof monitoring>) =>
    onChange({ ...conditions, monitoring: { ...monitoring, ...next } })
  const imposed = (key: string) => compulsory.some((line) => line.key === key)
  const toMonitor = monitorable(conditions, { drugs: imposed('drugs'), examination: imposed('examination') })
  const unmonitored = monitoring.on === true && toMonitor.length === 0
  const immediate = immediateCustody(monitoring, context)
  const { asked: steps, allowed, last, barred, under } = monitoringSteps(monitoring, context)
  /** Tiles to choose conditions from, and beneath them a panel for each one chosen. */
  const group = (defs: ConditionDef[], labelledBy: string) => (
    <>
      <TickList
        labelledBy={labelledBy}
        items={defs.map((def) => ({
          key: def.id,
          label: def.label,
          icon: <BailIcon name={def.id as BailIconName} />,
        }))}
        add={{ label: '+ Add a different requirement', onAdd: addOther }}
        none={{ key: NONE, label: noneNecessary(compulsory.length > 0) }}
        selected={
          conditions.none
            ? [NONE]
            : defs.filter((def) => conditionOf(conditions, def.id).on).map((def) => def.id)
        }
        onToggle={(id) => {
          if (id === NONE) return onChange(withNone(conditions))
          const state = conditionOf(conditions, id)
          set(id, { ...state, on: !state.on })
        }}
      />
      <CompulsoryConditions lines={compulsory} />
      {defs
        .filter((def) => conditionOf(conditions, def.id).on)
        .map((def) => {
          const state = conditionOf(conditions, def.id)
          if (def.each) {
            return (
              <Several
                key={def.id}
                def={def}
                state={state}
                risks={risks}
                onChange={(next, gone) => setSeveral(def.id, next, gone)}
              />
            )
          }
          return (
            <Panel
              key={def.id}
              icon={def.id as BailIconName}
              label={def.label}
              onRemove={() => remove(def.id)}
            >
              {def.station && (
                <StationField
                  id={`${fieldId(def.id, 'station')}-box`}
                  labelId={fieldId(def.id, 'station')}
                  label={def.station.label}
                  placeholder={def.station.placeholder}
                  value={state.station ?? ''}
                  onChange={(station) => set(def.id, { ...state, station })}
                />
              )}
              {def.parts && (
                <PartFields
                  id={`bail-${def.id}`}
                  defs={def.parts}
                  value={state.parts ?? {}}
                  onChange={(parts) => set(def.id, { ...state, parts })}
                />
              )}
              {def.detailLabel && (
                <Particulars
                  id={fieldId(def.id, 'detail')}
                  label={def.detailLabel}
                  placeholder={def.placeholder ?? ''}
                  value={state.detail}
                  onChange={(detail) => set(def.id, { ...state, detail })}
                />
              )}
              {def.hours && (
                <div className="mh-cond__field">
                  <span className="mh-cond__fieldlabel" id={fieldId(def.id, 'hours')}>
                    {def.hours.label}
                  </span>
                  <HoursField
                    labelId={fieldId(def.id, 'hours')}
                    value={state.hours}
                    onChange={(hours) => set(def.id, { ...state, hours })}
                    overnight={def.hours.overnight}
                    single={def.hours.single}
                  />
                </div>
              )}
              {def.id === 'residence' && (
                <TickList
                  compact
                  items={[
                    {
                      key: 'rules',
                      label: '... and also comply with the rules of the hostel.',
                    },
                  ]}
                  selected={conditions.hostelRules ? ['rules'] : []}
                  onToggle={() => onChange({ ...conditions, hostelRules: !conditions.hostelRules })}
                />
              )}
              {REQUIREMENTS.includes(def) ? (
                <Purposes
                  id={fieldId(def.id, 'purposes')}
                  risks={risks}
                  value={purposesOf(state, risks)}
                  onChange={(next) => set(def.id, { ...state, purposes: next })}
                />
              ) : (
                <Purposes
                  id={fieldId(def.id, 'purposes')}
                  always
                  risks={risks}
                  value={askedPurposes(state, risks)}
                  onChange={(next) => set(def.id, { ...state, purposes: next })}
                />
              )}
            </Panel>
          )
        })}
    </>
  )

  return (
    <div className="mh-conds" id={CONDITIONS_TARGET}>
      <p className="mh-label" id="bail-requirements-label">
        Under <Cited cite={LAW.s3_6} />, what conditions are necessary to ensure against these
        risks:
      </p>
      <p className="mh-hint">{SELECT_ALL}</p>
      {group([...REQUIREMENTS, SURETY, SECURITY], 'bail-requirements-label')}
      {conditions.others.map((n) => {
        const state = conditionOf(conditions, otherId(n))
        return (
          <Panel key={n} icon="other" label="Different requirement" onRemove={() => removeOther(n)}>
            <Particulars
              id={fieldId(otherId(n), 'detail')}
              label="Specify the requirement"
              placeholder="e.g. Not to sit in the front seat of any motor vehicle"
              value={state.detail}
              onChange={(detail) => set(otherId(n), { ...state, detail })}
            />
            <Purposes
              id={fieldId(otherId(n), 'purposes')}
              risks={risks}
              value={purposesOf(state, risks)}
              onChange={(purposes) => set(otherId(n), { ...state, purposes })}
            />
          </Panel>
        )
      })}

      <Ask
        id="monitoring"
        question="Do you wish to order Electronic Monitoring of Bail Conditions?"
        value={monitoring.on === null ? null : monitoring.on ? 'yes' : 'no'}
        onChange={(v) => setMonitoring({ on: v === 'yes' })}
      />
      {unmonitored && (
        <div className="mh-notice" role="status" id="bail-monitoring-nothing">
          <p className="mh-notice__title">
            <span aria-hidden="true">⚠</span>
            <span>Electronic monitoring requires another condition of bail.</span>
          </p>
          <p>
            Under <Cited cite={LAW.s3_6ZAB} />, electronic monitoring is imposed to secure
            compliance with another requirement imposed as a condition of bail.
          </p>
        </div>
      )}
      {monitoring.on && !unmonitored && (
        <Panel
          icon="monitoring"
          label="Electronic monitoring"
          onRemove={() => onChange({ ...conditions, monitoring: { ...NO_CONDITIONS.monitoring, on: false } })}
        >
            {/* One condition alone leaves nothing to choose. */}
            {toMonitor.length > 1 && (
              <div className="mh-cond__field">
                <span className="mh-cond__fieldlabel" id={fieldId('monitoring', 'monitors')}>
                  What conditions should the electronic monitoring track:
                </span>
                <span className="mh-hint">{SELECT_ALL}</span>
                <TickList
                  compact
                  labelledBy={fieldId('monitoring', 'monitors')}
                  items={toMonitor}
                  selected={monitoring.monitors ?? []}
                  onToggle={(key) => {
                    const now = monitoring.monitors ?? []
                    setMonitoring({ monitors: now.includes(key) ? now.filter((k) => k !== key) : [...now, key] })
                  }}
                />
              </div>
            )}

            {steps.map((step, i) => (
              <Fragment key={step}>
                {i === last && !context.exceptional && <RightToBail right={context.right} />}
                {step === 'immediate' && <Prospect stake={stake} />}
                <Ask
                  id={`monitoring-${step}`}
                  question={monitoringQuestion(step, context)}
                  options={
                    step === 'without'
                      ? [
                          { value: 'grant', label: 'Would still grant bail' },
                          { value: 'remand', label: 'Would remand to custody' },
                        ]
                      : undefined
                  }
                  value={
                    step === 'immediate'
                      ? immediate
                      : step === 'suspended' || step === 'without'
                        ? (monitoring[step] ?? null)
                        : (monitoring.answers?.[step] ?? null)
                  }
                  onChange={(v) =>
                    setMonitoring(
                      step === 'immediate' || step === 'suspended' || step === 'without'
                        ? { [step]: v }
                        : { answers: { ...monitoring.answers, [step]: v as 'yes' | 'no' } },
                    )
                  }
                />
              </Fragment>
            ))}

            {/* With no exception left to ask about, the right to bail is all there is to say. */}
            {last === steps.length && !context.exceptional && <RightToBail right={context.right} />}
            {under && (
              <div className="mh-notice mh-cd__proceed" role="status">
                <p className="mh-notice__title">
                  <span aria-hidden="true">✓</span>
                  <span>
                    Under <Cited cite={under} />, you can order electronic monitoring as a bail condition.
                  </span>
                </p>
              </div>
            )}
            {allowed === false && (
              <div className="mh-notice" role="status">
                <p className="mh-notice__title">
                  <span aria-hidden="true">⚠</span>
                  <span>Electronic monitoring cannot be imposed.</span>
                </p>
                {barred && (
                  <p>
                    No exception to the right to bail applies, so the Defendant would have to be granted
                    bail without it.
                  </p>
                )}
                {immediate === 'no' && monitoring.suspended === 'yes' ? (
                  <p>
                    Under <Cited cite={LAW.s3AAB} />, where there is a real prospect of a suspended
                    custodial sentence, electronic monitoring may be imposed only if one of the
                    conditions asked about above is met.
                  </p>
                ) : (
                  <p>
                    Under <Cited cite={LAW.s3AB} />, where there is{' '}
                    {immediate === 'yes'
                      ? 'a real prospect of an immediate custodial sentence'
                      : 'no real prospect of a suspended custodial sentence'}
                    , electronic monitoring may be imposed only if the Defendant would not be granted
                    bail without it.
                  </p>
                )}
              </div>
            )}
        </Panel>
      )}
    </div>
  )
}
