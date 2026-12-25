import type { Category } from '../category'
import { adjusted, longestOf } from '../adjusted'
import { borrowed, goesByGeneral, unsaidOf, unsaidTarget } from '../analogous'
import { isImprisonable } from '../caseSentence'
import { assessmentTarget } from '../missing'
import { guidelinesBy } from '../offences'
import { askedHere, useAskedOn } from '../saidOnce'
import type { OutcomeFields } from '../seriousness'
import type { Longest, Offence, Said } from '../types'
import { useAnalogous, useAnalogousOnes, useGuideline } from '../useGuideline'
import GuidelineAssessment from './GuidelineAssessment'
import PickField from './PickField'
import { Options, YesNo } from './Section'

interface Categorised {
  /** The card's own DOM id, from which every id in it is made. */
  card: string
  offence: Offence
  /** Given the offence again where which guideline applies to it is said, or something else of it is. */
  onOffence?: (offence: Offence) => void
  /** Told the starting point and range, whether something is still to be picked, and what was. */
  onOutcome?: (fields: OutcomeFields | null, pending: boolean, categories: Category[]) => void
  collapseSignal: number
}

/** Categorising an offence that is to be sentenced here, on the card of a charge or of what an earlier order was made
 * for: by its own guideline, or where it has none by one for an analogous offence, if the bench wants it. */
export default function Categorisation(props: Categorised) {
  const { offence } = props
  if (goesByGeneral(offence)) return <Unguided {...props} />
  return offence.guidelineUrl || offence.guidelineChoices ? <Guided {...props} /> : null
}

function Guided({ card, offence, onOffence, onOutcome, collapseSignal }: Categorised) {
  const guideline = useGuideline(offence)
  return (
    <GuidelineAssessment
      id={assessmentTarget(card)}
      data={guideline.data}
      loading={guideline.loading}
      error={guideline.error}
      guidelineUrl={offence.guidelineUrl}
      offenceTitle={offence.title}
      applies={
        offence.guidelineChoices && {
          choices: offence.guidelineChoices,
          chosen: offence.guidelineChosen ? offence.guidelineUrl : null,
          onChoose: ({ url, name }) =>
            onOffence?.({ ...offence, guidelineUrl: url, guidelineName: name, guidelineChosen: true }),
        }
      }
      onOutcome={onOutcome}
      collapseSignal={collapseSignal}
    />
  )
}

const TERMS = { either_way: [0, 3, 6, 12], summary: [0, 1, 2, 3, 4, 6] }
const termLabel = (months: number) => (months === 0 ? 'None' : `${months} ${months === 1 ? 'month' : 'months'}`)

const CROWN: { value: string; label: string; longest: Longest }[] = [
  { value: '0', label: 'Fine only', longest: 0 },
  ...[1, 2, 3, 4, 5, 7, 10, 14].map((years) => ({
    value: String(years * 12),
    label: `${years} ${years === 1 ? 'year' : 'years'}`,
    longest: years * 12,
  })),
  { value: 'life', label: 'Life', longest: 'life' },
]

function Unguided({ card, offence, onOffence, onOutcome, collapseSignal }: Categorised) {
  const { said = {}, limits } = offence
  const say = (answer: Partial<Said>) => onOffence?.({ ...offence, said: { ...said, ...answer } })
  const unsaid = unsaidOf(offence)?.question ?? null
  const ones = useAnalogousOnes()
  const picked = borrowed(offence)
  const guideline = useAnalogous(unsaid === null && picked ? picked.url : null)

  const on = useAskedOn()
  const eitherWay = offence.classification?.kind === 'either_way'
  const longest = ones?.find((one) => one.url === picked?.url)?.longest ?? null

  return (
    <>
      {askedHere(on, 'custody', card, offence) && (
        <div className="mh-ga mh-card__related">
          <Options
            id={unsaidTarget(card, 'custody')}
            label="What is the maximum term of custody for this offence in a Magistrates’ Court?"
            options={TERMS[eitherWay ? 'either_way' : 'summary'].map((n) => ({ value: String(n), label: termLabel(n) }))}
            value={said.custody === undefined ? null : String(said.custody)}
            onChange={(months) => say({ custody: Number(months) })}
          />
        </div>
      )}
      {unsaid !== 'custody' && (
        <GuidelineAssessment
          id={assessmentTarget(card)}
          data={guideline.data}
          loading={guideline.loading}
          error={guideline.error}
          guidelineUrl={picked?.url ?? ''}
          first={
            <>
              <YesNo
                id={unsaidTarget(card, 'analogous')}
                label="Do you want to use the guideline for an analogous offence?"
                value={said.analogous ?? null}
                onChange={(analogous) => say({ analogous })}
              />
              {said.analogous && ones && (
                <PickField
                  id={unsaidTarget(card, 'which')}
                  label="Which guideline?"
                  placeholder="e.g. Common assault"
                  items={ones.map(({ url, label }) => ({ value: url, label }))}
                  by={guidelinesBy}
                  value={said.guideline?.url ?? null}
                  onChange={(url) => {
                    const one = ones.find((o) => o.url === url)
                    const terms = one?.longest && typeof one.longest === 'object' ? Object.values(one.longest) : [one?.longest]
                    say({
                      guideline: one && {
                        url: one.url,
                        label: one.label,
                        custodial: terms.some((term) => typeof term === 'number' && term > 0),
                      },
                    })
                  }}
                />
              )}
              {askedHere(on, 'crown', card, offence) && (
                <Options
                  id={unsaidTarget(card, 'crown')}
                  label="What is the maximum sentence for this offence in the Crown Court?"
                  options={CROWN}
                  value={said.crown === undefined ? null : String(said.crown)}
                  onChange={(value) => say({ crown: CROWN.find((o) => o.value === value)!.longest })}
                />
              )}
            </>
          }
          waiting={unsaid !== null}
          named={picked?.label}
          outcomeFor={(fields, table, categories) =>
            adjusted(
              // Points and disqualification belong to the other offence.
              fields.filter(([key]) => !/disqual|points/i.test(key)),
              longestOf(longest, table, categories),
              eitherWay ? limits?.indictment : (limits?.months ?? (isImprisonable(offence) ? 6 : 0)),
              isImprisonable(offence),
            )
          }
          onOutcome={onOutcome}
          collapseSignal={collapseSignal}
        />
      )}
    </>
  )
}
