import { describe, expect, it } from 'vitest';
import {
  SSBJ_PREVIEW_KEYS,
  ssbjNarrativeItemIdOfKey,
  ssbjPreviewAnchorId,
  ssbjPreviewTargetPath,
  ssbjPreviewTargetScreen,
} from '../previewTarget';

const REPORT_ID = '5b1f0000-0000-4000-8000-000000000003';
const RISK_ID = '5b1f0000-0000-4000-8000-000000000101';

describe('ssbjPreviewTargetScreen', () => {
  it('項目のキーから、その項目を入力する画面を決める（OGT の値・削減目標は GHG、時間軸はリスク・機会、基本情報は詳細）', () => {
    expect(ssbjPreviewTargetScreen(SSBJ_PREVIEW_KEYS.narrative('governance.oversight_body'))).toBe('narratives');
    expect(ssbjPreviewTargetScreen(SSBJ_PREVIEW_KEYS.risk(RISK_ID))).toBe('risks');
    expect(ssbjPreviewTargetScreen(SSBJ_PREVIEW_KEYS.timeHorizons)).toBe('risks');
    expect(ssbjPreviewTargetScreen(SSBJ_PREVIEW_KEYS.judgement('REQ-GEN-001'))).toBe('judgements');
    expect(ssbjPreviewTargetScreen(SSBJ_PREVIEW_KEYS.ghg)).toBe('ghg');
    expect(ssbjPreviewTargetScreen(SSBJ_PREVIEW_KEYS.ghgValue('scope3.category1'))).toBe('ghg');
    expect(ssbjPreviewTargetScreen(SSBJ_PREVIEW_KEYS.reductionTarget)).toBe('ghg');
    expect(ssbjPreviewTargetScreen(SSBJ_PREVIEW_KEYS.external('e-1'))).toBe('external');
    expect(ssbjPreviewTargetScreen(SSBJ_PREVIEW_KEYS.evidence('d-1'))).toBe('evidence');
    expect(ssbjPreviewTargetScreen(SSBJ_PREVIEW_KEYS.report)).toBe('overview');
    expect(ssbjPreviewTargetScreen('unknown:1')).toBeNull();
  });
});

describe('ssbjPreviewTargetPath / ssbjPreviewAnchorId', () => {
  it('入力する画面の、その項目のアンカーへの URL にする（# でそのまま扱える ID）', () => {
    expect(ssbjPreviewTargetPath(REPORT_ID, SSBJ_PREVIEW_KEYS.risk(RISK_ID)))
      .toBe(`/ssbj/${REPORT_ID}/risks#ssbj-target-risk-${RISK_ID}`);
    expect(ssbjPreviewTargetPath(REPORT_ID, SSBJ_PREVIEW_KEYS.report)).toBe(`/ssbj/${REPORT_ID}#ssbj-basic-info`);
    expect(ssbjPreviewTargetPath(REPORT_ID, SSBJ_PREVIEW_KEYS.reductionTarget)).toBe(`/ssbj/${REPORT_ID}/ghg#ssbj-reduction-target`);
    expect(ssbjPreviewTargetPath(REPORT_ID, 'unknown:1')).toBeNull();
    expect(ssbjPreviewAnchorId(SSBJ_PREVIEW_KEYS.judgement('REQ-GEN-001'))).toBe('ssbj-target-judgement-REQ-GEN-001');
  });

  it('文章の項目は、文章の画面にある既存のアンカーを使う', () => {
    expect(ssbjPreviewTargetPath(REPORT_ID, SSBJ_PREVIEW_KEYS.narrative('governance.oversight_body')))
      .toBe(`/ssbj/${REPORT_ID}/narratives#ssbj-narrative-governance-oversight_body`);
  });
});

describe('ssbjNarrativeItemIdOfKey', () => {
  it('文章の項目のキーだけ項目 ID を返す', () => {
    expect(ssbjNarrativeItemIdOfKey('narrative:governance.oversight_body')).toBe('governance.oversight_body');
    expect(ssbjNarrativeItemIdOfKey(SSBJ_PREVIEW_KEYS.risk(RISK_ID))).toBeNull();
    expect(ssbjNarrativeItemIdOfKey(null)).toBeNull();
  });
});
