import type { TextDocument } from "../model"
import type { RawFinding } from "../rules"
import { CODE_CHAR, CODE_LOOKBEHIND, GAP, KATAKANA } from "./chars"
import { CLAUSE_BREAKS, clauseIndex, type ClauseIndex } from "./clause"
import type { LineView } from "./lines"
import { compile, matchesIn, type Phrase } from "./phrases"

/** A pattern of `personification`: what it matches, a sample text, and the direct phrasing its reason suggests. */
export type PersonificationPattern = Phrase & { suggestion: string }

/** A match of a line with what a check needs to judge it: the line, its clause index and the match. */
type Scene = { text: string; index: ClauseIndex; match: RegExpExecArray }

/** A pattern, with the check a match must pass to be reported. */
type GuardedPattern = PersonificationPattern & { keep?: (scene: Scene) => boolean }

/** A span to report and the direct phrasing its reason suggests. */
type Found = { start: number; end: number; suggestion: string }

/** Human or organizational counterparties and the verbs of dealing with them; any of them in a sentence makes `断る` literal. */
const HUMAN_COUNTERPARTY =
  /(?:先方|相手|取引先|顧客|お客(?:様|さま)|クライアント|ユーザー|ユーザ|利用者|担当者|上司|部下|同僚|候補者|応募者|講師|著者|執筆者|参加者|店舗|店|宿|ホテル|窓口|役所|自治体|銀行|大家|オーナー|本人|彼|彼女|友人|知人|家族|先生|医師|さん|さま|くん|ちゃん|部長|課長|社長|係長|主任|店員|社員|職員|担当|子ども|子供|会社|(?:[A-Za-z]|\p{Script=Han})社|(?:親|母|父|兄|姉|弟|妹|夫|妻|氏|君)(?:に|から|は|が)|相談|頼ん|頼み|打診|誘っ)/u

/** Interpersonal offers, invitations and business deals, where `を断られる` is literal refusal. */
const INTERPERSONAL_OFFER =
  /(?:依頼|お願い|提案|誘い|お誘い|招待|取材|申し込み|申込|注文|受注|発注|商談|面談|面接|内定|採用|入場|入店|乗車|搭乗|宿泊|予約|返品|返金|交換|値引き|値下げ|値上げ|融資|貸し出し|契約|取引|交渉|協力|参加|出席|就任|出演|登壇|寄稿|掲載|延長|猶予|申し入れ|見積もり|見積り|日程|提出|申請|応募|出願|稟議)/u

/** The person nouns that make `に住んでいる` a clause about people (`住んでいる人を対象にする`) when they follow it. */
const PERSON_AFTER = /^(?:人|者|方|住民|世帯|家族|ユーザー|利用者|市民|学生|子ども)/u

/** Non-human software subjects before `は`/`が`/`も`, for `に住んでいる` ("lives in"). */
const SOFTWARE_ARTIFACT_SUBJECT =
  /(?:設定|定義|実装|コード|関数|メソッド|クラス|型|スキーマ|ルール|テスト|モジュール|ファイル|ロジック|状態|データ)(?:は|が|も)[^、。，．人者手客員]{0,25}$/u

const RULE_ID = "personification"

const HAS_PERSONIFICATION_CUE = /断|怒|嫌|文句|知|死|黙|諦|あきら|住/

/** The affirmative polite endings: `ます`, `ました`, `まして` and `ましょう`. */
const POLITE_AFFIRMATIVE = "ます|ました|まして|ましょう"

/** The endings of a polite verb after `ま`: the affirmative ones, `ません` and `ませんでした`. */
const POLITE = `${POLITE_AFFIRMATIVE}|ません(?:でした)?`

const PASSIVE_REFUSAL = compile(`断られ(?:る|${POLITE}|た|て|ない|ず|れば)`)
const LIVES_IN = compile(`(?:に|へ|の中に)${GAP}住(?:んでい(?:る|ます|た)|む|み(?:${POLITE}))`)

const HAN = "\\p{Script=Han}"
const STARTS_WITH_HAN = new RegExp(`^${HAN}`, "u")
const STARTS_WITH_KATAKANA = new RegExp(`^${KATAKANA}`)

/** The `|` list with a lookbehind before each word that starts with `start`, so it never begins in the middle of a longer word. */
function unlessContinued(words: string, start: RegExp, previous: string): string {
  return words
    .split("|")
    .map((word) => (start.test(word) ? `(?<!${previous})${word}` : word))
    .join("|")
}

/** The `|` list of subjects, each katakana word kept from starting inside a longer one (`ソーシャルワーカー`). */
function subjects(words: string): string {
  return unlessContinued(words, STARTS_WITH_KATAKANA, KATAKANA)
}

/**
 * The inputs that only software takes, the evidence that a refusal is a
 * program's. Words that business prose shares (`変更`, `作成`, `データ`) are
 * left out, so `申請書を作成して提出したが断られた` stays a person's refusal.
 */
const SOFTWARE_ONLY_INPUT =
  "引数|オプション|フラグ|パラメータ|パラメーター|フィールド|リクエスト|レスポンス|呼び出し|接続|通信|書き込み|読み込み|コミット|プッシュ|マージ|ビルド|デプロイ|トークン|ペイロード|パケット|クエリ|コマンド|文字列|URL|URI"

/** The objects of an active `断る`: the software-only inputs and the plain input words that name no business document. */
const TECHNICAL_INPUT = `${SOFTWARE_ONLY_INPUT}|値|入力|文字|キー|パス|形式|フォーマット|サイズ|ファイル|データ`

/** The objects of `断る`, each kanji word kept from starting inside a longer one (`日程変更`). */
const TECHNICAL_OBJECT = unlessContinued(TECHNICAL_INPUT, STARTS_WITH_HAN, HAN)

/** The objects whose `断った` / `断って` is `断つ` ("cut"), not a refusal. */
const CUT_OBJECT = "接続|通信"

const CHECKER_ACTOR = subjects(
  "コンパイラ|リンタ|リンター|チェッカ|チェッカー|バリデータ|バリデーター|パーサ|パーサー|フォーマッタ|フォーマッター|型チェック|型検査|静的解析|テスト|ビルド|フック|ゲート|サーバー|サーバ|ブラウザ|ランタイム|エンジン|ツール|プラグイン|スキーマ|CI|OS|DB|API|CLI",
)

const COMPONENT_SUBJECT = subjects(
  "関数|メソッド|クラス|モジュール|パッケージ|コア|レイヤ|レイヤー|サーバ|サーバー|エンジン|ランタイム|パーサ|パーサー|ハンドラ|ハンドラー|コンポーネント|プラグイン|ツール",
)

const DYING_SUBJECT = subjects(
  "プロセス|サーバ|サーバー|ワーカー|スレッド|接続|コネクション|セッション|ノード|コンテナ|サービス|デーモン",
)

const SILENT_SUBJECT = subjects("プロセス|サーバ|サーバー|ワーカー|コマンド|ツール|関数|ハンドラ|ハンドラー|API|CLI")

const GIVING_UP_SUBJECT = subjects("パーサ|パーサー|コンパイラ|サーバ|サーバー|ワーカー|ジョブ|接続|処理|関数|ツール")

/** Software evidence in a sentence: a software-only input, a checking tool, a component, or inline code. */
const SOFTWARE_EVIDENCE = new RegExp(
  `(?:${SOFTWARE_ONLY_INPUT}|${CHECKER_ACTOR}|${COMPONENT_SUBJECT}|${CODE_CHAR})`,
  "u",
)

/** A software topic of a sentence: a tool, a component or inline code, followed by `は` or `が`. */
const SOFTWARE_TOPIC = new RegExp(`(?:${CHECKER_ACTOR}|${COMPONENT_SUBJECT}|${CODE_CHAR}+)${GAP}(?:は|が)`, "u")

/** Before `を`: a clause such as `何を返すか` or `遅いの` is nominalized, so what follows is not its object. */
const NOT_NOMINALIZED = "(?<!か|の|こと)"

/** One character of a clause, up to the next clause break. */
const CLAUSE_CHAR = `[^${CLAUSE_BREAKS}]`

const PASSIVE_SUGGESTION = 'state the error, status or rejection condition (such as "エラーが発生する" or "拒否される")'
const LIVES_IN_SUGGESTION = 'state where it is placed or defined (such as "配置されている" or "定義されている")'

/** The sentence of the match, up to the match start. */
function sentenceBefore({ index, match }: Scene): string {
  return index.sentenceBefore(match.index)
}

/** The whole sentence of the match. */
function sentenceOf({ index, match }: Scene): string {
  return index.sentence(match.index)
}

/** Whether the text holds a human counterparty or an interpersonal offer, where `断る` is literal. */
function isHumanExchange(text: string): boolean {
  return HUMAN_COUNTERPARTY.test(text) || INTERPERSONAL_OFFER.test(text)
}

/** Whether the sentence of the match holds no human counterparty, so the verb is not about a person. */
function hasNoHuman(scene: Scene): boolean {
  return !HUMAN_COUNTERPARTY.test(sentenceOf(scene))
}

const GUARDED_PATTERNS: readonly GuardedPattern[] = [
  {
    pattern: `(?:(?:${TECHNICAL_OBJECT})${GAP}(?:を|は|も)${GAP}|${CODE_LOOKBEHIND}(?:を|は|も)${GAP})断(?:る|り(?:${POLITE}|、|，)|った|って|らない|りません)(?<!(?:${CUT_OBJECT})${GAP}(?:を|は|も)${GAP}断(?:った|って))`,
    sample: "未知の引数を断る",
    suggestion: 'state what fails or is rejected (such as "受け付けない", "拒否する" or "エラーを返す")',
    keep: (scene) => !isHumanExchange(sentenceOf(scene)),
  },
  {
    pattern: `(?:(?:${CHECKER_ACTOR})${GAP}|${CODE_LOOKBEHIND})(?:(?:に|で|から)${GAP}怒られ(?:る|${POLITE}|た|て|ない|ず)|(?:が|は)${GAP}怒(?:る|り(?:${POLITE})|った|って))`,
    sample: "型検査で怒られる",
    suggestion: 'state the error or warning that occurs (such as "エラーが発生する" or "警告が出る")',
  },
  {
    pattern: `(?:(?<subject>(?:(?:${COMPONENT_SUBJECT}|処理|実装|仕様|API|CLI|OS|DB)${GAP}|${CODE_LOOKBEHIND})(?:は|が|も)${CLAUSE_CHAR}{0,20}?)|(?:空文字|空引数|空白|未定義|負数|重複|循環参照|末尾カンマ|特殊文字|全角文字|改行コード)${GAP}|${CODE_LOOKBEHIND})${NOT_NOMINALIZED}を嫌(?:う|い(?:${POLITE})|っ(?:た|て)|が(?:る|り|っ))`,
    sample: "この関数は空を嫌う",
    suggestion: 'state the constraint or error (such as "受け付けない" or "エラーになる")',
    keep: (scene) => {
      if (scene.match.groups?.subject !== undefined) return true
      return SOFTWARE_TOPIC.test(sentenceBefore(scene))
    },
  },
  {
    pattern: `(?:(?:${CHECKER_ACTOR})${GAP}|${CODE_LOOKBEHIND})(?:(?:が|は|も)${GAP}文句を言(?:う|い(?:${POLITE})|っ(?:た|て)|わ(?:ない|ず))|(?:に|で|から)${GAP}文句を言われ(?:る|${POLITE}|た|て))`,
    sample: "リンターが文句を言う",
    suggestion: 'state the warning or error emitted (such as "警告を出す" or "エラーになる")',
  },
  {
    pattern: `(?:(?:${COMPONENT_SUBJECT})${GAP}|${CODE_LOOKBEHIND})(?:は|が)[^${CLAUSE_BREAKS}人者手客員]{1,20}?${NOT_NOMINALIZED}を知(?:らない|りません|らず)`,
    sample: "コアは呼び出し元を知らない",
    suggestion: 'state the boundary or support directly (such as "関知しない", "依存しない" or "未対応である")',
  },
  {
    pattern: `(?:${DYING_SUBJECT})${GAP}(?:が|は|も)${GAP}死(?:ぬ|に(?:${POLITE_AFFIRMATIVE})|ん(?:だ|で)|な(?:ない|ず))`,
    sample: "ワーカーが死ぬ",
    suggestion: 'state the state directly (such as "異常終了する" or "停止している")',
  },
  {
    pattern: `(?:${SILENT_SUBJECT})${GAP}(?:が|は|も)${GAP}黙(?:り込(?:む|み|ん)|る|り(?:${POLITE_AFFIRMATIVE})|っ(?:た|て))`,
    sample: "サーバーが黙る",
    suggestion: 'state the behavior directly (such as "応答しなくなる" or "何も出力しない")',
  },
  {
    pattern: `(?:(?:${GIVING_UP_SUBJECT})${GAP}(?:が|は)|(?:リトライ|再試行)(?:して|した(?:のち|後|あと)に?|の(?:末|後|あと)に?))${GAP}(?:諦|あきら)め(?:る|${POLITE}|た|て)`,
    sample: "パーサーが諦める",
    suggestion: 'state how execution stops (such as "処理を打ち切る" or "失敗として終了する")',
  },
]

/**
 * The framed patterns `personification` reports besides clause-checked
 * `断られる` and `住んでいる`, as the package's own list. Each frames an
 * interpersonal or biological verb on a software input, tool or component.
 */
export const PERSONIFICATION_PATTERNS: readonly PersonificationPattern[] = GUARDED_PATTERNS.map(
  ({ pattern, sample, suggestion }) => ({ pattern, sample, suggestion }),
)

/** Every match of `pattern` in the line that passes `keep`, as the span to report. */
function scan(
  line: LineView,
  index: ClauseIndex,
  pattern: RegExp,
  suggestion: string,
  keep: GuardedPattern["keep"],
): Found[] {
  return matchesIn([line], pattern).flatMap(({ start, end, match }) =>
    keep === undefined || keep({ text: line.text, index, match }) ? [{ start, end, suggestion }] : [],
  )
}

/** The findings of one line. */
function findInLine(line: LineView): Found[] {
  const index = clauseIndex(line.text)
  return [
    ...scan(line, index, PASSIVE_REFUSAL, PASSIVE_SUGGESTION, (scene) => {
      const sentence = sentenceOf(scene)
      return SOFTWARE_EVIDENCE.test(sentence) && !isHumanExchange(sentence)
    }),
    ...scan(line, index, LIVES_IN, LIVES_IN_SUGGESTION, (scene) => {
      const { text, index: clauses, match } = scene
      if (!hasNoHuman(scene)) return false
      if (!SOFTWARE_ARTIFACT_SUBJECT.test(clauses.before(match.index))) return false
      return !PERSON_AFTER.test(text.slice(match.index + match[0].length))
    }),
    ...GUARDED_PATTERNS.flatMap(({ pattern, suggestion, keep }) =>
      scan(line, index, compile(pattern), suggestion, (scene) => hasNoHuman(scene) && (keep?.(scene) ?? true)),
    ),
  ]
}

/**
 * The `personification` findings: interpersonal or biological verbs used to
 * describe software errors, rejections, warnings or boundaries (`渡すと断られる`,
 * `未知の引数を断る`, `型検査で怒られる`, `空を嫌う`, `呼び出し元を知らない`).
 */
export function findPersonification(doc: TextDocument, lines: readonly LineView[]): RawFinding[] {
  return lines
    .filter((line) => HAS_PERSONIFICATION_CUE.test(line.text))
    .flatMap(findInLine)
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .map(({ start, end, suggestion }) => ({
      rule: RULE_ID,
      start,
      end,
      reason: `personified "${doc.text.slice(start, end)}"; ${suggestion}`,
    }))
}
