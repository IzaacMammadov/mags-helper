import Law from './Law'
import { LAW } from '../sentencingLaw'

/** What Section 30 requires, as every question about a pre-sentence report explains
 * it: when a report must be had, set out one opinion to a line, and when it need not
 * be. Read off the in-force text on legislation.gov.uk, 21 December 2026. */
export const REPORT_GUIDANCE = {
  hint: (
    <>
      Under <Law href={LAW.s30.href}>{LAW.s30.text}</Law>, you must obtain and consider a
      pre-sentence report when forming an opinion for the purposes of:
    </>
  ),
  points: [
    <>
      considering whether a Community Order is warranted (
      <Law href={LAW.s204_4.href}>{LAW.s204_4.text}</Law>)
    </>,
    <>
      considering conditions for a Community Order (
      <Law href={LAW.s208_4.href}>{LAW.s208_4.text}</Law> and{' '}
      <Law href={LAW.s208_8.href}>{LAW.s208_8.text}</Law>)
    </>,
    <>
      considering whether a custodial sentence is warranted (
      <Law href={LAW.s230_7.href}>{LAW.s230_7.text}</Law>)
    </>,
    <>
      considering the length of a custodial sentence (
      <Law href={LAW.s231_8.href}>{LAW.s231_8.text}</Law>)
    </>,
  ],
  after: [
    'unless you consider a report unnecessary. A report may be unnecessary if a recent one is already available.',
  ],
}
