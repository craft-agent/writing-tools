import { describe, expect, test } from "bun:test"
import { hits, reasons, run } from "./notation.testing"

describe("sentence_break as a convention", () => {
  const mixed = ["一文目です。", "二文目です。", "三文目です。四文目です。"].join("\n")
  const breaks = (text: string, given = {}) => hits(text, given).filter(([rule]) => rule === "sentence_break")

  test("is held to the text's majority, spanning the terminator or the unsplit boundary", () => {
    expect(hits(mixed)).toEqual([["sentence_break", "。四"]])
    expect(reasons(mixed)).toEqual(["inline here; the text mostly uses line (2 to 1)"])
    expect(run(mixed).settled?.sentence_break).toBe("line")
  })

  test("is held to `inline` or `line` when given as an argument or a setting", () => {
    expect(hits("一文目です。\n二文目です。", { sentence_break: "inline" })).toEqual([["sentence_break", "。"]])
    expect(reasons("一文目です。\n二文目です。", {}, { sentence_break: "inline" })).toEqual([
      "uses line where the setting expects inline",
    ])
    expect(hits("一文目です。二文目です。", { sentence_break: "line" })).toEqual([["sentence_break", "。二"]])
  })

  test("counts trailing quotes with the terminator and handles surrogate pairs at the next sentence", () => {
    expect(hits("“一文目です。”\n二文目です。", { sentence_break: "inline" })).toEqual([["sentence_break", "。”"]])
    expect(hits("一文目です。𠮷野家へ行く。", { sentence_break: "line" })).toEqual([["sentence_break", "。𠮷"]])
  })

  test("draws nothing from one-sentence paragraphs, list items, quotations or fixed-width wrapped paragraphs", () => {
    const oneEach = "一文目です。\n\n二文目です。"
    expect(hits(oneEach, { sentence_break: "line" })).toEqual([])
    expect(hits(oneEach, { sentence_break: "inline" })).toEqual([])
    expect(run(oneEach).settled?.sentence_break).toBeUndefined()
    expect(hits("- 一文目です。二文目です。", { sentence_break: "line" })).toEqual([])
    expect(hits("> 一文目です。二文目です。", { sentence_break: "line" })).toEqual([])
    expect(hits("長い一文目の途中で\n折り返した文です。二文目です。\n三文目です。")).toEqual([])
  })

  test("reads body-text paragraphs inside a GitHub alert", () => {
    expect(hits("> [!WARNING]\n> 一文目です。\n> 二文目です。", { sentence_break: "inline" })).toEqual([
      ["sentence_break", "。"],
    ])
  })

  test("is held to the majority across paragraphs", () => {
    const paragraphs = "一文目です。二文目です。三文目です。\n\n四文目です。\n五文目です。"
    expect(hits(paragraphs)).toEqual([["sentence_break", "。"]])
    expect(reasons(paragraphs)).toEqual(["line here; the text mostly uses inline (2 to 1)"])
  })

  test("counts only a boundary between two sentences that end in a terminator", () => {
    expect(hits("以下の画面が表示されます。\n![設定画面](settings.png)", { sentence_break: "inline" })).toEqual([])
    expect(hits("詳細は次のとおりです。\n[ドキュメント](https://example.com)", { sentence_break: "inline" })).toEqual(
      [],
    )
    expect(hits("以上です。\n担当：山田", { sentence_break: "inline" })).toEqual([])
    expect(hits("一文目です。二文目", { sentence_break: "line" })).toEqual([])
    expect(breaks("一文目です。二文目です。\n\n以下の画面が表示されます。\n![設定画面](settings.png)")).toEqual([])
  })

  test("reads a run of terminators as one sentence end", () => {
    const text = "一文目です。\n本当ですか！？\n三文目です。"
    expect(hits(text)).toEqual([])
    expect(run(text).settled?.sentence_break).toBe("line")
    expect(hits(text, { sentence_break: "inline" })).toEqual([
      ["sentence_break", "。"],
      ["sentence_break", "？"],
    ])
    expect(hits("本当ですか！？次です。", { sentence_break: "line" })).toEqual([["sentence_break", "？次"]])
    expect(hits("一文目です。！？", { sentence_break: "line" })).toEqual([])
  })

  test("takes a ． after a digit for a list number or a decimal point, not for a sentence end", () => {
    const numbered = "手順は次のとおりです。\n１．設定を開きます。\n２．保存します。"
    expect(breaks(numbered)).toEqual([])
    expect(breaks(numbered, { sentence_break: "inline" })).toEqual([
      ["sentence_break", "。"],
      ["sentence_break", "。"],
    ])
    expect(breaks("バージョンは２．０です。次に進みます。", { sentence_break: "line" })).toEqual([
      ["sentence_break", "。次"],
    ])
    expect(breaks("完了しました。\n２．", { sentence_break: "inline" })).toEqual([])
    expect(breaks("以上です。\n１．設定を開く", { sentence_break: "inline" })).toEqual([])
    expect(breaks("初めです。次です。\n２．\n３．", { sentence_break: "line" })).toEqual([["sentence_break", "。次"]])
  })

  test("counts the emphasis and the hard-break backslash that close a sentence with it", () => {
    expect(breaks("**最初です。**\n次です。", { sentence_break: "inline" })).toEqual([["sentence_break", "。**"]])
    expect(breaks("**最初です。**次です。", { sentence_break: "line" })).toEqual([["sentence_break", "。**次"]])
    expect(breaks("最初です。\\\n次です。", { sentence_break: "inline" })).toEqual([["sentence_break", "。\\"]])
  })

  test("reads CRLF line breaks, and an inline pair inside a GitHub alert", () => {
    expect(hits("一文目です。\r\n二文目です。", { sentence_break: "inline" })).toEqual([["sentence_break", "。"]])
    expect(hits("> [!NOTE]\n> 一文目です。二文目です。", { sentence_break: "line" })).toEqual([
      ["sentence_break", "。二"],
    ])
  })
})
