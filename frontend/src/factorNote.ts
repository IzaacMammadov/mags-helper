import type { NoteBlock } from './types'

export const wordsOf = (block: NoteBlock): string => block.runs.map((r) => r.text).join('').trim()

/** Said under every factor alike, and so of none in particular: the date it took effect, and
 * the reminder about double counting, which the page gives once for them all. */
const COMMON = /^(effective from\b|care should be taken to avoid double counting)/i

/** What a guideline says about the factor itself. */
export const aboutFactor = (blocks: NoteBlock[]): NoteBlock[] => blocks.filter((b) => !COMMON.test(wordsOf(b)))

/** One thing said about a factor, with whatever hangs from it. */
export interface Statement {
  kind: 'heading' | 'text' | 'numbered'
  /** Its number, where it is one of a numbered run. */
  marker: string
  lead: NoteBlock | null
  /** The points listed under it, and any passage quoted there, in the order they come. */
  under: { kind: 'points' | 'quote'; blocks: NoteBlock[] }[]
}

/** The explanation as separate statements, each of which can be read on its own. */
export function statementsOf(blocks: NoteBlock[]): Statement[] {
  const out: Statement[] = []
  for (const block of blocks) {
    const numbered = block.kind === 'point' && block.depth === 1 && /^\d+\.$/.test(block.marker) && !block.quote
    if (numbered || block.kind === 'heading' || (block.kind === 'text' && !block.quote && block.depth === 0)) {
      out.push({
        kind: numbered ? 'numbered' : block.kind === 'heading' ? 'heading' : 'text',
        marker: numbered ? block.marker.replace('.', '') : '',
        lead: block,
        under: [],
      })
      continue
    }
    // Nothing is to hang from a heading: what follows one stands by itself.
    if (out.length === 0 || out[out.length - 1].kind === 'heading') {
      out.push({ kind: 'text', marker: '', lead: null, under: [] })
    }
    const { under } = out[out.length - 1]
    const kind = block.quote ? 'quote' : 'points'
    const last = under[under.length - 1]
    if (last?.kind === kind) last.blocks.push(block)
    else under.push({ kind, blocks: [block] })
  }
  return out
}
