import listed from './drivingRules.json'
import type { Offence } from './types'

/** What Schedule 2 to the Road Traffic Offenders Act 1988 says of an offence, with what the Act builds on
 * it. The list is kept by hand, by offence code, and backend/check_driving.py checks it against the
 * offences. An offence which is not in it carries no disqualification under section 34 and no
 * endorsement. */
export interface DrivingRule {
  /** Where the offence is created. */
  provision: string
  /** Aiding and abetting it, for which section 34(5) makes disqualification discretionary. */
  aiding?: boolean
  disqualification: 'obligatory' | 'discretionary'
  /** The fewest and the most that can be given (s.28). Null where there is no endorsement. */
  points: [number, number] | null
  /** The least an obligatory disqualification can be without special reasons, in months, before any
   * earlier conviction or disqualification is counted. */
  least?: number
  /** Drink or drug driving, for which a conviction in the ten years before raises that to three
   * years (s.34(3)). */
  tenYears?: boolean
  /** Section 40A, for which disqualification is obligatory, for at least six months, on a second
   * conviction in three years (s.34(4B)). */
  again?: boolean
  /** The test there is to pass, where one can be ordered, and whether it has to be (s.36). */
  test?: 'extended' | 'ordinary'
  mustTest?: boolean
  /** A relevant drink offence, for which a course can be offered (s.34A), or one only where the
   * specimen was wanted in an investigation of drink. */
  course?: 'yes' | 'drink'
  /** Who is a high risk offender, by regulation 74 of the Motor Vehicles (Driving Licences)
   * Regulations 1999: always; by the level of alcohol, or on a second disqualification; or only on a second. */
  highRisk?: 'always' | 'level' | 'second'
  /** A disqualification is extended by half of the custody passed for it and not a third
   * (SI 2026/953, Schedule). */
  half?: boolean
  /** There is neither endorsement nor disqualification where the Defendant did not know of this
   * and had no reason to suspect it (s.48). */
  unknown?: 'danger' | 'defect'
}

const RULES = new Map(
  (listed.rules as unknown as (DrivingRule & { codes: Record<string, string> })[]).flatMap(({ codes, ...rule }) =>
    Object.keys(codes).map((code): [string, DrivingRule] => [code, rule]),
  ),
)

/** What the law says of the licence for this offence, or null where it says nothing. */
export const drivingRule = (offence: Pick<Offence, 'code'>): DrivingRule | null =>
  RULES.get(offence.code.trim().toUpperCase()) ?? null
