import { describe, expect, test } from "bun:test"
import type { Genre } from "../rules"
import { matched, reasonsOf } from "./expression.testing"
import { PERSONIFICATION_PATTERNS } from "./personification"
import { compile } from "./phrases"

describe("the list of personification patterns", () => {
  test("matches its sample, each pattern unique", () => {
    const patterns = PERSONIFICATION_PATTERNS.map(({ pattern }) => pattern)
    expect(new Set(patterns).size).toBe(patterns.length)
    for (const { pattern, sample } of PERSONIFICATION_PATTERNS) expect(compile(pattern).exec(sample)?.[0]).toBeTruthy()
  })
})

describe("personification", () => {
  const find = (text: string, genre?: Genre) => matched("personification", text, genre === undefined ? {} : { genre })
  const why = (text: string) => reasonsOf("personification", text)

  test("is on by default in general, technical and business text, and off in essays", () => {
    for (const genre of ["general", "technical", "business"] as const) {
      expect(find("空の引数を渡すと断られる。", genre)).toEqual(["断られる"])
    }
    expect(find("空の引数を渡すと断られる。", "essay")).toEqual([])
  })

  test("reports 断られる and 断る for system errors and rejections", () => {
    expect(find("空の引数を渡すと断られる。不明なオプションは断られます。")).toEqual(["断られる", "断られます"])
    expect(find("上限を超えるとサーバーに断られた。`--force` を指定すると断られて終了する。")).toEqual([
      "断られた",
      "断られて",
    ])
    expect(find("未知の引数を断る。不正な値は断ります。`--raw` を断った。")).toEqual([
      "引数を断る",
      "値は断ります",
      "を断った",
    ])
    expect(why("空の引数を渡すと断られる。")).toEqual([
      'personified "断られる"; state the error, status or rejection condition (such as "エラーが発生する" or "拒否される")',
    ])
  })

  test("is quiet on human counterparties, interpersonal offers and discourse notices", () => {
    expect(find("取引先に提案を断られた。先方に断られます。利用者に確認を断られた場合は中止する。")).toEqual([])
    expect(find("取材を断られる。値上げを申し入れたが断られた。依頼を断る。")).toEqual([])
    expect(find("先に断っておきますが、互換性はありません。利用者に断りなく送信しない。入場をお断りします。")).toEqual(
      [],
    )
  })

  test("reports 怒られる, 嫌う, 文句を言う, 知らない, 死ぬ, 黙る, 諦める and 住む on software actors", () => {
    expect(find("型検査で怒られる。`tsc` に怒られた。リンターが文句を言う。")).toEqual([
      "型検査で怒られる",
      "に怒られた",
      "リンターが文句を言う",
    ])
    expect(find("この関数は空を嫌う。`JSON.parse` は末尾カンマを嫌います。")).toEqual([
      "関数は空を嫌う",
      "は末尾カンマを嫌います",
    ])
    expect(find("コアは呼び出し元を知らない。この関数は取り置きを知りません。")).toEqual([
      "コアは呼び出し元を知らない",
      "関数は取り置きを知りません",
    ])
    expect(find("ワーカーが死ぬ。サーバーが黙る。3回リトライして諦める。設定は別ファイルに住んでいる。")).toEqual([
      "ワーカーが死ぬ",
      "サーバーが黙る",
      "リトライして諦める",
      "に住んでいる",
    ])
  })

  test("is quiet on human subjects and standard technical terms such as 死活監視", () => {
    expect(find("上司に怒られる。顧客が文句を言う。子どもが野菜を嫌う。")).toEqual([])
    expect(find("読み手が知らない用語は初出で説明する。会話を知らないと意味が通らない。")).toEqual([])
    expect(find("死活監視を設定する。利用者が入力を諦める。担当者は東京に住んでいる。")).toEqual([])
  })

  test("is quiet on 断られる with a person, an interpersonal offer or no software evidence", () => {
    for (const text of [
      "田中さんに断られた。",
      "部長に相談したが断られた。",
      "店員に断られました。",
      "母に断られた。",
      "頼んだけど断られた。",
      "A社に見積もりを断られた。",
      "顧客に、断られた。",
      "顧客に相談したが、断られた。",
      "丁寧に頼んだが、断られた。",
      "申請書を作成して提出したが断られた。",
      "立ち会いを断られたため、電子署名に切り替えました。",
      "内容に同意できなかったため、署名を断った。",
      "データを整えて送ったが断られた。",
    ]) {
      expect(find(text)).toEqual([])
    }
  })

  test("reads the whole sentence for a person, also after the match", () => {
    expect(find("API の改修を断られたのは、先方が予算を見直したためです。")).toEqual([])
    expect(find("忙しいので書類の作成を断った。")).toEqual([])
    expect(find("上司は仕様が曖昧な製品を嫌う。")).toEqual([])
    expect(find("担当者はこの関数が遅いことを知らない。")).toEqual([])
    expect(find("上司が見ているので、サーバーが黙る。")).toEqual([])
    expect(find("利用者がいるので、設定は別ファイルに住んでいる。")).toEqual([])
  })

  test("takes a word that only holds a person noun inside it as no person", () => {
    expect(find("仕様上、空の引数を渡すと断られる。親プロセスに空の引数を渡すと断られる。")).toEqual([
      "断られる",
      "断られる",
    ])
  })

  test("is quiet on 断る with a person or an offer, and on 断つ of a connection", () => {
    expect(find("顧客が契約の更新を断った。先方は日程変更を断った。取引先は納期の変更を断ります。")).toEqual([])
    expect(find("接続を断ってから再起動する。通信を断った状態で試す。")).toEqual([])
  })

  test("is quiet on clients and demographic groups, and on katakana words that end a longer one", () => {
    expect(find("クライアントはこの仕様を知らない。クライアントは長い資料を嫌う。")).toEqual([])
    expect(find("会議でクライアントが黙った。クライアントは諦めた。若い層はこのブランドを知らない。")).toEqual([])
    expect(find("ソーシャルワーカーが黙った。")).toEqual([])
  })

  test("is quiet on a nominalized clause before を, and on a human who dislikes a duplicate", () => {
    expect(find("利用者は、この関数が何を返すかを知らない。多くの開発者は処理が遅いのを嫌う。")).toEqual([])
    expect(find("読者は説明の重複を嫌う。作家は表現の重複を嫌う。")).toEqual([])
  })

  test("reports each clause of 嫌う on its own, and an object only under a software topic", () => {
    expect(find("APIは空文字を嫌うが関数は負数を嫌う。")).toEqual(["APIは空文字を嫌う", "関数は負数を嫌う"])
    expect(find("APIは、空文字を嫌う。")).toEqual(["空文字を嫌う"])
  })

  test("takes 諦める after a retry only, and 住んでいる before a person noun as people", () => {
    expect(find("3回リトライして諦める。")).toEqual(["リトライして諦める"])
    expect(find("運用担当は再試行を諦めた。")).toEqual([])
    expect(find("調査のデータは都内に住んでいる人を対象にした。")).toEqual([])
    expect(find("テストは東京に住んでいる利用者を対象とする。")).toEqual([])
    expect(find("設定は別ファイルに住んでいる。")).toEqual(["に住んでいる"])
  })

  test("matches the complete polite ending", () => {
    expect(find("空の引数を渡すと断られました。")).toEqual(["断られました"])
    expect(find("サーバーが怒りました。")).toEqual(["サーバーが怒りました"])
    expect(find("空の引数を渡すと断られま。")).toEqual([])
  })

  test("builds the reason from the original text, holding no control character", () => {
    const [reason] = why("この関数は `null` を嫌う。")
    expect(reason).toBe(
      'personified "関数は `null` を嫌う"; state the constraint or error (such as "受け付けない" or "エラーになる")',
    )
    expect(reason).not.toMatch(/[\u0000-\u001f]/)
  })

  test("reads headings and list items, and ignores code and quotations", () => {
    expect(find("## 引数を渡すと断られる条件\n- 型検査で怒られる\n> 空の引数を渡すと断られる。")).toEqual([
      "断られる",
      "型検査で怒られる",
    ])
    expect(find("`断られる`と書く。")).toEqual([])
  })
})
