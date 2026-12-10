# SSBJ 開示レポート（試行版 R1）仕様

SSBJ（サステナビリティ基準委員会）基準に沿った開示レポートの下書きを、OGT の組織・年度・算定値と
つないで作成・保存・確認するための機能の仕様書。**各機能が共通で守るデータ契約の正本**であり、
型は [`src/features/ssbj/types.ts`](../src/features/ssbj/types.ts)、架空の検証データは
[`src/features/ssbj/__fixtures__/fictionalReport.ts`](../src/features/ssbj/__fixtures__/fictionalReport.ts) に置く。

各章の「なぜ」は、後から加わるメンバーが同じ判断を再現できるように書いている。
変更するときは、この文書・`types.ts`・架空データ・テストを同じ PR で揃えること。

> 関連: 規約 [`AGENTS.md`](../AGENTS.md) / 画面・URL [`functional-spec.md`](functional-spec.md) /
> OGT の算定範囲と制約 [`coverage-and-limitations.md`](coverage-and-limitations.md) /
> R1 の対象範囲（T01 の合意） [`ssbj-r1-scope.md`](ssbj-r1-scope.md) /
> 書き込み経路とロール別の権限（R2-09） [`authorization-matrix.md`](authorization-matrix.md)

---

## 1. 位置付け

- R1 は**社内確認用の試行版**である。SSBJ 基準への準拠の認定、第三者保証、対外提出の完了を意味しない。
- 画面・プレビュー・CSV・文書のいずれでも、準拠や提出完了を保証すると読める表現をしない。
- 基準の項番号・条文番号は、確認していないものを確定情報として書かない。基準本文も転載しない
  （要求項目は ID と記載ガイドで扱う。§3）。

**なぜ:** OGT 本体と同じく、制度適合の判断は利用者・監査人・保証機関が行う（`coverage-and-limitations.md` 冒頭）。
試行版の出力が正式な開示と取り違えられるのを防ぐ。

## 2. ルート計画

後続タスクが URL を揃えるための表。実装は各タスクが行い、実装したら `functional-spec.md` §4 と
`directory-structure.md` のルート一覧にも反映する。

| URL | 画面 | 担当タスク |
|---|---|---|
| `/ssbj` | レポート一覧・新規作成 | T04 |
| `/ssbj/[reportId]` | 基本情報の表示・編集、手動保存 | T04 / T06 |
| `/ssbj/[reportId]/narratives` | ガバナンス・戦略等の文章（補足を含む） | T05 |
| `/ssbj/[reportId]/risks` | リスク・機会 | T07 |
| `/ssbj/[reportId]/ghg` | OGT 候補値の表示・採用 | T08a / T08b |
| `/ssbj/[reportId]/external` | 外部で算定した排出量 | R2-13 |
| `/ssbj/[reportId]/judgements` | 該当性・重要性・非記載理由 | T09 |
| `/ssbj/[reportId]/evidence` | 根拠文書・主管部署 | T10 |
| `/ssbj/[reportId]/versions` | 保存履歴・保存版の内容の表示と比較・過去版からの新版作成・CSV 出力 | T11 / T13 |
| `/ssbj/[reportId]/preview` | 簡易プレビュー | T12 |
| `/ssbj/[reportId]/preview/print` | プレビューの印刷ビュー（PDF） | T12 |

機能コードはすべて `src/features/ssbj/` に置く（1 ドメイン。関心ごとはファイル名で分ける）。

**なぜ:** 既存の `/reports`（GHG 排出量レポート）と混同しないよう `/ssbj` に分ける。
レポート配下にサブ画面を並べることで、どの画面も `reportId` から組織・年度を辿れる。

## 3. 識別子

| 対象 | 形式 | 例 | 型 |
|---|---|---|---|
| レポート | UUID（`ssbj_reports.id`。DB が生成） | `5b1f…0003` | `SsbjReportId` |
| 章（ガバナンス・戦略・リスク管理・指標及び目標） | 固定 4 値 | `governance` / `strategy` / `risk_management` / `metrics_targets` | `SsbjSectionId` |
| 項目 | `<章ID>.<slug>`（slug は `[a-z0-9_]+`） | `governance.oversight_body` | `SsbjItemId` |
| 要求項目 | `REQ-<基準コード>-<3桁連番>` | `REQ-CLM-001` | `SsbjRequirementId` |
| 保存版 | UUID（`ssbj_report_versions.id`）＋ レポート内連番 `versionNumber`（1 始まり） | 版 1, 版 2 … | `SsbjVersionId` |

- 基準コード: `APP` = 適用基準 / `GEN` = 一般開示基準 / `CLM` = 気候関連開示基準。
- 形式の正規表現は [`utils/ids.ts`](../src/features/ssbj/utils/ids.ts) を正本とする。DB の check 制約を書くときも同じ式にする。
  - 項目: `^(governance|strategy|risk_management|metrics_targets)\.[a-z0-9_]+$`
  - 要求: `^REQ-(APP|GEN|CLM)-\d{3}$`
- レポートは必ず 1 つの組織・1 つの算定年度（`fiscal_years`）に結び付く。
- 章の表示ラベルは `SSBJ_SECTION_LABELS`（ガバナンス / 戦略 / リスク管理 / 指標及び目標）。
- **画面には項目 ID・要求 ID・保存版の ID を出さない（読み上げの名前にも使わない）。** 項目は名前（要求項目マスターの `label`）、
  要求は名前と項番号（「一般基準 9(1)」。`formatRequirementReferences`）、保存版は版番号で見分ける。マスターに無い項目・要求は
  「一覧に無い項目」「一覧に無い要求」と出す（`utils/requirementMaster.ts`）。ID は出力（CSV・Excel・証跡一式・操作履歴の出力）と、
  印刷ビュー（PDF）の保存版の版 ID（外に出す紙で、どの版かをたどるため）にだけ残す。保存履歴の「内容を見る」の「表で見る」「JSON」は、
  保存データそのものを確かめるタブなので対象にしていない。

**なぜ:**
- 項目 ID・要求 ID は**アプリ内の安定キー**であり、基準の項番号ではない。項番号は改訂で変わりうるため、
  ID に埋め込むと改訂のたびに保存版・関連付けの ID が変わってしまう。項番号との対応は要求項目マスター（T32a）の別の列で持つ。
- 項目 ID の先頭に章 ID を含めるのは、章を別の列で持って項目と食い違う事態を防ぐため（`sectionOfItem` で導出する）。
- 1 つの文章が複数の要求項目を説明できるよう、文章（項目）と要求項目の関連は多対多で持つ（T32a・T05）。

## 4. 値の状態（未入力・未確認・非該当・0 の区別）

| 状態 | 意味 | 値 | 表示 |
|---|---|---|---|
| `unanswered` | まだ入力されていない | 持たない | 未入力 |
| `unconfirmed` | 入力・下書きはあるが確定していない | 持たない | 未確認 |
| `not_applicable` | この会社には当てはまらない | 持たない | 非該当 |
| `answered` | 回答済み | 必ず持つ（空白だけの文字列は不可） | 値そのもの |

- 数値 0 は `answered` かつ値 `"0"`。**未入力を 0・空文字・「なし」「-」に置き換えない。**
- 型は判別共用体 `SsbjFieldValue<T>`。表示・DB 変換は [`utils/fieldValue.ts`](../src/features/ssbj/utils/fieldValue.ts)
  （`formatFieldValue` / `toFieldValue` / `fromFieldValue`）に一本化する。
- **DB 表現の規約**（後続タスクがテーブルを作るときに従う）
  - 状態列: enum `ssbj_field_state`（`'unanswered', 'unconfirmed', 'not_applicable', 'answered'`）。**T06 のマイグレーションで作成する。**
  - 値列: NULL 可。
  - check 制約: 「`state = 'answered'` のときだけ値が非 NULL」（文字列は空白のみも不可）。
  - 列名は `"<名前>State"` + `"<名前>"`（例 `"descriptionState"` + `"descriptionText"`）の対で揃える。
- 「未確認」の下書きを残したい場合は、値ではなく内部記録（§5）側に書く（未確認の値が開示欄へ出ないようにするため）。

**なぜ:** 未入力を 0 や空欄で表すと、プレビュー・CSV で「排出ゼロ」「該当なし」と誤読される。
状態を値と別に持てば、出力側は状態を見て必ず区別して表示できる。

## 5. 開示する文章と内部記録の区分

- 開示に載せる文（`disclosure…`）と、内部の検討メモ・確認先・保管場所など（`internal…`）は
  **別の列・別のプロパティ**に分ける。1 列＋「公開/内部」フラグにはしない。
- 型の例: `SsbjDisclosableText = { disclosure: SsbjFieldValue<string>; internalNote: string | null }`。
- プレビュー・CSV の「開示内容」欄には `internal…` を出さない。内部記録を出す場合は別の列・欄に「内部」と明示する。
- 根拠文書の内部保管先（T10）も内部記録として扱う。ファイルの SHA-256 などの照合用の記録（R2-22）も同じ。
- ガバナンス・戦略等の文章の選択式テンプレートで選んだ値（`ssbj_narratives."templateInput"`）も開示しない作業用の情報で、本文とは別の列に持つ（§13「選択式の穴埋めテンプレート」）。

**なぜ:** フラグ方式だと出力処理のフィルタ漏れ 1 つで内部情報が開示欄に混ざる。列を分けておけば、
開示欄は `disclosure…` だけを読む実装になり、混入が構造的に起きない。

## 6. 数値と単位

- 排出量などの数値は**十進表記の文字列**（`SsbjDecimalString`。例 `"1234.567"`、`"0"`）で受け渡す。
  `number` に変換して計算・丸めしない。形式は [`utils/decimal.ts`](../src/features/ssbj/utils/decimal.ts) の
  `isDecimalString`（`^-?\d+(\.\d+)?$`。指数表記・カンマ・全角・前後の空白は不可）。
- 単位は OGT に合わせて `t-CO2e` 固定（`OGT_EMISSION_UNIT`）。

**なぜ:** DB の `numeric` を JS の `number` にすると桁落ち・丸めが起き、保存版と OGT の値が一致しなくなる。
CSV に出すときも、文字列のまま出せば表記が揺れない。

## 7. OGT 採用値の形式（確定）

T08a が OGT から**候補値**（`OgtCandidateValue`）を取得・表示し、T08b が利用者の明示操作で**採用値**
（`OgtAdoptedValue` = 候補値 ＋ `adoptedAt` / `adoptedBy`）として保存版へ固定する。T08a・T08b はこの節に合わせる。

### 7.1 項目

| 項目 | 内容 |
|---|---|
| `scope` | 1 / 2 / 3 |
| `scope3CategoryId` | Scope 3 のカテゴリ（1〜15）。Scope 3 合計と Scope 1・2 は `null` |
| `value` | `SsbjFieldValue<SsbjDecimalString>`。**`dataQuality = not_calculated` のときは必ず `unanswered`**（0 を入れない） |
| `unit` | `t-CO2e` |
| `fiscalYearId` / `period` | 算定年度とその期間（`startDate` / `endDate`、YYYY-MM-DD） |
| `boundary` | 集計範囲。R1 は `{ kind: 'organization' }`（組織全体）。拠点別は `{ kind: 'location', … }` |
| `method` | 採用方式（§7.2） |
| `dataQuality` | 算定の充足状態（§7.4） |
| `coverage` | 判定に使った算定済み / 未算定の件数。件数で判定しない値（直接入力）は `null` |
| `source` | OGT 由来の根拠: 参照した集計（`aggregate`）、集計行の更新日時、取得時点の最新算定バッチ（ID・状態・完了日時） |
| `adoptedAt` / `adoptedBy` | 採用日時・採用者（採用値のみ） |

### 7.2 採用方式（OGT に実在する区分だけで表す）

| Scope | `method` | 補足 |
|---|---|---|
| 1 | `{ kind: 'activity_based' }` | 活動量 × 係数 |
| 2 | `{ kind: 'activity_based', scope2Basis, factorTypeBreakdown, basisTotals }` | `scope2Basis` は OGT 由来では常に `unknown`。基準別の値は `basisTotals`（下記） |
| 3 カテゴリ | `{ kind: 'direct' }` / `{ kind: 'calculated' }` | `scope3_category_methods` の方式（行が無いカテゴリは `direct`） |
| 3 合計 | `{ kind: 'per_category' }` | カテゴリごとに方式が異なるため |

- **Scope 2 の値（`value`）の基準:** `dashboard_aggregates.scope2Total` は、係数ごとの温対法の区分
  （`factorType` = `basic` 基礎排出係数 / `adjusted` 調整後排出係数 / `null` 区分なし。1 年度の中で混在しうる）で算定した
  単一の合計で、ロケーション基準・マーケット基準のどちらでもない。そのため `scope2Basis: 'unknown'` とし、
  適用した係数種別ごとの排出量の内訳（`factorTypeBreakdown`: `basic` / `adjusted` / `unclassified`）を添える。
  `location_based` / `market_based` は型にだけ用意しており、OGT の値から自動で設定してはならない。
- **Scope 2 の基準別の値（`basisTotals`）:** OGT が GHG プロトコルの基準別に算定した年度合計
  （`dashboard_aggregates` の `scope2LocationBasedTotal` / `scope2MarketBasedTotal` / `scope2MarketContractTotal`。
  算定規則は `calculation-logic.md` §4「Scope 2 の基準別算定」）を、`locationBased` / `marketBased` / `marketContract`
  （マーケット基準のうち、選んだ電気事業者のメニュー別の係数で算定した分）として持つ。
  - 値は `SsbjFieldValue` で、`answered`（十進文字列）か `unanswered` のどちらか。列が `null`（期間内の Scope 2 明細に
    基準別の行が揃っていない）なら `unanswered`（未算定）にし、**部分的な合計や 0 を出さない**。
    Scope 2 の `dataQuality` が `not_calculated` なら、基準別もすべて `unanswered` にする。
  - 採用の画面では、Scope 2 の行に出す基準をプルダウン（基準の区別なし / ロケーション基準 / マーケット基準）で切り替える。
    表示の切り替えだけで、採用は基準の区別のない値と両方の基準の値をまとめて行い、保存版に両方を残す。
  - プレビュー・CSV・Excel は、基準別の値を別の表・行（`scope2.location_based` / `scope2.market_based`）で出す。
    未算定は空欄＋「未算定」。マーケット基準の行には、契約に基づく分と、標準係数で補った分がある旨を添える。
  - 基準別の値を取り込む前に採用した値（保存版）には `basisTotals` が無い。その版は従来どおり「OGT の値は基準の区別なし。
    基準ごとの Scope 2 は外部算定値に示したものだけ」と注記し、基準別の表・行を出さない。
  - 「外部で算定した排出量」（§13）の Scope 2 とは足し合わせない。OGT の同じ基準の合計が算定済みなら、CO2 を含む Scope 2 の
    外部算定値は二重計上として拒否する（P2071。§13「決めたこと（重なりの規則）」）。
- **Scope 3 とサプライヤー値（二重加算の防止）:** Scope 3 の採用値は、カテゴリごとに選ばれた方式
  （直接入力 **または** 積上げ）の値だけを使う。`supplier_emissions`（サプライヤー別実排出量）は OGT でも表示専用で
  `scope3Total` に算入していない（`functional-spec.md` §4.3）ため、採用値とは別の型 `OgtSupplierReference`
  （参考値）で持ち、合計に足さない。
- **対象ガス:** OGT の公式係数は実質 CO2 のみ（CH4 / N2O / フロン類は未対応）。単位を `t-CO2e` と表示しても
  他ガスは含まれない。この制約はプレビュー・CSV の注記にも載せる（T12 / T13）。
  OGT で算定できないガス・排出源の値は、外部算定値として出典付きで採用する（§13「外部で算定した排出量（R2-13）」。
  OGT の採用値との重なりの規則もそこに置く）。

### 7.3 取得元

| 値 | 取得元 |
|---|---|
| Scope 1 / 2 / 3 の年度合計 | `dashboard_aggregates`（算定確定時に書かれる権威値） |
| Scope 3 カテゴリ別（方式適用後の採用値） | RPC `dashboard_scope3_category_emissions(fiscalYearId)`（合計は `scope3Total` と一致） |
| 直接入力カテゴリの入力有無 | `scope3_category_emissions` の行の有無 |
| Scope 2 の係数種別の内訳 | `emission_results` → 適用係数の `factorType` で集計（係数が削除され参照が切れた結果は `unclassified` に含める） |
| Scope 2 の基準別の合計 | `dashboard_aggregates` の `scope2LocationBasedTotal` / `scope2MarketBasedTotal` / `scope2MarketContractTotal`（RPC `ssbj_ogt_numeric_values` が十進文字列で返す。`20261023120000_ssbj_ogt_scope2_basis_totals.sql`） |
| 算定の充足状況 | RPC `report_activity_calculation_coverage` / `report_scope3_activity_calculation_coverage` |
| 最新の算定バッチ | RPC `report_latest_calculation_batches` |
| サプライヤー別実排出量（参考値のみ） | `supplier_emissions` |

- 活動量レコードから独自に再集計しない（ダッシュボード・既存レポートと値がずれないようにするため）。
- Scope 2 の係数種別内訳は小数第3位に丸め、区分ごとの丸め差を排出量が最大の区分に配分する（同額なら基礎、調整後、区分なしの順）。算定明細と年度集計そのものの差は補正しない。
- `dashboard_scope3_category_emissions` は**採用値が 0 のカテゴリを返さない**。「行が無い」を 0 とも未入力とも
  決めつけず、直接入力カテゴリは `scope3_category_emissions` の行の有無、積上げカテゴリは充足状況の件数で判定する。
- 最新の算定バッチの状態が `completed` 以外（`pending` / `failed`）なら、その状態を `source.latestBatch` に残し、画面で注意を出す。

### 7.4 `dataQuality`（算定の充足状態）の判定規則

判定は [`utils/ogtValue.ts`](../src/features/ssbj/utils/ogtValue.ts) の `deriveOgtDataQuality` /
`deriveDirectInputDataQuality` に一本化する。

| 値 | 条件（活動量ベース: Scope 1・2・Scope 3 積上げ） | 値の扱い | 表示 |
|---|---|---|---|
| `not_calculated` | 集計行が無い、または算定済みレコードが 0 件 | `unanswered`（0 を入れない） | 未算定 |
| `partially_calculated` | 未算定レコードが 1 件以上ある | 値は出すが「一部未算定」と明示 | 一部未算定 |
| `all_calculated` | 登録済みレコードがすべて算定済み | 値を出す | 算定済み |

- 直接入力のカテゴリは、`scope3_category_emissions` の行があれば `all_calculated`、無ければ `not_calculated`。
- `all_calculated` は**網羅的であることを意味しない**。システムに入力されていないデータは検知できないため
  （`functional-spec.md` §4.6 のデータ充足状況と同じ考え方）。この注記を画面・出力に添える。
- 件数の数え方（年度帰属は `periodStart` 基準、直接入力カテゴリの積上げ明細は採用対象外として除く等）は
  既存レポートの充足状況（`functional-spec.md` §4.6）に合わせる。

**なぜ:** 「未算定」「一部未算定」を 0 と区別しないと、算定漏れがそのまま「排出ゼロ」として開示下書きに載る。
判定規則を 1 か所に置くことで、候補値の表示（T08a）と採用・固定（T08b）で判定がずれない。

## 8. 保存境界

```
┌ 作業中データ（編集可・authenticated + RLS） ─────────────┐
│ ssbj_reports（基本情報, T04）                              │
│ 各機能のテーブル（文章 T05 / リスク・機会 T07 /            │
│   OGT 採用値 T08b / 判断 T09 / 根拠 T10 …）               │
│   └ 変更のたびに ssbj_reports.draftRevision を +1         │
└───────────────┬─────────────────────────────────────────┘
                │ 利用者の「保存」操作だけ（自動保存では版を作らない）
                ▼ Server Action → service_role 限定 RPC（1 トランザクション）
┌ 固定版（書き換え不可） ──────────────────────────────────┐
│ ssbj_report_versions.snapshot（jsonb, SsbjReportSnapshotV1）│
│   = { schemaVersion, report, sections: { <key>: … } }       │
│ 保存版のプレビュー・履歴・CSV は必ずここから読む            │
└───────────────────────────────────────────────────────────┘
```

- **2 層:** 作業中データ（編集可）と固定版（書き換え不可）。固定版は利用者の明示的な「保存」操作でのみ作る。
- **作業中データのテーブル**は `"organizationId"` と `"reportId"` を持ち、変更（insert / update / delete）のたびに
  `ssbj_reports."draftRevision"` を +1 する。トリガー関数は T06 が提供し、各機能は自分のテーブルに付けるだけにする。
- **固定版**は `ssbj_report_versions.snapshot` にレポート一式を複写する。保存版のプレビュー（T12 の保存版表示）・
  履歴（T11）・CSV（T13）は必ず固定版から読み、**OGT の最新値を再取得しない**。
- **競合防止:** 画面は読込時の `draftRevision` を保持し、保存時にそれを渡す。DB 側でレポート行をロックして比較し、
  一致しなければ保存を拒否する（同時保存・古い画面からの保存の両方を防ぐ）。
- **作業中データの編集の競合:** 基本情報とリスク・機会の更新は、編集を始めた時点の値を条件に含めた 1 つの UPDATE 文で行い、
  0 件更新（読込後に他の画面が同じ対象を保存した）なら保存を拒否して「他の画面で更新されました。最新の内容を確認して再編集してください」と
  知らせる（`SsbjEditConflictError`。先に保存された変更は残し、古い値と自動で混ぜ合わせない。入力中の値は画面に残し、表示は最新に読み直す）。
  競合の単位は対象の行で、`draftRevision`（レポート全体で進む）は使わない。文章・判断など関係の無い変更まで競合にしないため。
  - 基本情報: `ssbj_reports."basicInfoRevision"`（基本情報の列が変わったときだけ +1。`updatedAt` は各機能の変更に伴う
    `draftRevision` の繰り上げでも変わるので使わない）。
  - リスク・機会: 対象行の `updatedAt`（文字列のまま保持して条件に渡す）。
  - 判断の一覧からの保存（該当性・重要性の 2 列だけ）: 対象行の `updatedAt`。行がまだ無ければ作り、先に他の画面が作っていれば（23505）競合にする
    （「該当性・重要性の一覧入力（R2-02）」）。
  - 文章・判断の詳細のダイアログ・時間軸の定義・根拠文書・外部算定値の更新は、まだ行の ID（またはレポートと項目の組）だけを条件にしており、同じ対象を古い画面から
    保存すると上書きする（最初の 1 行を同時に作ったときの重複だけは検知している）。
- **部分保存の防止:** 版番号の採番・スナップショット生成・版の insert は 1 つの DB 関数（1 トランザクション）で行う。
- **書き込み経路:** 作業中データは `authenticated` + RLS（組織分離）。固定版は `service_role` 限定の RPC を
  Server Action から呼ぶ。呼び出し前に `getCurrentProfile()` で呼び出し元の組織をサーバ側で確定する。
- **不変性:** `ssbj_report_versions` は `authenticated` に SELECT のみ。UPDATE はトリガーで全ロール拒否。
  過去版からの新版作成（T11）は旧版のスナップショットをそのまま複製し、旧版と作業中データを変更しない（`sourceVersionId` に元の版を残す）。
- 保存版の形式を変えるときは `schemaVersion` を上げ、読み込み側で旧形式も読めるようにする。
  `report` やセクションの要素に任意項目を足すだけなら `schemaVersion` は上げない。足す前の版にはそのキーが無いため、
  読み込み側（保存履歴・プレビュー・印刷・CSV / Excel）はキーの欠落を `null` と同じく「未入力」と扱う（保存版は書き換えない。
  例: 基本情報の親会社名・持分比率・業種、リスク・機会のリスクの種類）。

**なぜ:** 作業中データを直接出力に使うと、OGT の値や他の人の編集で出力が後から変わり、
「社内で確認したのはどの内容か」を再現できない。固定版を分ければ、元データが更新されても旧版を再現できる。
固定版の書き込みを service_role 限定にするのは、クライアントが版の中身（特に OGT 由来の値）を偽造できないようにするため。

## 9. 責務の方向

```
T04（レポートの作成・識別） ─▶ T06（汎用の保存・版生成） ─▶ 各機能（T05 / T07 / T08b / T09 / T10）
                                                          └▶ 読む側（T11 履歴 / T12 プレビュー / T13 CSV）
```

- T04 は `ssbj_reports` の作成・一覧・基本情報だけを持つ。版管理の列（`draftRevision`）や関数は T06 が追加する。
- T06 は各機能のテーブルを知らない（§10 の規約で各機能のデータを集める）。
- 各機能は T06 の保存契約に乗るだけで、T06 の関数を書き換えない。
- 逆向きの依存（T04 が T06 を、T06 が各機能を前提にする）を作らない。

**なぜ:** 依存が一方向なら、各機能を並行して開発・レビューでき、後から機能を足しても T04・T06 を直さずに済む。

## 10. 固定版セクションの登録規約

各機能は、自分のデータを保存版に含めるために次を行う（T06 の実装時に詳細を追記する）。

1. テーブルに `"organizationId"` と `"reportId"` を持たせ、RLS で両方を自組織に限定する
   （他テーブルを指す列は `exists` で自組織の行であることを検証する。既存の `activity_records` と同じ理由）。
2. T06 が提供するトリガー関数を AFTER INSERT / UPDATE / DELETE で付け、`draftRevision` を進める。
3. マイグレーションで `ssbj_snapshot_section__<key>(p_report_id uuid) returns jsonb` を定義する。
   EXECUTE は `service_role` のみ（`public` / `anon` / `authenticated` から revoke）。
4. `types.ts` の `SsbjSnapshotSections` に `<key>` とその型を追記する（`<key>` と関数名の `<key>` を一致させる）。
5. 値の状態は `ssbj_field_state`（§4）、開示文と内部記録は別の列（§5）で持つ。
6. 操作履歴のトリガー `ssbj_audit_row_change('<対象の種類>', '<識別子の列>'[, '<名前の列>'])` を
   AFTER INSERT / UPDATE / DELETE で付ける（§13「承認ロック・操作履歴・版の復元…」）。
7. 承認ロックのトリガー `reject_ssbj_change_when_approved()` を BEFORE INSERT / UPDATE / DELETE で付ける。
   作業中データの行を書き換える RPC を足すときは、書き込む前に `lock_ssbj_report_working_rows(p_report_id)` を呼ぶ
   （§13「決めたこと（状態管理と承認ロック）」のロックを取る順番。利用者の権限で動く RPC の例外も同じ箇所）。
8. 保存版から作業中データへ戻す `ssbj_restore_section__<key>(p_report_id uuid, p_organization_id uuid,
   p_actor_user_id uuid, p_section jsonb) returns void` を定義する（版にセクションが無いときは null が渡るので、作業中データを空にする）。
   EXECUTE は `service_role` のみ。

6〜8 の付け忘れは `scripts/db/__tests__/ssbjAuditLogsPolicy.test.ts` が検出する
（作業中データのテーブルすべてに 2 つのトリガーがあり、保存版のセクションすべてに復元の関数があること）。

T06 の版生成関数は、`public` スキーマの `ssbj_snapshot_section__` で始まる関数を名前順に集め、
結果を `snapshot.sections.<key>` に入れる。

**なぜ:** 各機能が版生成関数そのものを書き換える方式だと、並行して開発した PR が互いのセクションを
上書きして消してしまう。命名規約で自動収集すれば、各機能は自分の関数を足すだけで済む。

## 11. 架空データ

[`src/features/ssbj/__fixtures__/fictionalReport.ts`](../src/features/ssbj/__fixtures__/fictionalReport.ts)
に、架空の 1 社・1 年度（架空サンプル株式会社・2024年度）の検証データを置く。会社名・数値・文章・ID は
実在の企業・開示・基準の項番号と無関係。

| データ | 内容 |
|---|---|
| `fictionalReportBasicInfo` | 基本情報 |
| `fictionalDisclosableTexts` | 4 つの章それぞれに 1 項目ずつの文章（開示文＋内部メモ / 未確認 / 非該当 / 未入力） |
| `fictionalRequirementLinks` | 文章と要求項目の対応（1 つの文章が 2 つの要求に対応する例を含む） |
| `fictionalEvidence` | 同じ項目に複数の根拠文書、主管部署あり / なし、開示用参照文と内部保管先の分離 |
| `fictionalOgtCandidates` | OGT 候補値（Scope 1 算定済み / Scope 2 基準の区別なし・一部未算定、基準別はロケーション基準・マーケット基準とも算定済み / Scope 3 直接入力の回答済み 0 / 積上げの未算定 / 積上げの算定済み） |
| `fictionalOgtAdoptedValues` | Scope 1・2 を採用した採用値 |
| `fictionalSupplierReferences` | サプライヤー別実排出量（参考値） |
| `fictionalExternalEmissions` | 外部算定値（Scope 1 の CH4・N2O。出典・根拠文書・確認者・内部メモあり） |
| `fictionalSnapshot` / `fictionalVersion` | 保存版の例（T03 時点では `sections` は空） |

- 境界ケース（回答済みの 0 / 未入力 / 未確認 / 非該当 / Scope 2 基準不明 / Scope 3 未算定 / 開示文と内部メモの併存）を
  消さないこと。`__fixtures__/__tests__/fictionalReport.test.ts` が確認している。
- 各機能は自分のデータの架空例をここに追記し、テストで使う。
- ローカル DB 用のデモデータは、テーブルができた時点で各タスクが `supabase/seeds/demo/ssbj_demo.sql` に追加する
  （T04 がファイルを作成。本番用の `seeds/production/` には入れない）。デモ組織 A・B の両方に入れ、組織分離を確認できるようにする。

## 12. 確定事項と T01 の合意

### 確定事項

後続タスク（T04〜T13）はこれに合わせて実装する。

| 事項 | 節 |
|---|---|
| 識別子（章・項目・要求 ID の形式、レポート・保存版の ID） | §3 |
| 値の状態（4 状態と DB 表現の規約） | §4 |
| 開示する文章と内部記録を別の列で持つ | §5 |
| 数値は十進文字列・単位は t-CO2e | §6 |
| OGT 採用値の形式・取得元・`dataQuality` の判定規則 | §7 |
| 作業中データと固定版の 2 層、競合防止、書き込み経路 | §8 |
| 責務の方向（T04 → T06 → 各機能） | §9 |
| 固定版セクションの登録規約 | §10 |

### T01 の合意（R1 の対象範囲）

対象利用者・利用場面・R1 の対象と対象外・初回対象の要求項目・入力例と出力例・産業別ガイダンスの参照は
[`ssbj-r1-scope.md`](ssbj-r1-scope.md) を正とする。T01 の合意前に仮置きしていた事項の確定内容も同文書を見る。

## 13. 実装状況

各タスクで実装した内容と、その中で決めたことを記録する（詳細な表定義は `database-design.md`、画面仕様は `functional-spec.md` §4.9）。

### レポートの作成・一覧・基本情報（T04）

| 対象 | 内容 |
|---|---|
| DB | `ssbj_reports`（`supabase/migrations/20260927170328_ssbj_reports.sql`）。RLS は select / insert / update を自組織に限定し、年度の組織帰属を `exists` で検証。delete は持たない |
| 画面 | `/ssbj`（一覧・新規作成）、`/ssbj/[reportId]`（基本情報の表示・編集）。サイドバー「出力」グループに「SSBJレポート」 |
| コード | `src/features/ssbj/services/reportService.ts`（読み書き）、`hooks/useSsbjReports.ts` / `useSsbjReport.ts` / `useSsbjReportForm.ts`、`utils/reportValidation.ts`（検証）、`components/` |
| デモデータ | `supabase/seeds/demo/ssbj_demo.sql`（デモ組織 A の 2024年度・組織 B の 2025年度に 1 件ずつ） |

決めたこと:

- **年度は作成後に変更できない。** 列指定の GRANT で update を基本情報の列に限る。後続機能が採用するその年度の OGT 値・保存版と食い違わないようにするため。
- **レポートは画面で選択中の年度に作る。** 作成ダイアログで年度を選ばせず、対象年度を明示する（別の年度に作るときはヘッダーで切り替える）。
- **年度の FK は `on delete` を指定しない（NO ACTION）。** `restrict` は即時検査のため、組織削除（デモ seed の再投入を含む）で年度とレポートが同じ文の中で連鎖削除されるときに失敗しうる。アプリからの年度削除は `fiscalYears.ts` の参照チェックで止める。
- **一覧・詳細の年度表示は `fiscal_years` を埋め込んで取得する。** 画面の型 `SsbjReportRecord`（基本情報＋年度のラベル・期間）は保存版の `report` と同じ形にしている。
- 版管理の列（`draftRevision`）と保存版は T06 が追加する（T04 には入れていない）。

#### T01 の合意を受けた追加（親会社との関係・測定アプローチ・業種）

R1 のレポートは親会社の有価証券報告書に向けた子会社・関連会社の分の下地になるため（[`ssbj-r1-scope.md`](ssbj-r1-scope.md) §2）、
親会社が連結の開示に合算・統合できる情報と、産業別ガイダンスの参照先を基本情報に追加した。

| 対象 | 内容 |
|---|---|
| DB | `supabase/migrations/20260928154722_ssbj_report_parent_and_industry.sql`。`ssbj_reports` に `parentCompanyName` / `parentRelationship` / `ownershipPercentage`（numeric(5,2)）/ `measurementApproach` / `industryCode` を追加（いずれも NULL 可・check 制約）。列 GRANT に追加。`bump_ssbj_reports_own_draft_revision` と `create_ssbj_report_version` を置き換え、追加列を draftRevision の対象と保存版の `report` に含めた |
| 画面 | 作成ダイアログと詳細画面の編集に 5 項目。詳細画面の業種には産業別ガイダンスの巻へのリンク |
| コード | `types.ts` の `SsbjParentRelationship`・`SsbjMeasurementApproach`、`utils/sicsIndustries.ts`（68 産業・リンク）、`utils/reportValidation.ts`、`services/reportService.ts`、`components/SsbjReportFormFields.client.tsx` / `SsbjReportBasicInfo.tsx` |
| テスト | `scripts/db/__tests__/ssbjReportParentPolicy.test.ts`、`utils/__tests__/sicsIndustries.test.ts`（DB の業種コードの制約と一覧の一致を含む）、検証・画面の単体テスト |

決めたこと:

- **5 項目とも任意（NULL 可）で、状態＋値の対にはしない。** 既存の基本情報（作成目的など）と同じ持ち方にした。
- **持分比率は numeric(5,2) で持ち、画面・保存版では十進表記の文字列にする。** 取得時は `ownershipPercentage::text` で受け取り、保存版の `report` にも text で入れる（§6）。範囲は 0 超 100 以下。
- **測定アプローチは親会社の選択に合わせる。** 選んだ理由（気候関連開示基準 第61項(2)）は親会社が開示するため、R1 では持たない。
- **業種コードの一覧は DB の check 制約と `utils/sicsIndustries.ts` の 2 か所にある。** 一致はテストで確認している。
- **版生成 RPC の置き換えは処理を変えず、`report` の項目だけを足した。** 関数名・引数・権限は変えていない。

### 汎用の保存・版生成基盤（T06）

| 対象 | 内容 |
|---|---|
| DB | `supabase/migrations/20260927180425_ssbj_report_versions.sql`。`ssbj_field_state` enum（§4）、`ssbj_reports."draftRevision"`、各機能テーブル用の共通トリガー関数 `bump_ssbj_draft_revision()`、`ssbj_report_versions` テーブル（RLS は select のみ authenticated・書き込みは RPC 経由）、版生成 RPC `create_ssbj_report_version`（`service_role` 限定） |
| 画面 | `/ssbj/[reportId]` に「保存版の作成」欄（`components/SsbjVersionSaveCard.tsx`）。基本情報の編集中は押せない。成功時は「版 N として保存しました」、競合時は開き直しを促すメッセージを出す |
| コード | `src/features/ssbj/services/versionServer.ts`（RPC 呼び出し・SQLSTATE マッピング）、Route Handler `src/app/api/ssbj/reports/[reportId]/versions/route.ts`（`POST`）、`services/versionClient.ts`・`hooks/useSsbjVersionSave.ts`（画面から API を呼ぶ側） |
| テスト | `scripts/db/__tests__/ssbjReportVersionsPolicy.test.ts`（RLS・GRANT・不変性・RPC の権限と競合検知の机上検証）、Route Handler・サービス・画面の単体テスト |

決めたこと:

- **`ssbj_reports` 自身の基本情報の変更も `draftRevision` を進める。** BEFORE UPDATE トリガー（`bump_ssbj_reports_own_draft_revision`）が `title` / `purpose` / `reportingScope` / `standardVersion` のいずれかの変更時に `NEW."draftRevision"` を書き換える。authenticated の列 GRANT に `draftRevision` は含めていないが、`set_ssbj_reports_updated_at` が `updatedAt` を書けるのと同じ理由（BEFORE トリガーが NEW を直接書き換えるため、列 GRANT の対象外）で書き込める。
- **各機能テーブル用の `bump_ssbj_draft_revision()` は `security definer` にする。** 呼び出し元（authenticated）は自分の機能テーブルへの書き込み権限しか持たず、`ssbj_reports.draftRevision` の列 GRANT も持たないため。対象は `NEW`/`OLD."reportId"` の行に限定し、他組織の `reportId` はここに到達する前に呼び出し元テーブルの RLS が拒否する。
- **`ssbj_report_versions` の UPDATE はトリガーで全ロール拒否する（`service_role` も含む）。** RLS は select のみで insert/update/delete を authenticated に許可していない（default privileges により拒否）が、service_role は RLS を越えるため、不変性はトリガー（`reject_ssbj_report_version_update`）でも担保する。
- **版生成 RPC は Route Handler から呼ぶ（`ssbj-spec.md` §8 の「Server Action」に相当）。** このリポジトリの既存の service_role 経路（`run_calculation_commit` 等）はすべて `src/app/api/**/route.ts` の Route Handler なので、同じ構成に揃えた。認証・組織チェックは `getCurrentProfile()` で Route Handler 側が行い、RPC には検証済みの `organizationId` / `actorUserId` を渡す（RPC 側も `p_organization_id` と行の組織帰属を突き合わせ、二重に確認する）。
- **競合検知の SQLSTATE は `P2033` を新設。** 既存の `P2023`/`P2024`/`P2026`〜`P2028`/`P2031`/`P2032`（`apiRateLimit.ts` の `HEAVY_API_SQLSTATE`、`ideaImportServer.ts` の `IDEA_IMPORT_SQLSTATE`）と重複しない番号を選んだ。対応表は `src/features/ssbj/services/versionServer.ts` の `SSBJ_VERSION_SQLSTATE`。
- **画面は読込時の `draftRevision` を `SsbjReportWorkingRecord`（`SsbjReportRecord` ＋ `draftRevision`）として持つ。** 保存版の `report` は `SsbjReportRecord` のままにし、版数を含めない。基本情報を保存すると DB のトリガーが版数を進めるため、更新 API の戻り値で保持値を差し替える（差し替えないと自分の編集直後の保存が競合になる）。
- **基本情報の編集中は保存版を作れない。** 未保存のフォーム入力は作業中データに入っておらず、保存版にも入らないため、押せる状態にすると「入力したのに保存版に無い」ことが起きる。
- 保存履歴の表示と過去版からの新版作成は T11（`/ssbj/[reportId]/versions`）が行う。RPC は `p_source_version_id` を受け付け、指定版のスナップショットと `basedOnDraftRevision` を複製する。版番号・作成者・作成日時は新たに記録する。作業中データは変更しない。

### リスク・機会（T07）

| 対象 | 内容 |
|---|---|
| DB | `ssbj_risks_opportunities`（`supabase/migrations/20260928001521_ssbj_risks_opportunities.sql`）。RLS は select / insert / update / delete を自組織に限定し、レポートの組織帰属を `exists` で検証。`bump_ssbj_draft_revision` を付け、保存版には `ssbj_snapshot_section__risks_opportunities` で取り込む |
| 画面 | `/ssbj/[reportId]/risks`（登録・編集・削除）。詳細画面の「レポートの内容」欄（`components/SsbjReportContentsNav.tsx`）から入る |
| コード | `types.ts` の `SsbjRiskOpportunity`・`SsbjLinkTarget`、`utils/riskOpportunity.ts`（検証・正規化・関連先の並び）、`services/riskOpportunityService.ts`、`hooks/useSsbjRisksOpportunities.ts` / `useSsbjRiskOpportunityForm.ts` / `useSsbjRiskOpportunityDelete.ts`、`components/SsbjRisksOpportunities.client.tsx` ほか |
| テスト | `scripts/db/__tests__/ssbjRisksOpportunitiesPolicy.test.ts`（RLS・GRANT・保存版連携・関連先の形式）、検証・変換・画面の単体テスト |
| デモデータ | `supabase/seeds/demo/ssbj_demo.sql`（組織 A に 3 件、組織 B に 1 件） |

決めたこと:

- **区分（リスク / 機会）と時間軸は enum ではなく check 制約で持つ。** 時間軸は仮置き（§12）で、区分を変えるときに制約の張り替えだけで済ませるため（enum は値の削除・改名ができない）。
- **リスクの種類（物理的 / 移行）は後から追加した。** 最初の実装では方針が未確定で持たなかったが、T01 の合意で持つことになった（下の「T01 の合意を受けた追加」）。
- **章・項目への関連は 1 つの配列列 `linkTargets`（章 ID または項目 ID）で持つ。** 章と項目を別の列にすると項目 ID の接頭辞と食い違いうる（§3）。別テーブルにすると、リスク・機会本体と関連の保存が 2 回の通信に分かれ、片方だけ失敗しうるため、1 行の更新で済む配列にした。形式は check 制約（`utils/ids.ts` と同じ正規表現）で検証し、並び順（章の順、同じ章では章そのものを先に）は画面側で揃える。
- **項目への関連付けは、章を選んで項目の識別子を入力する。** 項目の一覧（T32a の要求項目マスター・T05 の文章）がまだ無いため、形式だけを検証している。一覧ができたら選択式に差し替える（保存形式は変わらない）。
  → R2-01 で要求項目マスターから選ぶ方式に差し替えた（下の「業種から出す候補（R2-01）」）。保存形式は変えていない。
- **説明は「入力済み」のときだけ本文を保存する。** 未確認・非該当・未入力に切り替えると本文は保存しない（未確認の下書きは内部メモに書く。§4）。

#### T01 の合意を受けた追加（リスクの種類・時間軸の定義）

気候関連開示基準は、リスクごとに物理的リスクか移行リスクかを（第19項(2)）、レポートとして「短期」「中期」「長期」の
定義とその定義と戦略上の計画期間との関係を（第19項(4)(5)、一般開示基準 第14項(3)(4)）開示するよう求めている。
R1 の初回対象（[`ssbj-r1-scope.md`](ssbj-r1-scope.md) §5.1）に含めるため追加した。

| 対象 | 内容 |
|---|---|
| DB | `supabase/migrations/20260928151241_ssbj_risk_type_and_time_horizons.sql`。`ssbj_risks_opportunities` に `"riskTypeState"` / `"riskType"`、レポートごとに 1 行の `ssbj_report_time_horizons`（RLS・GRANT・`bump_ssbj_draft_revision`・保存版セクション `ssbj_snapshot_section__time_horizons`）、状態＋値を jsonb にする共通関数 `ssbj_field_value_json` |
| 画面 | `/ssbj/[reportId]/risks` の登録・編集にリスクの種類（区分がリスクのときだけ）、画面上部に「時間軸の定義」欄（`components/SsbjTimeHorizonCard.client.tsx`） |
| コード | `types.ts` の `SsbjRiskType`・`SsbjTimeHorizonDefinitions`、`utils/timeHorizons.ts`、`services/timeHorizonService.ts`、`hooks/useSsbjTimeHorizons.ts` / `useSsbjTimeHorizonForm.ts` |
| テスト | `scripts/db/__tests__/ssbjTimeHorizonsPolicy.test.ts`、検証・変換・画面の単体テスト |
| デモデータ | リスクの種類を追加。時間軸の定義は組織 A だけ（組織 B は「すべて未入力」の表示の確認用） |

決めたこと:

- **既存の行を書き換えない。** リスクの種類は状態＋値の対で追加し、既定は未入力にした（マイグレーションにデータを入れないため。AGENTS.md R12）。
- **機会はリスクの種類を持たない。** DB は「区分が機会なら値は NULL」を制約で保証し、画面は保存時に機会を「非該当」にする。リスクの選択肢は物理的 / 移行 / 未入力 / 未確認で、非該当は選ばせない（リスクは必ずどちらかに当たるため）。
- **急性 / 慢性、政策・法律・技術・市場・レピュテーションの細分類は持たない。** 基準は定義しているが、リスクごとの開示は求めていないため（第4項(2)(3)）。
- **時間軸の定義は `ssbj_reports` の列にせず、別テーブルにした。** §10 の登録規約に乗せれば、版生成 RPC と T04 のテーブルを変えずに保存版へ取り込めるため。行が無いレポートの保存版には、すべて未入力の定義が入る（欠落と未入力を区別するため）。
- **時間軸の定義は upsert ではなく「更新して、無ければ作る」で保存する。** PostgREST の upsert は衝突時の更新に `reportId` / `organizationId` も含めるが、両列は作成後に変えない前提で update の列 GRANT に入れていないため。
- **状態＋値を jsonb にする処理は共通関数 `ssbj_field_value_json` にまとめた。** 後続の機能の保存版セクション関数も使える。名前を `ssbj_snapshot_section__` で始めないこと（版生成 RPC が自動収集してしまう）。
### 根拠文書・主管部署（T10）

| 対象 | 内容 |
|---|---|
| DB | `ssbj_evidence`（`supabase/migrations/20260929150000_ssbj_evidence.sql`）。項目IDごとに複数件を持つ。RLSで組織とレポートの帰属を検証し、変更時は `draftRevision` を進める。`ssbj_snapshot_section__evidence` が保存版の `sections.evidence` に取り込む |
| 画面 | `/ssbj/[reportId]/evidence` で資料名・版・内部保管先・参照位置・主管部署・開示用参照文を登録、編集、削除する |
| 出力 | 社内確認用CSVでは開示用参照文だけを開示内容欄に、資料の参照情報は項目ごとに別行の内部記録欄に入れる |
| デモ | `supabase/seeds/demo/ssbj_demo.sql`。組織Aには同じ項目の2資料、組織Bにも1資料を置く |

- 必須は項目と資料名。主管部署を含む残りの参照情報は任意。主管部署を将来必須にするかは別Issueで判断する。
- 項目は「章」と「項目」（その章の文章の項目。要求項目マスターの `SSBJ_NARRATIVE_ITEMS`）を名前で選び、保存する項目 ID（`章.項目`）は
  アプリが選んだ項目から決める（識別子を手で入力させない。リスク・機会の関連先と同じ選び方）。保存の形と、§3 の形式だけを見る検証は変えていない。
  章だけへの紐付けはしない。以前に識別子を手で入れた、マスターに無い項目の根拠は、編集のときに「（一覧に無い項目）」を選んだ状態で開き、
  そのまま保存しても書き換えない（データを失わないため）。新しく選べるのはマスターの項目だけ。
- 内部保管先は開示用参照文と別列・別プロパティにする（§5）。開示用参照文には§4の4状態を使う。
- 保存版の既存形式は `sections` が任意キーを受け付けるため `schemaVersion: 1` を維持する。過去版からの復元関数は復元契約が確定したときに追加する。

#### R2 の追加（根拠のファイルの SHA-256 と保管先での版）

資料名・版・保管先を文字で記録するだけでは、承認した後にファイルが差し替えられても気づけない。ファイルが同じものかを機械的に確かめられるようにした。

| 対象 | 内容 |
|---|---|
| DB | `20261011090000_ssbj_evidence_file_hash.sql`。`ssbj_evidence` にファイル名・SHA-256・保管先での版 ID・保存担当・記録日時の列を足し、記録日時を決めるトリガー（`set_ssbj_evidence_file_recorded_at`）を付ける。保存版への取り込み（`ssbj_snapshot_section__evidence`）と復元（`ssbj_restore_section__evidence`）を定義し直す |
| 画面 | `/ssbj/[reportId]/evidence` の登録・編集で「ファイルを選ぶ」と、ブラウザの中で SHA-256 を計算して記録する（`SsbjEvidenceFileFields.client.tsx`）。一覧の「照合」でファイルを選び直すと、記録した値と一致するかを出す（`SsbjEvidenceFileVerifyDialog.client.tsx`） |
| 出力 | 保存版・プレビュー（内部メモも表示するときだけ）・CSV・Excel に内部記録として入れる。開示内容の欄には出さない |
| コード | `utils/fileHash.ts`（SHA-256 の計算と形式の判定）、`hooks/useSsbjFileHash.ts`、`utils/evidence.ts`・`services/evidenceService.ts`・`services/versionCsv.ts`・`components/SsbjPreviewEvidence.tsx` |
| テスト | `scripts/db/__tests__/ssbjEvidenceFileHash.test.ts`（制約・権限・記録日時・保存版と復元）、`utils/__tests__/fileHash.test.ts`、画面・CSV・プレビューの単体テスト |

決めたこと:

- **ファイル本体はアップロードも保存もしない。** ブラウザの中で SHA-256 を計算し、値だけを記録する。外部にファイルを送らずに済み、保管の責任は今の保管先のまま変わらない
  （取り込んで使う方式は R2-04 で検討する）。照合するときは、手元に同じファイルを用意する。
- **SHA-256 は小文字の 16 進 64 文字に揃え、形式は DB の check 制約でも拒否する。** 画面を通らない書き込み（PostgREST の直接呼び出し）でも形式違いを残さないため。
- **ファイル名・SHA-256・記録日時は 3 つとも有るか、3 つとも無いかにする。** どれも同じファイルを選んだときに一緒に決まるため。保管先での版 ID・保存担当は、ファイルの記録が無くても入れられる（手で入力する任意の項目）。
- **記録日時は DB が決め、利用者には書かせない**（列の権限を与えない）。ファイル名か SHA-256 が変わったときだけ新しくし、ほかの項目の編集では変えない。
  版の復元では、版に残っている記録日時をそのまま戻す（ファイルを記録し直したわけではないため）。記録した人は操作履歴に残る。
- **照合は何も保存しないため、承認済みのレポートでも使える。** 承認した後にファイルが差し替えられていないかを確かめるのが目的のため。照合の結果は記録しない。
- **保存版の形式は `schemaVersion: 1` のまま。** 根拠文書にキーを足しただけのため。足す前の保存版にはキーが無いので、プレビュー・CSV・Excel は null と同じく「未入力」と出し、復元ではファイルの記録の無い行として戻す。
- Web Crypto は安全な接続（https・localhost）でしか使えないため、それ以外のアドレスで開いた画面では SHA-256 を計算できない旨を出す。

### 要求項目マスター（T32a・暫定）

初回対象の要求（[`ssbj-r1-scope.md`](ssbj-r1-scope.md) §5.1）ごとに、要求 ID・要約・基準の項番号・記載ガイド・入力先を
対応させた一覧。文章（T05）・判断（T09）・プレビュー（T12）が同じ ID で要求を扱うための土台になる。

| 対象 | 内容 |
|---|---|
| コード | `utils/requirementMaster.ts`（要求 47 件: 一般 13・気候 30・適用 4。文章の項目 24 件: 要求に対応する 20 件と、章ごとの企業固有の補足 4 件）、`types.ts` の `SsbjRequirement`・`SsbjNarrativeItem`・`SsbjParagraphReference` |
| テスト | `utils/__tests__/requirementMaster.test.ts`（ID の形式と重複、要求と項目の相互参照、章ごとの補足、件数） |

決めたこと:

- **暫定版として出す。** 項目 ID・要求 ID は文章・判断の実装と突き合わせて確定する。確定までは変えうるため、
  マスターの版（`SSBJ_REQUIREMENT_MASTER_VERSION`）を上げて区別する。保存版に要求 ID を残す機能は、この版も一緒に残す。
- **DB ではなくコードの定数に置く。** 全組織で共通の固定データで、組織分離が要らない。PR でレビューでき、
  型検査が効く。マイグレーションにはデータを入れられない（AGENTS.md R12）。業種一覧（`utils/sicsIndustries.ts`）と同じ置き方。
- **要求 ID は基準ごとに分け、同じ趣旨の要求は 1 つの文章の項目に対応させる。** 一般開示基準と気候関連開示基準が
  ほぼ同じことを求める要求（監督機関、リスク管理のプロセスなど）は、利用者が 1 つの文章で両方に答える（二重入力しない）。
- **要約・記載ガイドはこの試行版の言葉で書き、基準の本文は転載しない（§1）。** 項番号は
  `SSBJ_REFERENCE_STANDARD_DOCUMENTS` の版（適用・一般・気候は 2026年3月13日改正、実務対応基準第1号は 2026年6月11日）で確認した。
- **章にまたがる全般の要求は `sectionId: null` にする。** 文章で答える比較情報・測定の不確実性は、数値にかかわる内容のため
  指標及び目標の章の項目にした。
- **温室効果ガスの説明（測定方法、活動量・係数と仮定、スコープ 3 のデータの選び方、連結の分解、算定期間の差）は文章の項目にした。**
  数値（T08b）ではなく、利用者が書く文章だから。数値はスコープ 1・2・3 の総量・単位・カテゴリ別の内訳だけを T08b で扱う。
- **OGT が対応していない要求（7 種類のガスの集約）と準拠の表明は、入力先を `notice` にした。**
  利用者は入力せず、プレビュー・出力の注記で扱う。
- **ロケーション基準・マーケット基準のスコープ 2（気候基準 第53項・第54項）は、入力先を `ghg` にした（マスターの版 `r1-provisional-2`）。**
  OGT が基準別に算定するようになったため、注記ではなく採用した値（`basisTotals`）で答える。証書・クレジットなどの
  環境価値の控除は OGT が扱わないため、使っている場合は測定方法の説明（文章）に書くよう案内する。
- **「〜していない場合はその旨」を求める要求は、記載ガイドで「していない」と書くよう案内する。** 非該当ではなく回答として扱う（`ssbj-r1-scope.md` §5）。

### OGT の値の採用（T08b）

「GHG排出量の候補値」画面（`/ssbj/[reportId]/ghg`。T08a）で確認した候補値を、利用者の明示の操作でレポートに採用する。
採用値は OGT の元データから複写して持ち、保存版を作成した時点のものが固定される。

| 対象 | 内容 |
|---|---|
| DB | `supabase/migrations/20260929180243_ssbj_ogt_adoptions.sql`。レポートごとに 1 行の `ssbj_ogt_adoptions`（RLS は select / delete を自組織に限定、insert / update は付与しない）、採用 RPC `adopt_ssbj_ogt_values`（service_role 限定。P2041 / P2042）、保存版セクション `ssbj_snapshot_section__ghg` |
| API | `POST /api/ssbj/reports/[reportId]/ogt-adoption`（`services/ogtAdoptionServer.ts`） |
| 画面 | `/ssbj/[reportId]/ghg` に「レポートへの採用」欄（`components/SsbjOgtAdoptionCard.client.tsx`。採用・採用し直し・取り消し、採用後に OGT の値が変わった区分の表示） |
| コード | `types.ts` の `SsbjGhgAdoption`、`utils/ogtAdoption.ts`（指紋・変化の検出）、`services/ogtAdoptionService.ts`、`hooks/useOgtAdoption.ts` / `useOgtAdoptionActions.ts`、`services/versionCsvGhg.ts`（CSV の GHG の行）。候補値の取得（`fetchOgtCandidates`）とレポートの取得（`fetchSsbjReport`）は、サーバからも呼べるようクライアントを引数で受け取る形にした。表示名（`ogtValueLabel` など）と桁区切り（`formatDecimalForDisplay`）は画面・CSV・プレビューで共通にした |
| テスト | `scripts/db/__tests__/ssbjOgtAdoptionPolicy.test.ts`（RLS・GRANT・RPC・保存版連携）、`services/__tests__/ogtAdoptionServer.test.ts`、Route Handler・指紋・CSV・画面の単体テスト |

決めたこと:

- **採用する値はクライアントから受け取らない。** 画面は表示した候補値の指紋（キーを並べ替えた JSON の FNV-1a 64 ビット）だけを送り、
  サーバがセッションのクライアント（RLS あり）で OGT から候補値を取り直す。指紋が一致したときだけ、その取り直した値を
  service_role 限定の RPC で保存する。一致しなければ 409 で拒否し、利用者に見ていない値を採用させない。
  指紋は改ざん防止のためではなく「表示と同じか」の照合用で、改ざん防止はサーバが値を取り直すことで担保する
  （Web Crypto は https / localhost 以外で使えないため、同期の単純なハッシュにした）。
- **テーブルに insert / update の権限を与えない。** RLS は行の組織を検査できても、値が OGT 由来かは検査できないため。
  取り消し（delete）は値を作らないので、画面から直接行ってよい。
- **Scope 1・2・3 合計と Scope 3 の 15 カテゴリをまとめて採用する。** 区分ごとに採用できると、合計とカテゴリ別の値が
  別の時点のものになり、食い違いうるため。採用し直すと行を置き換える。
- **採用日時・採用者は RPC が付ける。** 行の `adoptedAt` と各値の `adoptedAt` を同じ時刻にそろえるため。
- **OGT の値が変わっても採用値は自動では変えない（候補値の自動採用・自動上書きはしない）。** 画面で採用値と現在の候補値を
  比べ、値・算定状態・採用方式・件数・参考値が変わった区分を表示し、採用し直すかは利用者が決める。取得時刻の違いだけでは変化にしない。
- **採用していないレポートの保存版は `sections.ghg = null` にする。** CSV は「未採用」の 1 行を出し、欠落と区別する。
- **算定済みの値が 1 つも無いときは採用できない。** 採用しても未算定しか残らないため。
- **サプライヤー別の値は参考値として一緒に保存するが、合計には足さない（§7.2）。** CSV も参考値として別の行にする。
- デモデータ（`ssbj_demo.sql`）には採用値を入れていない。18 件の値を手で書くと候補値の組み立てと食い違いうるため、画面から採用して確認する。

#### R2 の追加（削減目標の採用。R2-32）

OGT の削減目標（基準年度 + 年度ごとの削減率。`docs/functional-spec.md` §4.7）を、OGT の値の採用（T08b）と一緒にレポートに採用し、
レポートの年度の目標と実績・差を示す。これまでは記載ガイドで案内するだけで、値は手で書き写していた。

| 対象 | 内容 |
|---|---|
| DB | `20261123110000_ssbj_reduction_target_adoption.sql`: `ssbj_ogt_adoptions."reductionTarget"`、OGT の削減目標の読み取り `ssbj_ogt_reduction_target`（security invoker。基準年度・レポートの年度の排出量と目標排出量を numeric のまま計算して text で返す）、採用 RPC `adopt_ssbj_ogt_values` を引数 6 つの形に置き換え（古い形は削除）、保存版 `ssbj_snapshot_section__ghg` と復元 `ssbj_restore_section__ghg` の置き換え |
| 画面 | 「GHG排出量の候補値」に「OGT の削減目標」の欄（`SsbjOgtCandidates.client.tsx`）。採用の確認ダイアログで、削減目標も一緒に採用することを伝える。プレビューの「指標及び目標」に「削減目標」（`SsbjPreviewReductionTarget.tsx`） |
| 出力 | CSV・Excel の「削減目標」の行（`services/versionCsvReductionTarget.ts`。GHG の行の後ろ） |
| コード | `types.ts` の `SsbjReductionTargetAdoption`、`utils/reductionTarget.ts`（結果の検証・差・変化の判定）、`utils/decimal.ts` の `subtractDecimalStrings`、`services/ogtCandidateService.ts`（候補値と一緒に読む）、`utils/ogtAdoption.ts`（指紋と変化の判定に含める） |
| テスト | `scripts/db/__tests__/ssbjReductionTargetAdoptionPolicy.test.ts`、純関数・CSV・プレビュー・候補値の画面・採用のサーバ処理の単体テスト |

決めたこと:

- **OGT の値と分けずに、同じ操作で採用する**（同じ行・同じ採用日時）。レポートの年度の実績は、採用した Scope 1・2・3 の合計と同じ集計
  （`dashboard_aggregates`）の値なので、別の時点に採用すると目標と実績・GHG の値が食い違いうる。採用し直すと両方を置き換え、取り消すと両方を消す。
- **採用した時点の値を複写して固定する。** OGT は基準年度の実績を表示のたびに引き直す（§4.7）ため、参照だけでは開示した後に値が動く。
  基準年度・削減率・基準年度の排出量・年度ごとの目標排出量・レポートの年度の実績を持ち、OGT で目標や実績が変わっても書き換えない。
  変わったことは、採用欄と 2 画面のエディタの「OGT の値が変わりました」に「削減目標」として出す（採用し直すかは利用者が決める）。
- **排出量は、算定を確定した年度の集計（`dashboard_aggregates` の Scope 1・2・3 の合計）だけを使う。** OGT のダッシュボードは集計行の無い年度を
  算定結果の合算で補うが、開示に使う値は確定したものにそろえる（OGT の値の採用と同じ）。集計行の無い年度は「未算定」にする。
- **未設定と 0 を分ける。** OGT に目標が無ければ `status = not_set`（「未設定」）、レポートの年度に削減率が無ければその年度は「目標未設定」とし、
  0% や目標排出量 0 にしない。
- **基準年度に正の実績が無ければ、目標排出量と差は算定しない。** 基準年度の集計行が無いときだけでなく、算定データが消えて集計が 0 の行だけが
  残ったときも、削減率は OGT の設定のまま残し、目標排出量・実績との差は「未算定」「算定できない」にする（0 を基準にすると目標が 0 になり、
  実績がすべて超過に見えるため）。DB（`ssbj_ogt_reduction_target`）と結果の変換（`toSsbjReductionTarget`）の両方で判定し、プレビュー・CSV に
  その旨を注記する。基準年度に正の実績があり削減率が 100% なら、目標排出量は 0 として差を出す。
- **レポートの年度の Scope 別候補（Scope 1・2・3 の合計）がすべて未算定なら、集計行があっても実績は「未算定」にし、差を出さない**
  （`hasCalculatedScopeTotals`。候補値の「未算定」と同じ判定にそろえる）。
- **基準年度が期中だった場合の注意を引き継ぐ。** 採用した時点で基準年度が終わっていなければ（日本時間の日付で判定）、基準年度の排出量は
  期中の累計であることを、プレビュー・CSV に注記する（採用値そのものは固定されている）。
- **目標排出量・差は丸めない。** 目標排出量は DB で numeric のまま計算し、差（実績 − 目標）は十進文字列の BigInt の計算で出す（§6）。
  目標消化率など割り算の値は出さない（割り切れない値の丸め方を決めていないため）。
- **採用する値はクライアントから受け取らない**（T08b と同じ）。指紋に削減目標を含め、サーバが取り直した削減目標が画面の表示と違えば拒否する。
- 削減目標を一緒に採用するようになる前の採用と保存版には、削減目標のキーが無い。プレビュー・CSV は「未採用」とし、採用し直せば入ることを案内する。
- 削減目標はすべて開示する値として扱う（閲覧者に返す承認した版にも残す。`utils/disclosedSnapshot.ts`）。
- 目標の設定画面（ダッシュボードの削減目標カード）は変えない。目的・対象範囲・総量か純量かなどは、引き続き「目標」「温室効果ガス排出目標」の文章で書く。

### プレビュー（T12）

作業中の内容と保存版を切り替えて、レポートの形で確認する画面（`/ssbj/[reportId]/preview`）と、PDF として保存するための
印刷ビュー（`/ssbj/[reportId]/preview/print`）。

| 対象 | 内容 |
|---|---|
| DB | `supabase/migrations/20260929182558_ssbj_report_preview.sql`。スナップショットの組み立て関数 `ssbj_build_report_snapshot`、作業中の内容を返す RPC `preview_ssbj_report`（ともに service_role 限定）、版生成 RPC `create_ssbj_report_version` を組み立て関数を使う形に置き換え（引数・検証・採番・戻り値と、T11 の過去版の複製は同じ） |
| API | `GET /api/ssbj/reports/[reportId]/preview`（`services/previewServer.ts`） |
| 画面 | `components/SsbjPreview.client.tsx`（表示する内容の選択・画面での内部メモの表示・印刷ビューへのリンク）、`SsbjPreviewDocument.tsx`（本文。画面と印刷ビューで共通）、`SsbjPreviewStrategy.tsx`・`SsbjPreviewGhg.tsx`・`SsbjPreviewEvidence.tsx`、`SsbjPreviewPrintView.client.tsx`。レポートの内容の入口に「プレビュー」 |
| コード | `services/previewService.ts`（`SsbjPreviewSource`）、`hooks/useSsbjPreviewSource.ts`・`useSsbjVersionSummaries.ts`、`utils/preview.ts` |
| テスト | `scripts/db/__tests__/ssbjReportPreviewPolicy.test.ts`（組み立て関数の一本化・置き換えた版生成 RPC の検証の残存・権限）、本文・画面・印刷ビュー・Route Handler・サーバ処理の単体テスト |

決めたこと:

- **作業中の内容も、保存版と同じ組み立て（`ssbj_build_report_snapshot`）で作る。** 画面が各テーブルを個別に読んで組み立てると、
  保存版の形と食い違いうる。版生成 RPC も同じ関数を使うように置き換え、組み立てを 1 か所にした
  （基本情報の項目を足したときに片方だけ直す事故を防ぐ）。作業中の内容は保存しない。
- **表示している内容が作業中か保存版かを、本文の先頭に必ず出す。** 保存版は版番号・保存日時を出し、版 ID は印刷ビュー（PDF）にだけ出す
  （外に出す紙で、どの版かをたどるため。画面には出さない。§3）。作業中の内容は
  保存版になっていない変更を含むと明示する。
- **内部メモは既定で出さない。** 「内部メモも表示する」を選んだときだけ、画面のプレビューで、開示する文章とは別の行に
  「開示しない」と明示して出す（§5）。
- **印刷・PDF には、内部メモと内部記録を常に出さない。** 画面での「内部メモも表示する」の選択は印刷ビューに渡さず、印刷ビューは
  URL に `internal=1` などが付いていても読まない（印刷ビューが受け取るのは `source` だけ）。対象はガバナンス・戦略等の文章・リスク・機会・
  時間軸の定義の内部メモ、判断の内部の検討理由、根拠文書の内部記録（資料名・版・保管先・参照位置・主管部署）。
  開示する文章・開示用参照文・GHG の数値・版情報は従来どおり出す。
  **なぜ:** 内部情報は画面で確認するために表示を切り替えるが、PDF はそのままレポートとして共有されうる。画面の選択が
  PDF に引き継がれると、「開示しない」と付いた情報を意図せず渡してしまう。内部記録を含む社内確認用の出力は CSV・Excel の
  「内部記録」の列で行う（PDF に社内用の出力は設けない）。
- **PDF は新しいライブラリを使わず、本体のレポートと同じ印刷ビュー方式（`window.print()` と `report-print-*` のクラス）で出す。**
  `ssbj-r1-scope.md` で R1 の出力に PDF を含めたため、T12 の範囲に入れた。
- **プレビューが描けないセクションは、黙って落とさず名前を出す。** 文章（T05）・判断（T09）などが加わったとき、
  その機能の PR で描画を足すまでの間も、出力漏れに気づけるようにするため。
- **根拠文書（T10）は、開示用参照文だけを常に出す。** 資料名・版・保管先・参照位置・主管部署は内部記録として、
  画面のプレビューで「内部メモも表示する」を選んだときだけ「開示しない」と明示して出す（T10 の画面の区分と同じ。印刷・PDF には出さない）。
- **4 つの章のうち、まだ入力欄の無い章（ガバナンス・リスク管理）は、その旨を表示する。** 空欄にすると「記載なし」と読めるため。
- 表示する保存版の選択は、Radix のセレクトの操作が jsdom で難しいため、画面のテストではなく印刷ビューのテスト（URL の `source`）で確かめている。

### ガバナンス・戦略等の文章と企業固有の補足（T05）

要求項目マスター（T32a・暫定）の文章の項目ごとに、開示する文章と内部メモを書く画面（`/ssbj/[reportId]/narratives`）。

| 対象 | 内容 |
|---|---|
| DB | `supabase/migrations/20261001003809_ssbj_narratives.sql`。レポートと項目 ID の組ごとに 1 行の `ssbj_narratives`（RLS・列 GRANT・`bump_ssbj_draft_revision`・保存版セクション `ssbj_snapshot_section__narratives`） |
| 画面 | `components/SsbjNarratives.client.tsx`（章ごとの項目と、文章以外の画面で答える要求の案内）、`SsbjNarrativeItemCard.client.tsx`（要求・項番号・記載ガイド・記載例、文章の表示と編集）。レポートの内容の入口の先頭に「ガバナンス・戦略等の文章」 |
| コード | `types.ts` の `SsbjNarrative`、`utils/narrative.ts`（正規化・検証、マスターの項目への当てはめ）、`services/narrativeService.ts`、`hooks/useSsbjNarratives.ts` / `useSsbjNarrativeForm.ts`、プレビューの `SsbjPreviewNarratives.tsx`、CSV の `services/versionCsvNarratives.ts` |
| テスト | `scripts/db/__tests__/ssbjNarrativesPolicy.test.ts`（制約・RLS・GRANT・保存版連携）、正規化・保存・画面・CSV・プレビューの単体テスト |
| デモデータ | 組織 A に 6 件（入力済み・「していない」の回答・未確認・非該当を含む。残りの項目は未入力の表示）、組織 B に 1 件 |

決めたこと:

- **要求 ID ではなく項目 ID で持つ。** 1 つの文章で一般開示基準と気候関連開示基準の同じ趣旨の要求に答える（二重入力しない）ため。
  項目と要求の対応はマスターが持つ。
- **項目 ID がマスターにあるかはアプリで検証し、DB は形式だけを検証する。** マスターはコードの定数で、DB からは見えないため。
- **行の無い項目は保存版に含めず、画面・プレビュー・CSV がマスターの全項目を並べて「未入力」と出す（`utils/narrative.ts`）。**
  入力の無い項目が出力から消えて見落とされないようにするため。マスターに無い項目の文章（ID の見直しで消えた項目など）も、黙って落とさず最後に出す。
- **保存は項目ごとに「更新して、無ければ作る」。** PostgREST の upsert は衝突時の更新にレポート・組織・項目の列も含めるが、
  3 列は作成後に変えない前提で update の列 GRANT に入れていないため（時間軸の定義と同じ）。
- **「〜していない」は非該当ではなく入力済みとして書く。** 画面の説明と記載ガイドで案内する（`ssbj-r1-scope.md` §5）。
- **文章以外の画面で答える要求は、章ごとに案内を出す。** 利用者がこの画面だけを見て「書く欄が無い」と誤解しないため。
- OGT の削減目標を「目標」の項目に参考表示する案は、記載ガイドでの案内にとどめた（画面には出していない）。
  R2-32 で、OGT の値と一緒に採用してプレビュー・CSV・Excel に出すようにした（「OGT の値の採用（T08b）」の「R2 の追加（削減目標の採用。R2-32）」）。
- **本文の欄は状態にかかわらず書け、書き始めると状態を「入力済み」にする。入力済みの本文を全部消したら「未入力」に戻す**
  （`utils/fieldValue.ts` の `ssbjFieldStateAfterTyping`。時間軸の定義・判断の「開示する説明」も同じ）。
  状態を先に選ばないと書けない作りだと、項目ごとに余分な操作が要り、初めての人が止まるため。「未確認」「非該当」は状態の選択で選ぶ。
  本文の欄には、状態を「未確認」「非該当」にしても入力中の本文を出したままにし、その状態では本文が保存されないことを欄の下で知らせる。
  隠したまま書き始めると、前の本文が知らせなしに新しい文字で置き換わるため。選択式テンプレートの下書きも、状態にかかわらず前の本文の後ろに足す。
- **「保存して次へ」で、画面の並びで後ろにある、済みでない（入力済みでも非該当でもない）要求の項目の編集を開く**（`ssbjNextNarrativeToEdit`）。
  「済み」の数え方は、画面のタブの進み具合（`utils/reportProgress.ts`）と同じにする（`utils/narrative.ts` の `ssbjNarrativeStateIsDone`・`ssbjNarrativeItemCountsForProgress`）。
  非該当の項目と、進み具合に数えない任意の企業固有の補足には止まらない（タブでは済みなのに、次へで止まると食い違うため）。
  編集中は Ctrl+S（Mac は ⌘S）で保存し、何も変えていなければ Esc で編集をやめる（書いた内容を黙って捨てないため、変えたときは Esc では閉じない）。
- **一覧の上に目次を出す（`SsbjNarrativeToc.tsx`）。** 章ごとの済みの数と、項目ごとの状態の印を出し、
  印からその項目へ移れる。「済みでない項目だけ表示」で一覧を絞れる（目次は全項目のまま）。画面が縦に長く、書き残しを探しにくいため。
  目次はスクロールしても付いてこない（上のバーとタブを固定したため。「画面のタブと進み具合」の決めたこと）。
  状態は保存済みの内容で数える（編集中の未保存の内容は数えない）。
  済みの数え方は画面のタブと同じ（入力済みか非該当を済みとし、任意の企業固有の補足は数えない。`utils/narrative.ts` の `ssbjNarrativeProgress`）。
  同じ画面にタブと目次の 2 つの数が出るので、数え方が違うと食い違って見えるため。絞り込みでも、補足と済みの項目は一覧から外す（未保存の入力がある項目は外さない）。
  絞り込みで外れた項目の印や、右のプレビューのその項目を押したときは、絞り込みを外してからその項目へ移る（押しても何も起きないと、壊れて見えるため）。

### 該当性・重要性・記載しない理由（T09）

要求項目マスター（T32a・暫定）の要求ごとに、利用者が下した判断を記録する画面（`/ssbj/[reportId]/judgements`）。

| 対象 | 内容 |
|---|---|
| DB | `supabase/migrations/20261001005308_ssbj_judgements.sql`。レポートと要求 ID の組ごとに 1 行の `ssbj_judgements`（RLS・列 GRANT・`bump_ssbj_draft_revision`・保存版セクション `ssbj_snapshot_section__judgements`） |
| 画面 | `components/SsbjJudgements.client.tsx`（章ごと・全般の表、未判断・要確認・判断済みの件数と絞り込み、一覧での該当性・重要性の選択）、`SsbjJudgementDialog.client.tsx`（1 要求の編集）。レポートの内容の入口に「該当性・重要性の判断」 |
| コード | `types.ts` の `SsbjJudgement` と区分の定数、`utils/judgement.ts`（表示名・根拠の項番号・正規化・検証、マスターの要求への当てはめ）、`services/judgementService.ts`、`hooks/useSsbjJudgements.ts` / `useSsbjJudgementForm.ts`、プレビューの `SsbjPreviewJudgements.tsx`、CSV の `services/versionCsvJudgements.ts` |
| テスト | `scripts/db/__tests__/ssbjJudgementsPolicy.test.ts`（制約・区分の値の一致・RLS・GRANT・保存版連携）、正規化・検証・保存・画面・CSV・プレビューの単体テスト |
| デモデータ | 組織 A に 5 件（経過措置で記載しない旨を説明済み・説明が未確認・非該当・重要性なし・判断だけ）、組織 B に 1 件 |

決めたこと:

- **ソフトは判断を自動で決めない。** 既定はすべて「未確認」で、利用者が選んだ値だけを保存する（`ssbj-r1-scope.md` の対象外「自動の重要性判断」）。
- **リスク・機会の識別（T07）とは別のテーブル・別の画面で持つ。** 「リスクとして識別した」ことと「この要求の情報に重要性がある」ことは別の判断のため。
- **要求 ID ごとに持つ（文章のような項目 ID ではない）。** 該当性・重要性は基準の要求ごとに異なりうるため（一般基準と気候基準で同じ文章に答えても、判断は分けて残せる）。
- **記載しない理由の区分と根拠:** 重要性がない（適用基準 第22項）/ 経過措置（適用基準 第93項・第94項、気候基準 第102項・第103項）/
  機会の情報の商業上の機密（適用基準 第13項〜第16項）/ その他。区分は enum ではなく CHECK 制約（見直しやすさのため）。
- **「重要性がない」を理由にするのは、重要性を「重要性なし」にしたときだけ（DB の CHECK とアプリの検証の両方）。**
  **「商業上の機密」「その他」は内部の検討理由を必須にする。** 前者は要件をすべて満たすかの判断（第13項）を、後者は理由そのものを残すため。
- **経過措置・商業上の機密で記載しない場合は、その旨の開示が求められる（適用基準 第14項・第93項・第94項、気候基準 第102項・第103項）。**
  開示する説明が入力済みでなければ画面とプレビューで「その旨の説明が未入力」と知らせるが、保存は止めない（作業途中で保存できるようにするため）。
- **「判断が済んでいない」は、該当性が未確認、または該当なのに重要性が未確認。** 非該当の要求に重要性の判断を求めない。
- **行の無い要求は保存版に含めず、画面・CSV はマスターの全要求を並べて「未確認」と出す（`utils/judgement.ts`）。**
  プレビューは本文が埋もれないよう、判断を記録した要求だけを表にし、判断が済んでいない要求は件数で出す。マスターに無い要求の判断も黙って落とさない。
- **保存は要求ごとに「更新して、無ければ作る」**（文章と同じ理由）。
- 区分の表示名は画面・プレビュー・CSV で同じもの（`utils/judgement.ts`）を使う。
- **一覧で選んだ要求に、該当性・重要性をまとめて付けられる（`SsbjJudgementBulkBar.client.tsx`・`hooks/useSsbjJudgementSelection.ts`）。**
  保存は 1 件ずつ一覧の保存（詳細と同じ検証・読込時の更新日時を条件にした保存）を通し、操作履歴も 1 件ずつ残る。
  保存できなかった要求は理由を出して選んだままにする（一括の RPC を足すと、検証と競合の検知を 2 か所に持つことになるため）。
  失敗の一覧には、項番号に要求の名前を添える（要求 ID は出さない。§3）。
  まとめて付けるのは、表示中で選んでいる要求だけ（帯の件数も同じ数え方）。絞り込みを変えたら、見えなくなる要求の選択を外す
  （画面に出ていない要求にまで値が付かないようにするため）。
  件数・絞り込み・まとめての帯は、表をスクロールしても上に残す。該当性・重要性の選択欄は、値が切れずに読める幅にする。

### R1 の全体テスト（T14）

作成から CSV までの主要な使い方と、境界条件・セキュリティ条件を、実画面・実データ（ローカル Supabase のデモシード）で確かめる。

| 対象 | 内容 |
|---|---|
| 全体テスト（ローカルのみ） | `e2e/ssbj/r1-acceptance.e2e.ts`（17 手順を順に実行）、`e2e/ssbj/support.ts`・`global-setup.ts`・`global-teardown.ts`。設定は `playwright.ssbj.config.ts`。承認ロック・操作履歴・復元などは `e2e/ssbj/r1-requirements.e2e.ts`（10 手順。同じ設定で一緒に流れる） |
| 単体テスト（CI で実行） | `__fixtures__/fictionalReportTexts.ts`（架空の保存版の値を「開示する内容」「内部記録」「GHG の数値」に分けた一覧）を使い、`versionCsv.test.ts`・`SsbjPreviewDocument.test.tsx` で欠落と取り違えを、`ogtCandidateService.test.ts` で二重加算を、`fictionalReport.test.ts` で架空の保存版が全セクションを含むことを確かめる |
| 修正 | レポートの新規作成ダイアログが、高さ 720px 程度の画面で「作成する」まで届かなかった（ダイアログの中をスクロールできるようにした） |

実行方法（ローカル Supabase が起動し、デモシード（`npm run db:seed:demo`）が入っていること。承認担当・閲覧者の利用者は `ssbj_demo.sql` が入れる。`ssbj_demo.sql` の入力例のレポートは使わない）。R2 の全体テスト（`r2-requirements.e2e.ts`）も同じ設定で一緒に流れる:

```bash
npx playwright test -c playwright.ssbj.config.ts
# 別ポートで動かしている dev サーバと、インストール済みの Edge を使う場合
E2E_BASE_URL=http://localhost:3100 E2E_BROWSER_CHANNEL=msedge npx playwright test -c playwright.ssbj.config.ts
```

T14 の確認事項と、確かめている場所:

| 確認事項 | 全体テスト（手順） | 単体テスト |
|---|---|---|
| 主要な使い方（作成 → 文章 → リスク・機会 → OGT 採用 → 判断 → 根拠 → 保存 → 履歴 → プレビュー → CSV） | 1〜10 | — |
| 再表示（開き直しても入力が残る） | 2・7 | — |
| 他組織からのアクセスの拒否（画面 8 つ・API 3 つ・テーブル 8 つ・書き込み・service_role 限定の RPC） | 15 | 各テーブルの `scripts/db/__tests__/ssbj*Policy.test.ts` |
| 欠損と 0 の区別（書いていない項目は「未入力」、判断していない要求は「未確認」、算定値の無い区分は「未算定」で値は空） | 16 | `versionCsv.test.ts` |
| パンくずから上位階層へ直接移動（320px 幅でもリンクを表示し、Enter で移動できる） | 17 | `AppTopBar.client.test.tsx`、`navItems.test.ts` |
| 二重加算が無い（採用し直しても 1 件、Scope 3 の合計＝カテゴリ別の合計、サプライヤー別の値は合計に足さない） | 11 | `ogtCandidateService.test.ts`・`versionCsv.test.ts` |
| 同時保存（読み込んだ後に別の画面で内容が変わったら、保存版の作成を競合として止める） | 13 | 保存 API の `route.test.ts` |
| 元データ更新後も保存版が変わらない（作業中の文章・OGT の値を変えても、保存版の DB・印刷ビュー・CSV が同じ） | 12・14 | — |
| 全入力項目がプレビューと CSV に欠落なく出る（内部記録は開示内容の欄に混ざらない） | 9・10 | `versionCsv.test.ts`・`SsbjPreviewDocument.test.tsx` |

テストデータの扱い:

- テストは名前が `[e2e-ssbj]` で始まるレポートを作り、終了時と次回の開始時に削除する（保存版・文章・判断なども連鎖削除される）。
  画面で中身を見たいときは `E2E_SSBJ_KEEP=1` を付けると残す。
- 手順 12 は、OGT の Scope 3 の直接入力（2024 年度）の 1 件を一時的に 1 t-CO2e 増やし、終わったら元の値に戻す（更新日時だけが変わる）。
  変える前に元の値を一時ファイルに控え、手順の途中で失敗・中断しても、終了時か次回の開始時に元の値へ戻す。
- CSV の生成履歴（`system_audit_logs`）は監査ログのため消さない（本体のスモークと同じ扱い）。

決めたこと:

- **CI では走らせず、ローカルだけで実行する。** CI で Supabase を起動するには本体と共通の `.github/workflows/ci.yml` を変える必要があるため
  （本体の E2E と同じ方針。[`e2e-testing.md`](e2e-testing.md)）。CI では単体テストの側で欠落・取り違え・二重加算を確かめる。
- **本体のスモーク（`npm run test:e2e`）に含めない。** 設定ファイルを分け、ファイル名を `*.e2e.ts` にして本体の `testMatch`（`*.spec.ts`）に掛からないようにした。
- **service_role キーは後片付けにだけ使う。** SSBJ のレポートは利用者が削除できない作りのため（保存版を消させない）。
  画面の操作と組織分離の確認は、デモユーザーのログイン（RLS の下）で行う。
- **入力する文は実行ごとに一意にする。** 開示する内容と内部記録が出力で取り違えられていないかを、CSV の列単位で見分けるため。
- **架空の保存版の値の一覧は、保存版のセクションの型（`SsbjSnapshotSections`）を網羅しないと型エラーになるようにした。**
  セクションを足したときに、プレビュー・CSV の欠落確認を足し忘れないため。

### 試行手順・制限事項（T15）

チームがローカル環境とデモデータで試すための準備・手順・制限事項・反映と切り戻し・情報の区分は、
[`ssbj-r2-trial.md`](ssbj-r2-trial.md) を正とする（R1 の試行手順を、R2-14 で R2 に合わせて更新し、`ssbj-r1-trial.md` から名前を変えた）。

決めたこと:

- **試行はローカル環境とデモデータだけで行う。** 外部の環境への公開と、実データでの試行は対象外。
- **試行の前に全体テスト（T14）を流し、通らなければ試行しない。**
- **試行で得たフィードバックなど公開しない情報は、公開リポジトリに置かず、GitHub Project の非公開の項目で扱う。**
- **切り戻しは、`git revert` の PR と、ローカル DB の作り直しで行う。** マイグレーションを戻すためのマイグレーションは作らない。

### 承認ロック・操作履歴・版の復元・Excel 出力・穴埋めテンプレート・2 画面のエディタ

7 月の要件定義（社内の試作）のうち、R1 に足りなかった機能を加えた。企業規模（大企業 / 中小企業）による画面・出力の出し分けはしない（ユーザー決定）。

| 機能 | 内容 |
|---|---|
| 状態管理と承認ロック | 作成中 → レビュー中 → 承認済み。承認済みの間は作業中データを DB が変更させない（`P2051`）。詳細画面の「状態と承認」で操作する |
| 操作履歴 | 作成・更新・削除・状態の変更・保存版の作成・復元・ファイルの出力を、誰がいつ行ったか自動で記録する。`/ssbj/[reportId]/history` で見て、CSV・Excel で出力する |
| 版の復元 | 保存履歴の画面の「この版の内容に戻す」。作業中の内容を指定した版の内容に戻す（戻す前の内容は自動で保存版にする） |
| Excel 出力 | 保存履歴の画面の「Excelを出力」。保存版の CSV と同じ行から作る |
| 穴埋めテンプレート | ガバナンス・戦略等の文章の 24 項目に初期の文例。2026-10-29 に選択式テンプレートと 1 つにした（「選択式の穴埋めテンプレート（R2-03）」の節）。何も選ばずに入れた下書きが【 】の文例になり、【 】を自社の言葉に置き換える |
| 2 画面のエディタ | 文章・判断・リスク・機会・根拠文書の画面の右側に「プレビュー」（入力中の内容をその場で反映）と「OGT の値」（参照用）。採用した OGT の値が変わったら、上部の帯で知らせる |
| レビューのお知らせ | 右上のベルに、自分が承認者のレビュー中のレポート（「レビューを頼まれています」）、自分が依頼したレポートがほかの人の操作で作成中に戻った・承認されたこと（14 日間）を出す。通知のテーブルは持たず、`ssbj_reports` の状態・承認者・依頼者・状態の変更日時と変更した人から作る（`utils/reviewNotification.ts`、`features/notifications/services/notificationService.ts`）。差戻しと、ほかの人による取り下げは `ssbj_reports` だけでは見分けられないため、どちらも「作成中に戻りました」と知らせる（承認後に管理者が作成中に戻した場合も同じ状態の変更になるので、それも含むことを文に書く）。自分が承認者のレビュー中のレポートと、自分が依頼して 14 日以内に作成中に戻った・承認されたレポートは別々に新しい順に 5 件まで読み、同じレポートは 1 つにまとめる（まとめて数件だけ読むと、自分宛ての依頼がほかの変更に押し出されることがあるため） |

| 対象 | 内容 |
|---|---|
| DB | `20261002090000_ssbj_audit_logs.sql`（`ssbj_audit_logs`・`ssbj_audit_row_change`・`record_ssbj_export`）、`20261002090100_ssbj_report_status.sql`（`ssbj_reports` の状態の列・`reject_ssbj_change_when_approved`・`change_ssbj_report_status`）、`20261002090200_ssbj_restore_version.sql`（`ssbj_restore_section__*`・`restore_ssbj_report_version`）、`20261009090000_ssbj_report_write_lock.sql`（承認と保存の排他。`reject_ssbj_change_when_approved` の定義し直し・`lock_ssbj_report_working_rows`）、`20261010100000_ssbj_self_approval_guard.sql`（自己承認の禁止と差戻しの理由の必須化。`ssbj_reports."reviewRequestedByUserId"`・`ssbj_approval_blocker`・`ssbj_my_approval_blocker`・`change_ssbj_report_status` の定義し直し） |
| API | `POST /api/ssbj/reports/[reportId]/status`、`POST /api/ssbj/reports/[reportId]/versions/[versionId]/restore`（どちらも service_role 限定の RPC を呼ぶ。操作者・組織はセッションから決める） |
| 画面 | `SsbjReportStatusCard.client.tsx`・`SsbjReopenDialog.client.tsx`（差戻しの理由）・`SsbjReportStatusBadge.tsx`・`SsbjLockedNotice.tsx`、`SsbjAuditLogs.client.tsx`、`SsbjVersions.client.tsx`（復元・Excel）・`SsbjVersionActionDialog.client.tsx`、`SsbjEditorLayout.client.tsx`・`SsbjOgtReferencePanel.tsx`・`SsbjOgtChangeBanner.tsx`、`SsbjNarrativeItemCard.client.tsx`（テンプレート） |
| コード | `utils/reportStatus.ts`・`utils/auditLog.ts`・`utils/writeError.ts`、`services/reportWorkflowServer.ts`・`reportWorkflowClient.ts`・`approvalBlockerService.ts`・`auditLogService.ts`・`memberService.ts`・`versionXlsx.ts`、`hooks/useSsbjApprovalBlocker.ts` |
| テスト | `scripts/db/__tests__/ssbjAuditLogsPolicy.test.ts`・`ssbjReportStatusPolicy.test.ts`（取り付け漏れ・権限・遷移）・`ssbjReportWriteLock.test.ts`（承認と保存の排他・ロックを取る順番）・`ssbjSelfApprovalGuardPolicy.test.ts`（自己承認・差戻しの理由）、API・サービス・画面の単体テスト、全体テスト `e2e/ssbj/r1-requirements.e2e.ts`（10 手順） |

決めたこと（状態管理と承認ロック）:

- **承認済みの間は、DB が作業中データの変更を止める。** 画面のボタンを隠すだけだと、PostgREST を直接呼べば変えられるため。
  作業中データの全テーブルに BEFORE トリガー、基本情報は ssbj_reports の BEFORE UPDATE トリガーで止める。保存版の作成・出力は承認済みでもできる（作業中データを変えないため）。
- **承認者はレポートごとに指定する（レビュー依頼のときに選ぶ）。承認・差戻しは、指定された承認者か OGT の管理者だけ。**
  OGT の管理者かどうかは、本体と同じ条件（`profiles.role = 'admin'`。本体の `isAdmin()`・`current_user_is_admin()`）で決める。
  本体の権限の仕組みは変えない。レビュー依頼・取り下げは誰でもできる（R1 の時点。R2-11 からは SSBJ のロールで決まる。[`authorization-matrix.md`](authorization-matrix.md) §2.2）。
- **承認するときは、その時点の内容で保存版を作り、承認した版として記録する。** 承認した内容をあとから再現できるように。
  承認は、画面が見ていた `draftRevision` と一致したときだけ通す（見ていない内容を承認させない）。
- **レビュー中は編集できる。** 承認時の版数の一致で、レビュー後の変更を承認してしまうことを防ぐ。
- **同じレポートの承認と保存は、DB で 1 つずつ処理する。** 承認の処理中に始まった保存が、承認の確定後に作業中の内容を変えてしまわないように。
  作業中データへの書き込みは、承認ロックのトリガーでレポートの行をロックしてから状態を読む（承認・差戻し・保存版の作成・復元もレポートの行をロックする）。
  承認が先に確定したら保存は `P2051` で、保存が先に確定したら古い版数を指定した承認は `P2033`（競合）で止まる。
- **ロックは「作業中データの行 → レポートの行」の順に取る。** 順番が処理によって違うと、互いのロックを待ってデッドロックになるため。
  利用者の更新・削除は対象の行を取ってからトリガーでレポートの行を、追加はトリガーでレポートの行を取る。
  作業中データの行を書き換える RPC（版の復元・OGT の値の採用）は、最初に `lock_ssbj_report_working_rows` で作業中データの行（テーブルは名前順、行は主キー順）とレポートの行をロックする。
  例外は利用者の権限で動く RPC（security invoker。今は業種の候補の `adopt_ssbj_risk_candidate` だけ）。`lock_ssbj_report_working_rows` は service_role 限定で呼べないため、
  書き換える行を先に `for update` でロックし、レポートの行は承認ロックのトリガーに取らせる（利用者が画面から保存するときと同じ順。`ssbjReportWriteLock.test.ts` が確かめる）。
  状態の変更・保存版の作成は、作業中データを読むだけでロックしない。
- **差戻すと承認の記録（承認日時・承認者・承認した版）は消す。** 承認したこと・差戻したことは、操作履歴と保存版のメモ（「承認時の保存版」）に残る。
- **書く人と承認する人を分ける（自己承認の禁止）。** 次の 3 つを状態の変更の RPC が拒否する（`P2056`。管理者でも拒否する）。
  1 人で依頼から承認まで回せると、承認の記録が意味を持たないため。
  1. レビュー依頼で、承認者に依頼者自身を指定する（画面は承認者の選択肢に自分を出さない）
  2. レビューを依頼した本人が承認する（依頼者は `ssbj_reports."reviewRequestedByUserId"` に記録する）
  3. レビュー依頼の後に作業中データを変更した利用者が承認する（操作履歴の、最後のレビュー依頼より後の、その人の作成・更新・削除・復元で判定する。
     保存版の作成・ファイルの出力は内容を変えないので数えない）
- **承認できない理由は、承認ボタンを押す前に画面に出す。** 判定の正本は RPC で、画面は同じ判定の関数（`ssbj_my_approval_blocker`。ログイン中の利用者・自組織のレポートだけ）に問い合わせる。
  作業中の内容が変わる（`draftRevision` が進む）と問い合わせ直す。
- **差戻しは理由が必須**（空白だけも不可。`P2057`）。何を直すべきかを記録に残すため。画面は差戻しのダイアログで理由を入力させ、操作履歴の状態の変更にコメントとして残す。
  「空白」には改行・タブ・全角スペース・NBSP も含める。DB は前後の空白を除いてから判定し（`btrim()` は半角スペースしか除かないので使わない）、
  API も同じく前後の空白を除いて、差戻しで空なら RPC を呼ばずに 400 を返す。コメントは前後の空白を除いて記録する。
- **依頼者の列を変える状態の変更の更新では、行ごとの操作履歴を止める**（`ssbj.suppress_audit`）。依頼のたびに「基本情報の更新」が履歴に並ばないように。
  行ごとの記録を無視する列の一覧（`ssbj_audit_row_change`）は変えていない。
- 依頼者の列は、この列を足す前に依頼されたレポートでは空になる。その場合は、操作履歴の最後のレビュー依頼の操作者を依頼者とみなす（マイグレーションにデータを入れないため。AGENTS.md R12）。

決めたこと（操作履歴）:

- **SSBJ 専用のテーブル（`ssbj_audit_logs`）に、トリガーで記録する。** 画面・API・PostgREST のどこから変えても漏れないように。
  OGT 本体の `system_audit_logs` に SSBJ の行の変更を自動で書く仕組みは入れない（本体のテーブルに影響させない）。CSV・Excel の出力履歴はこれまでどおり本体の `system_audit_logs` にも書く。
- **版数・監査列だけの変更は記録しない。** 各機能の変更に伴う `draftRevision` の繰り上げで、同じ操作が二重に見えないように。
- **状態の変更と復元は RPC が 1 件ずつ記録し、復元中の行ごとの記録は止める**（`ssbj.suppress_audit`）。復元で数十件の削除・作成が並ばないように。
- **履歴は書き換えない**（update はトリガーで全ロール拒否、delete は権限を与えない）。レポートの削除（デモデータの入れ直し・テストの後片付け）でだけ連鎖削除される。
- **ファイルの出力は、記録してから行う**（記録できなければ出力しない）。印刷・PDF 保存は R2-45 で記録するようにした（「印刷・PDF 保存の記録（R2-45）」の節）。
- 画面は新しい順に 1000 件まで出し、操作の種類で絞り込める。出力は画面に出している範囲。

決めたこと（版の復元）:

- **戻す前の作業中の内容は、必ず保存版として自動で残す。** 復元で失われるものを作らない（戻した後でも、その版に戻せる）。
  例外は、保存版に含めない作業用の情報（文章の選択式テンプレートの選択。「選択式の穴埋めテンプレート（R2-03）」の節）で、確認のダイアログでそう伝える。
- **版にセクションが無い（その機能ができる前の版）ときは、そのセクションの作業中データを空にする。** その版の時点の状態に戻すため。確認のダイアログで伝える。
- **復元の関数が無いセクションを含む版は、何も変えずに止める**（`P2055`）。黙って一部だけ戻さないため。
- 基本情報も版の内容に戻す（年度は作成後に変えないため戻さない）。承認済み・競合（`draftRevision` の不一致）のときは拒否する。
- 過去版から「新しい版を作る」機能（T11。作業中データは変えない）は、そのまま残す。

決めたこと（Excel 出力・穴埋めテンプレート・2 画面のエディタ）:

- **Excel は保存版の CSV と同じ行から作る**（内容を一致させる。全体テストで行ごとに一致を確かめる）。既存の依存 `exceljs` を、出力するときだけ読み込む。
  見出しの行は太字にして画面を固定し、長い文章の列は折り返す。値は文字列のセルとして書く（数式として評価されない）。
- **テンプレートはチームが作った試行版の文例**（外部の監修なし。`ssbj-r1-scope.md` §8）。【 】が残ったままでは「入力済み」にできない。
  入れ方は「選択式の穴埋めテンプレート（R2-03）」の節（本文が書いてあれば後ろに足す）。
- **入力済み以外の状態で本文を残したまま保存しようとしたら、保存の前に警告する。** 「未確認」などでは本文を保存しない（未確認の下書きは内部メモに書く。§4）ので、
  黙って本文を消さないように。警告で取り消すと保存せず、入力した文章を残したまま編集に戻る。【 】が残っているときの案内も、「内部メモに移してから「未確認」で保存する」にする。
- **右側のプレビューは、作業中の内容（サーバで組み立てたもの）を土台に、その画面の最新の入力を重ねて描く。** 保存はしない。未保存の編集を含むときはそう明示する。
  別の画面で変えた内容は「読み直す」で取り込む。右側はどの画面でも最初は開いておき（判断の画面も）、開け閉めはそのブラウザで覚える
  （`localStorage` の `ssbj:editor-panel-open`。全部の画面で共通。使えなければ開いた状態。`hooks/useSsbjEditorPanelOpen.ts`）。
- **保存していない入力があるまま画面を離れる前に、止めて聞く。** ガバナンス・戦略等の文章の画面では、保存済みと違う入力のあるカードの数を、見出しの横に「未保存 n」で出す。
  タブを閉じる・再読み込みはブラウザの確認（beforeunload）で、アプリの中の移動（サイドバー・パンくず・「レポート詳細へ戻る」などのリンク）は
  画面の中の確認（「編集に戻る」「破棄して移動」。どの項目が未保存かを名前で出す）で止める。編集を始めただけ・前後の空白だけの違いは未保存にしない。
  判断の画面では「詳細」のダイアログに未保存の入力がある間だけ止める。「保存して移動」は置かない（保存の失敗・競合・保存前の確認を、移動の途中で
  扱わないため）。共通の仕組みは `src/hooks/useUnsavedChangesGuard.ts`。止めないもの: ブラウザの「戻る」「進む」（App Router が履歴の移動を扱うため）、
  ボタンからの `router.push` / `router.replace` での移動（a[href] の click ではないため。文章・判断の画面には、未保存のままこれで移るボタンは無い）、
  サイドバーのログアウト、同じオリジンの `/api/` へのリンク（ファイルの出力など。画面の移動ではない）。
  「破棄して移動」で通すのは押し直しの 1 回だけで、同じ画面に残ったら、次の移動はまた止める。確認の項目名は、文章は項目名、判断は要求項目マスターの内容。
- **文章の画面では、書いている項目へ右のプレビューも一緒に動く。** 左のカードで編集を始めた・フォーカスした項目を、左右とも枠（primary）で目立たせ、
  右のプレビューは、その項目が見えていなければそこまで右の枠だけをスクロールする（動きを減らす設定ではなめらかにしない。右が枠で区切られない狭い画面では動かさない）。
  プレビューの項目を押す（キーボードでは項目名のボタン）と、左のその入力カードへ移って編集を始め、文章の欄へフォーカスを移す（承認済み・編集できないロールでは移るだけ。文字を選択しているときは、項目名のボタン以外を押しても移らない）。
  編集中のカードには「n / 5000 字」を出す。プレビュー画面・印刷ビュー・保存版の表示には、項目の目印もボタンも出さない。
- **文章の画面で、編集中のカードは 1 つにする**（`hooks/useSsbjNarrativeEditing.ts`）。別のカードの「編集」・右のプレビューの項目・「保存して次へ」で開くとき、
  編集中のカードに変更が無ければ閉じてから開き、変更があれば画面を離れるときと同じ確認（「編集に戻る」「破棄して移動」）を出す。
  「破棄して移動」では前のカードの変更を捨てて閉じてから開く。いくつも同時に開けると、右のプレビューに「編集中」が並び、どれを書いているか分からなくなるため。
  ここでも「保存して移動」は置かない（画面を離れるときと同じ理由）。
- **右側のプレビューは、文章・判断・リスク・機会・根拠文書・外部算定値のどの画面でも、xl の幅でスクロールしても付いてくる。**
  各画面の `.page-content` の `overflow-y: auto`（globals.css）は、レイアウト（`app/(app)/ssbj/[reportId]/layout.tsx`）がレポートの中の全画面でまとめて戻す
  （画面ごとに戻すと、戻し忘れた画面だけ付いてこなくなるため）。
- **右側のプレビューの「読み直す」の間は、前のプレビューを出したままにする**（`useSsbjPreviewSource` の `isRefreshing`。ボタンを止めて「読み直しています」と出す）。
  中身を消すと高さが無くなり、右の枠のスクロールの位置が先頭に戻るため。保存版を切り替えたときは、今までどおり読み込み中を出す。
- **右のプレビューは、全部の項目を押せる。** 項目に目印（`data-ssbj-preview-target`。キーは `utils/previewTarget.ts`）を付け、押す（キーボードでは Enter）と、
  今いる画面の項目なら左のその行・カードへ移り、編集できれば編集を開く（リスク・機会・外部算定値・根拠文書は編集のダイアログ、時間軸は定義のカード、
  判断は「詳細」。絞り込みで隠れていれば外す。文章は上のとおり）。ほかの画面の項目なら、その画面の、その項目のアンカー（`#…`）へ移る
  （OGT の値は GHG の画面の採用欄、削減目標は GHG の画面の削減目標、基本情報は詳細）。移った先は、読み込み後にその項目まで動かして短く枠を光らせる（編集は開かない。
  `hooks/useSsbjHashTarget.ts`）。閲覧だけのロール・承認済みでは移るだけ。左で編集しているリスク・機会・外部算定値・根拠文書・判断は、右でも枠で囲む。
  保存していない入力があるときは、ほかの画面へは移らずに知らせる（ボタンからの移動は、画面を離れる前の確認で止められないため）。
- **右のプレビューは、直近の保存版から変わった項目を青で示す**（`bg-info-soft` の面と左の `border-info` の線、項目名の横に「保存版から変更」。表の行は行の背景）。
  比べる前は、そのレポートのいちばん新しい保存版（まだ無ければ空。保存版に無い欄は空の欄）、後はプレビューに描いている作業中の内容（未保存の文章も含む）。
  比べ方は保存版どうしの比較と同じ `diffSsbjSnapshots`（削減目標だけは、それが比べないので採用した時点の内容をそのまま比べる。`utils/previewChanges.ts`）。
  内部メモ・内部記録だけが変わった項目も青くする。保存版から消えた項目は、その欄の見出しに印を出す。プレビューの上に、比べた版（「版 N」）か、保存版が無いことを書く。
  プレビュー画面・印刷ビュー・保存版の表示では出さない。
- **保存・登録・削除が終わったら、トーストで知らせる**（外部算定値・根拠文書・判断（詳細・一覧の選択・まとめて付ける）・時間軸・OGT の値の採用と取り消し）。
- **右側の「OGT の値」は参照用のカンペ。** レポートに入るのは GHG の画面で採用した値だけ。生物多様性のスコアは OGT 本体に無いため出さない。

### 業種から出す候補（R2-01）

基本情報の業種（SICS）を起点に、検討すべきリスク・機会の候補と関連する項目を出し、採用・除外できるようにした。
あわせて、リスク・機会の関連する項目を、任意の識別子の入力から要求項目マスターの項目の選択に変えた。

| 対象 | 内容 |
|---|---|
| DB | `20261018130000_ssbj_risk_candidate_decisions.sql`（`ssbj_risk_candidate_decisions`。候補への判断。承認ロック・操作履歴を付け、保存版には含めない。`adopt_ssbj_risk_candidate` で採用して登録する） |
| ロジック | `utils/industryCandidates.ts`（候補の定義・業種からの絞り込み・登録フォームの初期値・判断の検証）、`utils/riskOpportunity.ts`（マスターに無い項目を新しく関連付けさせない検証・項目名の表示） |
| I/O | `services/riskCandidateService.ts`、`hooks/useSsbjRiskCandidates.ts` |
| 画面 | `SsbjRiskCandidates.client.tsx`（候補の欄）、`SsbjRisksOpportunities.client.tsx`（採用で登録フォームを開き、登録と採用の記録を一緒に保存）、`SsbjRiskOpportunityFormFields.client.tsx`（項目をマスターから選ぶ） |

決めたこと:

- **業種は SSBJ レポートの基本情報の業種（`ssbj_reports."industryCode"`。SICS）を起点にする（暫定。ユーザーの確認待ち）。**
  OGT の組織設定の業種（`organizations."industrySector"`）は自由入力で SICS と対応しないため使わない。OGT 本体の業種データ・業種マスターは変えない。
  どちらを正本にするか（組織の業種から初期値を出すか、利用者が変えたときにどこへ保存するか）が決まったら、ここを見直す。
- **候補は SICS のセクター（コードの先頭 2 文字）ごとと、全業種に共通のものを用意する。** 産業（コード）ごとの候補はまだ無い。
  業種が未選択なら、業種の候補は出さずに共通の候補だけを出し、基本情報で選ぶよう案内する。候補ごとに「候補にした理由」を出し、産業別ガイダンスの巻へのリンクで利用者が確かめる。
  候補と理由はチームが作った試行版で、外部の監修は受けていない（`ssbj-r1-scope.md` §8）。定義には版（`r2-trial-1`）を持たせ、判断にもその版を残す。
- **候補は検討の出発点で、何も自動で確定しない。** 採用すると、名称・区分・リスクの種類・関連する項目だけを入れた登録フォームを開く。説明・時間軸は未入力のままにし、
  利用者が修正して登録したときだけリスク・機会ができる（フォームを閉じれば何も残らない）。採用・除外は該当性・重要性の判断（T09）とは別で、判断の行を作らない・変えない。
  画面の候補の欄の先頭にもそう出す。
- **「採用して登録」は、リスク・機会の登録と採用の記録を 1 つのトランザクションで保存する（RPC `adopt_ssbj_risk_candidate`）。**
  別々に書くと、登録だけ残って採用の記録が失敗したときに、再読込しても候補が未検討のままで、もう一度採用すると同じリスク・機会が重複して登録されるため。
  どちらかが失敗すれば両方とも残らず、フォームを開いたまま理由を出す。RPC は呼び出した利用者の権限で動き（security invoker）、画面から直接書くときと同じ RLS・列 GRANT・承認ロック・操作履歴を通す。
  同じ候補が既に採用されていて、登録したリスク・機会が残っていれば、関連付けを上書きせずに競合（P2062）にして開き直しを促す。業種はクライアントから受け取らず、DB がレポートの基本情報から記録する。
- **除外は理由を必須にする。** 後から「なぜこの候補を検討しなかったか」を確かめられるようにするため。理由は内部の記録で開示しない。
  前後の空白（改行・タブ・全角スペース・NBSP・BOM を含む）を除いて空なら理由が無いものとし、画面も DB の制約も保存させない（差戻しの理由と同じ判定）。
- **判断は保存版に含めない。** 開示する内容ではなく作業用の記録のため。`draftRevision` も進めない。承認済みの間は変えられず、操作履歴には残す。
  採用で登録したリスク・機会を削除すると、判断は「採用済み（登録したリスク・機会は削除済み）」として残る（もう一度採用できる）。
  関連付けはリスク・機会の ID で持ち、外部キーにしない。版の復元はリスク・機会を全部消して同じ ID で入れ直すので、復元しても採用済みのまま残る。
- **判断の変更も、作業中データの変更として操作履歴に残る。** そのため、レビュー依頼の後に候補を採用・除外・未検討に戻した人は、その依頼を承認できない
  （自己承認の禁止の 3 つ目。§13「決めたこと（状態管理と承認ロック）」）。意図した動き: 候補の判断もレビューで確かめる内容に含める。
- **登録したリスク・機会が残っている間は、採用を取り消せず（未検討に戻せず）、除外などで上書きもできない。** 関連付けを外して再採用すると、同じリスク・機会が重複して登録されるため。
  取り消すときは、先に登録したリスク・機会を削除する。画面はボタンを出さずにそう案内し、DB も delete・update の RLS で止める。
  画面の除外は、未検討の候補に判断の行を作るだけで、既にある判断を更新しない（古い画面から除外しても、他の画面の判断が先にあれば一意制約で止まり、開き直しを促す）。
  未検討に戻すのは、読み込んだ時点の判断の更新日時と一致したときだけ（他の画面で先に変えた判断を消さない）。
- **既知の制限（復元による重複）:** 採用（リスク・機会 A を登録）→ 保存版を作成 → A を削除 → 同じ候補を採用し直す（B を登録）→ 先の保存版に復元、の順に操作すると、
  判断は復元で消えた B を指したまま A が戻る。候補は「採用済み（削除済み）」と出て、もう一度採用すると A と同じ内容がもう 1 件登録されうる。
  判断は保存版に含めないので、復元では戻らない。まれな操作の組み合わせのため試行版では直さず、重複したら一覧から削除してもらう。
- **関連する項目は要求項目マスターから選ぶ。** 章を選び、「章全体」かその章の項目を選んで追加する。任意の識別子は入力できず、マスターに無い項目を新しく関連付ける保存は検証で止める。
  以前に識別子を手で入れたマスターに無い関連先は、黙って消さず「戦略：一覧に無い項目」のように（項目 ID を出さずに）出し、外さなければそのまま保存できる（データを失わないため）。
- **候補の関連する項目は要求項目マスター（暫定版）の項目 ID。** マスターの ID が見直されたら、`industryCandidates.ts` の `linkTargets` を合わせて直す（テストでマスターにあることを確かめている）。

### 該当性・重要性の一覧入力（R2-02）

該当性・重要性を、要求ごとにダイアログを開かずに一覧で続けて選べるようにし、未判断・要確認・判断済みで絞り込めるようにした。DB は変えていない。

| 対象 | 内容 |
|---|---|
| ロジック | `utils/judgement.ts`（`ssbjJudgementStatus`・`ssbjJudgementReviewReasons`・`applySsbjJudgementQuickChange`・`ssbjRisksByRequirement`）、`services/judgementService.ts`（`saveSsbjJudgementQuickChange`） |
| 画面 | `SsbjJudgements.client.tsx`（行ごとの該当性・重要性の選択、状態と件数、絞り込み、関連するリスク・機会）、`SsbjJudgementDialog.client.tsx`（「保存して次の未判断・要確認へ」） |

決めたこと:

- **一覧で選べるのは該当性と重要性だけ。** 記載しない理由・開示する説明・内部の検討理由（根拠）は「詳細」のダイアログで扱う。一覧の選択は保存済みの判断に重ね、
  詳細と同じ検証（`validateSsbjJudgementInput`）を通す。検証に通らなければ保存せず、行に理由を出す。
- **一覧からは該当性・重要性の 2 列だけを、読込時の行の `updatedAt` を条件に保存する**（`saveSsbjJudgementQuickChange`。競合の扱いは §8）。
  一覧は画面を開いたときの値を持っているので、全列を送ると、その後に他の画面で保存された根拠（記載しない理由・説明・内部の検討理由）を、
  根拠が見えないまま 1 操作で古い値に戻してしまうため。詳細のダイアログは、これまでどおり 1 要求 1 行を丸ごと保存する
  （以前からある性質で、ダイアログでは根拠が見えている。競合検知を足すのは別の課題）。
- **一覧の選択欄は、選んだらすぐ保存する。途中の値を保存しないよう、閉じた選択欄の ↑↓ では選択肢の一覧を開く。**
  Windows の Edge・Chrome は、閉じた選択欄の ↑↓ でその場で値を変えるため、キーボードで目的の値まで動かすと、途中の値も保存・記録してしまう
  （レビュー依頼の後なら、その人は自己承認の禁止で承認できなくなる）。保存中は選択欄を無効にせず（フォーカスを外さない）、次の選択を受け付けない。
  「詳細」から直すよう案内した行のエラーは、その行を保存し直したら消す。
- **状態は 3 つに分ける。** 未判断（何も記録していない）、要確認（該当性が未確認・該当なのに重要性が未確認・根拠が未入力・記載しない旨の説明が未入力のどれか）、判断済み。
  根拠は内部の検討理由か入力済みの開示する説明。**一覧で該当性・重要性を選んだだけでは、根拠を書くまで要確認のまま**にする（一覧の選択で根拠を省いたことにしない）。
  これまでの「判断が済んでいない」（`isSsbjJudgementPending`）は、プレビューの件数にだけ使う（意味は変えていない）。
- **複数の要求を一度に同じ値で確定する操作は作らない。** 根拠のないまま一括で確定させないため（R2-02 の対象外）。続けて入力するために、詳細の「保存して次の未判断・要確認へ」で表示中の次の要求を開く。
- **リスク・機会との関連は、リスク・機会で関連付けた要求項目マスターの項目から引く**（項目が答える要求）。章全体への関連と、マスターに無い関連先（任意の識別子）は、要求を決められないので含めない。
  リスク・機会を読めなくても、判断の入力はできる（関連を出さないだけ）。
- 判断の「評価軸」を持つ欄は今の保存形式に無い。根拠は内部の検討理由、結論は該当性・重要性・記載しない理由として扱い、欄は足していない。

### 選択式の穴埋めテンプレート（R2-03）

ガバナンス・戦略等の文章の全 24 項目（要求の項目 20・企業固有の補足 4）で、選択肢と補足入力から下書きを作れるようにした。
最初は各章の代表の 5 項目（`governance.oversight_body`・`governance.oversight_information`・`strategy.business_model_impact`・
`risk_management.risk_process`・`metrics_targets.ghg_measurement_method`）で作り、2026-10-29 に残りの項目に広げて、【 】の穴埋めの文例と 1 つにした。

| 対象 | 内容 |
|---|---|
| DB | `20261018120000_ssbj_narrative_template_input.sql`（`ssbj_narratives."templateInput"` jsonb。NULL 可・object だけ。insert / update の列 GRANT に追加） |
| ロジック | `utils/narrativeTemplateChoice.ts`（選択肢・補足入力の定義、下書きの組み立て、選択の正規化・検証・読み取り）、`utils/narrative.ts`・`hooks/useSsbjNarrativeForm.ts`（フォームに選択を持つ）、`services/narrativeService.ts`（本文と一緒に保存） |
| 画面 | `SsbjNarrativeItemCard.client.tsx`（「選択肢から下書きを作る」・選んだ内容の表示）、`SsbjNarrativeTemplateChoices.client.tsx`（選択肢・補足入力・下書き） |

穴埋めの文例との関係（2026-10-29 に 1 つにした）:

| | 1 つにする前 | 今 |
|---|---|---|
| 入口 | 「テンプレートを入れる」（24 項目）と「選択肢から下書きを作る」（代表の 5 項目）の 2 つ | 「選択肢から下書きを作る」の 1 つ（24 項目） |
| 穴埋めの文例 | `requirementMaster.ts` の `template` に別に持つ | 持たない。何も選ばずに入れた下書きが【 】の文例になる |
| 本文が書いてあるとき | 穴埋めは入れられない、選択式は後ろに足す | 後ろに足す（上書きしない） |
| 保存するもの | 本文と、選択式で選んだ値（`templateInput`） | 同じ |

- **選べる事実は選択肢にし、文章で書くしかない部分は【 】の文例にする。** 有無・頻度・機関・方法など答えの形が決まる部分は選択肢、会社ごとの中身は、補足入力の欄か、選択肢の文の中の【 】にする。
- **企業固有の補足は、書くことの型を選ぶ。** 補足は会社ごとに中身が違うので、選択肢は「親会社の方針との関係」「自社独自の体制・手続」などの型にして、型ごとの【 】つきの文例を入れる。
  型を変えて入れ直すと本文の後ろに足すので、型を組み合わせて書ける。どの型にも当たらなければ「その他」で書く。
- **穴埋めの文例を別に持たない。** 2 つあると文が食い違い、別に持っていた文例には、文型の固定の部分で会社ごとの事実を言い切る文（「評価・優先順位付けしている」など。下の決めたこと）が残っていたため。

決めたこと:

- **下書きは選んだ値と入力した補足だけから作る。** 選んでいない欄は【欄の名前】のまま入り、穴埋めテンプレートと同じく【 】が残っていると「入力済み」で保存できない。
  根拠のない値で欄を埋めないため、また、テンプレートを使っただけで開示内容が確定しないようにするため。画面の選択肢の欄の先頭にも「下書きであり、自動では確定しない」と出す。
- **文型の固定の部分に、会社によって違う事実を書かない。** 監督の範囲（気候関連だけか）、報告の有無、評価・優先順位付けの有無、影響の集中の有無、前期の有無（初年度）、
  測定方法で測るスコープ（SHK 制度にはスコープ 3 の方法が無いため、すべての排出を 1 つの方法で測ったとは書かない）などは、
  否定・未特定・初年度も選べる選択肢にするか【 】にする。固定の文で言い切ると、利用者が選んでいない内容を開示する文章に入れてしまうため。
  選択肢の文に `{欄 ID}` を含めると、その選択肢を選んだときだけその欄を使う（例: 「報告している」ときだけ報告する人・頻度を入れる）。
  使わない欄は、画面に出さず、残りに数えず、保存も「選んだ内容」の表示もしない（選び直す前に入力した値が、下書きに入らないまま記録に残らないように）。
- **選択肢が文になっている欄で「その他」に入力した文は、「。」で終わっていなければ足す。** 次の文とつながって意味が変わらないように
  （例: 「重要度で評価している」の後ろにシナリオ分析の文が続く）。どの欄が文の欄かは定義に印（`sentence`）を付けて決める。
- **下書きを一度も編集しないまま「入力済み」で保存するときは、確認のダイアログで止める。** 【 】の無い選択肢だけで埋めると、そのまま入力済みにできてしまうため。
  保存する本文は前後の空白を除くので、前後に空白を足しただけのときも編集していない扱いにする。
  自社の事実に合っているかを確かめるよう促し、「このまま保存」を押したときだけ保存する（確かめたうえで同じ文になることはあるので、保存自体は止めない）。
- **選んだ値は本文とは別の列（`templateInput`）に持ち、本文の代わりにしない。** 本文を書き換えても選択は変わらず、選択を変えても本文は変わらない（下書きを入れ直したときだけ本文が変わる）。
  詳細画面には「選択式テンプレートで選んだ内容（開示しない）」として出す。プレビュー・CSV・Excel には出さない（§5）。
- **選んだ値は保存版に含めない。** 保存版は開示する内容の記録で、選択は作業用の情報のため。保存版から復元した文章の `templateInput` は NULL になる（本文は戻る）。
  戻す前の選択も、自動で残す保存版に入らないため残らない（版の復元の確認のダイアログで伝える）。
- **定義には版（`r2-trial-3`）を持たせる。** レビューを受けて文型を見直すたびに上げた（`r2-trial-1` → `r2-trial-2` → `r2-trial-3`）。選択肢の ID・文例を変えたら版を上げる。以前の版の選択は今の選択肢として読まず、「以前の版の選択肢で選んだ内容がある」とだけ出す（選び直すと置き換わる）。
  テンプレートの無かった項目に足すだけなら上げない（2026-10-29 に残りの項目に広げたときも、代表の 5 項目は変えていないので `r2-trial-3` のまま）。
- **置き換えは 1 段だけ。** 選択肢の文の `{欄 ID}` は、文型にある欄の選択肢にだけ書き、そこから使う欄の選択肢の文には書かない（書くと下書きに `{欄 ID}` が残る。テストで確かめる）。
- **項目 ID は要求項目マスター（暫定版）の ID を使う。** マスターの ID が見直されたら、`narrativeTemplateChoice.ts` の `itemId` を合わせて直す（保存済みの選択は文章の行と一緒に項目 ID で持つ）。
- 選択肢と文型はチームが作った試行版で、外部の監修は受けていない（`ssbj-r1-scope.md` §8）。

### SSBJ のロール（R2-10）

SSBJ の中だけで使うロール（入力担当・承認担当・閲覧者）を DB で持ち、判定できるようにした。ロールで何ができるか・切り替えの方針は
[`authorization-matrix.md`](authorization-matrix.md) を正とし、ここでは繰り返さない。各テーブル・API への適用は R2-11・R2-12 で行う。

| 対象 | 内容 |
|---|---|
| DB | `20261020100000_ssbj_member_roles.sql`（`ssbj_member_roles`、判定の関数 `ssbj_user_role` ほか、ロールの記録のため `ssbj_audit_logs."reportId"` を空にできるようにした）、`20261023090000_ssbj_member_roles_audit_actor.sql`（利用者の削除に伴う解除の操作者を空にする） |
| 画面 | `/ssbj/roles`（`SsbjMemberRoles.client.tsx`）。一覧画面から「SSBJ の権限」で入る |
| コード | `types.ts` の `SSBJ_MEMBER_ROLES`・`SsbjEffectiveRole`・`SSBJ_ROLE_LABELS`、`utils/memberRole.ts`、`services/memberRoleService.ts`、`hooks/useSsbjMemberRoles.ts`・`useSsbjMyRole.ts` |
| テスト | `scripts/db/__tests__/ssbjMemberRolesPolicy.test.ts`、純関数・サービス・画面の単体テスト |
| デモデータ | `supabase/seeds/demo/ssbj_demo.sql` の末尾。組織 A に承認担当（確認 三郎 `member3-a@example.com`。このファイルで追加）と閲覧者（報告 次郎）を割り当てる。算定 花子は割り当て無し（入力担当） |

決めたこと:

- **ロールの記録は操作履歴（`ssbj_audit_logs`）に残し、`reportId` は空にする。** ロールはレポートに属さないため。空にできるのはロールの記録だけ（CHECK 制約）で、レポートの操作履歴の画面には出ない。SSBJ の権限の画面に新しい順に出す。
- **画面からの割り当ては「更新して、無ければ作る」。** 割り当ての無い利用者を入力担当に戻すときも行を残し（`editor`）、削除はしない（行の有無で既定かどうかを区別して表示する）。
- **承認担当の利用者はデモ用に 1 人足した。** 組織 A の 3 人だけでは、管理者・入力担当・承認担当・閲覧者をそろえられないため。SSBJ のロールを試すための利用者なので、`demo.sql` ではなく `ssbj_demo.sql` で作る。

### SSBJ の API でのロールの確認（R2-11）

`service_role` を使う SSBJ の Route Handler は RLS を越えるので、R2-10 の SSBJ のロールが効かない。そこで、service_role の RPC を
呼ぶ前に操作者のロールを確かめる。どのロールに何を許すかは [`authorization-matrix.md`](authorization-matrix.md) §2.2 を正とする。
OGT 本体の Route Handler（算定・仮適用の再計算・集計の更新・IDEA の取込・アカウントの削除）は変えていない。

| 対象 | 内容 |
|---|---|
| API | `ogt-adoption`・`versions`・`versions/[versionId]/restore`・`preview`・`status`。許すロールは [`authorization-matrix.md`](authorization-matrix.md) §2.2 のとおりで、許さなければ 403 |
| 画面 | 保存版の作成（詳細）、過去版からの新版作成・復元（保存履歴）、GHG の採用・取り消し、状態と承認の操作を、ロールで出し分ける。承認者の選択肢は、自分以外の承認担当か管理者だけ |
| コード | `services/roleServer.ts`（`getSsbjUserRole`・`denySsbjRole`・`guardSsbjRole`）、`utils/memberRole.ts`（`ssbjRoleAllows`・`ssbjStatusActionPermission`・`ssbjForbiddenMessage`）、`utils/reportStatus.ts`（SSBJ のロールで判定）、`hooks/useSsbjMemberRoleMap.ts` |
| テスト | 各 Route Handler の 403 / 500 の単体テスト、`roleServer`・純関数・画面の単体テスト、全体テスト `r1-requirements.e2e.ts`（承認は承認担当が行う流れにした） |

決めたこと:

- **ロールの確認は、ログインと URL の検証の後、本文を読む前に行う**（状態の変更は操作で要る権限が違うので、操作を検証した後）。確かめられないときは 500 にし、確かめないまま service_role の処理を進めない。
- **拒否のメッセージは、今のロールと、誰ならできるかを伝える**（例: 「SSBJ のロールが入力担当のため、この操作はできません。承認・差戻しは、承認担当か管理者だけができます」）。
- **承認・差戻しは「管理者か、指定された承認者で、ロールが承認担当」のときだけ画面で押せる。** API はロール（承認担当か管理者）を、RPC は指定された承認者かを確かめる。承認者の選択肢を承認担当か管理者に絞り、押せない承認者を指定しないようにした（指定の検査を DB でも行うのは R2-12）。
- 閲覧者のプレビュー（作業中の内容）は API が 403 にする。閲覧者に承認した保存版だけを見せる画面の作りは R2-12 で行う。

### SSBJ のロールの適用（R2-12）

R2-10 の SSBJ のロールを、SSBJ の各テーブル・状態の変更・閲覧に適用し、入力・承認・閲覧を分けた。どのロールに何を許すかは
[`authorization-matrix.md`](authorization-matrix.md) §2 を正とする。

| 対象 | 内容 |
|---|---|
| DB | `20261023100000_ssbj_role_policies.sql`: 各テーブルに `AS RESTRICTIVE` のポリシー（書き込みは入力担当か管理者、作業中データ・保存版・操作履歴の閲覧は閲覧者以外、閲覧者は承認済みのレポートだけ）。`record_ssbj_export`（閲覧者は承認した版の CSV / Excel だけ）と `change_ssbj_report_status`（SSBJ のロールで判定。承認者は承認担当か管理者だけ）を置き換えた |
| 画面 | 入力担当か管理者でなければ編集の操作を出さず、理由を出す（`SsbjRoleNotice.tsx`）。閲覧者には作業中の内容の画面の代わりに案内を出す（`SsbjWorkingAccessGuard.client.tsx`。各ページで包む）。詳細の「レポートの内容」は閲覧者にプレビューと保存履歴だけ。閲覧者のプレビュー・印刷・保存履歴は、承認した版の開示する内容を `GET /api/ssbj/reports/[reportId]/approved-version` から読む（内部メモの表示の切替・操作履歴へのリンク・出力履歴を出さず、CSV / Excel に内部記録の列を入れない）。一覧の新規作成と空の一覧の案内をロールで出し分ける |
| コード | `utils/reportStatus.ts` の `isSsbjReadOnly`、`utils/writeError.ts`（42501 = ロールで止められた）、`services/memberRoleService.ts` の `throwIfSsbjEditForbidden`（0 件の更新・削除がロールで止められたものかを確かめる）、`components/SsbjReportContentsNav.tsx`（`workingAccess`）、`utils/disclosedSnapshot.ts`（保存版から内部メモ・内部記録を除く。項目の分類の表）、`services/approvedVersionServer.ts`・`hooks/useSsbjApprovedVersion.ts`、`services/versionCsv.ts` の `internalRecords` |
| テスト | `scripts/db/__tests__/ssbjRolePoliciesPolicy.test.ts`（すべての `ssbj_` のテーブルのポリシーの付け忘れの検出を含む）、画面の単体テスト（承認担当は読むだけ・閲覧者の入口とプレビュー・保存履歴・一覧）、`utils/__tests__/disclosedSnapshot.test.ts`（内部記録が残らないことと、分類の足し忘れの検出）、`approved-version` の Route Handler・CSV / Excel の単体テスト、全体テスト 26 手順 |

決めたこと:

- **既存のポリシーは書き換えず、`AS RESTRICTIVE` のポリシーを重ねる。** 各機能のポリシー（自組織であること）をそのまま残し、ロールの条件だけを足せる。
  ほかの変更が同じテーブルのポリシーを置き換えても食い違いにくい。
- **SSBJ のテーブルを足すときは、承認ロックのトリガーと同じく、RESTRICTIVE のポリシーも足す。** マイグレーションで作った `ssbj_` のテーブルの
  うち、利用者に許した操作（permissive のポリシー）に RESTRICTIVE のポリシーが重なっていないものがあれば、机上テストが落ちる（付け忘れの検出）。
  重ねないテーブル（ロールの割り当ての `ssbj_member_roles`）は、理由と一緒にテストに書く。
- **閲覧者が見られるのは、承認済みのレポートの「今の」承認した版だけ。** 差戻すとレポートごと見えなくなる。承認前の内容や検討の経過を、
  確定した開示と取り違えないため。基本情報は承認済みの間は承認した版と同じ（承認ロック）なので、レポートの行は見せる。
- **閲覧者には、承認した保存版でも内部メモ・内部記録（§5）を見せない。** 閲覧者は確定した開示を確かめて出力する人で、出力は社外に共有されうる。
  保存版の snapshot は 1 つの列（jsonb）に内部記録を含み、RLS では一部だけを隠せない。そこで保存版の行は閲覧者に見せず、承認した版は
  Route Handler（`approved-version`）が service_role で読み、内部記録を除いてから返す。画面で隠すだけでは、PostgREST を直接呼べば読めてしまう。
- **閲覧者に返すのは、分類の表（`utils/disclosedSnapshot.ts`）で開示するとした項目だけ。** 表に無い項目・セクションも返さないので、
  項目を足して分類を忘れても閲覧者には出ない（単体テストが架空の保存版で足し忘れを検出し、Route Handler もログに残す）。
  内部記録は null にせずキーごと除く（読む側はキーの欠落を未入力と扱う。§8）。
- **GHG の採用値の取得元（集計・算定バッチ）・件数と、採用した人は内部記録とした。** CSV で内部記録の列にだけ出し、プレビューには出していないため。
  採用方式はプレビューに出すので開示する項目だが、閲覧者の CSV / Excel は内部記録の列ごと出さないので、採用方式も入らない（プレビューでは見える）。
- **閲覧者に作業中の内容の画面を開かせない。** RLS は行を返さないだけなので、画面を出すとすべて「未入力」に見えてしまう。
- **承認担当は作業中の内容を見られるが、編集はできない。** 直したいときは差戻し、入力担当が直してから依頼し直す。
- **ロールで止められた更新・削除を、成功・競合・「見つかりません」と見せない。** RESTRICTIVE のポリシーの USING で止められた更新・削除は、
  エラー（42501）にならず 0 件になる。画面を開いている間にロールが変わった利用者に正しく伝えるため、更新・削除が 0 件だったときは
  `ssbj_current_user_can_edit()` で今も編集できるかを確かめ、できなければ権限のメッセージにする（基本情報・リスク・機会の更新、
  リスク・機会と根拠文書の削除、根拠文書の更新、OGT の値の採用の取り消し）。作成（insert）は WITH CHECK で 42501 になるので、そのまま伝わる。
- **状態の変更の RPC も SSBJ のロールで判定する**（Route Handler に任せない。RPC は操作者を引数で受け取るため、判定を 1 か所に置く）。
  `profiles.role` を直接読むのはやめ、`ssbj_user_role`（中で `profiles.role = 'admin'` を読む）に置き換えた。

### 外部で算定した排出量（R2-13）

OGT で算定できない排出量（CO2 以外のガス、対応していない排出源、子会社から届いた値など）を、出典（算定した者・算定方法・根拠文書）と
確認者を付けてレポートに採用する。OGT の採用値（§7）と同じものを、両方から採用しない（二重計上の防止）。

| 対象 | 内容 |
|---|---|
| DB | `20261023110000_ssbj_external_emissions.sql`: `ssbj_external_emissions`（§10 の登録規約 1〜8。R2-12 と同じ形の RESTRICTIVE のポリシー）、重なりの判定 `ssbj_external_emission_overlap`、遅延の制約トリガー（外部算定値の書き込みと、OGT の値の採用の両方。P2071 / P2072）、保存版セクション `ssbj_snapshot_section__external_emissions` と復元 `ssbj_restore_section__external_emissions`。Scope 2 の判定は R2-23 の `20261023130000_ssbj_scope2_basis_overlap.sql` で置き換えた |
| 画面 | `/ssbj/[reportId]/external`（`SsbjExternalEmissions.client.tsx`・`SsbjExternalEmissionDialog.client.tsx`）。詳細の「レポートの内容」から入る。プレビューの「指標及び目標」に、OGT の値とは別の表で出す（`SsbjPreviewExternalEmissions.tsx`） |
| 出力 | CSV・Excel に「GHG排出量（外部算定値）」の行（`services/versionCsvExternal.ts`）。OGT の値の行の注記は「出典: OGT 算定値」から始める |
| コード | `types.ts` の `SsbjExternalEmission`・`SsbjExternalEmissionSnapshot`・`SSBJ_GHG_GASES`・`SSBJ_SCOPE2_BASES`、`utils/externalEmission.ts`、`services/externalEmissionService.ts`、`hooks/useSsbjExternalEmissions.ts`・`useSsbjExternalEmissionForm.ts`。採用の API は重なりを 409 で返す（`ogtAdoptionServer.ts`） |
| テスト | `scripts/db/__tests__/ssbjExternalEmissionsPolicy.test.ts`（RLS・ロール・制約・重なり・保存版・復元の取り付け）、純関数・サービス・CSV・画面・採用の API の単体テスト |
| デモデータ | `ssbj_demo.sql`: 組織 A のレポートに 1 件（Scope 1 の CH4・N2O。CO2 を含まないので、OGT の値を採用しても重ならない） |

決めたこと（重なりの規則）:

- **Scope 1・Scope 3（同じカテゴリ）では、同じ区分の OGT の採用値が算定済み（`answered`）なら、CO2 を含む外部算定値は採用できない**（P2071）。
  OGT の採用値は実質 CO2 だけ（§7.2）なので、CO2 以外のガスだけの外部算定値は OGT の値を補う値として採用できる。
  OGT の値が未算定の区分は、外部算定値で CO2 を入れてよい。
- **Scope 2 は、OGT の採用値のうち同じ基準の合計（§7.2 の `basisTotals`）が算定済みなら、CO2 を含む外部算定値は採用できない**（P2071。R2-23
  の `20261023130000_ssbj_scope2_basis_overlap.sql`）。基準別の合計を持たない採用値（基準別の値を取り込む前に採用したもの）と、
  その基準が未算定のときは重ならない。OGT から得られない基準の値は、外部算定値で入れられるようにするため。
  OGT の基準の区別のない値（温対法の係数区分による合計）は、基準別の値とは別の値として示すので、重なりには数えない（足し合わせない）。
- **外部算定値どうしは、同じ Scope・カテゴリ・基準で対象ガスが重なれば採用できない**（P2072）。
- **OGT の値を採用（採用し直し）するときも、採用した結果と重なる外部算定値があれば採用しない**（P2071。採用の API は 409）。
- **検査は採用の RPC ではなく、テーブルの遅延の制約トリガーで行う。** 画面からの直接の書き込み（RLS）・OGT の採用の RPC・版の復元の
  どれを通っても同じ所で止めるため。トランザクションの最後に確定した内容で調べるので、版の復元がセクションを順に入れ替える途中では止めない。
- **合計は作らない。** プレビュー・CSV・Excel は OGT の値と外部算定値を別々に示し、Scope ごとに足し合わせない（連結の集計は R2-20）。

決めたこと（項目と出力）:

- **出典（算定した者・算定方法・根拠文書）と確認者・確認日時は必須。** 根拠文書は同じレポートの根拠文書だけを指せる。参照されている根拠文書は
  削除できない（外部キー。版の復元が根拠文書と外部算定値を入れ替えるため、確かめるのはトランザクションの最後）。確認者は自組織の利用者だけ。
  確認日時は画面では日付で入れ、日本時間の 0 時として保存する。
- **期間の既定はレポートの期間。** 子会社から届いた値などで期間が違うときは変えられる（終わりは始まりと同じ日以降）。
- **保存版には根拠文書の資料名と確認者の名前も残す。** 後で資料名や名前が変わっても、保存版の表示は変わらない（復元では使わない）。
- **値ごとに出典を示す。** プレビューは OGT の値の表に「出典: OGT 算定値」、外部算定値の表に「出典: 外部算定値」を必ず出す。CSV・Excel は
  行の注記に同じ文言を書く（外部算定値は ID も）。
- **出典の詳細（算定した者・算定方法・根拠文書・確認者）は内部記録として扱う**（§5）。プレビューは「内部メモも表示する」のときだけ出し、
  CSV・Excel は内部記録の列に 1 項目ずつ別の行で出す。開示内容の列には混ぜない。
- **法人の列は持たない。** 外部算定値はレポートに属するので、レポートが法人ごとになれば（R2-19）外部算定値も法人ごとになる。
- **確認者は、誰が値を確かめたかの記録で、承認の代わりではない。** 同じ組織の利用者から選び、登録した本人も選べる（SSBJ のロールも問わない）。
  値を含むレポートの内容を確定させるのは、レビューの依頼と承認（依頼した人と承認する人を分ける。§13「状態管理と承認ロック」）。
- **OGT の値の採用は、区分ごとではなくまとめて行う**（§7）。外部算定値と重なって採用できない（P2071）ときは、外部算定値から CO2 を外すか、
  OGT の値の採用を取り消す。
- **同じ Scope・カテゴリ・基準で対象ガスが重なる外部算定値は 1 件にまとめる**（P2072）。例えば、複数の子会社から届いた Scope 1 の CO2 は、
  合計した 1 件として登録する（内訳は算定方法や根拠文書で示す）。
- **閲覧者に返す承認した版からは、出典の詳細と内部メモを除く**（R2-12 の決めたこと。`utils/disclosedSnapshot.ts`）。

### 印刷・PDF 保存の記録（R2-45）

利用者が「印刷・PDFとして保存」のボタンを選んだことを、表示している版と一緒に操作履歴（`ssbj_audit_logs`）に「ファイルの出力」として記録する。
社外に出る形式として PDF が最も多いため、「いつ、誰が、どの版を外に出そうとしたか」をたどれるようにする。記録するのは操作者・時刻・
対象のレポート・保存版なら版で、操作履歴には「『印刷・PDFとして保存』を選択（版 N / 作業中の内容）」と表示する。

| 対象 | 内容 |
|---|---|
| DB | `20261123100000_ssbj_record_print.sql`: `record_ssbj_export` を置き換え、出力形式に `print` を加えた（引数・戻り値・権限の形は同じ）。閲覧者は、CSV・Excel と同じく承認した版の印刷だけを記録できる |
| 画面 | `SsbjPreview.client.tsx`（「印刷・PDFとして保存」を選んだ時点で記録し、印刷用のタブを開く）、`SsbjPreviewPrintView.client.tsx`（「印刷・PDFとして保存」を選ぶたびに記録してから印刷する。開いた直後の自動の印刷は記録しない）、`SsbjAuditLogs.client.tsx`（注記） |
| コード | `hooks/useSsbjPrintRecorder.ts`、`types.ts` の `SSBJ_EXPORT_FORMATS`、`utils/auditLog.ts`（内容の欄に「『印刷・PDFとして保存』を選択」と版か「作業中の内容」を出す） |
| テスト | プレビュー・印刷ビューの単体テスト（選んだ時点の記録・自動の印刷では記録しない・印刷用のタブで選び直すと 1 件・記録に失敗しても印刷を続ける・閲覧者）、`utils/auditLog.ts` の単体テスト、`scripts/db/__tests__/ssbjAuditLogsPolicy.test.ts`（出力形式を最後の定義で `types.ts` と比べる） |

決めたこと:

- **記録するのは、利用者が「印刷・PDFとして保存」を選んだ時点。** プレビューで選んだときは、印刷用のタブを開くのと同時にプレビューの画面から記録する
  （印刷用のタブでレポートの読み込みに失敗しても、選んだことは残る）。印刷用のタブの「印刷・PDFとして保存」を選び直すと、そのたびに 1 件記録する。
- **プレビューで選んだ後に続く自動の印刷は記録しない**（同じ選択の続きのため、二重に数えない）。
- **ブラウザのメニュー・Ctrl+P からの印刷は記録しない**（`beforeprint` は使わない）。利用者がボタンを選んだ操作だけを記録する。
- **印刷はブラウザの機能（`window.print()`）で行うため、実際に印刷・保存したか（印刷を取り消したか）は分からない。** 操作履歴の画面の説明で伝える。
- **記録の保存の扱いは、出力の形式で分ける。**
  - CSV・Excel（保存版・操作履歴・証跡一式）は、操作履歴に保存できたことを出力の条件にする（保存できなければ出力しない）。
  - 印刷・PDF 保存は、操作履歴に保存できなかった場合も続けられる。保存できなかったことは画面で利用者に知らせる（その操作は履歴に残らない）。
- **作業中の内容の印刷も記録する**（版の無い記録。対象は「レポート（基本情報）」、内容は「作業中の内容」）。社内の確認用でも、外に出うるため。
- **記録は SSBJ の操作履歴にだけ書く。** 保存履歴の画面の「出力履歴」（OGT 本体の `system_audit_logs`。CSV・Excel だけ）には加えない。
- サーバーでの PDF の生成は対象外（新しいライブラリを入れない方針。AGENTS.md §1）。

### 証跡一式の出力（R2-33）

保証（第三者のチェック）では、開示値がどの活動量に、どの係数を掛けて出したものか、その根拠は何かを抜き取りでさかのぼって確かめられる。
保存履歴の画面から保存版を選び、開示値から明細・係数・根拠文書・操作履歴までを 1 つの Excel（「証跡一式」）で出す。

| 対象 | 内容 |
|---|---|
| DB | `20261123120000_ssbj_audit_trail.sql`: 年度の算定明細を読む `ssbj_audit_trail_details`（security invoker。活動量・適用した係数・排出量・Scope 2 の基準別・活動量の帳票、Scope 3 の直接入力、使った係数を十進文字列で返す）、`record_ssbj_export` を置き換えて出力形式に `trail_xlsx` を加えた（閲覧者は記録できない） |
| 画面 | 保存履歴の画面の各版に「証跡一式を出力」（閲覧者には出さない）。確認のダイアログで、内部メモ・内部記録を含めるかを選ぶ（`SsbjAuditTrailDialog.client.tsx`） |
| 出力 | Excel のシート「サマリ」（版・承認・出力した人・照合）・「明細」・「係数」・「根拠」・「操作履歴」 |
| コード | `types.ts` の `SsbjAuditTrailDetails`、`utils/auditTrail.ts`（結果の検証・照合・各シートの行）、`services/auditTrailService.ts`、`hooks/useSsbjAuditTrailExport.ts`。係数・エネルギー種別の表示名は `features/factors/services/factorService.ts` の対応表を使う |
| テスト | `scripts/db/__tests__/ssbjAuditTrailPolicy.test.ts`、`utils/auditTrail.ts` の単体テスト（照合）、`services/__tests__/auditTrailLogs.test.ts`（承認後に操作履歴が 1,000 件以上増えても、版の作成・承認の記録が入る）、保存履歴の画面のテスト |

決めたこと:

- **開示値は保存版の値、明細は出力した時点の OGT の値。** 保存版には合計だけを固定していて、活動量の明細は持っていない（明細まで固定すると保存版が
  大きくなりすぎる）。年度の締め（R2-25）は入れていないため、保存版を作った後に OGT で算定し直すと、明細の合計が開示値と合わなくなりうる。
- **照合は、出力する明細の行そのものを足し上げて行う。** サマリの「明細から計算した値」は、Excel の「明細」の行を十進文字列のまま足した値
  （Scope 1・2・3 の合計と Scope 2 の基準別は OGT の集計と同じく小数第 3 位で四捨五入、Scope 3 のカテゴリは丸めない）。
  開示値と違えば「不一致」と出し、黙って合わせない。未算定の開示値は照合しない（0 にしない）。明細の無いカテゴリは 0 として比べる
  （OGT は排出量が 0 のカテゴリを集計に出さないため）。
- **明細の範囲は OGT の集計と同じ。** 年度帰属は活動量の `periodStart`、Scope 3 はカテゴリの方式（既定は直接入力）で、積上げなら活動量、
  直接入力なら直接入力の値だけを出す。合計に入らない明細は出さない。
- **内部メモ・内部記録は、既定では含めない。** 根拠文書の資料名・保管先・ファイルの記録（§5 の内部記録）、外部算定値の出典、活動量のメモ、
  Scope 3 の直接入力のメモが対象。出力のたびに既定（含めない）に戻す。活動量に紐づく帳票（ファイル名と SHA-256）は OGT の記録として常に出す。
- **承認していない版も出せる**（サマリと確認のダイアログに「承認していない版」と出す）。承認の前の社内の確認にも使うため。
- **承認の状況は、今の承認版かどうかだけでなく、その版の承認の記録で決める**（`utils/auditTrail.ts` の `ssbjTrailApprovalOf`）。
  今の承認版なら「承認した版」、承認したことがあるが今の承認版ではない（承認の後に作成中に戻した・別の版を後から承認した）なら
  「承認した版（現在の承認版ではない）」、承認の記録が無ければ「承認していない版」。サマリと確認のダイアログで同じ言葉を使う。
  今の承認版の ID だけで決めると、作成中に戻した後に「承認していない版」と出て、同じ Excel の「操作履歴」のシート（承認の記録が載る）と食い違うため。
- **閲覧者には出さない。** 算定明細と操作履歴を含み、閲覧者には作業中のデータと操作履歴を見せないため（`record_ssbj_export` も拒否する）。
- **「操作履歴」のシートには、選んだ版の作成・承認の記録を必ず入れる。** 先頭に、選んだ版の作成（`version_create`。対象 ID = 版の ID）と、
  その版の承認（`status_change` の `details.operation = approve`・`details.versionId` = 版の ID）を、レポート ID と保存版 ID で DB 側で絞って
  読んで載せる（承認していない版はその旨を書く）。続けて、レポートの操作履歴のすべて（出力した時点まで。新しい順）を載せる。
  画面の操作履歴は新しい順に最大 1,000 件だけ読むが、証跡一式は古い順に 1 リクエスト最大 1,000 件ずつページングして全件を読む
  （`listSsbjVersionAuditLogs`・`listAllSsbjAuditLogs`。共通の `fetchAllRows` を使う）。後から操作が増えても、版を誰がいつ作成・承認したかを追える。
- **出力は操作履歴に記録してから行う**（記録できなければ出力しない。形式は `trail_xlsx`）。保存履歴の画面の「出力履歴」（OGT 本体の記録）には加えない。
- 「係数」のシートは係数の現在の内容。明細の「係数値（適用時）」は算定した時点の値で、係数の版が変わっていれば違うことがある（両方を出す）。
- 監査人がログインして見る専用の画面は対象外。

### R2 の全体テスト（R2-14）

R2 を実際の企業のデータで使う前に、外せない 4 つの条件（権限・数値・根拠・承認）を、実画面・実データ（ローカル Supabase のデモシード）で
確かめる。試行の手順と記録は [`ssbj-r2-trial.md`](ssbj-r2-trial.md)。

| 対象 | 内容 |
|---|---|
| 全体テスト（ローカルのみ） | `e2e/ssbj/r2-requirements.e2e.ts`（11 手順を順に実行）。入力は入力担当、承認は承認担当、閲覧は閲覧者が行い、管理者はレビューの依頼・差戻しと OGT の元データの変更に使う。設定・実行方法は「R1 の全体テスト（T14）」と同じ（一緒に流れる） |
| 補助 | `e2e/ssbj/support.ts` に拠点名の控えと戻し（`rememberLocationName`・`restoreLocationName`）を足し、`global-setup.ts`・`global-teardown.ts` から呼ぶ |

確認事項と、確かめている場所:

| 条件 | 確認事項 | 全体テスト（手順） |
|---|---|---|
| 権限 | 承認担当には編集の操作が出ず、閲覧者には承認前のレポートも作業中の内容の画面も見えない | `r2` 2 |
| 権限 | service_role を使う API（保存版の作成・採用・復元・状態の変更・作業中のプレビュー）が、ロールに合わない操作を 403 で拒否する | `r2` 3 |
| 権限 | PostgREST の直接呼び出しでも、承認担当は書けず（insert は 42501、update・delete は 0 件）、閲覧者は読めず作れず、入力担当は自分のロールを変えられない | `r2` 4 |
| 権限 | 閲覧者は、承認したレポートの承認した版の開示する内容だけを見て出力できる。保存版の行は読めず、API は内部メモ・内部記録を除いて返し、CSV に内部記録の列が無い（別の版の出力は記録できない） | `r2` 10 |
| 権限 | 他の組織からは、画面・API・DB のどこからも見えず、変えられない | `r1-acceptance` 15、`r1-requirements` 9 |
| 数値 | OGT の採用値と重なる外部算定値（Scope 1 の CO2）は、画面からも直接の書き込みからも登録できず（P2071）、外部算定値どうしの重なりも登録できない（P2072） | `r2` 5 |
| 数値 | CO2 を含む外部算定値があるうちは、同じ Scope の OGT の値を採用できない | `r2` 6 |
| 数値 | 保存版・CSV・印刷で、値は出典ごとに 1 回だけ出て（「出典: OGT 算定値」「出典: 外部算定値」）、OGT の値に外部算定値を足さない | `r2` 7 |
| 数値 | 二重加算が無い（採用し直しても 1 件、Scope 3 の合計＝カテゴリ別の合計、サプライヤー別の値は合計に足さない） | `r1-acceptance` 11 |
| 根拠 | 外部算定値から、根拠文書・算定した者・確認者（CSV の内部記録の列・内部メモを表示した画面のプレビュー）と、登録した人（操作履歴）を辿れる。参照されている根拠文書は消せない。印刷・PDF には出典の詳細が出ない | `r2` 8 |
| 承認 | 自己承認の拒否（依頼した本人、依頼の後に内容を変更した人は、管理者でも承認できない）と、差戻しの理由の必須化 | `r2` 9、`r1-requirements` 4・7・10 |
| 承認 | 承認した版は、差戻した後に元データ（OGT の Scope 3 の直接入力）・根拠（資料名・外部算定値）・拠点名を変えても、DB・CSV・印刷のどれも変わらない | `r2` 11、`r1-acceptance` 12 |

テストデータの扱い:

- 「R1 の全体テスト（T14）」と同じく、名前が `[e2e-ssbj]` で始まるレポートを作り、終了時と次回の開始時に削除する。
- 手順 11 は、OGT の Scope 3 の直接入力（2024 年度）の 1 件と、組織 A の拠点名の 1 件を一時的に変え、終わったら元に戻す（更新日時だけが変わる）。
  どちらも変える前の値を一時ファイルに控え、手順の途中で失敗・中断しても、終了時か次回の開始時に元に戻す。

決めたこと:

- **R1 の全体テストと同じ設定・同じデモデータで流す。** 試行の前に流すテストを 1 つのコマンドにまとめるため（R1 の確認事項と R2 の確認事項を別々に流さない）。
- **自己承認の拒否は、R2 のテストでは依頼した本人の承認だけを確かめ、ほかは `r1-requirements.e2e.ts` に任せる。** 同じ確認を二重に持たないため。
- **印刷・PDF に内部メモ・内部記録が出ないことは、手順 8 で確かめる**（印刷の URL に `internal=1` を付けても出ない）。内部記録は、画面のプレビューで「内部メモも表示する」を選んだときと CSV で確かめる。
- **数値の確認は、OGT の採用値と外部算定値を突き合わせる。** 外部算定値のうち CO2 を含む値（Scope 2 を除く）と同じ区分の OGT の採用値が算定済みでないこと、
  CSV の OGT の値が採用値のまま（外部算定値を足していない）であることを、保存版と CSV の両方で確かめる。

### 保存履歴の内容の表示

保存履歴（`/ssbj/[reportId]/versions`）で、保存版の中身をレポートの形で読めるようにした。DB は変えていない。

| 対象 | 内容 |
|---|---|
| 画面 | `SsbjVersionView.client.tsx`（「内容を見る」で開く保存版 1 件。「レポートの形」「表で見る」「JSON」のタブ）、`SsbjVersionContents.tsx`（「表で見る」の表） |
| コード | `utils/preview.ts` の `ssbjVersionPreviewSource`（保存版をプレビューの本文に渡す形にする）、`services/versionExportService.ts` の `getSsbjCsvVersion`（保存日時も読む） |
| テスト | `utils/__tests__/preview.test.ts`、`components/__tests__/SsbjVersionView.client.test.tsx`・`SsbjVersions.client.test.tsx` |

決めたこと:

- **保存版の「レポートの形」は、プレビュー・印刷と同じ本文（`SsbjPreviewDocument`）で描く。** 見出しは要求項目マスターの名前で、
  判断の要求には項番号を小さく添える（要求 ID は出さない。§3）。保存履歴だけの訳語の表を持つと、項目が増えるたびに直す所が増えるため。
  保存した項目を漏れなく確かめる表は「表で見る」に、保存データそのものは「JSON」に残す。
- **内部メモはプレビューの画面と同じく既定で隠し、「内部メモも表示する」を選んだときだけ出す。** 表と JSON も、選んでいない間は
  `utils/disclosedSnapshot.ts` で内部メモ・内部記録を除いた形で出す（レポートの形と見えるものをそろえる）。
  閲覧者には切替を出さない（閲覧者の保存版は、API が内部メモ・内部記録を除いて返したもの）。

### 保存版どうしの比較

保存履歴（`/ssbj/[reportId]/versions`）の中で 2 つの保存版を選び、変わった項目だけを並べる（新しい URL は作らない）。
承認の前に、前回の依頼から何が変わったかを確かめるため。DB は変えていない（保存版の snapshot どうしを画面で比べる）。

| 対象 | 内容 |
|---|---|
| 画面 | `SsbjVersionCompare.client.tsx`（「版を比べる」。前の版・後の版の選択、変わった項目の一覧、項目ごとの「見た」） |
| コード | `utils/versionDiff.ts`（文章の差分・保存版の差分・既定で比べる版の純関数）、`hooks/useSsbjVersionPair.ts`（2 つの保存版の読み込み）、`hooks/useSsbjVersionCompareSeen.ts`（「見た」のブラウザへの読み書き）、`hooks/useSsbjLatestReviewRequest.ts`・`services/auditLogService.ts` の `getLatestSsbjReviewRequestAt`（最新のレビュー依頼の日時を操作履歴から読む） |
| テスト | `utils/__tests__/versionDiff.test.ts`、`components/__tests__/SsbjVersionCompare.client.test.tsx`、`hooks/__tests__/useSsbjVersionCompareSeen.test.tsx`、`services/__tests__/auditLogService.test.ts` |

決めたこと:

- **既定で比べるのは「最新のレビュー依頼より前に保存した最後の版 → 最新の版」。** 依頼の日時は操作履歴（状態の変更の `submit`）から読む。
  依頼したことが無い・読めない・依頼より前の版が無い・依頼の後に保存した版が無いときは「1 つ前の版 → 最新の版」にする。
  依頼の日時は「版を比べる」を開くたびに読み直す。依頼の時点で保存版を自動で作ることはしない（DB の処理を変えるため。別に決める）。
- **選んだ 2 つの版は、版番号の小さい順（前 → 後）に並べて比べる。** 「前の版」に新しい版を選んだときは入れ替え、選択の表示もその順にして、入れ替えた旨を出す。
  同じ版を 2 つ選んだときは読まずに「同じ版です」と出す。
- **変わった項目だけを、基本情報 → 文章 → リスク・機会 → 時間軸 → 判断 → GHG → 外部算定値 → 根拠文書の順に並べる。** 見出しは要求項目マスターの名前で、
  判断の要求には項番号を小さく添える（項目 ID・要求 ID は出さない。§3）。入力済みの文章どうしは文字の差分（追加・削除を色で分ける）、それ以外（判断・GHG の採用値・状態の変化など）は「前 → 後」で出す。
  変わった項目が無ければ「変更はありません」と出す。片方の版にしか無いセクション（項目を足す前の保存版）は比べず、その旨を出す。
- **文字の差分は依存を足さずに自前で取る。** 長い文章でも重くならないよう、まず文の単位で対応を取り、変わった文のかたまりの中だけ文字の差分を取る。
  それでも大きすぎるかたまりは、文字の差分を取らずに削除と追加を並べる。文字は書記素（`Intl.Segmenter` の `grapheme`）の単位で分け、
  ZWJ でつないだ絵文字や結合文字を途中で割らない（`Intl.Segmenter` が無い環境ではコードポイントの単位）。
- **「見た」は、そのブラウザの `localStorage` に、比べる版の組ごとに残す。** 比べるのを閉じて開き直す・ほかの画面から戻る・別の組を見てから戻っても残る。
  キーは `ssbj:version-compare-seen:<reportId>:<前の版の id>:<後の版の id>`（版番号の小さい順に並べた後の ID）、値は見た項目の `change.key` の配列（JSON）。
  残るのはその人のその PC のブラウザだけで、DB には残さない（自分の確認の目印で、ほかの人と共有するものではないため。DB も変えずに済む）。
  読み書きできない環境（プライベートブラウズなど）では、画面を開いている間だけの印として動く。今の差分に無い項目の印は数えない
  （内部メモの変化を隠している間の項目の印も消さずに持ち、出したときにまた数える）。「見た」の数の横の「見た印をすべて外す」で、その組の記録を消す。
- **内部メモ・内部記録の変化は既定で隠し、「内部メモ・内部記録の変更も表示する」を選んだときだけ出す**（プレビューと同じ考え方）。
- **閲覧者には出さない。** 閲覧者が読めるのは承認した版 1 つだけで比べる相手が無く、操作履歴も読めないため（[`authorization-matrix.md`](authorization-matrix.md) §2.3）。

### 差戻しの理由を画面の上に出す

書く人が「なぜ戻されたか・次に何をするか」を、操作履歴を開かずに分かるようにした。DB は変えていない（操作履歴を読むだけ）。

| 対象 | 内容 |
|---|---|
| 画面 | レポートの中の画面（`/ssbj/[reportId]` と、その下の文章・リスク・機会・判断・GHG・外部算定値・根拠・プレビュー・保存履歴・操作履歴）に共通のレイアウト `app/(app)/ssbj/[reportId]/layout.tsx` が、画面本体の前に `SsbjReportHeader.client.tsx` を描く（印刷ビュー `preview/print` には何も出さない）。値は同じレイアウトの `SsbjReportOverviewProvider.client.tsx` がレポートを開いている間 1 回だけ読み、各画面と共有する（`hooks/useSsbjReportOverview.ts`。今いる画面は `utils/reportRoute.ts`） |
| 差戻しの帯 | `SsbjReopenNotice.client.tsx`。最新の差戻しの理由・誰が（利用者の一覧の名前）・いつを、警告の色の帯で出し、「直したら、もう一度レビューを依頼してください」と「操作履歴で見る」を添える |
| コード | `services/auditLogService.ts` の `getLatestSsbjStatusChange`（最新の状態の変更 1 件）、`utils/auditLog.ts` の `ssbjReopenNotice`、`hooks/useSsbjLatestReopen.ts` |

決めたこと（差戻しの帯）:

- **最新の状態の変更が差戻し（`operation = reopen`、`to = draft`）のときだけ出す。** 状態の変更は 1 件ずつ操作履歴に残るので、最新の 1 件が今の状態に至った操作になる。
  直してレビューを依頼し直す（または承認される）と、最新の状態の変更が変わって帯は消える。レポートの状態の列を別に読まない。
- **閲覧者には出さず、操作履歴も読まない。** 閲覧者は作業中の内容と操作履歴を見られない（[`authorization-matrix.md`](authorization-matrix.md) §2.3）。承認担当には出す。
- 詳細画面で状態を変えたら、帯も読み直す（依頼し直したら消え、差戻したら出る）。
- **帯は、詳細画面で状態を変えたときに読み直す。** レイアウトは画面を移っても描き直されないので、開いている間にほかの人が差し戻した・
  依頼し直した場合は、再読み込みするまで前の表示のまま（読み直すのは自分の操作のときだけにし、画面を移るたびに操作履歴を読まないため）。
- 操作履歴の画面では「操作履歴で見る」を出さない。
- 理由の中の項目名で、文章のカードに印を付けることはしていない（項目ごとのコメントが入れば、確実に結べる）。

決めたこと（共通の読み込み）:

- **Provider と帯はレイアウトに置く。** レイアウトは画面を移っても描き直されないので、ロール・操作履歴を画面ごとに読み直さない（各 `page.tsx` は変えない）。
- **Provider の中では、ロールと利用者の一覧を Provider の値で使う**（`useSsbjReportMyRole`・`useSsbjReportMembers`）。入口の確認（`SsbjWorkingAccessGuard`）・詳細画面・「状態と承認」・差戻しの帯が、同じものを読み直さない。
  Provider の外（単体で描いたとき）は、今までどおり自分で読む。利用者の一覧は、詳細画面にいるときと差戻しの帯を出すときだけ読む。
- 印刷ビューではロールだけを読み、操作履歴・利用者の一覧は読まない。

### 画面のタブと進み具合

書く人が「どこまで済んだか・次に何をするか」を数で分かり、レポートの中の画面どうしを 1 回で移れるようにした。DB は変えていない（作業中の内容を読んで数えるだけ）。

| 対象 | 内容 |
|---|---|
| タブ | `SsbjReportTabs.tsx`。レポートの中の全画面の上（`SsbjReportHeader.client.tsx`）に、概要（詳細画面）と `utils/reportContents.ts` の `SSBJ_REPORT_CONTENTS` の画面を並べる。今いる画面を強調して `aria-current="page"` を付け、狭い幅では横にスクロールする。文章・判断・根拠のタブには「済み/全体」と細いバー（`SsbjProgressBar.tsx`）、リスク・機会と外部算定値は件数、GHG は「採用済」「未採用」を添える |
| 詳細画面 | 「レポートの内容」（`SsbjReportContentsNav.tsx`）に、全体の進み具合（%）と文章・判断・根拠の数、「次にやること」（押すと該当の画面へ移る）を出す。各画面の説明の一覧はタブと重なるので「各画面でできること」に畳む |
| 取得 | レイアウトの `SsbjReportOverviewProvider.client.tsx` が作業中の内容（プレビューと同じ `GET /api/ssbj/reports/[reportId]/preview`）をレポートを開いたときに 1 回だけ読み、`hooks/useSsbjReportProgress.ts` で数える。タブと詳細画面は同じ値を使う。作業中の内容が書き換わったら読み直す（下の「更新の知らせ」） |
| 更新の知らせ | 作業中の内容を書き換える service の関数（文章・判断・リスク・機会・候補の採用・時間軸・根拠文書・外部算定値・OGT の値の採用と取り消し・保存版の復元）は、成功した後に `utils/workingChange.ts` の `notifySsbjWorkingChanged` を呼ぶ（window の `CustomEvent`）。Provider はそれを受け、連続した保存をまとめるため少し間を置いて（`SSBJ_WORKING_RELOAD_DELAY_MS`）作業中の内容を読み直す。読み直している間は前の数を出したままにする |
| コード | `utils/reportProgress.ts`（`ssbjReportProgress`・`ssbjOverallProgress`・`ssbjContentProgress`・`ssbjNextSteps`）、`utils/reportContents.ts`（画面の一覧。詳細画面の入口とタブで共通） |

数え方（`utils/reportProgress.ts`。変えたらここも直す）:

| 対象 | 数え方 |
|---|---|
| 文章 | 要求項目マスターの「要求に答える項目」（企業固有の補足は任意なので数えない）。済み = 入力済み＋非該当。ほかに未確認・未入力（行の無い項目を含む）を数える。【 】が開示する文章か内部メモに残る項目の数も数える（補足の項目も含む） |
| 判断 | 要求項目マスターの全要求。判断済み・要確認・未判断は判断の一覧の絞り込みと同じ（`utils/judgement.ts` の `ssbjJudgementStatus`）。行の無い要求は未判断 |
| 根拠 | 入力済みの文章の項目（補足を含む）のうち、根拠文書が 1 件以上ある項目の数 / 入力済みの文章の項目の数 |
| リスク・機会・外部算定値 | 件数（何件あれば済みかが決まらないので、全体の進み具合には含めない） |
| GHG | OGT の値を採用しているか（全体の進み具合には含めない） |
| 全体 | 文章・判断・根拠の「済み」と「全体」をそれぞれ足して割る |

決めたこと（タブと進み具合）:

- **閲覧者には、閲覧できる画面（概要・プレビュー・保存履歴）のタブだけを、数を付けずに出す。** 閲覧者は作業中の内容を見られない（[`authorization-matrix.md`](authorization-matrix.md) §2.3）ので、作業中の内容を読まない。ロールが分かるまではタブを出さない。
- **入力の画面で保存したら、同じ画面の中でタブの数も変わる。** 入力の画面の本体には手を入れず、service の関数の成功の後の知らせで読み直す。
- **「次にやること」は該当の画面を開くだけで、絞り込んだ状態では開かない。** 入力の画面に URL で絞り込みを渡す仕組みが無いため。要確認の判断には「「要確認」で絞り込んで直す」と添える。
- タブは画面本体（見出し）の上に出す（レイアウトが画面本体の前に描く）。印刷ビューには出さない。
- **md 以上では、上のバー（パンくず。`AppTopBar.client.tsx`）とタブを、スクロールしても上に固定する**（入力は PC で行うため。スマホの幅では流す。左のメニューは今までどおり固定）。
  差戻しの帯は固定しない（タブの下に流す。画面の高さを取りすぎるため）。印刷ビューでは上のバーも固定しない。
  固定した高さは `hooks/useSsbjStickyTop.ts` が測って CSS 変数 `--ssbj-sticky-top`（上のバー＋タブ。md 未満では 0px）で渡し、
  中の sticky（判断の帯・右のプレビュー）はそのすぐ下に付く。「保存して次へ」・目次・プレビューから文章のカードへ移ったときも、
  カードと章・項目の目印の `scroll-margin-top`（`utils/stickyTop.ts`）で、固定した部分のすぐ下に来る。
  文章の目次は固定しない（上のバーとタブに重ねて固定すると画面の高さを取りすぎ、移った項目の見出しを隠すため）。
- 根拠のタブは、入力済みの文章が 0 件のとき「—」にする（0/0 では済んだのか分からないため）。

### 依頼の前の点検表

レビューを依頼する前に、抜けと判断・文章の食い違いを点検表で知らせるようにした。依頼は止めない（未確認のまま出すのが正しい場合もあるため）。DB は変えていない。

| 対象 | 内容 |
|---|---|
| 画面 | 詳細画面の「状態と承認」（`SsbjReportStatusCard.client.tsx`）で、作成中のレポートの承認者の選択と依頼ボタンの上に `SsbjReviewChecklist.tsx` を出す。行ごとに ✓／注意／要確認と件数を出し、済んでいない行から該当の画面を開ける。OGT の最新の値を読んでいる間、その行は「確認中」（注意に数えない） |
| 出す人 | 依頼できる人（入力担当か管理者）だけ。承認担当・閲覧者、レビュー中・承認済みのレポートには出さない |
| 取得 | 数は画面の上のタブと同じ進み具合（`SsbjReportOverviewProvider` が読んだ作業中の内容）を使う。採用した OGT の値の変化を見るためだけに、OGT の値を採用しているときに限って OGT の最新の値を読む（`hooks/useSsbjReviewChecklist.ts`） |
| コード | `utils/reviewChecklist.ts`（`ssbjConflicts`・`ssbjReviewChecklist`・`SSBJ_CONFLICT_RULE_DEFINITIONS`） |

点検表の行（この順に、すべての行を出す。済んだ行は ✓）:

| 行 | 注意・要確認にする条件 | 開く画面 |
|---|---|---|
| 文章 | 未入力・未確認の項目、【 】が残る項目がある（数え方は「画面のタブと進み具合」と同じ）。件数は未入力＋未確認で、どちらも無く【 】だけが残るときは【 】の残る項目の数。説明に未入力・未確認・【 】の数を並べる | 文章 |
| 判断 | 未判断・要確認の要求がある | 判断 |
| 根拠 | 根拠文書の無い入力済みの文章がある | 根拠 |
| OGT の値 | 採用した後に OGT の値が変わった区分がある（`utils/ogtAdoption.ts` の `changedOgtValueLabels`。GHG の画面と同じ判定）、採用していない、最新の値を読めず比べられなかった（読んでいる間は「確認中」） | GHG |
| 「非該当」なのに文章がある（要確認） | 文章の項目が答える要求（要求項目マスターの `requirementIds`）がすべて「非該当」なのに、開示する文章が入力済み | 判断 |
| 「該当・重要性あり」なのに文章が未入力（要確認） | 文章の項目が答える要求のどれかが「該当・重要性あり・記載する」なのに、開示する文章が未入力（行が無い項目を含む）。記載しない理由（経過措置など）を選んだ要求は、記載しない旨を判断の画面で説明するので数えない | 文章 |

決めたこと（点検表）:

- **食い違いは、要求に答える文章の項目ごとに数える。** 1 つの項目で一般開示基準と気候関連開示基準の要求に答えるので、「非該当」は項目の要求がすべて非該当のときだけにする（片方だけ非該当なら、もう片方のために書いてよい）。企業固有の補足は要求に答えないので対象外。
- **文章が未確認の項目は、食い違いではなく文章の行で知らせる。** 同じ項目を 2 つの行で数えないため。
- 規則を足すときは `SSBJ_CONFLICT_RULES` と `SSBJ_CONFLICT_RULE_DEFINITIONS` に 1 行足し、規則ごとのテストを書く。
- 入力の画面で保存したら、点検表もタブと同じ知らせ（`notifySsbjWorkingChanged`）で新しくなる（数は同じ進み具合から作るため）。

### 機能を調べる・各タブの説明・試行版の注記・言葉の統一

「どの機能がどこにあるか分からない」「次に何をしたらいいか分からない」を、画面の中で調べられるようにした。DB は変えていない。

| 対象 | 内容 |
|---|---|
| 機能を調べる | `SsbjFeatureSearch.client.tsx`。レポートの中の画面ではタブの行の右端（`SsbjReportTabs.tsx` の `aside`。`SsbjReportHeader.client.tsx` が渡す）、一覧（`SsbjReports.client.tsx`）では見出しの右に置く。押すと shadcn の `Dialog` を開き、入力に合わせて候補を最大 6 件出す。候補を押す（↑↓ と Enter でも）と `router.push` で移り、画面の中の場所（目印の `id`。URL の `#…`）が現れるのを待ってスクロールし、短く枠を光らせる（`utils/featureAnchor.ts`） |
| 機能の一覧と探し方 | `utils/featureGuide.ts`。`SSBJ_FEATURES`（id・名前・説明・言い換え・画面・画面の中の場所・目印・閲覧者に出すか）と、点数を付ける純関数（`ssbjFeatureScore`・`searchSsbjFeatures`） |
| 各タブの説明 | `SsbjTabIntro.tsx`。概要を含むレポートの中の全画面（10 画面）の頭に、「このタブで記入すること」「先に要るもの」（無ければ出さない）「終わったら」を出す。文は `utils/reportContents.ts`（各画面の `intro`、概要は `SSBJ_REPORT_OVERVIEW_INTRO`） |
| 保存版の作成 | 保存履歴の画面の上にも、詳細画面と同じ `SsbjVersionSaveCard` を出す（同じ権限・同じ `useSsbjVersionSave`。作ったら版の一覧を読み直す） |
| テスト | `utils/__tests__/featureGuide.test.ts`・`featureAnchor.test.ts`、`components/__tests__/SsbjFeatureSearch.client.test.tsx`・`SsbjTabIntro.test.tsx`、各画面のテスト（説明があること・試行版の注記の有無） |

決めたこと（機能を調べる）:

- **AI も新しいライブラリも使わず、文字の重なりで点を付ける。** 入力と候補は `normalizeSearchText`（NFKC・小文字）でそろえる。名前か言い換えに入力全体が含まれる（大。名前そのものなら少し足す）、説明に含まれる（中）、
  入力の漢字・カタカナ・英数のうち候補（名前＋言い換え＋説明）に含まれるものの割合（小）を足す。点の高い順に最大 6 件、同点は一覧の順。
- **漢字は 1 文字ずつ、カタカナと英数はひと続きの語で数える。** カタカナ・英数を 1 文字ずつ数えると、「レビュー」の「レ」が「レポート」に当たるなど、関係の無い候補が増えるため。
  ひらがな・記号・空白は数えない（ひらがなだけの入力では、入力全体が含まれる候補だけを出す。ひらがな 1 文字では出さない）。重なる単位が 1 つも無い候補は出さない。
- **移った先の画面は読み込みの後に描くので、目印が現れるまで待ってからスクロールする**（最大 5 秒。URL が移った先の画面になってから）。目印が現れなければ（例: 保存版が 1 つで「版を比べる」が無い）画面の頭のまま。
- **一覧から開いたとき（レポートを選んでいない）は、レポートの中の機能を「レポートを開いてから使えます」と出して移らない。** 一覧でできること（新しいレポート・SSBJ の権限）へは移れ、入力が空なら先に出す。
- **閲覧者には、閲覧者が見られる画面（`SSBJ_REPORT_CONTENTS` の `viewer`）の、閲覧者も使える機能だけを出す**（ロールが分かるまでも同じ）。
- 機能を足した・場所を変えたときは `SSBJ_FEATURES` を直す。目印には画面の側に同じ `id` を付ける（付け忘れは `featureGuide.test.ts` が画面のソースを読んで確かめる）。

決めたこと（説明・注記・言葉）:

- **今ある説明（文章・判断・外部算定値・操作履歴の冒頭の段落）は `SsbjTabIntro` にまとめ、中身の注意書きは画面の中に残す**（外部算定値の二重計上、判断はソフトが自動で決めないこと、文章の「していない」の書き方、操作履歴の件数と印刷の記録など）。
- **試行版の注記（`SsbjTrialNotice`）は、一覧・概要・プレビューにだけ出す。** 全部の画面に出すと繰り返しで読まれなくなるため。プレビュー本文と印刷・PDF の注記（`SsbjPreviewDocument` の `NOTES`）は変えない。
- **画面では「要求項目マスター」を「SSBJ の開示要求の一覧（試行版）」と呼ぶ**（「開示要求の一覧から選ぶ」「開示要求の一覧に無い要求／項目」）。コードのコメント・型名・変数名と、この文書の節の名前は変えない。
  保存版の CSV・Excel の注記（`versionCsvJudgements.ts`・`versionCsvNarratives.ts` の「要求項目マスターに無い要求／項目」）は画面の文字ではないので、今は変えていない。
- **SSBJ の印刷のボタンと説明は「印刷・PDFとして保存」にそろえる**（印刷用のタブの「印刷 / PDFとして保存」を直した）。本体のレポートの画面（`features/reports`）は変えない。
