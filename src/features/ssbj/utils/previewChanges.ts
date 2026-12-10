// 2 画面エディタの右のプレビューで、直近の保存版から変わった項目を青く示すための、変わった項目のキー（utils/previewTarget.ts）の集合。
// 比べ方は保存履歴の「版を比べる」と同じ diffSsbjSnapshots（utils/versionDiff.ts）。前＝直近の保存版、後＝プレビューに描いている
// 作業中の内容（左で入力中・未保存の文章も含む）。内部メモ・内部記録だけが変わった項目も変わったものとして数える。
// - 保存版がまだ無ければ、空の内容と比べる（入力した所がすべて変わったものになる）。
// - 保存版に無い欄（その機能ができる前の保存版）は、その欄が空だったものとして比べる（比べられない欄を黙って飛ばさず、入力した所を青く示すため）。
// - 削減目標は diffSsbjSnapshots が比べないので、ここで採用した時点の内容をそのまま比べる。

import type { SsbjReportRecord, SsbjReportSnapshotV1, SsbjSnapshotSections } from '../types';
import { SSBJ_PREVIEW_KEYS } from './previewTarget';
import { EMPTY_SSBJ_TIME_HORIZON_DEFINITIONS } from './timeHorizons';
import { SSBJ_VERSION_DIFF_GROUPS, diffSsbjSnapshots, type SsbjVersionDiff } from './versionDiff';

const GROUPS = SSBJ_VERSION_DIFF_GROUPS;

/** 差分の変わった項目を、プレビューの項目のキーにする。保存版から消えた項目は、その欄のキーも入れる（欄の見出しで知らせる）。 */
export const ssbjPreviewChangedKeys = (diff: SsbjVersionDiff): Set<string> => {
  const keys = new Set<string>();
  for (const change of diff.changes) {
    const prefix = `${change.group}:`;
    const id = change.key.startsWith(prefix) ? change.key.slice(prefix.length) : null;
    const removed = change.status === 'removed';
    switch (change.group) {
      case GROUPS.report:
        keys.add(SSBJ_PREVIEW_KEYS.report);
        break;
      case GROUPS.narratives:
        if (id !== null) keys.add(SSBJ_PREVIEW_KEYS.narrative(id));
        break;
      case GROUPS.risks_opportunities:
        if (id !== null) keys.add(SSBJ_PREVIEW_KEYS.risk(id));
        if (removed) keys.add(SSBJ_PREVIEW_KEYS.risksOpportunities);
        break;
      case GROUPS.time_horizons:
        keys.add(SSBJ_PREVIEW_KEYS.timeHorizons);
        break;
      case GROUPS.judgements:
        if (id !== null) keys.add(SSBJ_PREVIEW_KEYS.judgement(id));
        break;
      case GROUPS.ghg:
        keys.add(SSBJ_PREVIEW_KEYS.ghg);
        if (id !== null) keys.add(SSBJ_PREVIEW_KEYS.ghgValue(id));
        break;
      case GROUPS.suppliers:
        keys.add(SSBJ_PREVIEW_KEYS.ghg);
        // 差分の項目のキーは「カテゴリ:サプライヤー」。SSBJ_PREVIEW_KEYS.ghgSupplier と同じ形にする。
        if (id !== null) keys.add(`ghg_supplier:${id}`);
        break;
      case GROUPS.external_emissions:
        if (id !== null) keys.add(SSBJ_PREVIEW_KEYS.external(id));
        if (removed) keys.add(SSBJ_PREVIEW_KEYS.externalEmissions);
        break;
      case GROUPS.evidence:
        if (id !== null) keys.add(SSBJ_PREVIEW_KEYS.evidence(id));
        if (removed) keys.add(SSBJ_PREVIEW_KEYS.evidenceSection);
        break;
      default:
        break;
    }
  }
  return keys;
};

/** 保存版がまだ無いときに比べる、空の基本情報（任意項目は未入力、必須項目は空の文字列）。 */
const EMPTY_REPORT: SsbjReportRecord = {
  id: '',
  organizationId: '',
  fiscalYearId: '',
  title: '',
  purpose: null,
  reportingScope: null,
  standardVersion: null,
  parentCompanyName: null,
  parentRelationship: null,
  ownershipPercentage: null,
  measurementApproach: null,
  industryCode: null,
  createdAt: '',
  updatedAt: '',
  fiscalYearLabel: '',
  periodStart: '',
  periodEnd: '',
};

/** 空の欄（入力も採用もしていない）。 */
const EMPTY_SECTIONS: SsbjSnapshotSections = {
  risks_opportunities: [],
  time_horizons: EMPTY_SSBJ_TIME_HORIZON_DEFINITIONS,
  evidence: [],
  ghg: null,
  narratives: [],
  judgements: [],
  external_emissions: [],
};

/** 比べる前の内容。保存版が無ければ空、保存版に無い欄は（作業中の内容にあれば）空の欄で補う。 */
const baselineOf = (latest: SsbjReportSnapshotV1 | null, working: SsbjReportSnapshotV1): SsbjReportSnapshotV1 => {
  const base: SsbjReportSnapshotV1 = latest ?? { schemaVersion: 1, report: EMPTY_REPORT, sections: {} };
  const sections: Partial<SsbjSnapshotSections> = { ...base.sections };
  for (const key of Object.keys(working.sections) as (keyof SsbjSnapshotSections)[]) {
    if (sections[key] === undefined) Object.assign(sections, { [key]: EMPTY_SECTIONS[key] });
  }
  return { ...base, sections };
};

/** キーの順に依らない比較用の文字列（保存版は DB の jsonb から読むので、キーの並びが作業中の内容と違うことがある）。 */
const canonicalJson = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'undefined';
};

/**
 * 直近の保存版（latest。まだ無ければ null）から、作業中の内容（working）で変わった項目のキー。
 * 2 画面エディタの右のプレビューだけが使う（プレビュー画面・印刷ビュー・保存版の表示では印を出さない）。
 */
export const ssbjWorkingChangedKeys = (latest: SsbjReportSnapshotV1 | null, working: SsbjReportSnapshotV1): Set<string> => {
  const before = baselineOf(latest, working);
  const keys = ssbjPreviewChangedKeys(diffSsbjSnapshots(before, working));
  if (canonicalJson(before.sections.ghg?.reductionTarget) !== canonicalJson(working.sections.ghg?.reductionTarget)) {
    keys.add(SSBJ_PREVIEW_KEYS.reductionTarget);
  }
  return keys;
};
