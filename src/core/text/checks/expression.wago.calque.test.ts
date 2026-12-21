import { describe, expect, test } from "bun:test"
import type { Genre } from "../rules"
import { CALQUE_PATTERNS } from "./calque"
import { matched, reasonsOf } from "./expression.testing"
import { compile } from "./phrases"

describe("the list of casual_wago noun calque patterns", () => {
  test("matches its sample, each pattern unique", () => {
    const patterns = CALQUE_PATTERNS.map(({ pattern }) => pattern)
    expect(new Set(patterns).size).toBe(patterns.length)
    for (const { pattern, sample } of CALQUE_PATTERNS) expect(compile(pattern).exec(sample)?.[0]).toBeTruthy()
  })
})

describe("casual_wago noun calques", () => {
  const find = (text: string, genre?: Genre) => matched("casual_wago", text, genre === undefined ? {} : { genre })
  const why = (text: string) => reasonsOf("casual_wago", text)

  test("is on by default in general, technical and business text, and off in essays", () => {
    for (const genre of ["general", "technical", "business"] as const) {
      expect(find("作業用の枝を作る。砂場の外で実行する。", genre)).toEqual(["作業用の枝", "砂場の外で実行"])
    }
    expect(find("作業用の枝を作る。砂場の外で実行する。", "essay")).toEqual([])
  })

  test("reads headings and lists, ignores quotations, and reports each match on a long line", () => {
    expect(find("## 作業用の枝を切る\n- リポジトリの根に置く\n> TLS の握手。")).toEqual([
      "作業用の枝",
      "リポジトリの根",
    ])
    expect(find("作業用の枝を作る、".repeat(3000))).toHaveLength(3000)
  })

  test("reports literal wago noun calques of katakana terms such as 枝 for ブランチ and 砂場 for サンドボックス", () => {
    expect(find("作業用の枝を作る。`main` から枝を切って、枝をマージする。コミットしてから別の枝へ戻す。")).toEqual([
      "作業用の枝",
      "から枝",
      "枝をマージ",
      "別の枝",
    ])
    expect(find("作業木を確認し、リポジトリの根に置く。砂場の外で実行する。")).toEqual([
      "作業木",
      "リポジトリの根",
      "砂場の外で実行",
    ])
    expect(find("リクエストの積み荷とコマンドラインの旗とレスポンスの封筒を調べる。")).toEqual([
      "リクエストの積み荷",
      "コマンドラインの旗",
      "レスポンスの封筒",
    ])
    expect(find("TLS の握手、メモリの足跡、コミットをつまみ食いする手順、スキーマの引っ越し。")).toEqual([
      "TLS の握手",
      "メモリの足跡",
      "コミットをつまみ食い",
      "スキーマの引っ越し",
    ])
    expect(find("パスワードの塩、更新の約束を共有する処理、プラグイン部品、リクエストの道筋。")).toEqual([
      "パスワードの塩",
      "更新の約束を共有",
      "プラグイン部品",
      "リクエストの道筋",
    ])
    expect(why("作業用の枝を作る。")).toEqual([
      'casual wago "作業用の枝"; "ブランチ" is the standard technical wording',
    ])
  })

  test("is quiet on botanical trees, tree data structures and everyday physical nouns", () => {
    expect(find("庭木の枝を切る。桜の枝が揺れる。構文木の枝をたどる。決定木の枝を刈る。")).toEqual([])
    expect(find("植物の根が張る。問題の根が深い。公園の砂場で遊ぶ。トラックの積み荷を下ろす。")).toEqual([])
    expect(find("白旗を上げる。贈り物の包みと書類の封筒。代表同士の握手。雪の足跡。")).toEqual([])
    expect(find("来月の引っ越し。料理に塩を入れる。顧客との約束を守る。機械の部品。解決への道筋。")).toEqual([])
  })

  test("reads a 枝 that a plant or a tree also takes only with a VCS cue in its sentence", () => {
    expect(find("コミットしてから別の枝へ戻す。")).toEqual(["別の枝"])
    expect(find("リポジトリで枝を切る。")).toEqual(["枝を切る"])
    expect(find("別の枝へ戻す。")).toEqual([])
    expect(find("伸びた枝を切る。邪魔な枝を切った。ノードの親の枝をたどる。")).toEqual([])
  })

  test("reads a 枝 that only a branch takes without further context", () => {
    expect(find("枝へチェックアウトする。")).toEqual(["枝へチェックアウト"])
    expect(find("木曜日に作業用の枝を切る。")).toEqual(["作業用の枝"])
    expect(find("ワーキングツリーで作業用の枝を作る。")).toEqual(["作業用の枝"])
    expect(find("作業用の枝を作る。庭の作業用の枝を切る。")).toEqual(["作業用の枝"])
  })

  test("reads a strong 枝 that a weak modifier before it does not hide, and one that a tree-structure cue does not veto", () => {
    expect(find("別の枝に切り替える。")).toEqual(["枝に切り替え"])
    expect(find("作業用の枝をマージし、ノードを再起動する。")).toEqual(["作業用の枝"])
    expect(find("ノードの親の枝をたどる。")).toEqual([])
  })

  test("reads a word-final calque only, not a compound that starts with it", () => {
    expect(find("新規プロジェクトの根回しを先に済ませる。")).toEqual([])
    expect(find("ハッシュの塩分を測る。")).toEqual([])
    expect(find("コミットしてから別の枝番を振る。")).toEqual([])
    expect(find("リポジトリの根からたどる。")).toEqual(["リポジトリの根"])
    expect(find("組織図のツリーで別の枝に切り替えると、選んだ部門の詳細が表示されます。")).toEqual([])
    expect(find("リポジトリの根に置く。パスワードの塩、")).toEqual(["リポジトリの根", "パスワードの塩"])
  })

  test("is quiet on words that only start with a calque", () => {
    expect(find("プロジェクトの根本を見直す。プロジェクトの根幹を担う。ドキュメントの根拠を示す。")).toEqual([])
    expect(find("認証の塩梅を調整する。")).toEqual([])
    expect(find("薄い包み紙で包む。薄い包みに薬を入れた。")).toEqual([])
    expect(find("API の約束事を確認する。")).toEqual([])
    expect(find("別の枝豆を選ぶ。枝葉を整える。枝分かれする。")).toEqual([])
    expect(find("作業の木材を運ぶ。作業の木曜日に集まる。")).toEqual([])
    expect(find("設定の旗振り役を決める。")).toEqual([])
    expect(find("受信荷物を確認する。")).toEqual([])
  })

  test("is quiet on a 約束 whose noun belongs to a longer one", () => {
    expect(find("チームは顧客と交わした契約更新の約束を共有した。")).toEqual([])
    expect(find("更新の約束を共有する処理。")).toEqual(["更新の約束を共有"])
  })

  test("is quiet on the tree root, and on a path that is an access route", () => {
    expect(find("ツリーの根から探索する。")).toEqual([])
    expect(find("会場へのアクセスの道筋。")).toEqual([])
  })

  test("reads 砂場 only as a sandbox, within one clause and outside a playground", () => {
    expect(find("砂場の外で実行する。")).toEqual(["砂場の外で実行"])
    expect(find("子どもが砂場から出る。")).toEqual([])
    expect(find("子どもが砂場の外で実行する。")).toEqual([])
    expect(find("ツールです！砂場で遊ぶ。")).toEqual([])
    expect(find("コマンドを砂場に隔離する。")).toEqual(["コマンドを砂場"])
  })
})
