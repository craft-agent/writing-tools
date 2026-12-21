import type { TextDocument } from "../model"
import type { RawFinding } from "../rules"
import { findCalques } from "./calque"
import { CODE_CHAR, CODE_LOOKBEHIND, DIGIT, GAP, IS_SPACE, KATAKANA, SPACE, UNITS } from "./chars"
import { CLAUSE_BREAKS, clauseIndex, type ClauseIndex } from "./clause"
import type { LineView } from "./lines"
import { compile, matchesIn, type Phrase } from "./phrases"

/** A pattern of `casual_wago`: what it matches, a sample text, and the standard term or verb(s) its reason names. */
export type WagoPattern = Phrase & { instead: string }

const RULE_ID = "casual_wago"

const BACKTICKS = /^`+|`+$/g
const NUMERIC_CODE = /^[+-]?(?:\d+(?:[._]\d+)*|0x[0-9a-fA-F]+|0b[01]+|0o[0-7]+)$/
const SINGLE_LETTER = /^[A-Za-z]$/
const CLI_FLAG = /^--?[A-Za-z]/
const ARITHMETIC_CODE = /^[A-Za-z0-9_.\s()+\-*/%]+$/
const ARITHMETIC_OP = /[+\-*/%]/
const LATIN_WORD = /^[A-Za-z]/
const IS_KATAKANA_WORD_START = new RegExp(`^${KATAKANA}`)
const IS_KATAKANA_END = new RegExp(`${KATAKANA}$`)

const UNIT_SET: ReadonlySet<string> = new Set(UNITS)

/** How many characters before a noun are read for a number, a label or a `と` that coordinates it. */
const NEAR_BEFORE = 40

/** How many characters of the clause before a relative `足す` are read for the object of its own verb. */
const OBJECT_WINDOW = 60

/** Table-like nouns, which `足す` takes as operands of a sum when a letter or a number labels them or a `と` coordinates them. */
const TABLE_NOUNS: ReadonlySet<string> = new Set(["列", "行", "カラム", "セル", "フィールド", "項目"])

const PRECEDING_NUMBER = new RegExp(
  `(?:${DIGIT}|[〇一二三四五六七八九十百千万億兆])${GAP}(?:(?:ミリ|マイクロ|ナノ|キロ|センチ|メガ|ギガ|テラ)${GAP})?$`,
  "u",
)
const SINGLE_LETTER_LABEL = new RegExp(`(?<![A-Za-z])[A-Za-z]${GAP}$`)
const COORDINATED_WITH_TO = new RegExp(`と${GAP}$`)

/** Fast line pre-filter covering every verb `casual_wago` checks. */
const HAS_WAGO_CUE = /足|当て|動かし直|上げ直|消|叩|投げ|吐|見に行|覗|のぞ|食|こけ|コケ/

/** The polite past, te-form and volitional, after the `ます` stem `まし`. */
const POLITE_PAST = "まし(?:た|て|ょう)"

/** The polite negative, with its past. */
const POLITE_NEGATIVE = "ません(?:でした)?"

/** Inflected forms of `足す` (never `足りる`, `に足る`, `足し算`, `足し合わせる` or `足しにする`). */
const TASU_END = `足(?:す|し(?:ます|${POLITE_PAST}|${POLITE_NEGATIVE}|た|て|つつ|ながら|、|，)|さ(?:ない|なかっ|ず|れ(?:る|ます|${POLITE_PAST}|${POLITE_NEGATIVE}|た|て|ない|ず)?)|せ(?:ば|る|ます|${POLITE_PAST}|${POLITE_NEGATIVE}|た|て|ない|ず)|そう)`
const TASU_NEGATIVE = `足(?:さ(?:ない|なかっ|ず)|し${POLITE_NEGATIVE})`
const TASARE_END = `足され(?:る|ます|${POLITE_PAST}|${POLITE_NEGATIVE}|た|て|ない|ず)`
const TASU_ADV = `(?:(?:新しく|新たに|さらに|追加で|あとから|後から|勝手に|無理に|少し|いくつか|[1-9１-９一二三四五六七八九十]{1,3}(?:つ|個|件|行|文|項目|箇所|か所))${GAP})?`

/** A bounded head noun before `を`/`も`/`は`/`が`: katakana, 2+ character Latin, or a Japanese noun with optional ren'yōkei okurigana. */
const OBJECT_NOUN = `(?:しきい値|問い合わせ|取り扱い|受け入れ|切り替え|割り当て|振る舞い|やりとり|やり取り|(?<!${KATAKANA})${KATAKANA}{1,24}|(?<![A-Za-z0-9_.-])[A-Za-z][A-Za-z0-9_.-]{1,30}|\\p{Script=Han}{1,12}(?:[みびぎきしちりえけれ]\\p{Script=Han}{1,8})?(?:わせ|[きぎしちびみりえけせれ])?)`

const VISIBLE_TASU = compile(
  `(${OBJECT_NOUN})${GAP}(?:(?:を|も)${GAP}${TASU_ADV}${TASU_END}|は${GAP}${TASU_ADV}${TASU_NEGATIVE}|が${GAP}${TASU_ADV}${TASARE_END})`,
)
const CODE_TASU = compile(
  `${CODE_LOOKBEHIND}(?:(?:を|も)${GAP}${TASU_ADV}${TASU_END}|は${GAP}${TASU_ADV}${TASU_NEGATIVE}|が${GAP}${TASU_ADV}${TASARE_END})`,
)

/**
 * The technical and document words `足す` reports as an object, for the
 * visible and the relative paths alike. A one-character word counts only when
 * it is the whole noun (`列`, `行`, `型`, `節`), so `行列`, `銀行` and `体型`
 * never qualify.
 */
const TECHNICAL_OBJECTS: readonly string[] = (
  "設定|設定値|設定項目|オプション|引数|パラメータ|パラメーター|フィールド|カラム|列|行|キー|項目|要素|" +
  "プロパティ|属性|フラグ|ヘッダー|ヘッダ|ルール|チェック|テスト|ケース|テストケース|関数|メソッド|" +
  "クラス|型|モジュール|パッケージ|プラグイン|ツール|コマンド|サブコマンド|スクリプト|ジョブ|タスク|" +
  "ステップ|エンドポイント|ルート|ハンドラ|ハンドラー|フック|イベント|処理|機能|仕様|手順|条件|制約|" +
  "分岐|検証|バリデーション|権限|ログ|ファイル|ディレクトリ|パス|依存|依存関係|変数|環境変数|定数|" +
  "タグ|ラベル|ページ|画面|ボタン|メニュー|ノード|エントリ|レコード|テーブル|インデックス|スキーマ|" +
  "ライブラリ|ドキュメント|セクション|説明|補足|注記|注釈|注意書き|コメント|本文|節|見出し|段落|" +
  "文言|メッセージ|リンク"
).split("|")

const TECHNICAL_SET: ReadonlySet<string> = new Set(TECHNICAL_OBJECTS)

/** The multi-character words, which also qualify a longer noun that ends with one (`新規オプション`). */
const TECHNICAL_ENDINGS: readonly string[] = TECHNICAL_OBJECTS.filter((word) => word.length >= 2)

const RELATIVE_TASU = compile(
  `(?<!(?:書き|付け|つけ|買い|継ぎ|つぎ|言い|注ぎ|そそぎ|積み|織り|差し))足(?:す|した|された|される)(?:${[
    ...TECHNICAL_OBJECTS,
  ]
    .sort((a, b) => b.length - a.length)
    .join("|")})(?!\\p{Script=Han})`,
)

/** The object of a `足す` that ends the text: `<noun> を|も` with its adverb. */
const OBJECT_BEFORE_TASU = compile(`(${OBJECT_NOUN})${GAP}(?:を|も)${GAP}${TASU_ADV}$`)

/** The particles that mark an object, which a clause before a relative `足す` holds when it has an object of its own. */
const HAS_OBJECT_MARKER = /[をも]/

const TASU_INSTEAD = '"追加する" or "加える"'

/**
 * A destination of an addition that is a variable or an amount (`小計に`,
 * `` `i` に ``) right before the object, so the `足す` is arithmetic.
 */
const ARITHMETIC_DESTINATION = new RegExp(
  `(?:${CODE_CHAR}+|合計|小計|総計|総和|和|値|数値|カウンタ|カウンター|結果|金額|価格|料金|時刻|時間|日付|日時|オフセット|スコア|残高|税額)${GAP}に${GAP}$`,
)

/** The trailing run of inline-code units and spaces: the code span that is the object of a `足す`. */
const TRAILING_CODE = new RegExp(`(?:${CODE_CHAR}|${SPACE})+$`)

/**
 * The software a restart is done to, right before `止めて動かし直す`. A name
 * only software bears counts also as the end of a longer one (`ウェブサーバー`);
 * one a factory or a business bears too (`製造プロセス`, `ゲームサービス`)
 * counts only standing alone.
 */
const RESTART_TARGETS = `(?:サーバ|サーバー|アプリ|アプリケーション|コンテナ|デーモン|データベース|ゲートウェイ|プロキシ|ポッド|DB|VM|仮想マシン|Pod|(?<!${KATAKANA}|\\p{Script=Han})(?:プロセス|サービス|ワーカー|ジョブ|インスタンス))`

/**
 * The framed patterns `casual_wago` reports besides `足す` and the noun
 * calques of `CALQUE_PATTERNS`, as the package's own list: spoken wago verbs
 * substituted for Sino-Japanese verbs.
 */
export const WAGO_PATTERNS: readonly WagoPattern[] = [
  {
    pattern: `(?:設定|ルール|規約|制約|フィルタ|フィルター|ポリシー|権限|ロール|スタイル|テーマ|変更|修正|マイグレーション|スキーマ|テンプレート)${GAP}(?:を|も)${GAP}当て(?:る|ます|${POLITE_PAST}|${POLITE_NEGATIVE}|た|て|ない|ず|れば)`,
    sample: "設定を当てる",
    instead: '"適用する"',
  },
  {
    pattern: `(?<=${RESTART_TARGETS}${GAP}(?:を|も)${GAP}|${CODE_CHAR}${SPACE}{0,2}(?:を|も)${GAP})(?:止めて(?:から)?動かし直|落として(?:から)?(?:上げ|立ち上げ)直)(?:す|し|さ|せ|そ)`,
    sample: "サーバーを止めて動かし直す",
    instead: '"再起動する"',
  },
  {
    pattern: `(?:ファイル|ディレクトリ|フォルダ|フォルダー|レコード|テーブル|カラム|列|フィールド|プロパティ|引数|オプション|フラグ|関数|メソッド|クラス|モジュール|パッケージ|プラグイン|エンドポイント|ルート|ブランチ|タグ|コミット|テスト|環境変数|設定項目)${GAP}(?:を|も)${GAP}消(?:す|し(?:ます|${POLITE_PAST}|${POLITE_NEGATIVE}|た|て|、|，)|さ(?:ない|なかっ|ず|れ)|せ(?:ば|る)|そう)`,
    sample: "引数を消す",
    instead: '"削除する"',
  },
  {
    pattern: `(?:(?:API|CLI|RPC|URL|SQL|エンドポイント|コマンド|サブコマンド|フック|スクリプト|ツール|サーバ|サーバー)${GAP}(?:を|も)${GAP}|${CODE_LOOKBEHIND}(?:を|も)${GAP})叩(?:く|き(?:ます|${POLITE_PAST}|${POLITE_NEGATIVE}|、|，)|い(?:た|て)|か(?:ない|ず|れ)|け(?:ば|る)|こう)`,
    sample: "API を叩く",
    instead: '"呼び出す" or "実行する"',
  },
  {
    pattern: `(?:リクエスト|クエリ|SQL|コマンド|ジョブ|タスク|通知|Webhook|webhook|イベント)${GAP}(?:を|も)${GAP}投げ(?:る|ます|${POLITE_PAST}|${POLITE_NEGATIVE}|た|て|ない|ず|れば|られ)`,
    sample: "リクエストを投げる",
    instead: '"送信する" or "実行する"',
  },
  {
    pattern: `(?:ログ|エラー|警告|メッセージ|ファイル|JSON|CSV|HTML|XML|SQL|コード|結果|一覧|レポート|ダンプ|トレース|標準出力|標準エラー)${GAP}(?:を|も|に|へ)${GAP}吐(?:き出(?:す|し|さ|せ)|く|き(?:ます|${POLITE_PAST}|${POLITE_NEGATIVE}|、|，)|い(?:た|て)|か(?:ない|ず|れ)|け(?:ば|る))`,
    sample: "ログを吐く",
    instead: '"出力する"',
  },
  {
    pattern: `(?:設定|設定ファイル|ファイル|ディレクトリ|パス|環境変数|キャッシュ|ストレージ|レジストリ|データベース|テーブル|サーバ|サーバー|ネットワーク|外部|リモート|辞書|インデックス|DB|API|URL|OS)${GAP}を${GAP}(?:見に行(?:く|き|っ|か|け)|(?:覗|のぞ)(?:きに行(?:く|き|っ)|く|き(?:ます|${POLITE_PAST}|${POLITE_NEGATIVE})|い(?:た|て)|か(?:ない|ず)))`,
    sample: "設定ファイルを見に行く",
    instead: '"参照する" or "読み取る"',
  },
  {
    pattern: `(?:メモリ|メモリー|CPU|ディスク|容量|帯域|ストレージ|リソース|コンテキスト|トークン|バッテリ|バッテリー)${GAP}(?:を|も)${GAP}食(?:う|い(?:ます|${POLITE_PAST}|${POLITE_NEGATIVE})|っ(?:た|て)|わ(?:ない|ず))`,
    sample: "メモリを食う",
    instead: '"消費する"',
  },
  {
    pattern: `(?:パーサ|パーサー|コンパイラ|エンジン|モデル|関数|メソッド|ツール|コマンド|スクリプト|API|CLI)[^${CLAUSE_BREAKS}]{0,15}を食わせ(?:る|ます|${POLITE_PAST}|${POLITE_NEGATIVE}|た|て|ない|ず|れば)`,
    sample: "パーサーに入力を食わせる",
    instead: '"渡す" or "入力する"',
  },
  {
    pattern: `(?:テスト|ビルド|ジョブ|デプロイ|マイグレーション|スクリプト|コマンド|チェック|検証|処理|実行|起動|接続|通信|リクエスト|CI|API|CLI)${GAP}(?:が|は|も|で)${GAP}(?:こけ|コケ)(?:る|ます|${POLITE_PAST}|${POLITE_NEGATIVE}|た|て|ない|ず|れば)`,
    sample: "テストがこける",
    instead: '"失敗する"',
  },
]

function wagoReason(found: string, instead: string): string {
  return `casual wago "${found}"; ${instead} is the standard technical wording`
}

/** A finding, with the offset of the `足` it reports when it is a `足す` candidate. */
type Candidate = { finding: RawFinding; tasuAt: number | undefined }

/** The inner text of each inline-code mask, by the offset where the mask ends. */
function codeByEnd(doc: TextDocument): ReadonlyMap<number, string> {
  const byEnd = new Map<number, string>()
  for (const { kind, start, end } of doc.masks) {
    if (kind === "code" && !byEnd.has(end)) byEnd.set(end, doc.text.slice(start, end).replace(BACKTICKS, "").trim())
  }
  return byEnd
}

/** The inner text of the inline-code mask immediately before `offset` (ignoring spaces), or `undefined`. */
function codeBefore(doc: TextDocument, codes: ReadonlyMap<number, string>, offset: number): string | undefined {
  let end = offset
  while (end > 0 && IS_SPACE.test(doc.text[end - 1])) end--
  return codes.get(end)
}

function isArithmeticCode(code: string): boolean {
  if (CLI_FLAG.test(code)) return false
  if (NUMERIC_CODE.test(code) || SINGLE_LETTER.test(code)) return true
  return ARITHMETIC_CODE.test(code) && ARITHMETIC_OP.test(code)
}

/**
 * Whether a captured noun is a Latin word, a technical or document word, or
 * ends with a multi-character one. A katakana word counts as an ending only
 * after a character that is not katakana, or after another technical word, so
 * `コマンドオプション` qualifies and `ドリンク`, `スツール` and `ブログ` do not.
 */
function isTechnicalNoun(noun: string): boolean {
  if (LATIN_WORD.test(noun) || TECHNICAL_SET.has(noun)) return true
  return TECHNICAL_ENDINGS.some((word) => {
    if (!noun.endsWith(word)) return false
    const head = noun.slice(0, -word.length)
    return !IS_KATAKANA_WORD_START.test(word) || !IS_KATAKANA_END.test(head) || isTechnicalNoun(head)
  })
}

/**
 * Whether the noun is a measured quantity (`100 MB`, `5 min`, `3 行`), an
 * operand of a sum (`A 列と B 列`, `数値と列`), or added to an amount or a
 * variable (`合計に項目`).
 */
function isQuantityOrOperand(noun: string, before: string): boolean {
  if (UNIT_SET.has(noun) || PRECEDING_NUMBER.test(before) || ARITHMETIC_DESTINATION.test(before)) return true
  return TABLE_NOUNS.has(noun) && (SINGLE_LETTER_LABEL.test(before) || COORDINATED_WITH_TO.test(before))
}

/** Whether `足す` on this noun, with the text before the noun, is the addition of a technical or document object. */
function isTechnicalObject(noun: string, before: string): boolean {
  return isTechnicalNoun(noun) && !isQuantityOrOperand(noun, before)
}

/**
 * Whether a relative `足す` may be reported, given the clause before it: it
 * may unless the clause ends with an object of its own that is not technical.
 */
function relativeObjectAllows(clause: string): boolean {
  const tail = clause.slice(-OBJECT_WINDOW)
  const [object] = [...tail.matchAll(OBJECT_BEFORE_TASU)]
  if (object === undefined) return !HAS_OBJECT_MARKER.test(tail) && !ARITHMETIC_DESTINATION.test(tail)
  return isTechnicalObject(object[1], tail.slice(0, object.index))
}

/**
 * Drops a candidate that lies within a kept candidate, and a `足す` candidate
 * on a `足` another already reports. The one that starts first is kept, and the
 * longer one on a tie.
 */
function dedupe(candidates: Candidate[]): RawFinding[] {
  const sorted = [...candidates].sort((a, b) => a.finding.start - b.finding.start || b.finding.end - a.finding.end)
  const kept: RawFinding[] = []
  const claimed = new Set<number>()
  let keptEnd = -1
  for (const { finding, tasuAt } of sorted) {
    if (finding.end <= keptEnd || (tasuAt !== undefined && claimed.has(tasuAt))) continue
    kept.push(finding)
    keptEnd = Math.max(keptEnd, finding.end)
    if (tasuAt !== undefined) claimed.add(tasuAt)
  }
  return kept
}

/**
 * The `casual_wago` findings: spoken wago verbs substituted for Sino-Japanese
 * verbs (`オプションを足す`, `設定を当てる`, `API を叩く`, `ログを吐く`) and
 * literal native-noun calques of established katakana terms (`作業用の枝` for
 * `ブランチ`, `砂場の外` for `サンドボックス`, `リポジトリの根` for `ルート`).
 */
export function findCasualWago(doc: TextDocument, lines: readonly LineView[]): RawFinding[] {
  const candidates = lines.filter((line) => HAS_WAGO_CUE.test(line.text))
  const calques = findCalques(lines)
  if (candidates.length === 0 && calques.length === 0) return []
  const indexes = new Map<LineView, ClauseIndex>()
  const clausesOf = (line: LineView): ClauseIndex => {
    let index = indexes.get(line)
    if (index === undefined) {
      index = clauseIndex(line.text)
      indexes.set(line, index)
    }
    return index
  }
  const candidate = (start: number, end: number, instead: string, tasuAt?: number): Candidate => ({
    finding: { rule: RULE_ID, start, end, reason: wagoReason(doc.text.slice(start, end), instead) },
    tasuAt,
  })
  const codes = codeByEnd(doc)
  const tasuLines = candidates.filter((line) => line.text.includes("足"))
  const tasuVisible = tasuLines.flatMap((line) =>
    matchesIn([line], VISIBLE_TASU).flatMap(({ start, end, match }) => {
      const before = clausesOf(line).before(match.index).slice(-NEAR_BEFORE)
      if (!isTechnicalObject(match[1], before)) return []
      return [candidate(start, end, TASU_INSTEAD, start + match[0].lastIndexOf("足"))]
    }),
  )
  const tasuCode = tasuLines.flatMap((line) =>
    matchesIn([line], CODE_TASU).flatMap(({ start, end, match }) => {
      const code = codeBefore(doc, codes, start)
      if (code === undefined || isArithmeticCode(code)) return []
      const beforeCode = clausesOf(line).before(match.index).replace(TRAILING_CODE, "")
      if (ARITHMETIC_DESTINATION.test(beforeCode)) return []
      return [candidate(start, end, TASU_INSTEAD, start + match[0].lastIndexOf("足"))]
    }),
  )
  const tasuRelative = tasuLines.flatMap((line) =>
    matchesIn([line], RELATIVE_TASU).flatMap(({ start, end, match }) => {
      if (!relativeObjectAllows(clausesOf(line).before(match.index))) return []
      return [candidate(start, end, TASU_INSTEAD, start)]
    }),
  )
  const nouns = calques.map(({ start, end, instead }) => candidate(start, end, instead))
  const others = WAGO_PATTERNS.flatMap(({ pattern, instead }) =>
    matchesIn(candidates, compile(pattern)).map(({ start, end }) => candidate(start, end, instead)),
  )
  return dedupe([...tasuVisible, ...tasuCode, ...tasuRelative, ...nouns, ...others])
}
