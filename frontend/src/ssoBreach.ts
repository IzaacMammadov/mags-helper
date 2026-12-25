// What a conviction during a suspended sentence order comes to, by the Sentencing Council's guideline for
// breach of one: first how serious the new offence is, then, where the penalty turns on it, how far the
// order was complied with. Checked against the guideline on 24 December 2026.

/** How serious the new offence is beside the original one, the most serious first. The guideline tells one
 * similar in type and gravity from one less serious which still requires custody, but the penalty is the same
 * for both. */
export type SsoBreach = 'graver' | 'notGraver' | 'noCustody'

export type SsoCompliance = 'low' | 'high'

/** What can be done where the new offence does not require custody. Otherwise the sentence is activated, in
 * full or with a reduction as the level of compliance has it. */
export type SsoPenalty = 'reduced' | 'amend' | 'fine'

/** The answers to how serious the new offences are. All of them always: one that is not open for the moment is
 * told apart by what is said when it is chosen, not by its absence. */
export const breachOptions = (several: boolean): { value: SsoBreach; label: string }[] => [
  { value: 'graver', label: several ? 'Multiple or more serious' : 'More serious' },
  { value: 'notGraver', label: 'Not more serious, but requiring custody' },
  { value: 'noCustody', label: `${several ? 'Do' : 'Does'} not require custody` },
]

/** Whether the penalty turns on the level of compliance. */
export const turnsOnCompliance = (breach: SsoBreach | null): boolean => breach === 'notGraver'
