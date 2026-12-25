import Law from './components/Law'
import type { ResultAction } from './components/ResultBox'
import { orderKept, type CommittalAdvice, type CommittalName } from './committal'
import { S_20_2, S_20_4 } from './orders'
import { LAW } from './sentencingLaw'

// The instructions a committal result is made of, shared by the committal's own box
// and by the final result, which restates them above the bail decision so that one
// box says everything the court does.

/** One thing to commit, and the provision that commits it. Every instruction in
 * this result is this same shape — one matter to a bullet, so the bench can work
 * down them, and nothing is grouped into a line while its neighbour gets a bullet
 * of its own.
 *
 * The matter is named first and the instruction follows it. A label cannot be the
 * object of "Commit …": it names what happened rather than the order that travels, so
 * "Commit Conviction during CO to the Crown Court" is not English. Named first, the
 * label is a heading and the imperative stands on its own. */
export function commit(
  key: string,
  label: string,
  title: string,
  provision: { text: string; href: string },
): ResultAction {
  return {
    key,
    action: (
      <>
        <strong>{label}</strong> ({title}) — commit to the Crown Court under{' '}
        <Law href={provision.href}>{provision.text}</Law>
        .
      </>
    ),
  }
}

/** A charge sent for trial, and not committed. */
export function send({ key, label, title }: CommittalName): ResultAction {
  return {
    key: `sent-${key}`,
    action: (
      <>
        <strong>{label}</strong> ({title}) — send to the Crown Court for trial under{' '}
        <Law href={LAW.cda51.href}>{LAW.cda51.text}</Law>
        .
      </>
    ),
  }
}

/** One of this court's own orders that is not committed, and why it need not be:
 * the Crown Court can deal with it under a power of its own. Named first, as every
 * other instruction here is, so the bullets still read down as one list. */
export function leave(matter: CommittalName): ResultAction {
  return {
    key: matter.key,
    action: (
      <>
        <strong>{matter.label}</strong> ({matter.title}) — cannot technically be committed, but will be
        dealt with in the Crown Court.
      </>
    ),
  }
}

/** Something that cannot go up with the rest: it takes no separate penalty, so that nothing is
 * left to be sentenced here once the case has gone. */
export function noPenalty({ key, label, title, co, also }: CommittalName): ResultAction {
  const order = orderKept(key)
  return {
    key,
    action: (
      <>
        <strong>{label}</strong> ({title}) — no separate penalty
        {order === 'cd' && ': leave the discharge in force'}
        {order === 'co' && co === 'leave' && ': leave the order in force'}
        {order === 'co' && co === 'revoke' && (
          <>
            : revoke the order, under <Law href={LAW.sch10para23.href}>{LAW.sch10para23.text}</Law>
          </>
        )}
        {also}
        .
      </>
    ),
  }
}

/** Every instruction of a committal, in the order its own box gives them: what is sent
 * for trial, the Crown Court's orders, then this court's own orders, then the new offences — each
 * committed or left to the Crown Court, or given no separate penalty where it cannot go. */
export function committalActions(advice: CommittalAdvice): ResultAction[] {
  const orders = [
    ...advice.sent.map(send),
    ...advice.matters.map((m) => commit(m.key, m.label, m.title, m.provision)),
  ]
  if (advice.kind === 'restricted') {
    const s20 = { text: 'Section 20(4) of the Sentencing Act 2020', href: S_20_4 }
    return [
      ...orders,
      ...advice.ownSso.map((n) => commit(n.key, n.label, n.title, s20)),
      ...advice.charges.map((c) =>
        c.reach !== null
          ? commit(c.key, c.label, c.title, s20)
          : noPenalty(c),
      ),
      ...advice.left.map(leave),
      ...advice.kept.map(noPenalty),
      ...advice.passed.map(noPenalty),
    ]
  }
  const s20 = { text: 'Section 20(2) of the Sentencing Act 2020', href: S_20_2 }
  return [
    ...orders,
    ...advice.ownMatters.map((n) => commit(n.key, n.label, n.title, s20)),
    ...advice.charges.map((c) => commit(c.key, c.label, c.title, s20)),
    ...(advice.kind === 'full' ? advice.left.map(leave) : []),
    ...advice.passed.map(noPenalty),
  ]
}
