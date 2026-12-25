import { finedOnlyHere, isEitherWay, isImprisonable, type DefendantAnswers, type SafePlace } from './caseSentence'
import { summaryReach } from './orders'
import type { Minimum } from './minimum'
import type { OutcomeFields } from './seriousness'
import type { Offence } from './types'

/** A charge as the sentencing sections name it. */
export interface RouteCharge {
  id: number
  /** "Charge 2", as its card is badged. */
  label: string
  offence: Offence
  outcome: OutcomeFields
  /** The minimum sentence there is for it. */
  minimum?: Minimum
}

/** The places of safety, as they are picked, and as the one in question is asked for. */
export const SAFE_PLACES: { value: SafePlace; label: string; ask: string; example?: string }[] = [
  { value: 'police', label: 'Police station', ask: 'What is the name of the police station?', example: 'e.g. Wood Green Police Station' },
  { value: 'prison', label: 'Prison', ask: 'What is the name of the prison?', example: 'e.g. HMP Pentonville' },
  {
    value: 'hospital',
    label: 'Hospital willing to receive the Defendant temporarily',
    ask: 'What is the name of the hospital willing to receive the Defendant temporarily?',
    example: 'e.g. Chase Farm Hospital',
  },
]

/** Whether a place of safety has been picked, from those still offered. */
export const placePicked = (safety: string | null | undefined): boolean =>
  SAFE_PLACES.some((p) => p.value === safety)

/** When the Defendant goes to the hospital, and where the court directs that they are
 * held until then. */
export interface Admission {
  /** The hospital, by name. */
  hospital: string
  today: boolean
  /** The place of safety, by name. Null where they are admitted today. */
  safety: string | null
}

/** What sentencing is adjourned for: reports from two doctors, a hospital that
 * will admit the Defendant within 7 days for one, further medical evidence, a hospital that will admit
 * the Defendant within 28 days, or one that will until the Crown Court has dealt with
 * the case. */
export type Awaiting = 'reports' | 'medical' | 'reportPlace' | 'place' | 'crownPlace' | 'guardian'

/** Whether a hospital or guardianship order is made is being asked about, and what settles it is not
 * all answered. The sentence it would take the place of is not asked for until it is. */
export function orderOpen(defendant: DefendantAnswers): boolean {
  const waiting = (answer: unknown) => (answer ?? null) === null
  if (defendant.mental !== true) return false
  if (defendant.mentalAct !== true) return waiting(defendant.mentalAct)
  if (defendant.hospitalSuitable !== true && defendant.guardianshipSuitable !== true)
    return waiting(defendant.hospitalSuitable) || waiting(defendant.guardianshipSuitable)
  if (waiting(defendant.hospitalDoctors)) return true
  // Without them sentencing is adjourned, whatever else is still to be said of that.
  if (defendant.hospitalDoctors === false) return false
  if (waiting(defendant.hospitalEvidence)) return true
  if (defendant.hospitalEvidence === false) return waiting(defendant.withoutEvidence)
  if (defendant.hospitalSuitable !== true) return waiting(defendant.guardianWilling)
  if (waiting(defendant.restriction)) return true
  if (defendant.restriction === false) return waiting(defendant.hospitalWithin)
  return waiting(defendant.hospitalUntil) || (defendant.hospitalUntil === false && waiting(defendant.withoutHospital))
}

/** Where each offence goes once the court would make a hospital order.
 *
 * Where no restriction order is called for, this court makes it itself: for each
 * offence punishable with imprisonment, with no separate penalty for the rest.
 *
 * Where one is, the case goes to the Crown Court.
 *
 * Only the Crown Court can make a restriction order, so the case goes up for one. By
 * which power turns on the offence:
 *
 * - section 43 of the Mental Health Act 1983 commits an offence punishable with
 *   imprisonment, in custody — or to a hospital instead, where one has arranged to take
 *   the Defendant until the Crown Court has dealt with the case (s.44);
 * - an offence triable either way may instead call for section 14 of the Sentencing
 *   Act 2020, where this court's powers are insufficient for it — and then section 44
 *   is not open, so the Defendant goes in custody or on bail as on any committal;
 * - an offence not punishable with imprisonment is outside section 43, but section 20
 *   of the Sentencing Act 2020 can send it up alongside, a committal under section 43
 *   being one it names. With an either-way offence among those committed it reaches
 *   any other offence (s.20(2)); with only summary ones, an offence carrying driving
 *   disqualification (s.20(4)(a));
 * - an offence neither section reaches takes no separate penalty here, as it does where
 *   this court makes the hospital order itself.
 *
 * Every section of the page reads from this one answer, so the boxes, the sentence,
 * the result and the pronouncement cannot send an offence to different places. */
export interface HospitalRoute {
  /** `decide`: an either-way offence, and whether this court's powers are sufficient
   * is not yet answered. `commit`: they are not, so section 14. `detain`: section 43.
   * `adjourn`: nothing goes up today, sentencing being adjourned for the evidence in
   * `awaiting`. `order`: nothing goes up, this court making the
   * hospital order. */
  phase: 'decide' | 'commit' | 'detain' | 'adjourn' | 'order'
  awaiting: Awaiting | null
  /** The order in view. */
  order: 'hospital' | 'guardianship'
  /** The Defendant is remanded to hospital for the report under section 35, in place of
   * the choice between bail and custody. */
  remand: boolean
  /** Whether a restriction order is called for, and so the Crown Court. */
  restriction: boolean
  /** Where the Defendant is held on a committal under section 43. */
  place: 'hospital' | 'custody'
  /** Null where the Defendant is not going to a hospital, or that is not yet known. */
  admission: Admission | null
  /** The offences charged that are punishable with imprisonment. Empty only where the one that is lies behind an
   * order made earlier. */
  up: RouteCharge[]
  /** Those of them triable either way. */
  eitherWay: RouteCharge[]
  /** Going up for a restriction order, there is a charge which section 14 could commit instead: one of those, or one
   * only the Crown Court can imprison for. */
  weighed: boolean
  /** The rest that section 20 sends up alongside them. */
  along: RouteCharge[]
  /** The rest that it does not, which take no separate penalty in this court. */
  here: RouteCharge[]
  /** Everything going up, in charge order. */
  going: RouteCharge[]
}

export function hospitalRoute(
  defendant: DefendantAnswers,
  powers: 'sufficient' | 'insufficient' | null,
  /** Every charge this court deals with, whether or not it takes a separate penalty. */
  charges: RouteCharge[],
  /** An order the Crown Court made is taking the whole case up. */
  wholeUp: boolean,
  /** An offence behind an order dealt with here is punishable with imprisonment, so an order can be made for it
   * though none of the charges is. There is then no charge to commit for a restriction order, and none is in view. */
  behind = false,
): HospitalRoute | null {
  const suitable =
    defendant.mental === true &&
    defendant.mentalAct === true &&
    (defendant.hospitalSuitable === true || defendant.guardianshipSuitable === true)
  const guardianship = suitable && defendant.hospitalSuitable !== true
  const satisfied =
    suitable && defendant.hospitalDoctors === true && defendant.hospitalEvidence === true && (defendant.restriction ?? null) !== null
  const up = charges.filter((c) => isImprisonable(c.offence))
  const today = defendant.admitToday ?? null
  const admission: Admission | null =
    today === null
      ? null
      : { hospital: (defendant.hospitalName ?? '').trim(), today, safety: today || !placePicked(defendant.safety) ? null : (defendant.safetyName ?? '').trim() || null }
  if (up.length === 0 && !behind) return null
  // Adjourned for evidence, every charge waits for the next hearing.
  const adjourned = (awaiting: Awaiting, remand = false): HospitalRoute => ({
    phase: 'adjourn',
    order: guardianship ? 'guardianship' : 'hospital',
    awaiting,
    remand,
    restriction: false,
    place: 'hospital',
    admission: remand ? admission : null,
    up,
    eitherWay: up.filter((c) => isEitherWay(c.offence)),
    weighed: false,
    along: [],
    here: [],
    going: charges,
  })
  if (suitable && !wholeUp) {
    const remand =
      defendant.reportImpracticable === true && defendant.reportSuspicion === true && defendant.reportWithin === true
    // What is missing is then only the hospital place, not a medical report.
    const noPlace =
      defendant.reportImpracticable === true && defendant.reportSuspicion === true && defendant.reportWithin === false
    // Section 37(2)(a) needs two doctors, so without them there is nothing to decide on.
    if (defendant.hospitalDoctors === false) return adjourned(noPlace ? 'reportPlace' : 'reports', remand)
    if (defendant.hospitalEvidence === false && defendant.withoutEvidence === 'adjourn') return adjourned(noPlace ? 'reportPlace' : 'medical', remand)
  }
  if (guardianship) {
    if (wholeUp || defendant.hospitalDoctors !== true || defendant.hospitalEvidence !== true) return null
    // Section 37(6): no order without a guardian willing to act.
    if (defendant.guardianWilling === false) return adjourned('guardian')
    if (defendant.guardianWilling !== true) return null
    return {
      ...adjourned('guardian'),
      phase: 'order',
      awaiting: null,
      here: charges.filter((c) => !isImprisonable(c.offence)),
      going: [],
    }
  }
  if (!satisfied) return null
  if (defendant.restriction === false) {
    // With an order the Crown Court made taking everything up, the hospital order is
    // that court's to make, and the case goes there as it otherwise would.
    if (wholeUp) return null
    // Section 37(4): no order without a hospital that will admit the Defendant.
    if (defendant.hospitalWithin === false) return adjourned('place')
    if (defendant.hospitalWithin !== true) return null
    return {
      phase: 'order',
      order: 'hospital',
      awaiting: null,
      remand: false,
      restriction: false,
      place: 'hospital',
      admission,
      up,
      eitherWay: up.filter((c) => isEitherWay(c.offence)),
      weighed: false,
      along: [],
      here: charges.filter((c) => !isImprisonable(c.offence)),
      going: [],
    }
  }
  // A hospital that will take the Defendant, or an answer to what is done without one.
  const without = defendant.hospitalUntil === false ? (defendant.withoutHospital ?? null) : null
  if (defendant.hospitalUntil !== true && without === null) return null
  const eitherWay = up.filter((c) => isEitherWay(c.offence))
  const weighed = eitherWay.length > 0 || charges.some((c) => finedOnlyHere(c.offence))
  // An order the Crown Court made carries the rest up on the same footing.
  const reached = (c: RouteCharge) =>
    wholeUp || eitherWay.length > 0 || summaryReach(c.offence) === 'disqualification'
  const here = charges.filter((c) => !isImprisonable(c.offence) && !reached(c))
  const along = charges.filter((c) => !isImprisonable(c.offence) && reached(c))
  return {
    awaiting: without === 'adjourn' ? 'crownPlace' : null,
    remand: false,
    order: 'hospital',
    restriction: true,
    admission: without === null ? admission : null,
    phase:
      without === 'adjourn'
        ? 'adjourn'
        : !weighed || powers === 'sufficient'
        ? 'detain'
        : powers === null
          ? 'decide'
          : 'commit',
    place: without === 'custody' ? 'custody' : 'hospital',
    up,
    eitherWay,
    weighed,
    along,
    here,
    going: charges.filter((c) => !here.includes(c)),
  }
}
