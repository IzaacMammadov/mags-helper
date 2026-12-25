import { useEffect, useState } from 'react'
import FactorNote from './FactorNote'
import { getFactorNotes } from '../api'
import { aboutFactor } from '../factorNote'
import Guide from './Guide'
import Law from './Law'
import GuidelineLink from './GuidelineLink'
import Listed from './Listed'
import type { SliderMark } from './MarkedSlider'
import Notice from './Notice'
import NumberSlider from './NumberSlider'
import OffenceHead from './OffenceHead'
import OutcomeBox from './OutcomeBox'
import SectionToggle from './SectionToggle'
import SentencePicker from './SentencePicker'
import ToConsider from './ToConsider'
import TickList from './TickList'
import {
  chargedUplift,
  custodyLimits,
  isImprisonable,
  type MatterResult, type SentenceMatter,
} from '../caseSentence'
import { pounds } from '../fines'
import {
  GENERAL_GUIDELINE,
  GUILTY_PLEA,
} from '../guidance'
import {
  FULL_CREDIT,
  ownFactors,
  isPastLine,
  custodyTitle,
  describeKind,
  describePick,
  reductionWords,
  type MatterSentence,
  type Pick,
} from '../sentence'
import { LAW } from '../sentencingLaw'
import type { GuidelineFactors, FactorNotes } from '../types'

/** What the guideline gives a plea at each point, marked on the slider. */
const PLEA_POINTS: SliderMark[] = [
  { at: 10, label: 'Day of trial, before trial', tone: 'start' },
  { at: 25, label: 'After first opportunity', tone: 'start', raised: true },
  { at: FULL_CREDIT, label: 'First opportunity', tone: 'start' },
]

/** The statutory aggravating factors that apply to any offence, for an offence
 * whose guideline lists none of its own — the older guidelines, which state a
 * starting point and leave the factors to the General guideline. In its words exactly, by
 * which its explanation of each is found. */
const STATUTORY_FACTORS = [
  'Previous convictions, having regard to a) the nature of the offence to which the conviction relates and its relevance to the current offence; and b) the time that has elapsed since the conviction',
  'Offence committed whilst on bail',
  'Offence motivated by, or demonstrating hostility based on any of the following characteristics or presumed characteristics of the victim: religion, race, disability, sexual orientation, or transgender identity',
]

/** A charge whose sentence is not worked through, and why. */
export function SettledCard({ matter, children }: { matter: SentenceMatter; children: React.ReactNode }) {
  return (
    <div className="mh-card mh-sent" id={`sent-${matter.key}`}>
      <OffenceHead offence={matter.offence} badge={matter.label} heading="h3" guideline />
      <div className="mh-ga">
        <div className="mh-ga__body">
          <Notice>{children}</Notice>
        </div>
      </div>
    </div>
  )
}

/** One matter's sentence, worked through in the order its guideline takes it: the
 * factors that move it from the starting point, the sentence itself, the uplift
 * where an aggravated form of the offence was charged, and the reduction for a
 * guilty plea.
 *
 * The card holds nothing of its own beyond which panels are open: the sentence is
 * the case's, and is handed down and back up. */
export default function MatterSentenceCard({
  result,
  guideline,
  loading,
  under21,
  disorder,
  committing,
  regardless,
  onChange,
}: {
  result: MatterResult
  guideline: GuidelineFactors | null
  /** The guideline is still on its way, so its factors are not yet known. */
  loading: boolean
  under21: boolean
  /** The Defendant appears to have a mental disorder or the like, which bears on culpability. */
  disorder: boolean
  /** All that turns on the sentence is what the case is committed under. */
  committing: boolean
  /** That being so, it is within a Magistrates' Court's powers whatever the credit for a plea. */
  regardless: boolean
  onChange: (patch: Partial<MatterSentence>) => void
}) {
  const { matter, sentence: s, scale } = result
  const offence = matter.offence
  const [open, setOpen] = useState({ factors: true, sentence: true, uplift: true, plea: true })
  const toggle = (panel: keyof typeof open) => setOpen((o) => ({ ...o, [panel]: !o[panel] }))
  const id = `sent-${matter.key}`

  const uplift = guideline ? chargedUplift(offence, guideline.uplifts) : null
  const limits = custodyLimits(offence, guideline?.maximum ?? null, under21)
  const bounds = {
    minDays: limits.minDays,
    scale: limits.scale,
  }
  const imprisonable = isImprisonable(offence)

  // ---- Step two factors ----
  const groups =
    guideline && guideline.aggravating.length > 0
      ? guideline.aggravating
      : [{ title: 'Statutory aggravating factors', factors: STATUTORY_FACTORS }]
  const mitigating = guideline?.mitigating ?? []
  const flip = (list: 'aggravating' | 'mitigating', factor: string) =>
    onChange({
      [list]: s[list].includes(factor) ? s[list].filter((f) => f !== factor) : [...s[list], factor],
    })
  // What the guideline says about each. There is none for some, and then nothing to open.
  const [notes, setNotes] = useState<FactorNotes | null>(null)
  useEffect(() => {
    let cancelled = false
    getFactorNotes(offence.code)
      .then((next) => {
        if (!cancelled) setNotes(next)
      })
      .catch(() => {
        if (!cancelled) setNotes(null)
      })
    return () => {
      cancelled = true
    }
  }, [offence.code])
  const about = (list: 'aggravating' | 'mitigating', factor: string) => {
    const blocks = aboutFactor(notes?.[list][factor] ?? [])
    return blocks.length > 0 ? <FactorNote blocks={blocks} /> : undefined
  }
  const allAggravating = [...s.aggravating, ...ownFactors(s.ownAggravating)]
  const allMitigating = [...s.mitigating, ...ownFactors(s.ownMitigating)]
  const factorCount = allAggravating.length + allMitigating.length

  // ---- Plea ----
  const pick = result.pick

  function setBasic(next: Pick) {
    onChange({ basic: next })
  }

  // ---- What the card comes to ----
  const summary: [string, string][] = []
  // Past every credit for a plea, so what it comes to is said once, and as what matters of it.
  const past = isPastLine(pick)
  // The credit then settles nothing, so it is not asked.
  const settled = past || regardless
  if (past) summary.push(['Sentence', 'More than 12 Months’ Custody'])
  else if (pick && regardless) summary.push(['Sentence', describeKind(pick)])
  else if (pick) {
    if (uplift && s.basic) summary.push(['Basic offence', describePick(s.basic)])
    summary.push([result.reduction > 0 ? 'Before plea' : 'Sentence', describePick(pick)])
    if (s.plea && result.reduction > 0) {
      summary.push(['Reduction', reductionWords(s)])
      if (result.custody) summary.push(['Sentence', custodyTitle(result.custody.text)])
      else if (result.fine) summary.push(['Sentence', `${pounds(result.fine.afterPlea)} Fine`])
    } else if (result.fine) {
      summary.push(['Fine', pounds(result.fine.afterPlea)])
    }
  }

  return (
    <div className="mh-card mh-sent" id={id}>
      <OffenceHead offence={offence} badge={matter.label} heading="h3" guideline />

      {/* What is being done about the prior order it was imposed for. */}
      {matter.kind !== 'charge' && (
        <div className="mh-ga">
          <div className="mh-ga__body">
            <Notice>
              {matter.kind === 'co' ? (
                <>
                  Under <Law href={LAW.sch10para23.href}>{LAW.sch10para23.text}</Law>, you are revoking the
                  Community Order and resentencing the original offence.
                </>
              ) : (
                <>
                  Under <Law href={LAW.sch2para5.href}>{LAW.sch2para5.text}</Law>, you are resentencing the
                  original offence, which ends the Conditional Discharge.
                </>
              )}
            </Notice>
          </div>
        </div>
      )}

      {/* Step two: aggravating and mitigating factors */}
      <div className="mh-ga">
        <SectionToggle
          label={
            factorCount > 0
              ? `Aggravating and Mitigating Factors (${factorCount} selected)`
              : 'Aggravating and Mitigating Factors'
          }
          open={open.factors}
          onToggle={() => toggle('factors')}
        />
        {open.factors && (
          <div className="mh-ga__body">
            <p className="mh-ga__hint">
              Select the factors present. Do not count again anything already taken into account
              in the categorisation.
            </p>
            {loading && <p className="mh-muted">Loading guideline…</p>}
            {!loading && (
              <div className="mh-ga__cols">
                <div className="mh-ga__col">
                  {groups.map((group) => (
                    <div className="mh-sent__group" key={group.title}>
                      <h4 className="mh-ga__heading">{group.title}</h4>
                      <TickList
                        compact
                        // A guideline can list a note among them, which is nothing to find.
                        items={group.factors.filter((f) => !/^note:/i.test(f)).map((f) => ({ key: f, label: f, info: about('aggravating', f) }))}
                        selected={s.aggravating}
                        onToggle={(f) => flip('aggravating', f)}
                      />
                    </div>
                  ))}
                  <Listed
                    extra
                    id={`${id}-own-aggravating`}
                    label="A different aggravating factor"
                    placeholder="e.g. Offence planned over several weeks"
                    add="+ Add a different aggravating factor"
                    value={s.ownAggravating ?? []}
                    onChange={(ownAggravating) => onChange({ ownAggravating })}
                  />
                </div>
                <div className="mh-ga__col">
                  <h4 className="mh-ga__heading">Factors reducing seriousness or reflecting personal mitigation</h4>
                  {mitigating.length > 0 ? (
                    <TickList
                      compact
                      items={mitigating.map((f) => ({ key: f, label: f, info: about('mitigating', f) }))}
                      selected={s.mitigating}
                      onToggle={(f) => flip('mitigating', f)}
                    />
                  ) : (
                    <p className="mh-hint">
                      This guideline lists none of its own. See the mitigating factors in the{' '}
                      <Guide href={GENERAL_GUIDELINE}>General guideline</Guide>.
                    </p>
                  )}
                  <Listed
                    extra
                    id={`${id}-own-mitigating`}
                    label="A different mitigating factor"
                    placeholder="e.g. Compensation already paid to the victim"
                    add="+ Add a different mitigating factor"
                    value={s.ownMitigating ?? []}
                    onChange={(ownMitigating) => onChange({ ownMitigating })}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* The sentence, before any uplift or reduction */}
      <div className="mh-ga" id={`${id}-sentence`}>
        <SectionToggle
          label={uplift ? 'Sentence for the Basic Offence' : 'Sentence'}
          open={open.sentence}
          onToggle={() => toggle('sentence')}
          todo={!s.basic}
        />
        {open.sentence && (
          <div className="mh-ga__body">
            <p className="mh-ga__hint" id={`${id}-basic`}>
              {uplift
                ? 'Set the sentence the basic offence would receive, before the uplift and before any reduction for a guilty plea.'
                : 'Move from the starting point to reflect the factors above, before any reduction for a guilty plea.'}
            </p>
            <ToConsider
              aggravating={allAggravating}
              mitigating={allMitigating}
              disorder={disorder}
              order={matter.kind === 'co'}
            />
            {/* Over the ladder it explains: with neither available, the ladder below
                stops at the fines. */}
            {!imprisonable && (
              <div className="mh-notice" role="status">
                <p className="mh-notice__title">
                  <span aria-hidden="true">⚠</span>
                  <span>
                    Under <Law href={LAW.s202.href}>{LAW.s202.text}</Law>, because the offence is
                    not punishable with imprisonment, a community order is not available.
                  </span>
                </p>
              </div>
            )}
            <SentencePicker
              id={`${id}-basic`}
              scale={scale}
              value={s.basic}
              onChange={setBasic}
              custody={bounds}
              imprisonable={imprisonable}
              committing={committing}
            />
          </div>
        )}
      </div>

      {/* The aggravated form of the offence, sentenced by uplift */}
      {uplift && (
        <div className="mh-ga" id={`${id}-uplift`}>
          <SectionToggle
            label={uplift.kind === 'emergency' ? 'Uplift: Assault on an Emergency Worker' : 'Uplift: Racial or Religious Aggravation'}
            open={open.uplift}
            onToggle={() => toggle('uplift')}
            todo={s.upliftLevel === null || !s.uplifted}
          />
          {open.uplift && (
            <div className="mh-ga__body">
              <p className="mh-ga__hint">
                {uplift.kind === 'emergency'
                  ? 'Select the category of the basic offence, then set the sentence after the uplift.'
                  : 'Select the level of aggravation, then set the sentence after the uplift.'}
                {uplift.maximum && <> {uplift.maximum}.</>}
              </p>
              <div className="mh-ga__levels" role="radiogroup" aria-label="Level of aggravation">
                {uplift.levels.map((level, i) => (
                  <button
                    type="button"
                    key={level.label}
                    role="radio"
                    aria-checked={s.upliftLevel === i}
                    className={'mh-level' + (s.upliftLevel === i ? ' mh-level--on' : '')}
                    onClick={() => onChange({ upliftLevel: i })}
                  >
                    <span className="mh-level__label">{level.label}</span>
                    {level.factors.length > 0 && (
                      <ul className="mh-level__factors">
                        {level.factors.map((f) => (
                          <li key={f}>{f}</li>
                        ))}
                      </ul>
                    )}
                    <span className="mh-sent__uplift">Uplift: {level.uplift}</span>
                  </button>
                ))}
              </div>
              {s.basic && (
                <>
                  <p className="mh-label mh-sent__after" id={`${id}-uplifted`}>
                    What is the sentence after the uplift?
                  </p>
                  <SentencePicker
                    id={`${id}-uplifted`}
                    scale={scale}
                    value={s.uplifted}
                    onChange={(next) => onChange({ uplifted: next })}
                    custody={bounds}
                    imprisonable={imprisonable}
                    committing={committing}
                    rangeLabel="Basic offence range"
                  />
                  {!s.uplifted && (
                    <p className="mh-hint">
                      <button type="button" className="mh-clear" onClick={() => onChange({ uplifted: s.basic })}>
                        Start from the basic offence’s sentence
                      </button>
                    </p>
                  )}
                </>
              )}
              <p className="mh-hint mh-sent__after">
                You should state in open court that the offence was so aggravated, and what
                the sentence would have been without it. The pronouncement below does both.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Reduction for a guilty plea */}
      <div className="mh-ga" id={`${id}-plea`}>
        <div className="mh-ga__head">
          {settled ? (
            <p className="mh-ga__toggle mh-ga__toggle--fixed">Guilty Plea</p>
          ) : (
            <SectionToggle
              label="Guilty Plea"
              open={open.plea}
              onToggle={() => toggle('plea')}
              todo={!s.plea}
            />
          )}
          <GuidelineLink href={GUILTY_PLEA} label="View overarching guideline" />
        </div>
        {settled && (
          <div className="mh-ga__body">
            <Notice>
              The sentence for this {matter.kind === 'charge' ? 'charge' : 'offence'} will be{' '}
              {past ? 'greater than 12 months’ custody' : 'within Magistrates’ Court powers'},
              regardless of credit for a guilty plea.
            </Notice>
          </div>
        )}
        {!settled && open.plea && (
          <div className="mh-ga__body">
            <div
              className="mh-plea"
              id={`${id}-plea-percent`}
              role="group"
              aria-label="Reduction for a guilty plea"
            >
              <NumberSlider
                id={`${id}-plea-percent`}
                value={s.plea?.percent ?? null}
                onChange={(percent) => onChange({ plea: { percent } })}
                min={0}
                max={FULL_CREDIT}
                unit="%"
                format={(n) => `${n}%`}
                plain
                marks={PLEA_POINTS}
              />
            </div>
            <button
              type="button"
              className={'mh-yn__btn mh-plea__type' + (s.plea?.byType ? ' mh-yn__btn--on' : '')}
              aria-pressed={s.plea?.byType === true}
              onClick={() => onChange({ plea: s.plea?.byType ? null : { percent: 0, byType: true } })}
            >
              Guilty Plea already taken into account by changing type of sentence
            </button>

          </div>
        )}
      </div>

      {summary.length > 0 && (
        <div className="mh-ga__outcomewrap mh-sent__outcome">
          <OutcomeBox fields={summary} />
        </div>
      )}
    </div>
  )
}
