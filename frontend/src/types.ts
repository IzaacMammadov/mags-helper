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
  guidelineUrl: string
  guidelineName: string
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
}

export interface GridCell {
  startingPoint: string
  categoryRange: string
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
  /** Standardised maximum penalty, e.g. "6 months’ custody" / "level 3 fine
   * (£1,000)" — fine levels carry their current cash maximum, and any caveat the
   * guideline attaches is kept (e.g. the low-value shoplifting proviso). */
  maximum: string | null
}
