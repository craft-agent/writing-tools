/** One heading of a Markdown text: its level and its text. */
export type Heading = { level: number; text: string }

/** Every heading of a Markdown text: its level and its text. Fenced code is not read. */
export function headingsOf(markdown: string): Heading[] {
  let fenced = false
  const headings: Heading[] = []
  for (const line of markdown.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced
    const match = fenced ? null : /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line)
    if (match !== null) headings.push({ level: match[1].length, text: match[2] })
  }
  return headings
}

/** The anchors GitHub gives the headings: lowercase, punctuation other than `-` and `_` removed, spaces as `-`, a repeat numbered. */
export function anchorsOf(headings: readonly { text: string }[]): string[] {
  const seen = new Map<string, number>()
  return headings.map(({ text }) => {
    const anchor = text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "")
      .replace(/\s/g, "-")
    const count = seen.get(anchor) ?? 0
    seen.set(anchor, count + 1)
    return count === 0 ? anchor : `${anchor}-${count}`
  })
}
