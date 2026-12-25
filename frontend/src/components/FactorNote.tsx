import { statementsOf } from '../factorNote'
import type { NoteBlock } from '../types'
import Guide from './Guide'
import Law from './Law'

/** The words of a paragraph, with the Acts and guidelines it names linked as they are
 * everywhere else on the page. */
function Words({ block }: { block: NoteBlock }) {
  return block.runs.map((run, i) => {
    const text = run.bold ? <strong key={i}>{run.text}</strong> : run.text
    if (!run.href) return text
    return /\/\/(www\.)?legislation\.gov\.uk\//.test(run.href) ? (
      <Law key={i} href={run.href}>
        {run.text}
      </Law>
    ) : (
      <Guide key={i} href={run.href}>
        {text}
      </Guide>
    )
  })
}

/** What a guideline says about a factor: its words, a statement to a row. */
export default function FactorNote({ blocks }: { blocks: NoteBlock[] }) {
  return (
    <div className="mh-fn">
      {statementsOf(blocks).map((statement, i) =>
        statement.kind === 'heading' ? (
          <h5 className="mh-fn__heading" key={i}>
            {statement.lead && <Words block={statement.lead} />}
          </h5>
        ) : (
          <div className="mh-fn__row" key={i}>
            {statement.marker && (
              <span className="mh-fn__number" aria-hidden="true">
                {statement.marker}
              </span>
            )}
            <div className="mh-fn__body">
              {statement.lead && (
                <p>
                  <Words block={statement.lead} />
                </p>
              )}
              {statement.under.map((group, k) =>
                group.kind === 'quote' ? (
                  <div className="mh-fn__quote" key={k}>
                    {group.blocks.map((b, n) => (
                      <p key={n}>
                        <Words block={b} />
                      </p>
                    ))}
                  </div>
                ) : (
                  <ul className="mh-fn__points" key={k}>
                    {group.blocks.map((b, n) => (
                      <li
                        key={n}
                        className={b.kind === 'point' ? undefined : 'mh-fn__more'}
                        style={b.depth > 1 ? { marginLeft: `${(b.depth - 1) * 18}px` } : undefined}
                      >
                        <Words block={b} />
                      </li>
                    ))}
                  </ul>
                ),
              )}
            </div>
          </div>
        ),
      )}
    </div>
  )
}
