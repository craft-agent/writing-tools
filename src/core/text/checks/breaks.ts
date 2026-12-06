import type { Sentence, TextDocument } from "../model"
import { DIGIT } from "./chars"
import type { Occurrence } from "./convention"
import { runStart } from "./register"

const LINE_BREAK = /[\r\n]/
const IS_DIGIT = new RegExp(DIGIT)
/** The period that also writes a list number and a decimal point. */
const NUMBER_PERIOD = "．"

/** A sentence as the rule reads it, with the offset of the terminator it ends in, -1 when it ends without one. */
type Read = { start: number; end: number; mark: number }

/** The UTF-16 length of the first Unicode code point at `offset` in `text`. */
function firstPointLength(text: string, offset: number): number {
  const code = text.charCodeAt(offset)
  return code >= 0xd800 && code <= 0xdbff ? 2 : 1
}

/** The offset of the terminator the sentence ends in, or -1 when it ends without one. */
function terminatorAt(doc: TextDocument, { end, terminator }: Sentence): number {
  return terminator === null ? -1 : doc.masked.lastIndexOf(terminator, end - 1)
}

/** Whether the mark at `at` is a ． right after a digit, as in `１．` and `２．０`: a list number or a decimal point, where no sentence ends. */
function followsDigit(doc: TextDocument, at: number): boolean {
  return doc.masked[at] === NUMBER_PERIOD && at > 0 && IS_DIGIT.test(doc.masked[at - 1])
}

/**
 * The sentences of a paragraph as the rule reads them: one that ends in a ．
 * after a digit goes on into the next, and ends without a terminator when
 * none follows.
 */
function joinNumbers(doc: TextDocument, sentences: readonly Sentence[]): Read[] {
  const read: Read[] = []
  let start = -1
  let end = -1
  for (const sentence of sentences) {
    if (start < 0) start = sentence.start
    end = sentence.end
    const mark = terminatorAt(doc, sentence)
    if (followsDigit(doc, mark)) continue
    read.push({ start, end, mark })
    start = -1
  }
  if (start >= 0) read.push({ start, end, mark: -1 })
  return read
}

/**
 * Every boundary between two consecutive sentences of a body-text paragraph
 * that both end in a terminator: `line` when a line break lies between them
 * (spanning from the terminator through the sentence's end), and `inline` when
 * the next sentence starts on the same line (spanning from the terminator
 * through the first character of the next sentence). What follows a sentence
 * without ending in a terminator (an image, a link or a label on the next
 * line) is not one, nor are terminators alone (as after a space), and
 * a ． after a digit ends none. A paragraph's last sentence fits both styles
 * and is not counted, and a paragraph where any sentence wraps across a line
 * break on its own is skipped.
 */
export function findSentenceBreak(doc: TextDocument): Occurrence[] {
  const occurrences: Occurrence[] = []
  let cursor = 0
  for (const block of doc.blocks) {
    if (block.kind !== "prose") continue
    while (cursor < doc.sentences.length && doc.sentences[cursor].start < block.start) cursor++
    const own: Sentence[] = []
    for (; cursor < doc.sentences.length && doc.sentences[cursor].start < block.end; cursor++) {
      own.push(doc.sentences[cursor])
    }
    if (own.some(({ start, end }) => LINE_BREAK.test(doc.text.slice(start, end)))) continue
    const sentences = joinNumbers(doc, own)
    if (sentences.length < 2) continue
    for (let index = 0; index < sentences.length - 1; index++) {
      const current = sentences[index]
      const next = sentences[index + 1]
      if (current.mark < 0 || runStart(doc.masked, next.mark) <= next.start) continue
      if (LINE_BREAK.test(doc.text.slice(current.end, next.start))) {
        occurrences.push({ value: "line", start: current.mark, end: current.end })
      } else {
        occurrences.push({
          value: "inline",
          start: current.mark,
          end: next.start + firstPointLength(doc.text, next.start),
        })
      }
    }
  }
  return occurrences
}
