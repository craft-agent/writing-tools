import { describe, expect, test } from "bun:test"
import type { Genre } from "../rules"
import { matched, reasonsOf } from "./expression.testing"
import { compile } from "./phrases"
import { WAGO_PATTERNS } from "./wago"

describe("the list of casual_wago patterns", () => {
  test("matches its sample, each pattern unique", () => {
    const patterns = WAGO_PATTERNS.map(({ pattern }) => pattern)
    expect(new Set(patterns).size).toBe(patterns.length)
    for (const { pattern, sample } of WAGO_PATTERNS) expect(compile(pattern).exec(sample)?.[0]).toBeTruthy()
  })
})

describe("casual_wago", () => {
  const find = (text: string, genre?: Genre) => matched("casual_wago", text, genre === undefined ? {} : { genre })
  const why = (text: string) => reasonsOf("casual_wago", text)

  test("is on by default in general, technical and business text, and off in essays", () => {
    for (const genre of ["general", "technical", "business"] as const) {
      expect(find("新しいオプションを足す。ログを吐く。", genre)).toEqual(["オプションを足す", "ログを吐く"])
    }
    expect(find("新しいオプションを足す。ログを吐く。", "essay")).toEqual([])
  })

  test("reports 足す on technical, document and inline-code targets across inflections", () => {
    expect(find("引数を足す。テストを新しく足します。設定も足した。")).toEqual([
      "引数を足す",
      "テストを新しく足します",
      "設定も足した",
    ])
    expect(find("余計な本文は足さない。新しい列が足される。")).toEqual(["本文は足さない", "列が足される"])
    expect(find("見出しを足して、設定値を足せば、API を足せる。")).toEqual([
      "見出しを足して",
      "設定値を足せば",
      "API を足せる",
    ])
    expect(find("新しく足したオプションと今回足すルールを確認する。")).toEqual(["足したオプション", "足すルール"])
    expect(find("`--verbose` を足す。`timeout` が足された。")).toEqual(["を足す", "が足された"])
    expect(why("オプションを足す。")).toEqual([
      'casual wago "オプションを足す"; "追加する" or "加える" is the standard technical wording',
    ])
  })

  test("is quiet on arithmetic addition, physical quantities, 足りる, に足る and compound verbs", () => {
    expect(find("カウンターに 1 を足す。二つの数を足す。平均値を足す。")).toEqual([])
    expect(find("合計に消費税を足す。タイムアウトに 5秒を足す。100 MB を足す。")).toEqual([])
    expect(find("`1` を足す。`n` を足す。`x + 1` を足す。")).toEqual([])
    expect(find("小計に `tax` を足す。")).toEqual([])
    expect(find("`i` に `offset` を足す。")).toEqual([])
    expect(find("合計に項目を足す。合計に項目を足した列を作る。")).toEqual([])
    expect(find("設定に `--verbose` を足す。")).toEqual(["を足す"])
    expect(find("設定ファイルにオプションを足す。")).toEqual(["オプションを足す"])
    expect(find("鍋に水を足す。塩を少し足して味を調える。用紙を足す。")).toEqual([])
    expect(find("予算が足りない。取るに足らない差。足し算をする。値を足し合わせる。生活の足しにする。")).toEqual([])
    expect(find("書き足したコメントと付け足した説明を残す。足を運ぶ。")).toEqual([])
  })

  test("reports the other casual wago verbs on technical targets, and stays quiet on literal or idiomatic uses", () => {
    expect(find("設定を当てる。サーバーを止めて動かし直す。不要な引数を消す。")).toEqual([
      "設定を当てる",
      "止めて動かし直す",
      "引数を消す",
    ])
    expect(find("外部の API を叩く。`curl` を叩いて、リクエストを投げる。")).toEqual([
      "API を叩く",
      "を叩いて",
      "リクエストを投げる",
    ])
    expect(find("ログを吐く。設定ファイルを見に行く。メモリを食う。テストがこける。")).toEqual([
      "ログを吐く",
      "設定ファイルを見に行く",
      "メモリを食う",
      "テストがこける",
    ])
    expect(find("パーサーに入力を食わせる。")).toEqual(["パーサーに入力を食わせる"])
    expect(find("パッチを当てる。焦点を当てる。表示を消す。扉を叩く。息を吐く。展示を見に行く。")).toEqual([])
    expect(find("ご飯を食う。道でこける。")).toEqual([])
  })

  test("reads headings, lists and tables, and ignores fenced code and quotations", () => {
    expect(find("## テストがこける\n- ログを吐く\n> 引数を足す。")).toEqual(["テストがこける", "ログを吐く"])
    expect(find("```\nオプションを足す\n```")).toEqual([])
  })

  test("stays linear on long single-line runs even when a cue appears at the end", () => {
    expect(find(`${"a".repeat(100_000)} 足`)).toEqual([])
    expect(find(`${"漢".repeat(30_000)} 足`)).toEqual([])
  })

  test("reports one finding per match on a long line of many matches", () => {
    expect(find("`--verbose` を足す、".repeat(3000))).toHaveLength(3000)
    expect(find("ログを吐く、".repeat(3000))).toHaveLength(3000)
  })

  test("is quiet on everyday objects of 足す, quantities with units, operands of a sum and numeric literals", () => {
    expect(find("部屋に花を足す。絵に色を足す。料理に彩りを足す。アクセントを足す。")).toEqual([])
    expect(find("スープに胡椒を足す。文末に一言を足す。説明に言葉を足す。")).toEqual([])
    expect(find("A 列と B 列を足した列を作る。A 列と B 列の数値を足した列を作る。")).toEqual([])
    expect(find("待ち時間に100ミリ秒を足す。待ち時間に 5 min を足す。")).toEqual([])
    expect(find("合計に `0b10` を足す。`0o17` を足す。")).toEqual([])
    expect(find("足す行為を避ける。")).toEqual([])
  })

  test("is quiet when the gap of 食わせる would cross a sentence end", () => {
    expect(find("ツールです！入力を食わせる。")).toEqual([])
  })

  test("reports the object of 足す only when it is a technical or document word", () => {
    expect(find("説明を足す。")).toEqual(["説明を足す"])
    expect(find("環境変数を足す。コマンドオプションを足す。")).toEqual(["環境変数を足す", "コマンドオプションを足す"])
    expect(find("ドリンクを足す。スツールを足す。ブログを足す。")).toEqual([])
  })

  test("reports the complete polite ending", () => {
    expect(find("引数を足しました。設定を当てました。")).toEqual(["引数を足しました", "設定を当てました"])
    expect(find("引数を足しましょう。")).toEqual(["引数を足しましょう"])
  })

  test("keeps a relative 足す and the pattern that follows it, but one finding for a 足 reported twice", () => {
    expect(find("新しく足した引数を消す。")).toEqual(["足した引数", "引数を消す"])
    expect(find("オプションを足したルール。")).toEqual(["オプションを足した"])
  })

  test("is quiet on a relative 足す whose clause holds an object it does not recognize", () => {
    expect(find("醤油を適量足したメニューを試作した。")).toEqual([])
    expect(find("小計に足した列を色分けします。")).toEqual([])
  })

  test("reports 止めて動かし直す only after a software target", () => {
    expect(find("サーバーを止めて動かし直す。")).toEqual(["止めて動かし直す"])
    expect(find("`app` を止めて動かし直す。")).toEqual(["止めて動かし直す"])
    expect(find("ベルトがずれたら、搬送機を止めて動かし直す。")).toEqual([])
    expect(find("ウェブサーバーを止めて動かし直す。")).toEqual(["止めて動かし直す"])
    expect(find("プロセスを止めて動かし直す。")).toEqual(["止めて動かし直す"])
    expect(find("製造プロセスを止めて動かし直すと、仕掛品にロスが出ます。")).toEqual([])
  })

  test("builds the reason from the original text, with inline code as written", () => {
    const reasons = why("パーサーに `入力` を食わせる。")
    expect(reasons).toEqual([
      'casual wago "パーサーに `入力` を食わせる"; "渡す" or "入力する" is the standard technical wording',
    ])
    for (const reason of reasons) expect(reason).not.toMatch(/[\u0000-\u001F]/)
  })
})
