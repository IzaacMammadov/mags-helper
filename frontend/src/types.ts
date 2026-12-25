export type ClassificationKind =
  | 'summary_imprisonable'
  | 'summary_non_imprisonable'
  | 'either_way'
  | 'indictable'
  | 'breach'
  | 'civil'
  | 'enforcement'
  | 'unknown'

export interface Classification {
  kind: ClassificationKind
  label: string
  detail: string
}

/** The longest term an offence carries, in months; 0 where it is only fined. */
export type Longest = number | 'life'

/** The most an offence can be fined, as its Act has it: a level of the standard scale, or a sum in pounds. One with no
 * limit, level 5 included, has none of these. */
export type MostFine = { level: 1 | 2 | 3 | 4 } | number

/** What the law fixes for an offence beyond how it is tried, from backend/limits: only what is not so of every
 * offence tried as it is. */
export interface Limits {
  /** The longest term a Magistrates' Court can impose for it, in months: 0 for none. */
  months?: number
  /** That term in days, where its Act has it in days. */
  days?: number
  /** The longest term on a second or later conviction for it, in months, where that is longer. */
  repeat?: number
  /** How far custody can be set before any reduction for a guilty plea, in months. */
  line?: number
  /** The most it can be fined, and the most where the vehicle was of the kind asked about or the Defendant has been
   * convicted of it before, null being no limit. */
  fine?: MostFine
  larger?: MostFine | null
  ask?: 'goods' | 'passengers' | 'previous'
  /** What that gives way to where it comes to more: three times what the goods were worth or the VAT came to, or five
   * times the annual duty. */
  orIfGreater?: 'goods' | 'vat' | 'duty'
  /** The longest term for it in the Crown Court, where it can be tried there. */
  indictment?: Longest
  /** Which of these are not known, for an offence without a guideline, and so are asked. */
  unknown?: ('custody' | 'fine' | 'indictment')[]
  /** Nothing is held of its maximum, though it has a guideline. */
  unread?: boolean
  /** What it has a minimum sentence for: a threat with a weapon, or a second offence with one; or a third
   * domestic burglary, a third of trafficking in Class A drugs, or carrying a prohibited firearm, each of which
   * makes it triable only on indictment. */
  least?: 'threat' | 'second' | 'burglary' | 'trafficking' | 'firearm'
  /** Its title does not say whether the drug is a Class A one. */
  class?: boolean
  /** It is in Schedule 18 of the Sentencing Act 2020, as this kind of offence. */
  specified?: 'violent' | 'sexual' | 'terrorism'
  /** It is in Schedule 14. */
  schedule14?: boolean
  /** It cannot be given a conditional discharge. */
  notConditional?: boolean
  /** It can be punished with imprisonment only where the Defendant has been convicted of it before. */
  again?: boolean
  /** Its Act says 51 weeks, which is read as the shorter term until Section 281(5) of the Criminal Justice Act 2003 is
   * in force. */
  weeks51?: boolean
  /** It is theft from a shop, which is a summary offence where the goods are worth £200 or less. */
  shopTheft?: boolean
}

export interface Offence {
  code: string
  title: string
  legislation: string
  categoryCode: string
  custodial: string
  recordable: string
  dvlaCode: string
  startDate: string
  blocked: string
  xhb: string
  offenceClass: string
  classification: Classification | null
  /** Absent from a case saved before there were any, until the offence is looked up again. */
  limits?: Limits
  /** Its guideline. Empty where it has none, and where which of several applies is still to be said. */
  guidelineUrl: string
  guidelineName: string
  /** The guidelines it could have, where the facts and not the charge decide which. */
  guidelineChoices?: GuidelineChoice[]
  /** And that which of them applies has been said. */
  guidelineChosen?: boolean
  /** What the bench has said of it, where it has no guideline. */
  said?: Said
}

/** What is asked of an offence without a guideline. */
export interface Said {
  /** The longest term a Magistrates' Court can impose for it, in months. */
  custody?: number
  /** Whether it is sentenced by the guideline for an analogous offence, and which that is. */
  analogous?: boolean
  guideline?: {
    url: string
    label: string
    /** It is for an offence which carries custody. */
    custodial: boolean
  }
  /** The longest term in the Crown Court. */
  crown?: Longest
}

export interface GuidelineChoice {
  /** What it is called to be picked by. */
  label: string
  url: string
  name: string
}

export interface SearchResult {
  code: string
  title: string
  score: number
  hasGuideline: boolean
}

export interface GuidelineLevel {
  label: string
  factors: string[]
}

export interface GuidelineSection {
  title: string
  levels: GuidelineLevel[]
  /** Which side of the sentence table it settles, where its title does not say. */
  axis: 'culpability' | 'harm' | null
}

export interface GridCell {
  startingPoint: string
  categoryRange: string
  /** Points or disqualification, where the guideline gives them by the same categories. */
  endorsement: string
}

export interface SentenceGrid {
  culpabilities: string[]
  harms: string[]
  cells: GridCell[][] // cells[harm][culpability]
}

export interface FlatTable {
  rows: string[][] // first row is the header
}

export interface TextOutcome {
  startingPoint: string
  range: string
}

/** Two-stage culpability combination table (e.g. firearms):
 * rows × cols -> final culpability category letter. */
export interface CulpMatrix {
  rowAxis: string
  colAxis: string
  rows: string[]
  cols: string[]
  values: string[][]
}

export interface SelectorOption {
  label: string
  factors: string[]
  fields: Record<string, string>
  /** (culpability, harm) key combinations that select this option; null side
   * = unconstrained. Empty = fallback option. */
  pairs: [string | null, string | null][]
  /** Column-oriented selectors only: this option's column in `Selector.table`. */
  column: number | null
}

/** A choose-one lookup derived from the guideline's sentence table. */
export interface Selector {
  title: string
  showTable: boolean
  options: SelectorOption[]
  /** Column-oriented selectors only (e.g. speeding): the lookup table the
   * options came from, and which of its rows carry the outcome. */
  table: FlatTable | null
  outcomeRows: number[]
}

/** One of several sentence tables a guideline has, each for a different form of the offence. */
export interface SentenceTable {
  title: string
  /** The groups to pick from, where they are not the guideline's own. */
  sections: GuidelineSection[] | null
  grid: SentenceGrid | null
  selector: Selector | null
  outcome: TextOutcome | null
}

/** One list of step-two factors as the guideline heads it, e.g. "Statutory
 * aggravating factors" / "Other aggravating factors". */
export interface FactorGroup {
  title: string
  factors: string[]
}

/** Words of an explanation set alike: bold, or a link, or neither. */
export interface NoteRun {
  text: string
  bold: boolean
  href: string
}

/** One paragraph, heading or point of what a guideline says about a factor. */
export interface NoteBlock {
  kind: 'text' | 'heading' | 'point'
  runs: NoteRun[]
  /** What stands before a point: "•", or its number. */
  marker: string
  /** Quoted, or set apart as a warning is. */
  quote: boolean
  /** How far in it is set, by the lists it is inside. */
  depth: number
}

/** What the guideline says about each factor it explains, by the factor as it is listed. */
export interface FactorNotes {
  aggravating: Record<string, NoteBlock[]>
  mitigating: Record<string, NoteBlock[]>
}

/** One level of an aggravated form of the offence, and what the guideline says to
 * do to the sentence at that level. */
export interface UpliftLevel {
  label: string
  /** What puts a case at this level, where the guideline says. */
  factors: string[]
  uplift: string
}

/** An aggravated form of the offence which the guideline sentences by uplift: the
 * basic offence is sentenced first, and the sentence then increased. */
export interface Uplift {
  kind: 'hostility' | 'emergency' | 'other'
  title: string
  /** The aggravated offence's own maximum, as the guideline states it. */
  maximum: string
  levels: UpliftLevel[]
}

/** One step of the guideline, by its heading. */
export interface GuidelineStep {
  number: number | null
  title: string
  /** The heading's id on the Council's page, so the step can be linked to. */
  anchor: string
}

export interface GuidelineFactors {
  code: string
  url: string
  name: string
  sections: GuidelineSection[]
  /** Step two: the factors that move the sentence from the starting point. */
  aggravating: FactorGroup[]
  mitigating: string[]
  /** Aggravated forms of the offence sentenced by uplift, where there are any. */
  uplifts: Uplift[]
  steps: GuidelineStep[]
  grid: SentenceGrid | null
  tables: FlatTable[]
  outcome: TextOutcome | null
  /** Motoring offences only: endorsement/points position or "Non-endorsable". */
  pointsNote: string | null
  culpMatrix: CulpMatrix | null
  selector: Selector | null
  /** The sentence tables, where there are several and the charge does not say which applies; and what
   * to ask to settle it. */
  variants: SentenceTable[]
  question: string
  /** The day it takes effect, as 2027-01-01, where it was published before then. */
  effectiveFrom: string | null
  /** An excise penalty, which is not a fine: what the guideline says is payable with it. */
  excise: string | null
  /** The starting point goes up with how far over its weight the vehicle was. */
  byOverload: boolean
  /** A high impact on the victim raises the category of harm by one. */
  byImpact: boolean
  /** Harm goes by what was intended where there was no child, as there may not have been. */
  byIntent: boolean
  /** Standardised maximum penalty, e.g. "6 months’ custody" / "level 3 fine
   * (£1,000)" — fine levels carry their current cash maximum, and any caveat the
   * guideline attaches is kept (e.g. the low-value shoplifting proviso). */
  maximum: string | null
}
