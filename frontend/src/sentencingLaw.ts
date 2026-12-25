// The statute the sentencing sections rest on: where each provision is, and the
// figures it fixes. Every one was read off the in-force text on legislation.gov.uk
// (checked 17 December 2026) rather than recalled — several changed in 2026, and the
// dates they changed on are part of the law, so they are recorded here beside them.

import type { Figures } from './figures'
import { SA_2020 } from './orders'

const LEGISLATION = 'https://www.legislation.gov.uk'
const MCA_1980 = `${LEGISLATION}/ukpga/1980/43`
const RTOA_1988 = `${LEGISLATION}/ukpga/1988/53`
const MHA_1983 = `${LEGISLATION}/ukpga/1983/20`

/** A provision as the tool cites it: the words, and where it is. */
export interface Cite {
  text: string
  href: string
}

const code = (section: string, text: string, anchor = ''): Cite => ({
  text: `${text} of the Sentencing Act 2020`,
  href: `${SA_2020}/section/${section}${anchor}`,
})

export const LAW = {
  // Committal for sentence.
  s14: code('14', 'Section 14', '#section-14-1'),
  s15: code('15', 'Section 15', '#section-15-2'),
  s18: code('18', 'Section 18', '#section-18-1'),
  /** The offences of which an earlier conviction opens an extended sentence. */
  sch14: {
    text: 'Schedule 14 of the Sentencing Act 2020',
    href: `${SA_2020}/schedule/14`,
  },
  /** What makes an offence related to one sent for trial. */
  cda51E: {
    text: 'Section 51E of the Crime and Disorder Act 1998',
    href: 'https://www.legislation.gov.uk/ukpga/1998/37/section/51E',
  },
  cda51: {
    text: 'Section 51 of the Crime and Disorder Act 1998',
    href: 'https://www.legislation.gov.uk/ukpga/1998/37/section/51',
  },
  s20of2: code('20', 'Section 20(2)', '#section-20-2'),
  s20of4: code('20', 'Section 20(4)', '#section-20-4'),
  s21: code('21', 'Section 21', '#section-21-2'),
  s23: code('23', 'Section 23', '#section-23-2'),
  // Reports, reasons and what must be said in open court.
  s30: code('30', 'Section 30', '#section-30-2'),
  s55: code('55', 'Section 55'),
  // Seriousness.
  s59: code('59', 'Section 59'),
  s63: code('63', 'Section 63'),
  s64: code('64', 'Section 64'),
  s65: code('65', 'Section 65', '#section-65-2'),
  s66: code('66', 'Section 66', '#section-66-1'),
  s67: code('67', 'Section 67', '#section-67-2'),
  s68A: code('68A', 'Section 68A'),
  s73: code('73', 'Section 73', '#section-73-3'),
  // Minimum sentences.
  s312: code('312', 'Section 312', '#section-312-2A'),
  s313_4: code('313', 'Section 313(4)', '#section-313-4'),
  s314_4: code('314', 'Section 314(4)', '#section-314-4'),
  s315: code('315', 'Section 315', '#section-315-2A'),
  firearms6: {
    text: 'Schedule 6 to the Firearms Act 1968',
    href: `${LEGISLATION}/ukpga/1968/27/schedule/6`,
  },
  // Discharge.
  s79: code('79', 'Section 79', '#section-79-3'),
  s80: code('80', 'Section 80', '#section-80-5'),
  // Financial orders.
  s42_3: code('42', 'Section 42(3)', '#section-42-3'),
  s125: code('125', 'Section 125'),
  s135: code('135', 'Section 135'),
  // Community orders.
  s202: code('202', 'Section 202', '#section-202-1'),
  s204: code('204', 'Section 204', '#section-204-2'),
  s204_4: code('204', 'Section 204(4)', '#section-204-4'),
  s208_4: code('208', 'Section 208(4)', '#section-208-4'),
  s208_8: code('208', 'Section 208(8)', '#section-208-8'),
  s208_10: code('208', 'Section 208(10)', '#section-208-10'),
  s209: code('209', 'Section 209', '#section-209-2'),
  // Custody.
  s224: code('224', 'Section 224', '#section-224-1A'),
  s227: code('227', 'Section 227', '#section-227-1'),
  s230_7: code('230', 'Section 230(7)', '#section-230-7'),
  s231_8: code('231', 'Section 231(8)', '#section-231-8'),
  s232: code('232', 'Section 232', '#section-232-2'),
  s263: code('263', 'Section 263', '#section-263-2'),
  s264A: code('264A', 'Section 264A'),
  s264A_3: code('264A', 'Section 264A(3)', '#section-264A-3'),
  s277: code('277', 'Section 277'),
  s277A: code('277A', 'Section 277A', '#section-277A-2'),
  s277A_3: code('277A', 'Section 277A(3)', '#section-277A-3'),
  s286: code('286', 'Section 286'),
  s288: code('288', 'Section 288'),
  s325: code('325', 'Section 325', '#section-325-3'),
  // Dealing with the orders the offences were committed during.
  sch2para5: {
    text: 'Paragraph 5 of Schedule 2 of the Sentencing Act 2020',
    href: `${SA_2020}/schedule/2/paragraph/5`,
  },
  sch10para23: {
    text: 'Paragraph 23(2) of Schedule 10 of the Sentencing Act 2020',
    href: `${SA_2020}/schedule/10/paragraph/23#schedule-10-paragraph-23-2`,
  },
  sch10para23_5: {
    text: 'Paragraph 23(5) of Schedule 10 of the Sentencing Act 2020',
    href: `${SA_2020}/schedule/10/paragraph/23#schedule-10-paragraph-23-5`,
  },
  sch16para13: {
    text: 'Paragraph 13 of Schedule 16 of the Sentencing Act 2020',
    href: `${SA_2020}/schedule/16/paragraph/13#schedule-16-paragraph-13-1`,
  },
  sch16para14: {
    text: 'Paragraph 14 of Schedule 16 of the Sentencing Act 2020',
    href: `${SA_2020}/schedule/16/paragraph/14`,
  },
  // Other Acts.
  // Adjourning after conviction and before sentence, for inquiries or to decide how best
  // to deal with the case.
  mca10: {
    text: 'Section 10(3) of the Magistrates’ Courts Act 1980',
    href: `${MCA_1980}/section/10#section-10-3`,
  },
  ca7A: {
    text: 'Paragraph 7A of Schedule 5 of the Courts Act 2003',
    href: 'https://www.legislation.gov.uk/ukpga/2003/39/schedule/5#schedule-5-paragraph-7A',
  },
  ca8: {
    text: 'Paragraph 8 of Schedule 5 of the Courts Act 2003',
    href: 'https://www.legislation.gov.uk/ukpga/2003/39/schedule/5#schedule-5-paragraph-8',
  },
  ca9: {
    text: 'Paragraph 9 of Schedule 5 of the Courts Act 2003',
    href: 'https://www.legislation.gov.uk/ukpga/2003/39/schedule/5#schedule-5-paragraph-9',
  },
  caPart3: {
    text: 'Part 3 of Schedule 5 of the Courts Act 2003',
    href: 'https://www.legislation.gov.uk/ukpga/2003/39/schedule/5/part/3',
  },
  mca132: {
    text: 'Section 132 of the Magistrates’ Courts Act 1980',
    href: `${MCA_1980}/section/132`,
  },
  /** Not in force: it is to raise the most a summary offence can carry to 51 weeks. */
  cja281: {
    text: 'Section 281(5) of the Criminal Justice Act 2003',
    href: 'https://www.legislation.gov.uk/ukpga/2003/44/section/281#section-281-5',
  },
  mca133: {
    text: 'Section 133 of the Magistrates’ Courts Act 1980',
    href: `${MCA_1980}/section/133`,
  },
  rtoa26: { text: 'Section 26 of the Road Traffic Offenders Act 1988', href: `${RTOA_1988}/section/26` },
  rtoa34: { text: 'Section 34 of the Road Traffic Offenders Act 1988', href: `${RTOA_1988}/section/34` },
  rtoa34A: {
    text: 'Section 34A of the Road Traffic Offenders Act 1988',
    href: `${RTOA_1988}/section/34A#section-34A-7`,
  },
  rtoa35: { text: 'Section 35 of the Road Traffic Offenders Act 1988', href: `${RTOA_1988}/section/35` },
  rtoa35A: {
    text: 'Section 35A of the Road Traffic Offenders Act 1988',
    href: `${RTOA_1988}/section/35A#section-35A-4-h`,
  },
  rtoa35B: { text: 'Section 35B of the Road Traffic Offenders Act 1988', href: `${RTOA_1988}/section/35B` },
  rtoa36: { text: 'Section 36 of the Road Traffic Offenders Act 1988', href: `${RTOA_1988}/section/36` },
  rtoa44: { text: 'Section 44 of the Road Traffic Offenders Act 1988', href: `${RTOA_1988}/section/44` },
    // What "mental disorder" means. Read off the in-force text on 21 December 2026:
  // s.1(2) "any disorder or disability of the mind"; s.1(3) dependence on alcohol or
  // drugs is not one; s.1(2A) a learning disability counts, for the court's hospital
  // powers among others, only if "associated with abnormally aggressive or seriously
  // irresponsible conduct". The Mental Health Act 2025 (s.3) substitutes s.1(2A) and
  // (2B) and was not yet in force then — re-read this when it commences.
  mha1: { text: 'Section 1 of the Mental Health Act 1983', href: `${MHA_1983}/section/1` },
  /** Which section 54 requires of the doctor under section 35, and of one of the two under
   * sections 37 and 38. */
  mha12: { text: 'Section 12 of the Mental Health Act 1983', href: `${MHA_1983}/section/12` },
  mha35: { text: 'Section 35 of the Mental Health Act 1983', href: `${MHA_1983}/section/35` },
  mha37: {
    text: 'Section 37 of the Mental Health Act 1983',
    href: `${MHA_1983}/section/37`,
  },
  mha37_3: {
    text: 'Section 37(3) of the Mental Health Act 1983',
    href: `${MHA_1983}/section/37#section-37-3`,
  },
    // Restriction orders, which only the Crown Court can make; section 43 is how this
  // court sends a Defendant up for one, on the same three considerations.
    mha37s6: { text: 'Section 37(6) of the Mental Health Act 1983', href: `${MHA_1983}/section/37#section-37-6` },
  mha39A: { text: 'Section 39A of the Mental Health Act 1983', href: `${MHA_1983}/section/39A` },
  mha39: { text: 'Section 39 of the Mental Health Act 1983', href: `${MHA_1983}/section/39` },
  mha41: { text: 'Section 41 of the Mental Health Act 1983', href: `${MHA_1983}/section/41` },
  mha43: { text: 'Section 43 of the Mental Health Act 1983', href: `${MHA_1983}/section/43` },
  mha44: { text: 'Section 44 of the Mental Health Act 1983', href: `${MHA_1983}/section/44` },
  /** The direction for a place of safety until admission, on a remand for a report, on a
   * hospital order and on a committal to hospital. */
  mha35s4: { text: 'Section 35(4) of the Mental Health Act 1983', href: `${MHA_1983}/section/35#section-35-4` },
  mha37s4: { text: 'Section 37(4) of the Mental Health Act 1983', href: `${MHA_1983}/section/37#section-37-4` },
  mha44s3: { text: 'Section 44(3) of the Mental Health Act 1983', href: `${MHA_1983}/section/44#section-44-3` },
  mha48: { text: 'Section 48 of the Mental Health Act 1983', href: `${MHA_1983}/section/48` },
  mha55: { text: 'Section 55(1) of the Mental Health Act 1983', href: `${MHA_1983}/section/55` },

  mha38: {
    text: 'Section 38 of the Mental Health Act 1983',
    href: `${MHA_1983}/section/38#section-38-5`,
  },
  pccsa11: {
    text: 'Section 11 of the Powers of Criminal Courts (Sentencing) Act 2000',
    href: `${LEGISLATION}/ukpga/2000/6/section/11`,
  },
  surchargeOrder: {
    text: 'the Schedule to the Criminal Justice Act 2003 (Surcharge) Order 2012',
    href: `${LEGISLATION}/uksi/2012/1696/schedule`,
  },
} satisfies Record<string, Cite>

/** A requirement of Schedule 9, by the paragraph that sets its limits. */
export function sch9(paragraph: string): Cite {
  return {
    text: `Paragraph ${paragraph} of Schedule 9 of the Sentencing Act 2020`,
    href: `${SA_2020}/schedule/9/paragraph/${paragraph.replace(/\(.*/, '')}`,
  }
}

// ---- Figures -------------------------------------------------------------------

const DAYS_PER_MONTH = 30.4375

/** The most this court can pass for any one offence — s.224(1A): 6 months for a
 * summary offence, 12 months for an offence triable either way. The 12 months is for
 * convictions on or after 18 November 2024, which every conviction now being
 * sentenced is. */
export const LIMIT_MONTHS = { summary: 6, eitherWay: 12 }

/** And in all, where terms are made consecutive — s.133 of the Magistrates' Courts
 * Act 1980: no more than the longest term that could be passed for any one of the
 * offences, except that with two or more either-way offences the aggregate may
 * reach 12 months. Which comes to 6 months where every offence is summary. */
export const AGGREGATE_MONTHS = { summary: 6, eitherWay: 12 }

/** The shortest term of imprisonment a magistrates' court may pass (MCA 1980
 * s.132), and the shortest of detention in a young offender institution (s.263). */
export const MIN_CUSTODY_DAYS = { adult: 5, youngAdult: 21 }

/** The shortest term of imprisonment that can be suspended (s.277(2)). There is none for detention in a young
 * offender institution (s.264), which cannot be so short in the first place. */
export let MIN_SUSPENDED_DAYS = 14

/** The presumption that a short sentence is suspended — s.277A (21 and over) and
 * s.264A (18 to 20): for a term of not more than 12 months, where the offender was
 * convicted on or after 22 March 2026, which is taken as so and not asked. */
export const PRESUMPTION = { months: 12 }

/** Operational and supervision periods — s.288. The operational period's ceiling
 * rises to 3 years only for a term over 2 years, which is beyond this court. */
export const SSO_PERIOD_MONTHS = { min: 6, max: 24 }

/** A community order's end date — s.209: not more than 3 years after it is made. */
export const CO_MAX_MONTHS = 36

/** A conditional discharge — s.80(5): not more than 3 years. */
export const CD_MAX_MONTHS = 36

/** The fine in place of activating a suspended sentence — Sch 16 para 13(1)(c). */
export let SSO_BREACH_FINE_MAX = 2500

/** Takes the figures as they are now, in place of those above. The rest of them need a person to read the
 * Act, and are watched (backend/law.json). */
export function takeLimits({ limitMonths, aggregateMonths, leastDays, breachFine }: Figures): void {
  Object.assign(LIMIT_MONTHS, limitMonths)
  AGGREGATE_MONTHS.eitherWay = aggregateMonths
  Object.assign(MIN_CUSTODY_DAYS, { adult: leastDays.adult, youngAdult: leastDays.youngAdult })
  MIN_SUSPENDED_DAYS = leastDays.suspended
  SSO_BREACH_FINE_MAX = breachFine
}

export function monthsToDays(months: number): number {
  return months * DAYS_PER_MONTH
}
