import Law from './Law'
import TickList from './TickList'
import { LAW } from '../sentencingLaw'

/** Offered wherever the case leaves this court unfinished with an endorsable offence
 * in it: the licence can be taken in the meantime. */
export default function InterimDisqualification({
  value,
  onChange,
}: {
  value: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <TickList
      compact
      items={[
        {
          key: 'interim',
          label: 'Impose an interim disqualification from driving',
          note: (
            <>
              Under <Law href={LAW.rtoa26.href}>{LAW.rtoa26.text}</Law>, the disqualification lasts
              until the Defendant is dealt with, and for no more than six months; it counts towards
              any disqualification later imposed.
            </>
          ),
        },
      ]}
      selected={value ? ['interim'] : []}
      onToggle={() => onChange(!value)}
    />
  )
}
