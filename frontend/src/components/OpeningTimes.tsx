import { clock, timeOf } from '../hours'
import { openingTimes, type Slot } from '../openingTimes'

function Times({ day, said }: Slot) {
  return (
    <>
      {/* Nothing is said of the day, which is not the same as closed. */}
      {day === null && !said && <span aria-label="Not given">–</span>}
      {day?.length === 0 && 'Closed'}
      {day?.map(([from, to]) => (
        <span className="mh-week__time" key={from}>
          {from === to ? '24 hours' : `${clock(timeOf(from))} – ${clock(timeOf(to))}`}
        </span>
      ))}
      {said && <span className="mh-week__said">{said}</span>}
    </>
  )
}

/** Short enough for a box a day wide. */
const short = (name: string) =>
  name === 'Bank holidays' ? 'Bank hols' : name.slice(0, 3)

/** When a police station is open: the week a day to a box, then whatever else the police say.
 * Where they give no times, what they say is all there is. */
export default function OpeningTimes({ text, shut }: { text: string; shut: boolean }) {
  const { status, sets, notes } = openingTimes(text)
  // Hours that a counter now shut used to keep are not shown as if it kept them still.
  const shown = shut ? sets.filter((s) => s.title) : sets
  // Said by the line above them already.
  const said = shut
    ? notes.filter((n) => !/^(closed( to the public)?|this station is not open to the public|no public( facing|-facing)? ?(counter|enquiry office)|public enquiry office closed)\.?$/i.test(n))
    : notes
  return (
    <div className="mh-opening" role="status">
      <span className="mh-cond__fieldlabel">Opening times</span>
      {shut && <span className="mh-station__shut">Not open to the public</span>}
      {status && <span className="mh-opening__status">{status}</span>}
      {shown.map(({ title, slots }, i) => (
        <div className="mh-opening__set" key={title ?? i}>
          {title && <span className="mh-opening__title">{title}</span>}
          <ul className="mh-week">
            {slots.map((slot) => (
              <li
                key={slot.name}
                className={'mh-week__day' + (slot.day?.length || slot.said ? '' : ' mh-week__day--shut')}
              >
                <span className="mh-week__name" aria-label={slot.name}>
                  {short(slot.name)}
                </span>
                <span className="mh-week__times">
                  <Times {...slot} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {said.length > 0 && (
        <ul className="mh-opening__notes">
          {said.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      {!text && !shut && <span className="mh-hint">Not known</span>}
    </div>
  )
}
