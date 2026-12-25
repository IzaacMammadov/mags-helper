import { listed } from '../committal'
import { YesNo } from './Section'

export const WORTH_ID = (key: string): string => `worth-${key}`
export const TOGETHER_ID = 'worth-together'

/** What of these is asked, and how it is answered. */
export interface WorthQuestions {
  each: { key: string; label: string; value: boolean | null }[]
  together: { keys: string[]; labels: string[]; value: boolean | null } | null
  onEach: (key: string, more: boolean) => void
  onTogether: (keys: string[], more: boolean) => void
}

/** Whether the goods in a theft from a shop were worth more than £200, by itself or with the others, on which it turns
 * whether it is a summary offence. */
export default function ShopTheft({
  each,
  together,
  onEach,
  onTogether,
}: WorthQuestions) {
  return (
    <>
      {each.map(({ key, label, value }) => (
        <YesNo
          key={key}
          id={WORTH_ID(key)}
          label={`Were the goods in ${label} worth more than £200?`}
          value={value}
          onChange={(more) => onEach(key, more)}
        />
      ))}
      {together && (
        <YesNo
          id={TOGETHER_ID}
          label={`Were ${listed(together.labels)} before the Magistrates’ Court together at plea, with goods worth more than £200 in total?`}
          value={together.value}
          onChange={(more) => onTogether(together.keys, more)}
        />
      )}
    </>
  )
}
