import { describe, expect, test } from "bun:test"
import { READ_LIMIT, clauseIndex } from "./clause"

describe("clauseIndex", () => {
  const line = "前置き、本文，続き。次の文！最後?終わり"

  test("reads the clause before an offset, after a comma or a period of either width or a mark", () => {
    const index = clauseIndex(line)
    expect(index.before(line.indexOf("本文") + 2)).toBe("本文")
    expect(index.before(line.indexOf("続き") + 2)).toBe("続き")
    expect(index.before(line.indexOf("終わり"))).toBe("")
    expect(index.before(3)).toBe("前置き")
  })

  test("reads the whole sentence around an offset, and the part of it before the offset", () => {
    const index = clauseIndex(line)
    const at = line.indexOf("本文")
    expect(index.sentence(at)).toBe("前置き、本文，続き")
    expect(index.sentenceBefore(at)).toBe("前置き、")
    expect(index.sentence(line.indexOf("次"))).toBe("次の文")
    expect(index.sentence(line.indexOf("終わり"))).toBe("終わり")
  })

  test("reads no further than the limit on each side of the offset", () => {
    const long = "あ".repeat(READ_LIMIT * 3)
    const index = clauseIndex(long)
    const at = READ_LIMIT * 2
    expect(index.before(at)).toHaveLength(READ_LIMIT)
    expect(index.sentenceBefore(at)).toHaveLength(READ_LIMIT)
    expect(index.sentence(at)).toHaveLength(READ_LIMIT * 2)
  })

  test("reads a line without any break as one clause and one sentence", () => {
    const index = clauseIndex("区切りのない行")
    expect(index.before(4)).toBe("区切りの")
    expect(index.sentence(2)).toBe("区切りのない行")
    expect(index.sentenceBefore(2)).toBe("区切")
  })
})
