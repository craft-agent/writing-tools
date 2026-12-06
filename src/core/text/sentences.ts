import { MASK_CHAR, RUN_MARKS, TERMINATORS, type Block, type Line, type Sentence, type Terminator } from "./model"

/** The characters whose runs open and close emphasis. */
const EMPHASIS_DELIMITERS = new Set([..."*_~"])
const BACKSLASH = "\\"

/** The brackets inside which a terminator does not end a sentence and a comma does not end a clause. */
export const OPENING_BRACKETS = new Set([..."「『（("])
export const CLOSING_BRACKETS = new Set([..."」』）)"])
/** What may follow a terminator and still belong to its sentence. */
const TRAILING_CLOSERS = new Set([..."」』）)]】〉》\"'”’"])
const ASCII_LAST = 0x7f
const WHITESPACE = /\s/

function isTerminator(char: string): char is Terminator {
  return (TERMINATORS as readonly string[]).includes(char)
}

/** Whether the terminator at `at` ends its sentence: `!` and `?` do only before a space, the end of the line or a non-ASCII character. */
function endsSentence(masked: string, at: number, stop: number): boolean {
  if (masked[at] !== "!" && masked[at] !== "?") return true
  if (at + 1 >= stop) return true
  const next = masked[at + 1]
  return WHITESPACE.test(next) || next.charCodeAt(0) > ASCII_LAST
}

/** The run of the same character that starts at `at`, within `stop`: its text and its end offset. */
function readRun(masked: string, at: number, stop: number): { key: string; end: number } {
  let end = at + 1
  while (end < stop && masked[end] === masked[at]) end++
  return { key: masked.slice(at, end), end }
}

/** The end of the run of marks that starts at `at`: the index after its last mark, within the line. */
function runEnd(masked: string, at: number, stop: number): number {
  let end = at + 1
  while (end < stop && RUN_MARKS.has(masked[end])) end++
  return end
}

/**
 * The sentences of one block, read from the masked text; a terminator inside
 * brackets does not end one. A run of `！？!?` ends a sentence when any mark in
 * it would end one, and then ends it at its last mark. A terminator ends its
 * sentence together with the closing brackets and quotes, the emphasis
 * delimiters that close an emphasis opened earlier in the block, and the
 * backslash of a hard line break, right after it.
 */
function sentencesOf(block: Block, text: string, masked: string, lines: readonly Line[]): Sentence[] {
  const found: Sentence[] = []
  const runs = new Map<string, number>()
  let start = -1
  let last = -1
  let depth = 0
  for (const number of block.lines) {
    const line = lines[number - 1]
    for (let at = line.contentStart; at < line.contentEnd; at++) {
      const char = masked[at]
      if (char === MASK_CHAR || WHITESPACE.test(char)) continue
      if (start < 0) start = at
      last = at + 1
      if (EMPHASIS_DELIMITERS.has(char)) {
        const escaped = at > 0 && masked[at - 1] === MASK_CHAR && text[at - 1] === BACKSLASH
        if (escaped) continue
        const { key, end } = readRun(masked, at, line.contentEnd)
        runs.set(key, (runs.get(key) ?? 0) + 1)
        last = end
        at = end - 1
      } else if (OPENING_BRACKETS.has(char)) depth++
      else if (CLOSING_BRACKETS.has(char)) depth = Math.max(0, depth - 1)
      else if (depth === 0 && isTerminator(char)) {
        const marks = RUN_MARKS.has(char) ? runEnd(masked, at, line.contentEnd) : at + 1
        let ends = false
        for (let mark = at; mark < marks; mark++) ends ||= endsSentence(masked, mark, line.contentEnd)
        if (!ends) {
          last = marks
          at = marks - 1
          continue
        }
        let end = marks
        while (end < line.contentEnd) {
          if (TRAILING_CLOSERS.has(masked[end])) {
            end++
          } else if (EMPHASIS_DELIMITERS.has(masked[end])) {
            const run = readRun(masked, end, line.contentEnd)
            const count = runs.get(run.key) ?? 0
            if (count % 2 === 0) break
            runs.set(run.key, count + 1)
            end = run.end
          } else {
            break
          }
        }
        if (masked[end] === BACKSLASH && end + 1 === line.contentEnd) end++
        found.push({ start, end, kind: block.kind, terminator: masked[marks - 1] as Terminator })
        start = -1
        at = end - 1
      }
    }
  }
  if (start >= 0) found.push({ start, end: last, kind: block.kind, terminator: null })
  return found
}

/**
 * Splits every block into sentences. A soft line break does not end one; a
 * terminator ends it, together with the closing brackets and quotes, the
 * emphasis delimiters that close an emphasis opened earlier in the block, and
 * the backslash of a hard line break, right after it; a run of `！？!?` that
 * ends a sentence ends it at its last mark. A heading is one sentence and a
 * table row has none.
 */
export function splitSentences(
  text: string,
  masked: string,
  lines: readonly Line[],
  blocks: readonly Block[],
): Sentence[] {
  const sentences: Sentence[] = []
  for (const block of blocks) {
    if (block.kind === "table") continue
    const found = sentencesOf(block, text, masked, lines)
    if (block.kind === "heading" && found.length > 1) {
      sentences.push({ ...found[0], end: found[found.length - 1].end, terminator: found[found.length - 1].terminator })
    } else {
      sentences.push(...found)
    }
  }
  return sentences
}
