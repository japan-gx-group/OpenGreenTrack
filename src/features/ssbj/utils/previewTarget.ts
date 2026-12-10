// 2 画面エディタの右のプレビューの項目の目印（キー）と、そのキーの項目を入力する画面・移り先の URL。
// プレビューの項目に data-ssbj-preview-target="<キー>" を付け、押されたらキーから入力する画面を決める。
// 今いる画面の項目なら左のその行・カードへ移り、ほかの画面の項目なら「/ssbj/<レポート>/<画面>#<アンカー>」へ移る
// （移った先は useSsbjHashTarget がそのアンカーまで動かす）。変わった項目の印（utils/previewChanges.ts）も同じキーで表す。

import { ssbjNarrativeAnchorId } from './narrative';

/** プレビューの項目に付ける目印の属性（値は項目のキー）。 */
export const SSBJ_PREVIEW_TARGET_ATTRIBUTE = 'data-ssbj-preview-target';

/**
 * プレビューの項目のキー。区切りの「:」の前が項目の種類。種類だけのキー（report・ghg など）は欄全体を表す。
 * risks_opportunities・external_emissions・evidence は、保存版にあって作業中の内容から消えた項目がある欄の印にだけ使う。
 */
export const SSBJ_PREVIEW_KEYS = {
  report: 'report',
  narrative: (itemId: string) => `narrative:${itemId}`,
  risk: (id: string) => `risk:${id}`,
  risksOpportunities: 'risks_opportunities',
  timeHorizons: 'time_horizons',
  judgement: (requirementId: string) => `judgement:${requirementId}`,
  ghg: 'ghg',
  /** OGT の採用値の 1 行（valueKey は utils/ogtValue.ts の ogtValueKey）。 */
  ghgValue: (valueKey: string) => `ghg:${valueKey}`,
  /** サプライヤー別排出量の 1 行（保存版の差分の項目のキーと同じく「カテゴリ:サプライヤー」）。 */
  ghgSupplier: (scope3CategoryId: number | string, supplierId: string) => `ghg_supplier:${scope3CategoryId}:${supplierId}`,
  reductionTarget: 'reduction_target',
  external: (id: string) => `external:${id}`,
  externalEmissions: 'external_emissions',
  evidence: (id: string) => `evidence:${id}`,
  evidenceSection: 'evidence',
} as const;

/** 項目を入力する画面。overview はレポートの詳細（基本情報）。 */
export type SsbjEditorScreen = 'overview' | 'narratives' | 'risks' | 'judgements' | 'ghg' | 'external' | 'evidence';

/** 画面のレポート配下のパス（詳細は空）。 */
const SCREEN_PATHS: Record<SsbjEditorScreen, string> = {
  overview: '',
  narratives: 'narratives',
  risks: 'risks',
  judgements: 'judgements',
  ghg: 'ghg',
  external: 'external',
  evidence: 'evidence',
};

/** キーの種類 → 入力する画面。OGT の値・削減目標は GHG の画面、時間軸の定義はリスク・機会の画面、基本情報は詳細。 */
const SCREEN_OF_KIND: Record<string, SsbjEditorScreen> = {
  report: 'overview',
  narrative: 'narratives',
  risk: 'risks',
  risks_opportunities: 'risks',
  time_horizons: 'risks',
  judgement: 'judgements',
  ghg: 'ghg',
  ghg_supplier: 'ghg',
  reduction_target: 'ghg',
  external: 'external',
  external_emissions: 'external',
  evidence: 'evidence',
};

const kindOf = (key: string): string => {
  const colon = key.indexOf(':');
  return colon < 0 ? key : key.slice(0, colon);
};

/** キーの項目を入力する画面。知らないキーは null。 */
export const ssbjPreviewTargetScreen = (key: string): SsbjEditorScreen | null => SCREEN_OF_KIND[kindOf(key)] ?? null;

/**
 * 欄全体のキーの、入力する画面でのアンカー。「機能を調べる」（utils/featureGuide.ts）が移る先と同じ要素の ID を使う
 * （1 つの要素に ID は 1 つなので、同じ欄へは同じ ID で移る）。
 */
const SECTION_ANCHORS: Record<string, string> = {
  [SSBJ_PREVIEW_KEYS.report]: 'ssbj-basic-info',
  [SSBJ_PREVIEW_KEYS.timeHorizons]: 'ssbj-time-horizons',
  [SSBJ_PREVIEW_KEYS.ghg]: 'ssbj-ogt-adoption',
  [SSBJ_PREVIEW_KEYS.reductionTarget]: 'ssbj-reduction-target',
};

/**
 * キーの項目の、入力する画面でのアンカー（要素の ID）。文章は文章の画面の既存のアンカー（utils/narrative.ts）、
 * 欄全体は「機能を調べる」と同じアンカー。それ以外（1 件ずつの行・カード）は、URL の # でそのまま扱えるよう、
 * 英数字・「_」・「-」以外を「-」にする。
 */
export const ssbjPreviewAnchorId = (key: string): string => {
  const kind = kindOf(key);
  if (kind === 'narrative') return ssbjNarrativeAnchorId(key.slice(kind.length + 1) as Parameters<typeof ssbjNarrativeAnchorId>[0]);
  return SECTION_ANCHORS[key] ?? `ssbj-target-${key.replace(/[^A-Za-z0-9_-]/g, '-')}`;
};

/** キーの項目を入力する画面へ移る URL（アンカー付き）。知らないキーは null。 */
export const ssbjPreviewTargetPath = (reportId: string, key: string): string | null => {
  const screen = ssbjPreviewTargetScreen(key);
  if (!screen) return null;
  const path = SCREEN_PATHS[screen];
  return `/ssbj/${encodeURIComponent(reportId)}${path ? `/${path}` : ''}#${ssbjPreviewAnchorId(key)}`;
};

/** 文章の項目のキーなら項目 ID、そうでなければ null。 */
export const ssbjNarrativeItemIdOfKey = (key: string | null): string | null =>
  key !== null && kindOf(key) === 'narrative' ? key.slice('narrative:'.length) : null;
