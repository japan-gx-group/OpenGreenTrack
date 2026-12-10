// SSBJ 開示レポートの架空の検証データ（1 社・1 年度）。
//
// ⚠️ 架空データであり、会社名・数値・文章・項目 ID・要求 ID は実在の企業や開示、基準の項番号と無関係。
// 各機能の単体テストが共通の入力例として使う。境界ケース（回答済みの 0 / 未入力 / 未確認 / 非該当 /
// Scope 2 基準不明 / Scope 3 未算定 / 開示文と内部メモの併存）を意図的に含めているので、
// 値を変えるときはそれらのケースを消さないこと（__tests__/fictionalReport.test.ts が確認する）。
// 対象範囲・基本情報の項目は T01 合意待ちの仮置き（docs/ssbj-spec.md §12）。

import type {
  OgtAdoptedValue,
  OgtCandidateValue,
  OgtSupplierReference,
  OgtValueSource,
  SsbjDisclosableText,
  SsbjEvidence,
  SsbjGhgAdoption,
  SsbjItemId,
  SsbjJudgement,
  SsbjNarrative,
  SsbjReportBasicInfo,
  SsbjReportReview,
  SsbjReportSnapshotV1,
  SsbjReportVersion,
  SsbjRequirementId,
  SsbjRiskOpportunity,
  SsbjTimeHorizonDefinitions,
  SsbjExternalEmissionSnapshot,
  SsbjReductionTargetAdoption,
} from '../types';
import { OGT_EMISSION_UNIT } from '../types';

export const FICTIONAL_ORGANIZATION_ID = '5b1f0000-0000-4000-8000-000000000001';
export const FICTIONAL_FISCAL_YEAR_ID = '5b1f0000-0000-4000-8000-000000000002';
export const FICTIONAL_REPORT_ID = '5b1f0000-0000-4000-8000-000000000003';
export const FICTIONAL_VERSION_ID = '5b1f0000-0000-4000-8000-000000000004';
export const FICTIONAL_USER_ID = '5b1f0000-0000-4000-8000-000000000005';
export const FICTIONAL_BATCH_ID = '5b1f0000-0000-4000-8000-000000000006';
export const FICTIONAL_SUPPLIER_ID = '5b1f0000-0000-4000-8000-000000000007';

export const FICTIONAL_FISCAL_YEAR = {
  id: FICTIONAL_FISCAL_YEAR_ID,
  label: '2024年度',
  startDate: '2024-04-01',
  endDate: '2025-03-31',
} as const;

export const fictionalReportBasicInfo: SsbjReportBasicInfo = {
  id: FICTIONAL_REPORT_ID,
  organizationId: FICTIONAL_ORGANIZATION_ID,
  fiscalYearId: FICTIONAL_FISCAL_YEAR_ID,
  title: '架空サンプル株式会社 サステナビリティ関連財務開示（試行）2024年度',
  purpose: '社内での記載内容の確認',
  reportingScope: '架空サンプル株式会社（単体）',
  standardVersion: null,
  parentCompanyName: '架空サンプルホールディングス株式会社',
  parentRelationship: 'consolidated_subsidiary',
  ownershipPercentage: '100',
  measurementApproach: 'operational_control',
  industryCode: 'RT-IG',
  createdAt: '2025-06-02T01:00:00.000Z',
  updatedAt: '2025-06-02T01:00:00.000Z',
};

/** 作成中（レビューを依頼していない）レポートの状態。画面のテストで作業中のレポートを組み立てるときに使う。 */
export const FICTIONAL_DRAFT_REVIEW: SsbjReportReview = {
  status: 'draft',
  approverUserId: null,
  approvedAt: null,
  approvedByUserId: null,
  approvedVersionId: null,
  statusChangedAt: null,
  reviewRequestedByUserId: null,
};

/** 項目ごとの文章。項目 ID は架空（基準の項番号ではない）。 */
export const fictionalDisclosableTexts: Record<SsbjItemId, SsbjDisclosableText> = {
  // 開示文と内部メモが両方ある
  'governance.oversight_body': {
    disclosure: {
      state: 'answered',
      value: '取締役会は年2回、気候関連のリスク及び機会の報告を受け、対応方針を監督している。',
    },
    internalNote: '開催回数は総務部の議事録で確認済み。保管先は社内共有フォルダ（架空）。',
  },
  // 未確認（下書きはあるが確定していない。値は持たない）
  'strategy.climate_resilience': {
    disclosure: { state: 'unconfirmed' },
    internalNote: 'シナリオ分析の前提を経営企画部に確認中。',
  },
  // 非該当
  'risk_management.process_integration': {
    disclosure: { state: 'not_applicable' },
    internalNote: null,
  },
  // 未入力
  'metrics_targets.climate_targets': {
    disclosure: { state: 'unanswered' },
    internalNote: null,
  },
};

/**
 * ガバナンス・戦略等の文章（企業固有の補足を含む。T05）。項目 ID は要求項目マスター（utils/requirementMaster.ts）の項目。
 * 入力済み（内部メモあり）/ 未確認 / 非該当 / 「していない」の回答（入力済み）を含め、残りの項目は行が無い（未入力）。
 */
export const fictionalNarratives: SsbjNarrative[] = [
  {
    itemId: 'governance.oversight_body',
    text: {
      disclosure: { state: 'answered', value: '当社では、取締役会が気候関連のリスク及び機会を監督している。' },
      internalNote: '親会社のサステナビリティ委員会との関係は確認中（架空）。',
    },
  },
  {
    itemId: 'metrics_targets.internal_carbon_price',
    text: { disclosure: { state: 'answered', value: '当社は内部炭素価格を用いていない。' }, internalNote: null },
  },
  {
    itemId: 'strategy.company_supplement',
    text: { disclosure: { state: 'not_applicable' }, internalNote: '戦略について企業固有の補足は無い（架空）。' },
  },
  {
    itemId: 'strategy.business_model_impact',
    text: { disclosure: { state: 'unconfirmed' }, internalNote: '影響の集中する工場を確認中（架空）。' },
  },
];

/**
 * 要求ごとの該当性・重要性・記載しない理由（T09。要求 ID の順）。経過措置で記載しない旨を説明した例、
 * 経過措置なのに説明が未確認の例、非該当（重要性は判断不要）の例、重要性がないとした例、判断だけ記録した例を含む。
 */
export const fictionalJudgements: SsbjJudgement[] = [
  {
    requirementId: 'REQ-APP-002',
    applicability: 'applicable',
    materiality: 'material',
    omissionReason: 'transition_relief',
    explanation: { disclosure: { state: 'unconfirmed' }, internalNote: '初年度のため比較情報は出さない方針（架空）。' },
  },
  {
    requirementId: 'REQ-CLM-020',
    applicability: 'applicable',
    materiality: 'material',
    omissionReason: 'transition_relief',
    explanation: {
      disclosure: { state: 'answered', value: '適用初年度の経過措置により、スコープ 3 のカテゴリー別の内訳を開示していない。' },
      internalNote: 'Scope 3 の算定体制を整備中（架空）。',
    },
  },
  {
    requirementId: 'REQ-CLM-023',
    applicability: 'not_applicable',
    materiality: 'unconfirmed',
    omissionReason: 'none',
    explanation: { disclosure: { state: 'unanswered' }, internalNote: '算定期間の異なるバリュー・チェーン上の企業の情報は使っていない（架空）。' },
  },
  {
    requirementId: 'REQ-CLM-027',
    applicability: 'applicable',
    materiality: 'not_material',
    omissionReason: 'not_material',
    explanation: { disclosure: { state: 'unanswered' }, internalNote: '役員報酬の構成を人事部に確認し、重要性がないと判断した（架空）。' },
  },
  {
    requirementId: 'REQ-GEN-001',
    applicability: 'applicable',
    materiality: 'material',
    omissionReason: 'none',
    explanation: { disclosure: { state: 'unanswered' }, internalNote: null },
  },
];

/** 文章と要求項目の対応（1 つの文章が複数の要求を説明できる）。要求 ID は架空。 */
export const fictionalRequirementLinks: { itemId: SsbjItemId; requirementIds: SsbjRequirementId[] }[] = [
  { itemId: 'governance.oversight_body', requirementIds: ['REQ-GEN-001', 'REQ-CLM-001'] },
  { itemId: 'strategy.climate_resilience', requirementIds: ['REQ-CLM-002'] },
  { itemId: 'risk_management.process_integration', requirementIds: ['REQ-GEN-002'] },
  { itemId: 'metrics_targets.climate_targets', requirementIds: ['REQ-CLM-003'] },
];

/** 項目ごとの根拠文書（すべて架空）。同じ項目に複数登録でき、主管部署は任意。ファイルの記録がある例と無い例を含む。 */
export const fictionalEvidence: SsbjEvidence[] = [
  {
    id: '5b1f0000-1111-4000-8000-000000000201',
    itemId: 'governance.oversight_body',
    documentTitle: '取締役会議事録（架空）',
    documentVersion: '2024年度版',
    internalLocation: '社内共有フォルダ/議事録（架空）',
    referencePosition: '第2章',
    ownerDepartment: '総務部',
    fileName: '取締役会議事録_2024年度（架空）.pdf',
    fileSha256: '592e812efee3d49cad9db811408e3e9ce2736f7da4ec7d90a21f0c262dc6a239',
    fileStorageVersionId: '3.0',
    fileStoredBy: '総務部 担当（架空）',
    fileRecordedAt: '2025-06-01T01:00:00.000Z',
    disclosure: { state: 'answered', value: '取締役会の開催記録に基づく。' },
  },
  {
    id: '5b1f0000-1111-4000-8000-000000000202',
    itemId: 'governance.oversight_body',
    documentTitle: '監督体制メモ（架空）',
    documentVersion: null,
    internalLocation: null,
    referencePosition: null,
    ownerDepartment: null,
    fileName: null,
    fileSha256: null,
    fileStorageVersionId: null,
    fileStoredBy: null,
    fileRecordedAt: null,
    disclosure: { state: 'unconfirmed' },
  },
];

/**
 * リスク・機会（T07）。文章の項目（fictionalDisclosableTexts）への関連付けと、章だけへの関連付け、
 * 関連なしの例を含む。リスクの種類・説明・時間軸は回答済み / 未確認 / 未入力を含み、機会の種類は非該当。
 */
export const fictionalRisksOpportunities: SsbjRiskOpportunity[] = [
  {
    id: '5b1f0000-0000-4000-8000-000000000101',
    kind: 'risk',
    title: '炭素価格の導入による調達コストの上昇',
    riskType: { state: 'answered', value: 'transition' },
    description: {
      disclosure: {
        state: 'answered',
        value: '炭素価格が導入された場合、主要原材料の調達コストが上昇する可能性がある。',
      },
      internalNote: '影響額の試算は経営企画部で実施中（架空）。',
    },
    timeHorizon: { state: 'answered', value: 'medium_term' },
    linkTargets: ['strategy', 'strategy.climate_resilience'],
  },
  {
    id: '5b1f0000-0000-4000-8000-000000000102',
    kind: 'opportunity',
    title: '省エネルギー型製品の需要拡大',
    riskType: { state: 'not_applicable' },
    description: {
      disclosure: { state: 'unconfirmed' },
      internalNote: '営業部に市場見通しを確認中。',
    },
    timeHorizon: { state: 'answered', value: 'long_term' },
    linkTargets: ['metrics_targets.climate_targets'],
  },
  {
    id: '5b1f0000-0000-4000-8000-000000000103',
    kind: 'risk',
    title: '豪雨による拠点の操業停止',
    riskType: { state: 'unanswered' },
    description: { disclosure: { state: 'unanswered' }, internalNote: null },
    timeHorizon: { state: 'unanswered' },
    linkTargets: [],
  },
];

/** 時間軸の定義（T07）。回答済みと未確認、内部メモの併存を含む。 */
export const fictionalTimeHorizonDefinitions: SsbjTimeHorizonDefinitions = {
  shortTerm: { state: 'answered', value: '3年以内（中期経営計画の期間）' },
  mediumTerm: { state: 'answered', value: '3年超10年以内' },
  longTerm: { state: 'answered', value: '10年超（2050年まで）' },
  planningHorizonRelation: { state: 'unconfirmed' },
  internalNote: '計画期間との関係は経営企画部に確認中（架空）。',
};

const FICTIONAL_PERIOD = {
  startDate: FICTIONAL_FISCAL_YEAR.startDate,
  endDate: FICTIONAL_FISCAL_YEAR.endDate,
};

const aggregateSource: OgtValueSource = {
  kind: 'ogt',
  aggregate: 'dashboard_aggregates',
  aggregateUpdatedAt: '2025-05-30T09:00:00.000Z',
  latestBatch: { id: FICTIONAL_BATCH_ID, status: 'completed', completedAt: '2025-05-30T09:00:00.000Z' },
};

const scope3CategorySource: OgtValueSource = {
  ...aggregateSource,
  aggregate: 'dashboard_scope3_category_emissions',
};

/** OGT の候補値（T08a の出力例）。 */
export const fictionalOgtCandidates: OgtCandidateValue[] = [
  // Scope 1: すべて算定済み
  {
    scope: 1,
    scope3CategoryId: null,
    method: { kind: 'activity_based' },
    value: { state: 'answered', value: '812.345' },
    unit: 't-CO2e',
    fiscalYearId: FICTIONAL_FISCAL_YEAR_ID,
    period: FICTIONAL_PERIOD,
    boundary: { kind: 'organization' },
    dataQuality: 'all_calculated',
    coverage: { calculatedCount: 24, uncalculatedCount: 0 },
    source: aggregateSource,
  },
  // Scope 2: 値は基準の区別なし（温対法の係数区分）・一部未算定・基礎/調整後が混在。
  // 基準別はロケーション基準・マーケット基準とも算定済みで、マーケット基準には標準係数で補った分がある
  {
    scope: 2,
    scope3CategoryId: null,
    method: {
      kind: 'activity_based',
      scope2Basis: 'unknown',
      factorTypeBreakdown: { basic: '120.500', adjusted: '1045.250', unclassified: '0' },
      basisTotals: {
        locationBased: { state: 'answered', value: '1150.000' },
        marketBased: { state: 'answered', value: '1172.400' },
        marketContract: { state: 'answered', value: '1045.250' },
      },
    },
    value: { state: 'answered', value: '1165.750' },
    unit: 't-CO2e',
    fiscalYearId: FICTIONAL_FISCAL_YEAR_ID,
    period: FICTIONAL_PERIOD,
    boundary: { kind: 'organization' },
    dataQuality: 'partially_calculated',
    coverage: { calculatedCount: 22, uncalculatedCount: 2 },
    source: aggregateSource,
  },
  // Scope 3 カテゴリ 1: 直接入力で、確認した結果が 0（回答済みの 0）
  {
    scope: 3,
    scope3CategoryId: 1,
    method: { kind: 'direct' },
    value: { state: 'answered', value: '0' },
    unit: 't-CO2e',
    fiscalYearId: FICTIONAL_FISCAL_YEAR_ID,
    period: FICTIONAL_PERIOD,
    boundary: { kind: 'organization' },
    dataQuality: 'all_calculated',
    coverage: null,
    source: { ...scope3CategorySource, aggregate: 'scope3_category_emissions' },
  },
  // Scope 3 カテゴリ 4: 積上げだが算定済みレコードが無い（未算定。0 を入れない）
  {
    scope: 3,
    scope3CategoryId: 4,
    method: { kind: 'calculated' },
    value: { state: 'unanswered' },
    unit: 't-CO2e',
    fiscalYearId: FICTIONAL_FISCAL_YEAR_ID,
    period: FICTIONAL_PERIOD,
    boundary: { kind: 'organization' },
    dataQuality: 'not_calculated',
    coverage: { calculatedCount: 0, uncalculatedCount: 3 },
    source: scope3CategorySource,
  },
  // Scope 3 カテゴリ 6: 積上げで算定済み
  {
    scope: 3,
    scope3CategoryId: 6,
    method: { kind: 'calculated' },
    value: { state: 'answered', value: '35.120' },
    unit: 't-CO2e',
    fiscalYearId: FICTIONAL_FISCAL_YEAR_ID,
    period: FICTIONAL_PERIOD,
    boundary: { kind: 'organization' },
    dataQuality: 'all_calculated',
    coverage: { calculatedCount: 12, uncalculatedCount: 0 },
    source: scope3CategorySource,
  },
];

/**
 * 採用値（T08b の出力例）。候補値を利用者が明示的に採用した状態。
 * Scope 合計とカテゴリ別の値を同じ時点にそろえるため、候補値はまとめて採用する。
 */
export const fictionalOgtAdoptedValues: OgtAdoptedValue[] = fictionalOgtCandidates.map(candidate => ({
  ...candidate,
  adoptedAt: '2025-06-03T02:00:00+00:00',
  adoptedBy: FICTIONAL_USER_ID,
}));

/** サプライヤー別実排出量（参考値）。Scope 3 の合計には足さない。 */
export const fictionalSupplierReferences: OgtSupplierReference[] = [
  {
    kind: 'supplier_reference',
    fiscalYearId: FICTIONAL_FISCAL_YEAR_ID,
    scope3CategoryId: 1,
    supplierId: FICTIONAL_SUPPLIER_ID,
    supplierName: '架空部品工業株式会社',
    emissions: '52.000',
    unit: 't-CO2e',
  },
];

/** レポートに採用した OGT の値一式（T08b。保存版の sections.ghg）。 */
/**
 * OGT の削減目標（R2-32）。基準年度は架空の 2022 年度（排出量 1000）、レポートの年度（2024 年度）の削減率は 12.5%。
 * 2025 年度は削減率を入れているが、2023 年度は入れていない（目標未設定の年度）。
 */
export const fictionalReductionTarget: SsbjReductionTargetAdoption = {
  status: 'set',
  baseFiscalYear: { id: '5b1f0000-0000-4000-8000-000000000008', label: '2022年度', startDate: '2022-04-01', endDate: '2023-03-31' },
  baseYearEnded: true,
  baseYearEmissions: { state: 'answered', value: '1000' },
  targetYears: [
    { targetYear: 2024, reductionPercent: '12.5', targetEmissions: { state: 'answered', value: '875' } },
    { targetYear: 2025, reductionPercent: '20', targetEmissions: { state: 'answered', value: '800' } },
  ],
  reportYear: {
    fiscalYearId: FICTIONAL_FISCAL_YEAR_ID,
    targetYear: 2024,
    reductionPercent: { state: 'answered', value: '12.5' },
    targetEmissions: { state: 'answered', value: '875' },
    actualEmissions: { state: 'answered', value: '900.25' },
  },
  unit: OGT_EMISSION_UNIT,
};

export const fictionalGhgAdoption: SsbjGhgAdoption = {
  adoptedAt: '2025-06-03T02:00:00+00:00',
  adoptedBy: FICTIONAL_USER_ID,
  values: fictionalOgtAdoptedValues,
  supplierReferences: fictionalSupplierReferences,
  reductionTarget: fictionalReductionTarget,
};

/** 保存版の中身の例。セクションは実装済みの機能の分だけ入る（未実装の機能のキーは無い）。 */
/**
 * 外部で算定した排出量（R2-13）。OGT の採用値（Scope 1 の CO2）を補う CH4・N2O（架空のコンサルタントの算定）。
 * 根拠文書は fictionalEvidence の 1 件目。
 */
export const fictionalExternalEmissions: SsbjExternalEmissionSnapshot[] = [
  {
    id: '5b1f0000-1111-4000-8000-000000000501',
    scope: 1,
    scope3CategoryId: null,
    scope2Basis: null,
    gases: ['CH4', 'N2O'],
    value: '1.250',
    unit: 't-CO2e',
    period: { startDate: '2024-04-01', endDate: '2025-03-31' },
    calculatedBy: '架空環境コンサルティング株式会社',
    calculationMethod: '燃料の使用量に排出係数と GWP（AR6）を掛けて算定（架空）',
    evidenceId: '5b1f0000-1111-4000-8000-000000000201',
    evidenceTitle: '取締役会議事録（架空）',
    confirmedByUserId: FICTIONAL_USER_ID,
    confirmedByName: '環境 太郎',
    confirmedAt: '2025-06-02T00:00:00.000Z',
    internalNote: '算定書の原本は経営企画部が保管（架空）',
  },
];

export const fictionalSnapshot: SsbjReportSnapshotV1 = {
  schemaVersion: 1,
  report: {
    ...fictionalReportBasicInfo,
    fiscalYearLabel: FICTIONAL_FISCAL_YEAR.label,
    periodStart: FICTIONAL_FISCAL_YEAR.startDate,
    periodEnd: FICTIONAL_FISCAL_YEAR.endDate,
  },
  sections: {
    risks_opportunities: fictionalRisksOpportunities,
    time_horizons: fictionalTimeHorizonDefinitions,
    evidence: fictionalEvidence,
    ghg: fictionalGhgAdoption,
    narratives: fictionalNarratives,
    judgements: fictionalJudgements,
    external_emissions: fictionalExternalEmissions,
  },
};

export const fictionalVersion: SsbjReportVersion = {
  id: FICTIONAL_VERSION_ID,
  reportId: FICTIONAL_REPORT_ID,
  versionNumber: 1,
  snapshot: fictionalSnapshot,
  basedOnDraftRevision: 3,
  sourceVersionId: null,
  note: '初回の社内確認用',
  createdBy: FICTIONAL_USER_ID,
  createdAt: '2025-06-03T03:00:00.000Z',
};

/** 基本情報に後から追加した任意項目（親会社・持分比率・測定アプローチ・業種）。これより前の保存版にはキーが無い。 */
export const LATER_ADDED_BASIC_INFO_KEYS = [
  'parentCompanyName',
  'parentRelationship',
  'ownershipPercentage',
  'measurementApproach',
  'industryCode',
] as const satisfies readonly (keyof SsbjReportBasicInfo)[];

/**
 * 任意項目を追加する前の形式で保存された版の例。report から LATER_ADDED_BASIC_INFO_KEYS のキーが欠けている
 * （値が null なのではなく、キーそのものが無い）。保存版は作成後に書き換えないため、この形のまま読まれる。
 */
export const fictionalVersionBeforeBasicInfoAdditions: SsbjReportVersion = (() => {
  const report: Record<string, unknown> = { ...fictionalSnapshot.report };
  for (const key of LATER_ADDED_BASIC_INFO_KEYS) delete report[key];
  return {
    ...fictionalVersion,
    snapshot: { ...fictionalSnapshot, report: report as SsbjReportSnapshotV1['report'] },
  };
})();

/**
 * リスク・機会にリスクの種類（riskType）を追加する前の形式で保存された版の例。
 * risks_opportunities の各要素から riskType のキーが欠けている（キーそのものが無い）。
 */
export const fictionalVersionBeforeRiskType: SsbjReportVersion = {
  ...fictionalVersion,
  snapshot: {
    ...fictionalSnapshot,
    sections: {
      ...fictionalSnapshot.sections,
      risks_opportunities: fictionalRisksOpportunities.map(item => {
        const legacy: Record<string, unknown> = { ...item };
        delete legacy.riskType;
        return legacy as SsbjRiskOpportunity;
      }),
    },
  },
};
