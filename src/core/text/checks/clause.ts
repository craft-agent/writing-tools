/** The characters that end a clause: the commas and periods of both widths, and the exclamation and question marks. */
export const CLAUSE_BREAKS = "、。，．！？!?"

/** The characters that end a sentence: the periods and the exclamation and question marks. */
export const SENTENCE_ENDS = "。．！？!?"

/**
 * How far a clause or a sentence is read on each side of an offset. A real
 * sentence ends well within it; a line with no break reads no further, so the
 * text returned for each match stays bounded.
 */
export const READ_LIMIT = 200

/** The clause and the sentence around an offset of one line, each read within {@link READ_LIMIT} of the offset. */
export type ClauseIndex = {
  /** The text from just after the last clause break before `at`, up to `at`. */
  before(at: number): string
  /** The text from just after the last sentence end before `at`, up to the next sentence end at or after `at`, or the end of the line. */
  sentence(at: number): string
  /** The text from just after the last sentence end before `at`, up to `at`. */
  sentenceBefore(at: number): string
}

/** How many offsets of the ascending list lie before `at`. */
function countBefore(offsets: readonly number[], at: number): number {
  let low = 0
  let high = offsets.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (offsets[middle] < at) low = middle + 1
    else high = middle
  }
  return low
}

/**
 * The index of a line: one scan finds every clause break and sentence end, and
 * each question about an offset is then answered by a binary search instead of
 * a scan of the line, and returns at most {@link READ_LIMIT} characters on each
 * side of the offset.
 */
export function clauseIndex(line: string): ClauseIndex {
  const breaks: number[] = []
  const ends: number[] = []
  for (let at = 0; at < line.length; at++) {
    const char = line[at]
    if (CLAUSE_BREAKS.includes(char)) breaks.push(at)
    if (SENTENCE_ENDS.includes(char)) ends.push(at)
  }
  /** The start of the text after the last of `offsets` before `at`, no further back than the limit. */
  const startBefore = (offsets: readonly number[], at: number): number => {
    const count = countBefore(offsets, at)
    return Math.max(count === 0 ? 0 : offsets[count - 1] + 1, at - READ_LIMIT)
  }
  return {
    before(at) {
      return line.slice(startBefore(breaks, at), at)
    },
    sentence(at) {
      const count = countBefore(ends, at)
      const end = count < ends.length ? ends[count] : line.length
      return line.slice(startBefore(ends, at), Math.min(end, at + READ_LIMIT))
    },
    sentenceBefore(at) {
      return line.slice(startBefore(ends, at), at)
    },
  }
}
