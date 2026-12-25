import ResultBox, { type ResultAction } from './ResultBox'
import {
  RTOA_S_34,
  S_14,
  S_20_2,
  S_20_4,
  S_23,
  type SummaryReach,
} from '../orders'
import { committalHeading, headed, notCommitted } from '../committal'
import type {
  CommittalAdvice,
  CommittalMatter,
  CommittalName,
  FullCommittal,
  PartialCommittal,
  RestrictedCommittal,
  SentName,
} from '../committal'
import Law from './Law'
import { commit, leave, noPenalty, send } from '../committalActions'
import { LAW } from '../sentencingLaw'

const S_14_TEXT = 'Section 14 of the Sentencing Act 2020'
const S_20_2_TEXT = 'Section 20(2) of the Sentencing Act 2020'
const S_20_4_TEXT = 'Section 20(4) of the Sentencing Act 2020'

/** What the orders that carry the rest of the case up were imposed for, in the
 * number the explanation needs. An order made for several offences carries the case
 * if any one of them is either-way or indictable, so it cannot be said to have been
 * imposed for "either-way/indictable offences" — only for offences that include one. */
function carriedFor(carriers: { several: boolean }[]): string {
  if (carriers.some((c) => c.several)) {
    return 'offences which include an either-way/indictable offence'
  }
  return carriers.length === 1
    ? 'an either-way/indictable offence'
    : 'either-way/indictable offences'
}

/** "a, b and c", for the plain prose of the explanation. */
function prose(items: string[]): string {
  const unique = [...new Set(items)]
  if (unique.length < 2) return unique[0] ?? ''
  return `${unique.slice(0, -1).join(', ')} and ${unique[unique.length - 1]}`
}

/** An order as the prose names it — which a Crown Court order being committed and
 * one of this court's own being left to the Crown Court both are. */
interface Named {
  /** "SSO" / "CO" / "CD", which is also what tells the kinds apart. */
  short: string
  noun: [string, string]
}

/** How many of each kind there are, in the order the kinds first appear. */
function byKind(matters: Named[]): { matter: Named; n: number }[] {
  const seen = new Map<string, { matter: Named; n: number }>()
  for (const matter of matters) {
    const at = seen.get(matter.short)
    if (at) at.n += 1
    else seen.set(matter.short, { matter, n: 1 })
  }
  return [...seen.values()]
}

/** The orders present, each named for its own number. */
function nouns(matters: Named[]): string[] {
  return byKind(matters).map(({ matter, n }) => matter.noun[n === 1 ? 0 : 1])
}

/** The same in short, as the explanation cites the orders: "CD", or "CDs". */
function shorts(matters: Named[]): string[] {
  return byKind(matters).map(({ matter, n }) =>
    n === 1 ? matter.short : `${matter.short}s`,
  )
}

/** The orders that carry the rest up, in short: "the CD", or "CD 2" where the Crown Court imposed others
 * which do not. */
function carrying(carriers: CommittalMatter[], matters: CommittalMatter[]): string {
  const numbered = carriers.filter(
    (c) => c.short === 'CD' && matters.some((m) => m.short === 'CD' && !carriers.includes(m)),
  )
  if (numbered.length === 0) return `the ${prose(shorts(carriers))}`
  const rest = carriers.filter((c) => !numbered.includes(c))
  const names = numbered.map((c) => c.label.replace('Conviction during ', ''))
  return `${rest.length > 0 ? 'the ' : ''}${prose([...shorts(rest), ...names])}`
}

/** The charges which cannot go up at all, where nothing else said takes them in. */
function Barred({ barred }: { barred: CommittalName[] }) {
  if (barred.length === 0) return null
  return (
    <p>
      {prose(barred.map((c) => c.label))} cannot be committed. Give {barred.length === 1 ? 'it' : 'them'} no
      separate penalty.
    </p>
  )
}

/** Why a settled result comes out as one instruction rather than the usual weighing
 * of whether this court's powers are enough: with nothing either-way or indictable
 * left, that question cannot arise. */
function PowersSuffice({ own, described }: { own: number; described: string }) {
  return (
    <p>
      All the other sentencing concerns {described} offences
      {own === 1 && ' and an order made by a Magistrates’ Court'}
      {own > 1 && ' and orders made by a Magistrates’ Court'}, for which Magistrates’ Court
      powers would be sufficient. There is therefore no need to consider
      committal for sentence under{' '}
      <Law href={S_14}>{S_14_TEXT}</Law>
      .
    </p>
  )
}

/** The offences that can follow an order made for a summary offence only because the court
 * could disqualify for them, named so the bench can check them. */
function Disqualifiable({ charges }: { charges: { label: string; reach: SummaryReach | null }[] }) {
  const named = charges.filter((c) => c.reach === 'disqualification')
  if (named.length === 0) return null
  return (
    <p>
      {prose(named.map((c) => c.label))} {named.length === 1 ? 'carries' : 'carry'} either
      discretionary or obligatory disqualification under{' '}
      <Law href={RTOA_S_34}>Section 34 of the Road Traffic Offenders Act 1988</Law>.
    </p>
  )
}

/** Why the charges sent for trial are. */
function SentForTrial({ sent }: { sent: SentName[] }) {
  if (sent.length === 0) return null
  const related = sent.filter((n) => n.related)
  return (
    <p>
      {prose(sent.filter((n) => !n.related).map((n) => n.label))} can only be tried and sentenced in the
      Crown Court, so you must send the Defendant there for trial under{' '}
      <Law href={LAW.cda51.href}>{LAW.cda51.text}</Law>.
      {related.length > 0 &&
        ` ${prose(related.map((n) => n.label))} ${related.length === 1 ? 'is a related offence, so you must send it' : 'are related offences, so you must send them'} for trial at the same time.`}
    </p>
  )
}

/** Why everything else goes up with a charge sent for trial, and what the Crown Court can then do
 * with it: an either-way offence is related to that charge, and carries the rest. */
function BecauseRelated({ advice, related }: { advice: PartialCommittal; related: { key: string; label: string }[] }) {
  const { matters, ownMatters, charges, passed, barred, sent } = advice
  const them = prose(related.map((c) => c.label))
  const others = [...ownMatters, ...charges].filter((x) => !related.some((r) => r.key === x.key))
  return (
    <>
      <SentForTrial sent={sent} />
      {matters.length > 0 && (
        <p>Only the Crown Court can deal with the {prose(nouns(matters))} above, which it imposed.</p>
      )}
      <p>
        Because {them} {related.length === 1 ? 'is' : 'are'} related to{' '}
        {sent.length === 1 ? sent[0].label : 'an offence sent for trial'} and the Defendant pleaded guilty to{' '}
        {related.length === 1 ? 'it' : 'them'} at an earlier hearing, you are able to commit{' '}
        {related.length === 1 ? 'it' : 'them'} to the Crown Court under{' '}
        <Law href={LAW.s18.href}>{LAW.s18.text}</Law>, even if Magistrates’ Court powers are sufficient
        {others.length > 0 && (
          <>
            , and {passed.length > 0 ? prose(others.map((x) => x.label)) : 'all other sentencing'} alongside under <Law href={S_20_2}>{S_20_2_TEXT}</Law>
          </>
        )}
        . You should do so to allow the Crown Court to sentence everything together in totality.
      </p>
      <p>
        If Magistrates’ Court powers are insufficient, you should instead commit the either-way offences
        under <Law href={S_14}>{S_14_TEXT}</Law>, which would give the Crown Court its full powers to
        sentence them. Under <Law href={LAW.s18.href}>{LAW.s18.text}</Law>, its powers would be capped at
        the Magistrates’ Court’s according to <Law href={LAW.s21.href}>{LAW.s21.text}</Law>, unless the
        Defendant is convicted there of {sent.length === 1 ? sent[0].label : 'an offence sent for trial'}.
        {others.length > 0 && (
          <>
            {' '}
            Under <Law href={S_20_2}>{S_20_2_TEXT}</Law>, they would be capped according to{' '}
            <Law href={S_23}>Section 23 of the Sentencing Act 2020</Law>.
          </>
        )}
      </p>
      <Barred barred={barred} />
    </>
  )
}

/** The committal result: every new offence is summary, so none could be committed
 * on its own, but a Crown Court order made for an either-way or indictable offence
 * has to go up and carries them with it. */
function FullResult({ advice }: { advice: FullCommittal }) {
  const { matters, carriers, ownMatters, charges, described, passed, barred, sent, left } = advice
  const s20 = { text: S_20_2_TEXT, href: S_20_2 }
  // Whether anything goes up with the Crown Court's own orders, the rest being passed over.
  const others = [...ownMatters, ...charges]
  // Number agreement for the explanation's second sentence, which is about the
  // orders that carry the rest — not about every Crown Court order, so it counts the
  // carriers rather than the matters. The first sentence needs no such branch: "which
  // it imposed" reads the same whether it names one order or several.
  const oneCarrier = carriers.length === 1

  const actions: ResultAction[] = [
    ...sent.map(send),
    // The Crown Court orders first: each is committed by its own provision, and
    // they are the reason the rest can go at all.
    ...matters.map((m) => commit(m.key, m.label, m.title, m.provision)),
    // Then this court's own orders, and the new offences, all under s.20.
    ...ownMatters.map((n) => commit(n.key, n.label, n.title, s20)),
    ...charges.map((c) => commit(c.key, c.label, c.title, s20)),
    ...left.map(leave),
    ...passed.map(noPenalty),
  ]

  return (
    <ResultBox
      id="committal"
      /* Not the last word on the page: bail is still to be decided below, and only
         the conclusion nothing follows carries the Result tag. */
      variant="partial"
      title={headed(
        committalHeading(
          [...matters, ...others].map((x) => x.label),
          passed.map((n) => n.label),
          sent.map((n) => n.label),
        ),
      )}
      actions={actions}
      explanation={
        <>
          <SentForTrial sent={sent} />
          {left.length > 0 && (
            <p>
              The Defendant has not been convicted here, so the {prose(nouns(left))} cannot technically be
              committed. {left.length === 1 ? 'It' : 'They'} will be dealt with in the Crown Court once the
              Defendant is convicted there.
            </p>
          )}
          {matters.length > 0 && (
          <p>
            Only the Crown Court can deal with the {prose(nouns(matters))} above, which it
            imposed.
            {others.length > 0 && (
              <>
                {' '}
                Because {carrying(carriers, matters)} {oneCarrier ? 'was' : 'were'} originally imposed
                for {carriedFor(carriers)}, you are able to commit{' '}
                {passed.length > 0 ? prose(others.map((x) => x.label)) : 'all other sentencing'} to the
                Crown Court alongside {oneCarrier ? 'it' : 'them'} under{' '}
                <Law href={S_20_2}>{S_20_2_TEXT}</Law>. You should do so to allow the Crown Court to
                sentence everything together in totality.
              </>
            )}
          </p>
          )}
          <Barred barred={barred} />
          {charges.length > 0 && <PowersSuffice own={ownMatters.length} described={described} />}
        </>
      }
    />
  )
}

/** The result on its narrower footing: every Crown Court order was made for a
 * summary offence, so only new offences punishable with imprisonment or driving
 * disqualification can follow it.
 *
 * Either way nothing is left to sentence here: whatever cannot go up takes no separate
 * penalty.
 *
 * Either way what changes from the result above is the reason given, and what
 * becomes of this court's own community order and conditional discharges, which
 * this footing gives no power to commit. */
function RestrictedResult({ advice }: { advice: RestrictedCommittal }) {
  const { matters, charges, ownSso, left, kept, passed, barred, sent } = advice
  // Subsection (4) throughout, and by name: it is the whole of the footing here, and
  // the limits this result explains are its limits rather than the section's.
  const s20 = { text: S_20_4_TEXT, href: S_20_4 }
  // The new offences that can follow the order up, and the ones that cannot. Either
  // list can be empty, but not both.
  const going = charges.filter((c) => c.reach !== null)
  const cannot = [...charges.filter((c) => c.reach === null), ...barred].map((c) => c.key)
  const staying = notCommitted(advice).filter((c) => cannot.includes(c.key))
  const split = staying.length > 0
  // Number agreement. Every Crown Court order here was made for a summary offence,
  // so the sentence about them counts them all, where the result above counts only
  // its carriers.
  const oneMatter = matters.length === 1
  const oneCharge = charges.length === 1
  const oneGoing = going.length === 1
  const oneStaying = staying.length === 1
  const oneLeft = left.length === 1
  const oneKept = kept.length === 1

  const actions: ResultAction[] = [
    ...sent.map(send),
    ...matters.map((m) => commit(m.key, m.label, m.title, m.provision)),
    ...ownSso.map((n) => commit(n.key, n.label, n.title, s20)),
    // The new offences in charge order, so the bench reads them as they were added,
    // each saying what becomes of it.
    ...charges.map((c) =>
      c.reach !== null
        ? commit(c.key, c.label, c.title, s20)
        : noPenalty(c),
    ),
    // This court's own orders last: left to the Crown Court where it has the power
    // to deal with them, and no separate penalty where it does not. Only one list is filled.
    ...left.map(leave),
    ...kept.map(noPenalty),
    ...passed.map(noPenalty),
  ]

  // The split heading names exactly what goes and what stays, so it can be acted on
  // without reading further — each by the label its card and its bullet below carry.
  // That is "Conviction during SSO" and not "the SSO": what is committed is the
  // conviction during the order, as the label says. Orders left to the Crown Court
  // are in neither list: they are not committed, and they are not sentenced here.
  const heading = committalHeading(
    [...matters, ...ownSso, ...going].map((x) => x.label),
    notCommitted(advice).map((x) => x.label),
    sent.map((x) => x.label),
  )

  return (
    <ResultBox
      id="committal"
      /* Bail is still to be decided. */
      variant="partial"
      /* Both halves of the split as instructions, so the heading alone says what to
         do with every matter it names. */
      title={headed(heading)}
      actions={actions}
      explanation={
        <>
          <SentForTrial sent={sent} />
          <p>
            Only the Crown Court can deal with the {prose(nouns(matters))} above, which it
            imposed.{' '}
            {/* What an order was made for is not said where its classification leaves that open. */}
            {matters.every((m) => m.route === 'summary') ? (
              <>
                Because the {prose(shorts(matters))} {oneMatter ? 'was' : 'were'}{' '}
                originally imposed for{' '}
                {oneMatter && !matters[0].several ? 'a summary offence' : 'summary offences'},
                the
              </>
            ) : (
              'The'
            )}{' '}
            only new offences you are able to commit to the Crown Court alongside{' '}
            {oneMatter ? 'it' : 'them'} under{' '}
            <Law href={S_20_4}>{S_20_4_TEXT}</Law>{' '}
            are those which are imprisonable or for which the Defendant can be
            disqualified from driving.
            {/* What follows from that for the offences that qualify: all of them in a
                settled result, the named ones where the case splits, and nothing at
                all where none does. */}
            {!split && charges.length > 0 && passed.length === 0 && (
              <>
                {' '}
                {oneCharge ? 'The new offence here is' : 'Every new offence here is'} such
                an offence, so you should commit {oneCharge ? 'it' : 'them all'} to allow
                the Crown Court to sentence everything together in totality.
              </>
            )}
            {(split || passed.length > 0) && going.length > 0 && (
              <>
                {' '}
                {prose(going.map((c) => c.label))}{' '}
                {oneGoing ? 'is such an offence' : 'are such offences'}, so you should
                commit {oneGoing ? 'it' : 'them'} to allow the Crown Court to sentence{' '}
                {oneGoing ? 'it' : 'them'} together with{' '}
                {prose(matters.map((m) => m.label))} in totality.
              </>
            )}
          </p>
          <Disqualifiable charges={charges} />
          {split && (
            <p>
              {prose(staying.map((c) => c.label))}{' '}
              {oneStaying ? 'is not such an offence' : 'are not such offences'}, so{' '}
              {oneStaying ? 'it' : 'they'} cannot be committed. Give {oneStaying ? 'it' : 'them'} no
              separate penalty.
            </p>
          )}
          {ownSso.length > 0 && (
            <p>
              <Law href={S_20_4}>{S_20_4_TEXT}</Law> also allows you to commit the Suspended
              Sentence Order made by a
              Magistrates’ Court alongside a Crown Court order imposed for a summary
              offence.
            </p>
          )}
          {left.length > 0 && (
            <p>
              <Law href={S_20_4}>{S_20_4_TEXT}</Law> gives no power to commit the{' '}
              {prose(nouns(left))} made by a
              Magistrates’ Court alongside a Crown Court order imposed for a summary
              offence. None is needed: once the Defendant is before the Crown Court having
              been committed for sentence, that court has its own power to deal with{' '}
              {oneLeft ? 'it' : 'them'}. You should therefore leave{' '}
              {oneLeft ? 'it' : 'them'} to the Crown Court rather than dealing with{' '}
              {oneLeft ? 'it' : 'them'} here.
            </p>
          )}
          {kept.length > 0 && (
            <p>
              With no new offence committed for sentence, the Crown Court has no power to
              deal with the {prose(nouns(kept))} made by a Magistrates’ Court, so{' '}
              {oneKept ? 'it takes' : 'they take'} no separate penalty as well.
            </p>
          )}
          {/* Not the wording the result above closes on. "All the other sentencing"
              means other than the Crown Court order there, where it follows straight
              on from it; here it would follow a paragraph about a charge or one of
              this court's own orders, and read as leaving that out. So this names
              what it is about — the new offences, which are all that s.14 could ever
              apply to. Only where all of them go up. */}
          {!split && charges.length > 0 && (
            <p>
              {oneCharge
                ? 'The new offence is a summary offence'
                : 'The new offences are all summary offences'}
              , for which Magistrates’ Court powers would be sufficient. There is
              therefore no need to consider committal for sentence under{' '}
              <Law href={S_14}>{S_14_TEXT}</Law>
              .
            </p>
          )}
        </>
      }
    />
  )
}

/** The same committal with a question left open. A Crown Court order still has to go
 * up and takes the rest of the case with it, but at least one new offence is
 * either-way or indictable and so could be committed for sentence in its own right.
 * Whether it should be — whether this court's powers are sufficient — is the bench's
 * judgement, and it decides what the Crown Court may do with the new offences. The
 * tool states the committal and stops there. */
function PartialResult({
  advice,
  restriction,
  dangerous,
}: {
  advice: PartialCommittal
  /** The new offences go up for a restriction order, the Defendant detained in
   * hospital: where this court's powers are sufficient, those punishable with
   * imprisonment then go under section 43 of the Mental Health Act 1983. */
  restriction: Set<string>
  /** Those committed because the Defendant is dangerous, with which everything else goes up under section 20(2). */
  dangerous: string[]
}) {
  const { matters, carriers, ownMatters, ownOrders, charges, narrow, passed, barred, sent } = advice
  const s20 = { text: S_20_2_TEXT, href: S_20_2 }
  // Never empty — an offence committable in its own right is what made this partial.
  const ownRight = charges.filter((c) => c.ownRight)
  const one = ownRight.length === 1
  // As in the settled result, and counted the same way: the first paragraph follows
  // it closely, the committal it explains being the same committal.
  const oneCarrier = carriers.length === 1
  const oneMatter = matters.length === 1
  // Beside an order made for a summary offence, the new offences go up under s.20(4) where
  // they are not committed under s.14 — and then some of the rest cannot follow. A committal
  // under section 43 takes everything with it as one under s.14 does.
  const limited = narrow && !ownRight.some((c) => restriction.has(c.key))
  const sufficient = limited ? { text: S_20_4_TEXT, href: S_20_4 } : s20
  const stuck = limited ? charges.filter((c) => c.reach === null) : []
  const oneStuck = stuck.length === 1
  const going = [...matters, ...ownMatters, ...charges.filter((c) => !stuck.includes(c))].map((x) => x.label)
  // Committed under s.18 where they are not under s.14, being related to an offence sent for trial.
  const related = charges.filter((c) => c.related)
  // Those which carry only a fine follow the others there, and are not what sends the rest.
  const leading = ownRight.filter((c) => !stuck.includes(c))
  const onOwnAccount = (
    <>
      {prose(leading.map((c) => c.label))} {leading.length === 1 ? 'is' : 'are'} committed under{' '}
      <Law href={S_14}>{S_14_TEXT}</Law>
    </>
  )

  // What goes up either way, but by a subsection which turns on that of the either-way offence.
  const travels = (x: { key: string; label: string; title: string }): ResultAction =>
    limited
      ? {
          key: x.key,
          action: (
            <>
              <strong>{x.label}</strong> ({x.title}) — commit to the Crown Court under{' '}
              <Law href={S_20_2}>{S_20_2_TEXT}</Law> if {onOwnAccount}, otherwise under{' '}
              <Law href={S_20_4}>{S_20_4_TEXT}</Law>.
            </>
          ),
        }
      : commit(x.key, x.label, x.title, s20)

  const actions: ResultAction[] = [
    ...sent.map(send),
    ...matters.map((m) => commit(m.key, m.label, m.title, m.provision)),
    ...ownMatters.map(travels),
    ...ownOrders.map((o) =>
      limited
        ? {
            key: o.key,
            action: (
              <>
                <strong>{o.label}</strong> ({o.title}) — commit to the Crown Court under{' '}
                <Law href={S_20_2}>{S_20_2_TEXT}</Law> if {onOwnAccount}. Otherwise it cannot technically
                be committed, but will be dealt with in the Crown Court.
              </>
            ),
          }
        : commit(o.key, o.label, o.title, s20),
    ),
    // The new offences in charge order, so the bench reads them as they were added.
    // Only the ones that could be committed on their own account carry the choice;
    // the rest simply travel, exactly as they do in a settled result.
    ...charges.map((c) =>
      c.ownRight
        ? {
            key: c.key,
            action: (
              <>
                <strong>{c.label}</strong> ({c.title}) — commit to the Crown Court
                under{' '}
                <Law href={S_14}>{S_14_TEXT}</Law>{' '}
                if Magistrates’ Court powers are insufficient, otherwise{' '}
                {stuck.includes(c) ? (
                  'no separate penalty'
                ) : (
                  <>
                    under{' '}
                    {restriction.has(c.key) ? (
                      <Law href={LAW.mha43.href}>{LAW.mha43.text}</Law>
                    ) : c.related ? (
                      <Law href={LAW.s18.href}>{LAW.s18.text}</Law>
                    ) : (
                      <Law href={sufficient.href}>{sufficient.text}</Law>
                    )}
                  </>
                )}
                .
              </>
            ),
          }
        : restriction.has(c.key)
          ? {
              key: c.key,
              action: (
                <>
                  <strong>{c.label}</strong> ({c.title}) — commit to the Crown Court under{' '}
                  <Law href={S_20_2}>{S_20_2_TEXT}</Law> if Magistrates’ Court
                  powers are insufficient, otherwise under <Law href={LAW.mha43.href}>{LAW.mha43.text}</Law>.
                </>
              ),
            }
          : stuck.includes(c)
            ? {
                key: c.key,
                action: (
                  <>
                    <strong>{c.label}</strong> ({c.title}) — commit to the Crown Court under{' '}
                    <Law href={S_20_2}>{S_20_2_TEXT}</Law> if {onOwnAccount}, otherwise no separate
                    penalty.
                  </>
                ),
              }
            : travels(c),
    ),
    ...passed.map(noPenalty),
  ]

  // Then nothing is left to be decided.
  if (dangerous.length > 0) {
    const s15 = { text: LAW.s15.text, href: LAW.s15.href }
    return (
      <ResultBox
        id="committal"
        variant="partial"
        title={headed(
          committalHeading(
            [...matters, ...ownMatters, ...ownOrders, ...charges].map((x) => x.label),
            passed.map((n) => n.label),
            sent.map((n) => n.label),
          ),
        )}
        actions={[
          ...sent.map(send),
          ...matters.map((m) => commit(m.key, m.label, m.title, m.provision)),
          ...[...ownMatters, ...ownOrders].map((m) => commit(m.key, m.label, m.title, s20)),
          ...charges.map((c) => commit(c.key, c.label, c.title, dangerous.includes(c.key) ? s15 : s20)),
          ...passed.map(noPenalty),
        ]}
        explanation={
          <>
            <SentForTrial sent={sent} />
            {matters.length > 0 && (
              <p>
                Only the Crown Court can deal with the {prose(nouns(matters))} above, which it imposed.
              </p>
            )}
            <Barred barred={barred} />
          </>
        }
      />
    )
  }

  const heading = committalHeading(going, stuck.length > 0 ? ['some'] : passed.map((n) => n.label), sent.map((n) => n.label))

  return (
    <ResultBox
      id="committal"
      variant="partial"
      /* The outcome, then what is still open — the heading says both, so the box is
         recognisable as the unfinished one before any of it is read. */
      title={
        `${heading.title}. To be decided: Under which sections` +
        (stuck.length > 0
          ? `, and whether ${prose(stuck.map((c) => c.label))} ${oneStuck ? 'is committed or takes' : 'are committed or take'} no separate penalty`
          : '') +
        (passed.length > 0 && heading.after ? `. No separate penalty for ${prose(passed.map((n) => n.label))}` : '')
      }
      actions={actions}
      explanation={
        related.length > 0 ? (
          <BecauseRelated advice={advice} related={related} />
        ) : (
        <>
          <SentForTrial sent={sent} />
          {/* The settled result's first paragraph, but for the provision it commits
              under: there it can only be s.20, here that is the very thing in question,
              so both routes are named and the paragraph below takes up the choice. */}
          <p>
            Only the Crown Court can deal with the {prose(nouns(matters))} above, which it
            imposed.{' '}
            {narrow ? (
              <>You are</>
            ) : (
              <>
                Because {carrying(carriers, matters)} {oneCarrier ? 'was' : 'were'} originally
                imposed for {carriedFor(carriers)}, you are
              </>
            )}{' '}
            able to commit{' '}
            {stuck.length > 0 || passed.length > 0
              ? prose(charges.filter((c) => !stuck.includes(c)).map((c) => c.label))
              : 'all other sentencing'}{' '}
            to the Crown Court alongside {(narrow ? oneMatter : oneCarrier) ? 'it' : 'them'} under
            either{' '}
            <Law href={S_14}>Section 14{restriction.size > 0 ? ' of the Sentencing Act 2020' : ''}</Law>
            {restriction.size > 0 && (
              <>
                , <Law href={LAW.mha43.href}>{LAW.mha43.text}</Law>
              </>
            )}{' '}
            or{' '}
            <Law href={sufficient.href}>{sufficient.text}</Law>
            , depending on whether Magistrates’ Court powers are sufficient. You
            should do so to allow the Crown Court to sentence everything together in
            totality.
          </p>
          {/* And the mirror of its second, which is the whole of the difference: there
              the powers question could not arise, here it must be faced. */}
          <p>
            Not all the other sentencing concerns summary offences, so Magistrates’ Court powers
            may not be sufficient. You must therefore consider
            committal for sentence under{' '}
            <Law href={S_14}>{S_14_TEXT}</Law>
            , which would give the Crown Court greater powers to sentence{' '}
            {one ? 'that offence' : 'those offences'} than a Magistrates’ Court has. If
            you commit under{' '}
            {restriction.size > 0 && (
              <>
                <Law href={LAW.mha43.href}>{LAW.mha43.text}</Law> or{' '}
              </>
            )}
            <Law href={sufficient.href}>
              {limited ? 'Section 20(4)' : 'Section 20(2)'}
              {restriction.size > 0 ? ' of the Sentencing Act 2020' : ''}
            </Law>
            , the Crown Court’s sentencing powers for the new offences would be capped
            at the Magistrates’ Court’s powers according to{' '}
            {restriction.size > 0 && (
              <>
                <Law href={LAW.mha43.href}>{LAW.mha43.text}</Law> and{' '}
              </>
            )}
            <Law href={S_23}>Section 23 of the Sentencing Act 2020</Law>
            {restriction.size > 0 && ', unless it makes the hospital order'}
            .
          </p>
          {limited && <Disqualifiable charges={charges} />}
          {stuck.length > 0 && (
            <p>
              Because the {prose(shorts(matters))} {oneMatter ? 'was' : 'were'} originally imposed
              for {oneMatter && !matters[0].several ? 'a summary offence' : 'summary offences'},
              the only offences you are able to commit alongside {oneMatter ? 'it' : 'them'} under{' '}
              <Law href={S_20_4}>{S_20_4_TEXT}</Law> are those which are imprisonable or for which
              the Defendant can be disqualified from driving.{' '}
              {prose(stuck.map((c) => c.label))}{' '}
              {oneStuck ? 'is not such an offence' : 'are not such offences'}, so{' '}
              {oneStuck ? 'it' : 'they'} can be committed only if {onOwnAccount}. Otherwise, give{' '}
              {oneStuck ? 'it' : 'them'} no separate penalty.
            </p>
          )}
          <Barred barred={barred} />
        </>
        )
      }
    />
  )
}

/** The committal result, of whichever kind the case resolves to.
 *
 * One caller of the general ResultBox — it supplies this situation's instructions
 * and reasoning, and the box decides how a result is presented. */
export default function CommittalResult({
  advice,
  restriction = new Set(),
  dangerous = [],
}: {
  advice: CommittalAdvice
  /** The charges, by key, that go up for a restriction order. */
  restriction?: Set<string>
  /** And those that go up because the Defendant is dangerous. */
  dangerous?: string[]
}) {
  switch (advice.kind) {
    case 'full':
      return <FullResult advice={advice} />
    case 'restricted':
      return <RestrictedResult advice={advice} />
    case 'partial':
      return <PartialResult advice={advice} restriction={restriction} dangerous={dangerous} />
  }
}
