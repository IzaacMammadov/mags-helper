/** The orders a court makes whose breach is an offence of its own, by the names they go by. */
const ORDERS = [
  'restraining',
  'non-molestation',
  'criminal behaviour',
  'anti-?social behaviour',
  'gang',
  'civil',
  'sexual harm prevention',
  'sexual offences? prevention',
  'foreign travel(?: restriction)?',
  'travel restriction',
  'sexual risk',
  'risk of sexual harm',
  'stalking protection',
  'domestic (?:abuse|violence) protection',
  'serious violence reduction',
  'knife crime prevention',
  'slavery and trafficking(?: risk or)? prevention',
  'serious crime prevention',
  'serious disruption prevention',
  'violent offender',
  'football banning',
  'respect',
  'female genital mutilation protection',
  'forced marriage protection',
  'parenting',
  'drinking banning',
  'licensing exclusion',
  '(?<!police )closure',
]
const COURT_ORDER = new RegExp(`\\b(?:${ORDERS.join('|')}) (?:order|injunction)\\b|\\bSHPO\\b|\\bSOPO\\b`, 'i')
const BREACHED = /\bbreach|contraven|prohibited act|\bfail(?:s|ed|ing|ure)? (?:to )?comply/i
/** Failing to notify the police under one, or refusing them something, is not breaking the order itself. */
const NOT_ITSELF = /notif|\bnotice\b|statement|undertaking|information|^(?:application|adjournment|complaint|proceedings|review)\b/i

/** Whether an offence is itself the breach of a court order, by its title. One that does not say so may still
 * be, or be closely connected with one, which only the facts can tell. */
export const breachesOrder = (title: string): boolean =>
  COURT_ORDER.test(title) && BREACHED.test(title) && !NOT_ITSELF.test(title)
