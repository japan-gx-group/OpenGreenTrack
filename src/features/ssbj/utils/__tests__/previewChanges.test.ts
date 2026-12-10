import { describe, expect, it } from 'vitest';
import {
  FICTIONAL_SUPPLIER_ID,
  fictionalEvidence,
  fictionalExternalEmissions,
  fictionalGhgAdoption,
  fictionalJudgements,
  fictionalNarratives,
  fictionalReductionTarget,
  fictionalRisksOpportunities,
  fictionalSnapshot,
} from '../../__fixtures__/fictionalReport';
import type { SsbjReportSnapshotV1, SsbjSnapshotSections } from '../../types';
import { ssbjPreviewChangedKeys, ssbjWorkingChangedKeys } from '../previewChanges';
import { SSBJ_PREVIEW_KEYS } from '../previewTarget';
import { ogtValueKey } from '../ogtValue';
import { diffSsbjSnapshots } from '../versionDiff';

const withSections = (sections: Partial<SsbjSnapshotSections>, base: SsbjReportSnapshotV1 = fictionalSnapshot): SsbjReportSnapshotV1 => ({
  ...base,
  sections: { ...base.sections, ...sections },
});

const RISK = fictionalRisksOpportunities[0];
const EXTERNAL = fictionalExternalEmissions[0];
const EVIDENCE = fictionalEvidence[0];
const JUDGEMENT = fictionalJudgements[0];
const SCOPE1 = fictionalGhgAdoption.values.find(value => value.scope === 1)!;

describe('ssbjPreviewChangedKeys', () => {
  it('同じ内容なら、変わった項目は無い', () => {
    expect([...ssbjPreviewChangedKeys(diffSsbjSnapshots(fictionalSnapshot, fictionalSnapshot))]).toEqual([]);
  });

  it('文章・リスク・判断・外部算定値・根拠・GHG・基本情報の変更を、プレビューの項目のキーにする', () => {
    const after: SsbjReportSnapshotV1 = {
      ...withSections({
        narratives: fictionalNarratives.map(narrative => narrative.itemId === 'governance.oversight_body'
          ? { ...narrative, text: { ...narrative.text, disclosure: { state: 'answered', value: '書き換えた文章。' } } }
          : narrative),
        risks_opportunities: fictionalRisksOpportunities.map(item => item.id === RISK.id ? { ...item, title: '名前を変えたリスク' } : item),
        judgements: fictionalJudgements.map(item => item.requirementId === JUDGEMENT.requirementId ? { ...item, materiality: 'not_material' } : item),
        external_emissions: fictionalExternalEmissions.map(item => item.id === EXTERNAL.id ? { ...item, value: '99.000' } : item),
        evidence: fictionalEvidence.map(item => item.id === EVIDENCE.id ? { ...item, ownerDepartment: '別の部署' } : item),
        ghg: {
          ...fictionalGhgAdoption,
          values: fictionalGhgAdoption.values.map(value => value === SCOPE1 ? { ...value, value: { state: 'answered', value: '1.000' } } : value),
          supplierReferences: fictionalGhgAdoption.supplierReferences.map(item => ({ ...item, emissions: '1.000' })),
        },
      }),
      report: { ...fictionalSnapshot.report, title: '新しいレポート名' },
    };
    const keys = ssbjPreviewChangedKeys(diffSsbjSnapshots(fictionalSnapshot, after));
    expect([...keys].sort()).toEqual([
      SSBJ_PREVIEW_KEYS.evidence(EVIDENCE.id),
      SSBJ_PREVIEW_KEYS.external(EXTERNAL.id),
      SSBJ_PREVIEW_KEYS.ghg,
      SSBJ_PREVIEW_KEYS.ghgValue(ogtValueKey(SCOPE1)),
      SSBJ_PREVIEW_KEYS.ghgSupplier(1, FICTIONAL_SUPPLIER_ID),
      SSBJ_PREVIEW_KEYS.judgement(JUDGEMENT.requirementId),
      SSBJ_PREVIEW_KEYS.narrative('governance.oversight_body'),
      SSBJ_PREVIEW_KEYS.report,
      SSBJ_PREVIEW_KEYS.risk(RISK.id),
    ].sort());
  });

  it('保存版から消えた項目は、その欄のキーも入れる（欄の見出しで知らせる）', () => {
    const after = withSections({
      risks_opportunities: fictionalRisksOpportunities.filter(item => item.id !== RISK.id),
      external_emissions: [],
      evidence: fictionalEvidence.filter(item => item.id !== EVIDENCE.id),
    });
    const keys = ssbjPreviewChangedKeys(diffSsbjSnapshots(fictionalSnapshot, after));
    expect(keys.has(SSBJ_PREVIEW_KEYS.risksOpportunities)).toBe(true);
    expect(keys.has(SSBJ_PREVIEW_KEYS.externalEmissions)).toBe(true);
    expect(keys.has(SSBJ_PREVIEW_KEYS.evidenceSection)).toBe(true);
  });

  it('時間軸の定義・内部メモだけの変更も、変わった項目にする', () => {
    const after = withSections({
      time_horizons: { ...fictionalSnapshot.sections.time_horizons!, internalNote: '内部メモだけ直した。' },
      narratives: fictionalNarratives.map(narrative => narrative.itemId === 'governance.oversight_body'
        ? { ...narrative, text: { ...narrative.text, internalNote: '内部メモだけ直した。' } }
        : narrative),
    });
    const keys = ssbjPreviewChangedKeys(diffSsbjSnapshots(fictionalSnapshot, after));
    expect([...keys].sort()).toEqual([SSBJ_PREVIEW_KEYS.narrative('governance.oversight_body'), SSBJ_PREVIEW_KEYS.timeHorizons].sort());
  });
});

describe('ssbjWorkingChangedKeys', () => {
  it('直近の保存版と同じなら、変わった項目は無い', () => {
    expect([...ssbjWorkingChangedKeys(fictionalSnapshot, fictionalSnapshot)]).toEqual([]);
  });

  it('保存版がまだ無ければ空と比べ、入力したところをすべて変わったものにする', () => {
    const keys = ssbjWorkingChangedKeys(null, fictionalSnapshot);
    expect(keys.has(SSBJ_PREVIEW_KEYS.report)).toBe(true);
    for (const item of fictionalRisksOpportunities) expect(keys.has(SSBJ_PREVIEW_KEYS.risk(item.id))).toBe(true);
    for (const item of fictionalExternalEmissions) expect(keys.has(SSBJ_PREVIEW_KEYS.external(item.id))).toBe(true);
    for (const item of fictionalEvidence) expect(keys.has(SSBJ_PREVIEW_KEYS.evidence(item.id))).toBe(true);
    for (const item of fictionalJudgements) expect(keys.has(SSBJ_PREVIEW_KEYS.judgement(item.requirementId))).toBe(true);
    expect(keys.has(SSBJ_PREVIEW_KEYS.narrative('governance.oversight_body'))).toBe(true);
    expect(keys.has(SSBJ_PREVIEW_KEYS.timeHorizons)).toBe(true);
    expect(keys.has(SSBJ_PREVIEW_KEYS.ghgValue(ogtValueKey(SCOPE1)))).toBe(true);
    expect(keys.has(SSBJ_PREVIEW_KEYS.reductionTarget)).toBe(true);
    // 保存版が無いときに消えた項目は無いので、欄のキーは入れない。
    expect(keys.has(SSBJ_PREVIEW_KEYS.risksOpportunities)).toBe(false);
  });

  it('保存版に無い欄（その機能ができる前の保存版）は、空だったものとして比べる', () => {
    const sections = { ...fictionalSnapshot.sections };
    delete sections.external_emissions;
    const older: SsbjReportSnapshotV1 = { ...fictionalSnapshot, sections };
    const keys = ssbjWorkingChangedKeys(older, fictionalSnapshot);
    expect([...keys]).toEqual(fictionalExternalEmissions.map(item => SSBJ_PREVIEW_KEYS.external(item.id)));
  });

  it('削減目標は、採用した時点の内容が変わったときだけ変わったものにする（キーの並びの違いは無視する）', () => {
    const reordered = Object.fromEntries(Object.entries(fictionalReductionTarget).reverse()) as typeof fictionalReductionTarget;
    const same = withSections({ ghg: { ...fictionalGhgAdoption, reductionTarget: reordered } });
    expect(ssbjWorkingChangedKeys(fictionalSnapshot, same).has(SSBJ_PREVIEW_KEYS.reductionTarget)).toBe(false);

    const changed = withSections({ ghg: { ...fictionalGhgAdoption, reductionTarget: { status: 'not_set' } } });
    expect([...ssbjWorkingChangedKeys(fictionalSnapshot, changed)]).toEqual([SSBJ_PREVIEW_KEYS.reductionTarget]);
  });
});
