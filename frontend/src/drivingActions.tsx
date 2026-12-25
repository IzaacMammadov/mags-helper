import Law from './components/Law'
import type { ResultAction } from './components/ResultBox'
import { banWords, type Licence } from './driving'
import { LAW } from './sentencingLaw'

/** What is done about the licence, an instruction to each offence and one for the points together. */
export function drivingActions(licence: Licence): ResultAction[] {
  const { results, totting } = licence
  const forPoints = totting?.ban ? banWords(licence, totting.ban, null) : ''
  return [
    ...results.flatMap(({ matter, rule, action, ban, points }): ResultAction[] => {
      const { key, label } = matter
      if (ban) return [{ key: `disq-${key}`, action: <>{label} — disqualify from driving for {banWords(licence, ban, key)}.</> }]
      if (points !== null) return [{ key: `points-${key}`, action: <>{label} — endorse with {points} penalty points.</> }]
      if (rule.points && (action === 'none' || action === 'unknown'))
        return [{ key: `unendorsed-${key}`, action: <>{label} — driving record not endorsed.</> }]
      return []
    }),
    ...(totting?.action
      ? [
          {
            key: 'totting',
            action: (
              <>
                Under <Law href={LAW.rtoa35.href}>{LAW.rtoa35.text}</Law>,{' '}
                {forPoints ? `disqualify for ${forPoints}${forPoints.includes(',') ? ',' : ''}` : 'do not disqualify'} for the
                accumulation of points.
              </>
            ),
          },
        ]
      : []),
  ]
}
