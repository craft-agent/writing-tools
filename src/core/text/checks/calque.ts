import { CODE_LOOKBEHIND, GAP } from "./chars"
import { CLAUSE_BREAKS, clauseIndex, type ClauseIndex } from "./clause"
import type { LineView } from "./lines"
import { compile, matchesIn, type Phrase } from "./phrases"

/** A literal native-noun calque of an established katakana technical term: what it matches, a sample text, and the standard term its reason names. */
export type CalquePattern = Phrase & { instead: string }

/** A calque in the document: where it is in `doc.text` (as in `matchesIn`), and the standard term it names. */
export type CalqueHit = { start: number; end: number; instead: string }

/** Fast line pre-filter covering every noun calque. */
const HAS_CALQUE_CUE = /枝|作業の?木|根|砂場|積み?荷|旗|包み|封筒|握手|足跡|つまみ食い|引っ?越し|塩|約束|部品|道筋/

const BRANCH_INSTEAD = '"ブランチ"'

/**
 * What may follow a calque that ends a word: a particle, a punctuation mark, a
 * space or the end of the line. A longer compound (`根回し`, `塩分`, `枝番`)
 * never ends there, so no list of compounds is needed.
 */
const WORD_END = "(?=[にのをはがへでともや、。，．）」』\\s]|から|まで|より|$)"

/** `枝` that ends a word, as the end of a modifier match. */
const EDA_END = `枝${WORD_END}`

/** The optional suffix and `の` between a modifier and `枝`. */
const EDA_LINK = "(?:用|側|先|元)?の?"

const EDA_PARTICLES = "(?:を|へ|に|から|で|と|も|は)"

/** Modifiers that mean a VCS branch on their own. */
const STRONG_MODIFIERS =
  "作業|開発|機能|修正|検証|本番|公開|統合|派生|上流|下流|既定|デフォルト|メイン|手元|ローカル|リモート|フィーチャー|トピック|リリース|ホットフィックス"

/** Modifiers that also describe a plant or a tree, so a VCS cue must be in the sentence. */
const WEAK_MODIFIERS = "親|子|元|別|現在|専用|一時"

/** Verbs that only a VCS branch takes. */
const STRONG_VERBS = "マージ|リベース|プッシュ|プル|フェッチ|チェックアウト|チェリーピック|スイッチ|切り替え"

/** Verbs a plant or a tree takes as well, so a VCS cue must be in the sentence. */
const WEAK_VERBS =
  "切(?:る|り|っ|ら|れ)|分け(?:る|ます|た|て)|生や(?:す|し|さ)|立て(?:る|ます|た|て)|作(?:る|り|っ|成)|戻(?:す|し|る|っ)|取り込(?:む|み|ん)|統合"

/**
 * VCS `ブランチ` calqued as `枝` that reads as a branch alone (`作業用の枝`,
 * `枝をマージする`, `` `main` から枝 ``).
 */
const STRONG_BRANCH_EDA = compile(
  `(?:${STRONG_MODIFIERS})${EDA_LINK}${EDA_END}|` +
    `${CODE_LOOKBEHIND}(?:から|の|用の)${GAP}${EDA_END}|` +
    `枝${GAP}${EDA_PARTICLES}${GAP}(?:${STRONG_VERBS})`,
)

/** VCS `ブランチ` calqued as `枝` that a plant or a tree also takes (`別の枝`, `枝を切る`), so it needs a VCS cue in its sentence. */
const WEAK_BRANCH_EDA = compile(
  `(?:${WEAK_MODIFIERS})${EDA_LINK}${EDA_END}|枝${GAP}${EDA_PARTICLES}${GAP}(?:${WEAK_VERBS})`,
)

/** Cue words of a version-controlled repository. A Latin word counts only as a whole word (`digit` is not `git`). */
const VCS_CUE =
  /コミット|リポジトリ|マージ|リベース|プッシュ|プル|フェッチ|チェックアウト|ブランチ|ワーキングツリー|作業ツリー|(?<![A-Za-z])(?:[Gg]it(?:[Hh]ub)?|HEAD|main|master|develop)(?![A-Za-z])/

/** Botanical cues, where `枝` is a plant branch, so no `枝` reads as a VCS branch. `木曜` is not a tree. */
const BOTANICAL_CONTEXT = /木(?!曜)|樹|植物|庭|森|林|花|葉|幹|剪定|園芸|桜|梅|松|杉|柳/

/**
 * Tree-data-structure cues, where `枝` is an edge, so a weak `枝` does not read
 * as a VCS branch. The working tree (`ワーキングツリー`, `作業ツリー`) is not
 * a data structure.
 */
const TREE_STRUCTURE_CONTEXT = /ノード|(?<!ワーキング|作業)ツリー|二分|探索|ヒープ/

/** Cues of a playground, where `砂場` is a sandbox to play in. */
const PLAY_CONTEXT = /公園|子ども|子供|児|遊/

const SANDBOX: CalquePattern = {
  pattern: `(?:砂場(?:の(?:中|外|内)(?:で|から|へ|に|の)?|で|から|を|へ|に)${GAP}(?:実行|起動|動作|隔離|分離|バイパス)|(?:実行|プロセス|コマンド|ツール|スクリプト|権限|ネットワーク)[^${CLAUSE_BREAKS}公園児子遊]{0,12}砂場)`,
  sample: "砂場の外で実行する",
  instead: '"サンドボックス"',
}

/** `根` that ends a word (not `根本`, `根拠`, `根回し`). */
const ROOT = `根(?:っこ)?${WORD_END}`

/**
 * The patterns of the literal native-noun calques of established katakana
 * technical terms, as the package's own list (`作業木`, `リポジトリの根`,
 * `砂場の外`, `リクエストの積み荷`, `TLS の握手`, `パスワードの塩`).
 */
export const CALQUE_PATTERNS: readonly CalquePattern[] = [
  {
    pattern: "作業の?木(?![材工曜])",
    sample: "作業木の状態を確認する",
    instead: '"ワーキングツリー" or "作業ツリー"',
  },
  {
    pattern: `(?:(?:リポジトリ|プロジェクト|パッケージ|ワークスペース|ディレクトリ|フォルダ|フォルダー|ファイルシステム|パス|URL|サイト|ドキュメント|モジュール|ソース)${GAP}(?:の|直下の)${GAP}${ROOT}|${ROOT}の(?:ディレクトリ|フォルダ|フォルダー|パス|ファイル|設定))`,
    sample: "リポジトリの根に置く",
    instead: '"ルート"',
  },
  SANDBOX,
  {
    pattern: `(?:リクエスト|レスポンス|イベント|メッセージ|パケット|フレーム|Webhook|webhook|通知|送信|受信|JSON|HTTP|API)${GAP}(?:の|内の)?${GAP}(?:積み荷|積荷)(?!物)`,
    sample: "リクエストの積み荷",
    instead: '"ペイロード" or "ボディ"',
  },
  {
    pattern: `(?:(?:コマンドライン|オプション|引数|設定|機能|真偽値|ブール|実験|デバッグ|ビルド|コンパイル|実行時|起動時)(?:の|用の)?${GAP}旗(?![振揚印手色頭])|${CODE_LOOKBEHIND}の旗(?![振揚印手色頭]))`,
    sample: "コマンドラインの旗",
    instead: '"フラグ"',
  },
  {
    pattern: `(?:関数|メソッド|クラス|ツール|コマンド|クライアント|API|CLI|SDK|型|レスポンス|結果|エラー|JSON)${GAP}の(?:薄い)?(?:包み(?!紙)|封筒)`,
    sample: "レスポンスの封筒",
    instead: '"ラッパー" or "エンベロープ"',
  },
  {
    pattern: `(?:TLS|SSL|TCP|HTTP|WebSocket|QUIC|SSH|暗号|接続|通信|セッション|プロトコル)${GAP}(?:の|時の|による)?${GAP}握手`,
    sample: "TLS の握手",
    instead: '"ハンドシェイク"',
  },
  {
    pattern: `(?:メモリ|メモリー|ディスク|バイナリ|バンドル|パッケージ|ランタイム|CPU|リソース)${GAP}の足跡`,
    sample: "メモリの足跡",
    instead: '"フットプリント" or "使用量"',
  },
  {
    pattern: `(?:コミット|変更|修正|差分|パッチ)を${GAP}つまみ食い`,
    sample: "コミットをつまみ食いする",
    instead: '"チェリーピック"',
  },
  {
    pattern: `(?:データベース|テーブル|スキーマ|カラム|データ|レコード|サーバ|サーバー|クラウド|リポジトリ|パッケージ|ドメイン|環境|DB|API)${GAP}の引っ?越し`,
    sample: "スキーマの引っ越し",
    instead: '"マイグレーション" or "移行"',
  },
  {
    pattern: `(?:ハッシュ|パスワード|暗号|鍵導出|認証)(?:の|用の|に|へ)${GAP}塩${WORD_END}`,
    sample: "パスワードの塩",
    instead: '"ソルト"',
  },
  {
    pattern: `(?:(?<!\\p{Script=Han})(?:更新|取得|送信|実行|非同期|完了|解決|処理)の約束を(?:共有|返(?:す|し)|待(?:つ|ち))|(?:関数|メソッド|クラス|モジュール|インターフェース|インターフェイス|型|スキーマ|ツール|プラグイン|API|CLI)${GAP}の約束(?!事))`,
    sample: "更新の約束を共有する",
    instead: '"Promise", "コントラクト" or "仕様"',
  },
  {
    pattern: `(?:プラグイン|ミドルウェア|ライブラリ|ランタイム|バックエンド|認証|認可|ルーティング|ロギング|キャッシュ|パーサ|パーサー|バリデータ|バリデーター|CLI|API|SDK|MCP)${GAP}(?:の|用の)?部品`,
    sample: "プラグイン部品",
    instead: '"パッケージ", "モジュール" or "コンポーネント"',
  },
  {
    pattern: `(?:リクエスト|URL|URI|API|HTTP|パケット|ルーティング|エンドポイント|通信)${GAP}の道筋`,
    sample: "リクエストの道筋",
    instead: '"ルート" or "経路"',
  },
]

const COMPILED_CALQUES = CALQUE_PATTERNS.map((entry) => ({ entry, regex: compile(entry.pattern) }))

/** The noun calques of the list in one line, dropping a sandbox match whose sentence is about a playground. */
function nounCalques(line: LineView, clauses: ClauseIndex): CalqueHit[] {
  return COMPILED_CALQUES.flatMap(({ entry, regex }) =>
    matchesIn([line], regex)
      .filter(({ match }) => entry !== SANDBOX || !PLAY_CONTEXT.test(clauses.sentence(match.index)))
      .map(({ start, end }) => ({ start, end, instead: entry.instead })),
  )
}

/**
 * The `枝` calques of one line. A strong match stands alone unless its
 * sentence holds a botanical cue, or a tree-structure cue with no VCS cue; a
 * weak one needs a VCS cue in its sentence and neither a botanical nor a
 * tree-structure cue. Of the candidates that
 * overlap, the one that starts first is kept, and the longer on a tie.
 */
function branchCalques(line: LineView, clauses: ClauseIndex): CalqueHit[] {
  const strong = matchesIn([line], STRONG_BRANCH_EDA).filter(({ match }) => {
    const sentence = clauses.sentence(match.index)
    if (BOTANICAL_CONTEXT.test(sentence)) return false
    return !TREE_STRUCTURE_CONTEXT.test(sentence) || VCS_CUE.test(sentence)
  })
  const weak = matchesIn([line], WEAK_BRANCH_EDA).filter(({ match }) => {
    const sentence = clauses.sentence(match.index)
    return VCS_CUE.test(sentence) && !BOTANICAL_CONTEXT.test(sentence) && !TREE_STRUCTURE_CONTEXT.test(sentence)
  })
  const sorted = [...strong, ...weak].sort((a, b) => a.start - b.start || b.end - a.end)
  const kept: CalqueHit[] = []
  let keptEnd = -1
  for (const { start, end } of sorted) {
    if (start < keptEnd) continue
    kept.push({ start, end, instead: BRANCH_INSTEAD })
    keptEnd = end
  }
  return kept
}

/** Every noun calque of {@link CALQUE_PATTERNS} and every `枝` for `ブランチ` in the lines, with offsets as in `matchesIn`. */
export function findCalques(lines: readonly LineView[]): CalqueHit[] {
  return lines
    .filter((line) => HAS_CALQUE_CUE.test(line.text))
    .flatMap((line) => {
      const clauses = clauseIndex(line.text)
      return [...nounCalques(line, clauses), ...branchCalques(line, clauses)]
    })
}
