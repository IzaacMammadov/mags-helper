// Where the Sentencing Council's guidance lives. Every pointer the sentencing
// sections make to a guideline is one of these, so a moved page is mended in one
// place.

const COUNCIL = 'https://www.sentencingcouncil.org.uk'

/** Imposition of community and custodial sentences, and the sections of it the
 * tool points into. The section headings carry these ids on the Council's page. */
export const IMPOSITION = `${COUNCIL}/guidelines/imposition-of-community-and-custodial-sentences/?source=7510`
export const IMPOSITION_THRESHOLDS = `${IMPOSITION}#header_3`
export const IMPOSITION_PSR = `${IMPOSITION}#header_4`
export const IMPOSITION_COMMUNITY = `${IMPOSITION}#header_6`
export const IMPOSITION_LEVELS = `${IMPOSITION}#header_7`
export const IMPOSITION_REQUIREMENTS = `${IMPOSITION}#header_8`
export const IMPOSITION_CUSTODY = `${IMPOSITION}#header_9`
export const IMPOSITION_SUSPENDED = `${IMPOSITION}#header_10`

/** Reduction in sentence for a guilty plea. */
export const GUILTY_PLEA = `${COUNCIL}/guidelines/reduction-in-sentence-for-a-guilty-plea-first-hearing-on-or-after-1-june-2017/`
export const GUILTY_PLEA_LEVEL = `${GUILTY_PLEA}#header_3`

/** Allocation and committal for sentence: when to commit rather than sentence here. */
export const ALLOCATION = `${COUNCIL}/guidelines/allocation-and-committal-for-sentence/?source=7510`

export const TOTALITY = `${COUNCIL}/guidelines/totality/`
export const TOTALITY_CUSTODY = `${TOTALITY}#header_2`
export const TOTALITY_NON_CUSTODIAL = `${TOTALITY}#header_4`

/** The General guideline: the factors and their explanations, and the approach
 * where an offence has no guideline of its own. */
export const GENERAL_GUIDELINE = `${COUNCIL}/guidelines/general-guideline-overarching-principles/`

export const MENTAL_DISORDERS = `${COUNCIL}/guidelines/sentencing-offenders-with-mental-disorders-developmental-disorders-or-neurological-impairments/`
export const DOMESTIC_ABUSE = `${COUNCIL}/guidelines/domestic-abuse-overarching-principles/`

export const BREACH_CO = `${COUNCIL}/guidelines/breach-of-a-community-order/`

// Supplementary information.
export const FINES_APPROACH = 'https://sentencingcouncil.org.uk/supplementary-information/approach-to-fines/?source=7510'
export const ANCILLARY_ORDERS = `${COUNCIL}/supplementary-information/ancillary-orders/`
export const COMPENSATION = `${COUNCIL}/supplementary-information/compensation/`
export const OTHER_FINANCIAL_ORDERS = `${COUNCIL}/supplementary-information/other-financial-orders/`
export const DISQUALIFICATION = `${COUNCIL}/supplementary-information/road-traffic-offences-disqualification/`
export const HATE_CRIME = `${COUNCIL}/supplementary-information/hate-crime/`

// The Council's own tools, whose workings the tool follows.
export const FINE_CALCULATOR = `${COUNCIL}/fine-calculator/`
export const PRONOUNCEMENT_BUILDER = `${COUNCIL}/pronouncement-builder/`
export const DRINK_DRIVE_CALCULATOR = `${COUNCIL}/drink-driving-calculator/`
