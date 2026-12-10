// @vitest-environment jsdom
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { click, keyDown, render, type RenderResult } from '@/lib/testing/render';
import {
  FICTIONAL_DRAFT_REVIEW,
  fictionalJudgements,
  fictionalReportBasicInfo,
  fictionalRisksOpportunities,
  fictionalSnapshot,
} from '../../__fixtures__/fictionalReport';

// SSBJ 該当性・重要性の判断画面: マスターの全要求の表示（判断の無い要求は未確認）、件数と絞り込み、
// 編集ダイアログからの保存（検証・一覧への反映）、Not Found を検証する。Supabase を呼ぶ I/O だけをモックする。

// 右のプレビューから別の画面へ移る（router.push）ため、App Router の外で描くテストでは移動だけを差し替える。
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('../../services/reportService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/reportService')>()), getSsbjReport: vi.fn(),
}));
// 右のプレビューの土台（作業中の内容）。読めないときはプレビューにエラーを出すだけなので、使うテストでだけ値を返す。
vi.mock('../../services/previewService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/previewService')>()), getSsbjWorkingPreview: vi.fn(),
}));
vi.mock('../../services/judgementService', () => ({
  listSsbjJudgements: vi.fn(), saveSsbjJudgement: vi.fn(), saveSsbjJudgementQuickChange: vi.fn(),
}));
vi.mock('../../services/riskOpportunityService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/riskOpportunityService')>()), listSsbjRisksOpportunities: vi.fn(),
}));


// SSBJ のロールは、既定で入力担当として操作する（編集の操作を出す）。
vi.mock('../../services/memberRoleService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/memberRoleService')>()),
  getMySsbjRole: vi.fn(async () => 'editor'),
}));
import { listSsbjJudgements, saveSsbjJudgement, saveSsbjJudgementQuickChange } from '../../services/judgementService';
import { getMySsbjRole } from '../../services/memberRoleService';
import { getSsbjWorkingPreview } from '../../services/previewService';
import { getSsbjReport } from '../../services/reportService';
import { listSsbjRisksOpportunities } from '../../services/riskOpportunityService';
import { SSBJ_REQUIREMENTS, findSsbjRequirement, formatRequirementReferences } from '../../utils/requirementMaster';
import type { SsbjRequirementId } from '../../types';
import { SsbjEditConflictError } from '../../utils/writeError';
import { SsbjJudgements } from '../SsbjJudgements.client';

const report = { ...fictionalReportBasicInfo, fiscalYearLabel: '2024年度',
  periodStart: '2024-04-01', periodEnd: '2025-03-31', draftRevision: 1, basicInfoRevision: 0, review: FICTIONAL_DRAFT_REVIEW };
// 読み込んだ行の更新日時（一覧から保存するときの競合検知の条件）。保存のたびに進める。
const LOADED_AT = '2025-06-01T00:00:00.000000+00:00';
const SAVED_AT = '2025-06-02T00:00:00.000000+00:00';
const JUDGEMENTS = fictionalJudgements.map(judgement => ({ ...judgement, updatedAt: LOADED_AT }));
const RISKS = fictionalRisksOpportunities.map(item => ({ ...item, updatedAt: LOADED_AT }));
let rendered: RenderResult | null = null;
const flush = async () => { await act(async () => { await Promise.resolve(); }); };
const settle = async () => { for (let i = 0; i < 4; i += 1) await flush(); };

/** React の onChange を発火させる（ネイティブの setter で値を入れてからイベントを流す）。 */
const setSelectValue = (select: HTMLSelectElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
};

const setTextareaValue = (textarea: HTMLTextAreaElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(textarea, value);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

const rows = () => Array.from(document.querySelectorAll<HTMLElement>('[data-testid="ssbj-judgement-row"]'));
// 画面には要求 ID を出さないため、行は data-requirement-id で探し、読み上げの名前は項番号で探す。
const rowOf = (requirementId: string) => {
  const row = rows().find(element => element.dataset.requirementId === requirementId);
  if (!row) throw new Error(`要求「${requirementId}」の行が見つかりません`);
  return row;
};
/** 要求の項番号（一覧の選択欄・チェックの読み上げの名前に使う。例「一般基準 9(4)」）。 */
const refOf = (requirementId: string) => formatRequirementReferences(findSsbjRequirement(requirementId as SsbjRequirementId)!);
const buttonIn = (root: ParentNode, text: string) => {
  const button = Array.from(root.querySelectorAll('button')).find(element => element.textContent?.trim().endsWith(text));
  if (!button) throw new Error(`ボタン「${text}」が見つかりません`);
  return button;
};
const dialog = (): HTMLElement => {
  const element = document.querySelector<HTMLElement>('[role="dialog"]');
  if (!element) throw new Error('ダイアログが開いていません');
  return element;
};
const selectLabeled = (label: string): HTMLSelectElement => {
  const labelElement = Array.from(dialog().querySelectorAll('label')).find(element => element.textContent === label);
  const select = labelElement && dialog().querySelector<HTMLSelectElement>(`#${CSS.escape(labelElement.htmlFor)}`);
  if (!select) throw new Error(`選択欄「${label}」が見つかりません`);
  return select;
};

beforeEach(() => {
  vi.mocked(getSsbjWorkingPreview).mockRejectedValue(new Error('プレビューの取得に失敗しました'));
  vi.mocked(getSsbjReport).mockResolvedValue(report);
  vi.mocked(listSsbjJudgements).mockResolvedValue(JUDGEMENTS);
  vi.mocked(listSsbjRisksOpportunities).mockResolvedValue(RISKS);
  vi.mocked(saveSsbjJudgement).mockImplementation(async (_report, judgement) => ({ ...judgement, updatedAt: SAVED_AT }));
  vi.mocked(saveSsbjJudgementQuickChange).mockImplementation(async (_report, _savedAt, judgement) => ({ ...judgement, updatedAt: SAVED_AT }));
});
afterEach(() => { rendered?.unmount(); rendered = null; vi.clearAllMocks(); });

describe('SsbjJudgements', () => {
  it('マスターの全要求を並べ、判断の無い要求は未確認、記録した判断と説明を出す', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    expect(rows()).toHaveLength(SSBJ_REQUIREMENTS.length);
    expect(rowOf('REQ-CLM-020').textContent).toContain('経過措置を適用');
    expect(rowOf('REQ-CLM-020').textContent).toContain('スコープ 3 のカテゴリー別の内訳を開示していない');
    expect(rowOf('REQ-APP-002').textContent).toContain('その旨の説明が未入力');
    expect(rowOf('REQ-GEN-002').textContent).toContain('未確認');
    // 記録のある 5 件のうち、REQ-APP-002（記載しない旨の説明が未入力）と REQ-GEN-001（根拠が未入力）が要確認、残り 3 件が判断済み。
    expect(document.querySelector('[data-testid="ssbj-judgement-status-count"]')?.textContent)
      .toContain(`未判断 ${SSBJ_REQUIREMENTS.length - 5} 件 / 要確認 2 件 / 判断済み 3 件`);
    expect(rowOf('REQ-GEN-001').textContent).toContain('根拠が未入力');
  });

  it('件数・絞り込みの帯は、md 以上で固定した上のバーとタブのすぐ下に付いてくる', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    const toolbar = document.querySelector('[data-testid="ssbj-judgement-toolbar"]')!;
    expect(toolbar.classList).toContain('md:sticky');
    expect(toolbar.classList).toContain('md:top-(--ssbj-sticky-top,0px)');
  });

  it('要求 ID は画面の文字にも読み上げの名前にも出さず、要求は項番号で見分ける', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    expect(rowOf('REQ-GEN-001').textContent).toContain('一般基準 9(1)');
    expect(rowOf('REQ-GEN-002').querySelector(`select[aria-label="${refOf('REQ-GEN-002')} の該当性"]`)).not.toBeNull();
    expect(document.body.textContent).not.toContain('REQ-');
    const labels = Array.from(document.querySelectorAll('[aria-label]')).map(element => element.getAttribute('aria-label') ?? '');
    expect(labels.filter(label => label.includes('REQ-'))).toEqual([]);
    click(buttonIn(rowOf('REQ-GEN-001'), '詳細'));
    await flush();
    expect(dialog().textContent).toContain('判断の編集（一般基準 9(1)）');
    expect(dialog().textContent).not.toContain('REQ-');
  });

  it('未判断・要確認・判断済み、リスク・機会に関連する要求で絞り込める', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    const filter = document.getElementById('ssbj-judgements-filter') as HTMLSelectElement;
    setSelectValue(filter, 'undecided');
    expect(rows()).toHaveLength(SSBJ_REQUIREMENTS.length - 5);
    setSelectValue(filter, 'needs_review');
    expect(rows().map(row => row.dataset.requirementId)).toEqual(['REQ-GEN-001', 'REQ-APP-002']);
    setSelectValue(filter, 'decided');
    expect(rows().map(row => row.dataset.requirementId).sort()).toEqual(['REQ-CLM-020', 'REQ-CLM-023', 'REQ-CLM-027']);
    setSelectValue(filter, 'all');
    expect(rows()).toHaveLength(SSBJ_REQUIREMENTS.length);
  });

  it('リスク・機会で関連付けたマスターの項目が答える要求に、そのリスク・機会を出す', async () => {
    vi.mocked(listSsbjRisksOpportunities).mockResolvedValue([
      { ...RISKS[0], linkTargets: ['strategy', 'strategy.business_model_impact'] },
    ]);
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    expect(rowOf('REQ-CLM-009').querySelector('[data-testid="ssbj-judgement-related-risks"]')?.textContent)
      .toContain(fictionalRisksOpportunities[0].title);
    setSelectValue(document.getElementById('ssbj-judgements-filter') as HTMLSelectElement, 'with_risks');
    expect(rows().map(row => row.dataset.requirementId)).toEqual(['REQ-GEN-007', 'REQ-CLM-009']);
  });

  it('一覧で該当性・重要性を続けて選ぶと、その都度保存し、記載しない理由・説明・根拠は変えない', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    const applicability = () => rowOf('REQ-GEN-002').querySelector<HTMLSelectElement>(`select[aria-label="${refOf('REQ-GEN-002')} の該当性"]`)!;
    const materiality = () => rowOf('REQ-GEN-002').querySelector<HTMLSelectElement>(`select[aria-label="${refOf('REQ-GEN-002')} の重要性"]`)!;
    await act(async () => { setSelectValue(applicability(), 'applicable'); });
    await settle();
    await act(async () => { setSelectValue(materiality(), 'material'); });
    await settle();
    expect(saveSsbjJudgementQuickChange).toHaveBeenCalledTimes(2);
    expect(saveSsbjJudgement).not.toHaveBeenCalled();
    // 行が無い要求は作る（null）。2 回目は 1 回目に作った行の更新日時を条件にする。
    expect(vi.mocked(saveSsbjJudgementQuickChange).mock.calls[0][1]).toBeNull();
    expect(vi.mocked(saveSsbjJudgementQuickChange).mock.calls[1][1]).toBe(SAVED_AT);
    expect(vi.mocked(saveSsbjJudgementQuickChange).mock.calls[1][2]).toMatchObject({
      requirementId: 'REQ-GEN-002', applicability: 'applicable', materiality: 'material', omissionReason: 'none',
      explanation: { disclosure: { state: 'unanswered' }, internalNote: null },
    });
    // 一覧の選択だけでは根拠が無いので、要確認のまま。
    expect(rowOf('REQ-GEN-002').textContent).toContain('要確認');
    expect(rowOf('REQ-GEN-002').textContent).toContain('根拠が未入力');

    await act(async () => { setSelectValue(rowOf('REQ-CLM-020').querySelector<HTMLSelectElement>(`select[aria-label="${refOf('REQ-CLM-020')} の重要性"]`)!, 'unconfirmed'); });
    await settle();
    expect(vi.mocked(saveSsbjJudgementQuickChange).mock.calls[2][1]).toBe(LOADED_AT);
    expect(vi.mocked(saveSsbjJudgementQuickChange).mock.calls[2][2]).toMatchObject({
      ...fictionalJudgements.find(judgement => judgement.requirementId === 'REQ-CLM-020')!, materiality: 'unconfirmed',
    });
  });

  it('一覧から保存しようとして、読込後に他の画面で保存されていたら、上書きせずに理由を出して最新を読み直す', async () => {
    vi.mocked(saveSsbjJudgementQuickChange).mockRejectedValueOnce(new SsbjEditConflictError());
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    expect(listSsbjJudgements).toHaveBeenCalledTimes(1);
    await act(async () => { setSelectValue(rowOf('REQ-CLM-020').querySelector<HTMLSelectElement>(`select[aria-label="${refOf('REQ-CLM-020')} の重要性"]`)!, 'unconfirmed'); });
    await settle();
    expect(rowOf('REQ-CLM-020').querySelector('[role="alert"]')?.textContent).toContain('他の画面で更新されました');
    expect(listSsbjJudgements).toHaveBeenCalledTimes(2);
    expect(rowOf('REQ-CLM-020').querySelector<HTMLSelectElement>(`select[aria-label="${refOf('REQ-CLM-020')} の重要性"]`)!.value).toBe('material');
  });

  it('一覧の選択でも詳細と同じ検証を通し、通らなければ保存せずに理由を出す', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    // REQ-CLM-027 は「重要性がない」を理由にしているので、重要性を「重要性あり」にはできない。
    await act(async () => { setSelectValue(rowOf('REQ-CLM-027').querySelector<HTMLSelectElement>(`select[aria-label="${refOf('REQ-CLM-027')} の重要性"]`)!, 'material'); });
    await settle();
    expect(saveSsbjJudgementQuickChange).not.toHaveBeenCalled();
    expect(rowOf('REQ-CLM-027').querySelector('[role="alert"]')?.textContent).toContain('「詳細」から直してください');
    expect(rowOf('REQ-CLM-027').querySelector<HTMLSelectElement>(`select[aria-label="${refOf('REQ-CLM-027')} の重要性"]`)!.value).toBe('not_material');
  });

  it('案内どおり「詳細」から直して保存すると、行の案内は消える', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    const materiality = () => rowOf('REQ-CLM-027').querySelector<HTMLSelectElement>(`select[aria-label="${refOf('REQ-CLM-027')} の重要性"]`)!;
    await act(async () => { setSelectValue(materiality(), 'material'); });
    await settle();
    expect(rowOf('REQ-CLM-027').querySelector('[role="alert"]')?.textContent).toContain('「詳細」から直してください');
    expect(materiality().getAttribute('aria-describedby')).toBe('ssbj-judgement-error-REQ-CLM-027');
    click(buttonIn(rowOf('REQ-CLM-027'), '詳細'));
    await flush();
    setSelectValue(selectLabeled('記載しない理由'), 'none');
    setSelectValue(selectLabeled('重要性'), 'material');
    await act(async () => { click(buttonIn(dialog(), '変更を保存')); });
    await settle();
    expect(saveSsbjJudgement).toHaveBeenCalledTimes(1);
    expect(materiality().value).toBe('material');
    expect(rowOf('REQ-CLM-027').querySelector('[role="alert"]')).toBeNull();
    expect(materiality().hasAttribute('aria-describedby')).toBe(false);
  });

  it('保存中も選択欄は無効にせず（フォーカスを外さない）、保存が終わるまで次の選択は受け付けない', async () => {
    let finish: () => void = () => {};
    vi.mocked(saveSsbjJudgementQuickChange).mockImplementationOnce((_report, _savedAt, judgement) =>
      new Promise(resolve => { finish = () => resolve({ ...judgement, updatedAt: SAVED_AT }); }));
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    const applicability = () => rowOf('REQ-GEN-002').querySelector<HTMLSelectElement>(`select[aria-label="${refOf('REQ-GEN-002')} の該当性"]`)!;
    await act(async () => { setSelectValue(applicability(), 'applicable'); });
    expect(applicability().disabled).toBe(false);
    expect(applicability().getAttribute('aria-busy')).toBe('true');
    expect(rowOf('REQ-GEN-002').querySelector('[role="status"]')?.textContent).toBe('保存中...');
    await act(async () => { setSelectValue(applicability(), 'not_applicable'); });
    expect(saveSsbjJudgementQuickChange).toHaveBeenCalledTimes(1);
    await act(async () => { finish(); });
    await settle();
    expect(applicability().value).toBe('applicable');
    expect(rowOf('REQ-GEN-002').querySelector('[role="status"]')).toBeNull();
  });

  it('閉じた選択欄で ↑↓ を押すと、値を変えずに選択肢の一覧を開く（途中の値を保存しない）', async () => {
    const showPicker = vi.fn();
    Object.defineProperty(window.HTMLSelectElement.prototype, 'showPicker', { value: showPicker, configurable: true });
    try {
      rendered = render(<SsbjJudgements reportId={report.id} />);
      await settle();
      const select = rowOf('REQ-GEN-002').querySelector<HTMLSelectElement>(`select[aria-label="${refOf('REQ-GEN-002')} の該当性"]`)!;
      const down = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
      act(() => { select.dispatchEvent(down); });
      expect(showPicker).toHaveBeenCalledTimes(1);
      expect(down.defaultPrevented).toBe(true);
      const altDown = new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true, cancelable: true });
      act(() => { select.dispatchEvent(altDown); });
      expect(showPicker).toHaveBeenCalledTimes(1);
      expect(saveSsbjJudgementQuickChange).not.toHaveBeenCalled();
    } finally {
      delete (window.HTMLSelectElement.prototype as { showPicker?: unknown }).showPicker;
    }
  });

  it('一覧で選んだ結果は、詳細を開くとそのまま出て、詳細で保存した結果は一覧に出る（同じ保存結果）', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    await act(async () => { setSelectValue(rowOf('REQ-GEN-002').querySelector<HTMLSelectElement>(`select[aria-label="${refOf('REQ-GEN-002')} の該当性"]`)!, 'not_applicable'); });
    await settle();
    click(buttonIn(rowOf('REQ-GEN-002'), '詳細'));
    await flush();
    expect(selectLabeled('該当性').value).toBe('not_applicable');
    setTextareaValue(dialog().querySelector<HTMLTextAreaElement>('textarea:not([aria-label])')!, '該当する体制が無い');
    await act(async () => { click(buttonIn(dialog(), '変更を保存')); });
    await settle();
    expect(saveSsbjJudgementQuickChange).toHaveBeenCalledTimes(1);
    expect(vi.mocked(saveSsbjJudgement).mock.calls[0][1]).toEqual({
      requirementId: 'REQ-GEN-002', applicability: 'not_applicable', materiality: 'unconfirmed', omissionReason: 'none',
      explanation: { disclosure: { state: 'unanswered' }, internalNote: '該当する体制が無い' },
    });
    expect(rowOf('REQ-GEN-002').querySelector<HTMLSelectElement>(`select[aria-label="${refOf('REQ-GEN-002')} の該当性"]`)!.value).toBe('not_applicable');
    expect(rowOf('REQ-GEN-002').textContent).toContain('判断済み');
  });

  it('詳細の「開示する説明」は状態を選ばなくても書け、書き始めると入力済みになる', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    click(buttonIn(rowOf('REQ-CLM-026'), '詳細'));
    await flush();
    const explanation = dialog().querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する説明"]')!;
    expect(explanation.disabled).toBe(false);
    setTextareaValue(explanation, '経過措置を適用している。');
    expect(selectLabeled('開示する説明の状態').value).toBe('answered');
    expect(explanation.value).toBe('経過措置を適用している。');
  });

  it('説明を書いてから「非該当」にしても前の説明を隠さず、続けて書いても前の説明が残る', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    click(buttonIn(rowOf('REQ-CLM-026'), '詳細'));
    await flush();
    const explanation = () => dialog().querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する説明"]')!;
    setTextareaValue(explanation(), '経過措置を適用している。');
    setSelectValue(selectLabeled('開示する説明の状態'), 'not_applicable');
    expect(explanation().value).toBe('経過措置を適用している。');
    expect(dialog().textContent).toContain('状態が「非該当」のため、この説明は保存されません。');
    // 欄に出ている前の説明の後ろに 1 文字打つ（前の説明は置き換わらない）。
    setTextareaValue(explanation(), '経過措置を適用している。追');
    expect(explanation().value).toBe('経過措置を適用している。追');
    expect(selectLabeled('開示する説明の状態').value).toBe('answered');
    expect(dialog().textContent).not.toContain('この説明は保存されません');
  });

  it('詳細の「保存して次の未判断・要確認へ」で、表示中の次の要求を開く', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    setSelectValue(document.getElementById('ssbj-judgements-filter') as HTMLSelectElement, 'needs_review');
    click(buttonIn(rowOf('REQ-GEN-001'), '詳細'));
    await flush();
    setTextareaValue(dialog().querySelector<HTMLTextAreaElement>('textarea:not([aria-label])')!, '取締役会規程で確認');
    await act(async () => { click(buttonIn(dialog(), '保存して次の未判断・要確認へ')); });
    await settle();
    expect(vi.mocked(saveSsbjJudgement).mock.calls[0][1].requirementId).toBe('REQ-GEN-001');
    expect(dialog().textContent).toContain(`判断の編集（${refOf('REQ-APP-002')}）`);
  });

  it('ダイアログで判断を編集して保存すると、その要求だけを保存して表示を差し替える', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    click(buttonIn(rowOf('REQ-CLM-026'), '詳細'));
    await flush();
    setSelectValue(selectLabeled('該当性'), 'applicable');
    setSelectValue(selectLabeled('重要性'), 'not_material');
    setSelectValue(selectLabeled('記載しない理由'), 'not_material');
    setTextareaValue(dialog().querySelector<HTMLTextAreaElement>('textarea:not([aria-label])')!, ' 導入予定なし ');
    await act(async () => { click(buttonIn(dialog(), '変更を保存')); });
    await settle();
    expect(saveSsbjJudgement).toHaveBeenCalledWith(
      expect.objectContaining({ id: report.id, organizationId: report.organizationId }),
      {
        requirementId: 'REQ-CLM-026',
        applicability: 'applicable',
        materiality: 'not_material',
        omissionReason: 'not_material',
        explanation: { disclosure: { state: 'unanswered' }, internalNote: '導入予定なし' },
      },
    );
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(rowOf('REQ-CLM-026').querySelector<HTMLSelectElement>(`select[aria-label="${refOf('REQ-CLM-026')} の重要性"]`)!.value)
      .toBe('not_material');
  });

  it('「重要性がない」を理由にしたのに重要性が「重要性なし」でなければ保存しない', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    click(buttonIn(rowOf('REQ-CLM-026'), '詳細'));
    await flush();
    setSelectValue(selectLabeled('記載しない理由'), 'not_material');
    await act(async () => { click(buttonIn(dialog(), '変更を保存')); });
    expect(saveSsbjJudgement).not.toHaveBeenCalled();
    expect(dialog().querySelector('[role="alert"]')?.textContent).toContain('重要性を「重要性なし」にしてください');
  });

  it('存在しない・他組織のレポートでは判断を取得しない', async () => {
    vi.mocked(getSsbjReport).mockResolvedValue(null);
    rendered = render(<SsbjJudgements reportId="other" />);
    await settle();
    expect(rendered.container.textContent).toContain('SSBJレポートが見つかりません');
    expect(listSsbjJudgements).not.toHaveBeenCalled();
  });
});

describe('SsbjJudgements（承認ロック）', () => {
  it('承認済みのレポートでは編集の操作を出さず、ロックの案内を出す', async () => {
    vi.mocked(getSsbjReport).mockResolvedValue({ ...report, review: { status: 'approved' as const, approverUserId: 'u', approvedAt: '2025-06-05T00:00:00.000Z', approvedByUserId: 'u',
      approvedVersionId: null, statusChangedAt: null, reviewRequestedByUserId: null } });
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    expect(rows().length).toBeGreaterThan(0);
    expect(rows().some(row => row.textContent?.includes('詳細'))).toBe(false);
    expect(rows().some(row => row.querySelector('select') !== null)).toBe(false);
    expect(document.querySelector('[data-testid="ssbj-locked-notice"]')).not.toBeNull();
  });

  it('SSBJ のロールが承認担当なら、一覧の選択も詳細も出さない（DB も止める）', async () => {
    vi.mocked(getMySsbjRole).mockResolvedValueOnce('approver');
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    expect(rows().length).toBeGreaterThan(0);
    expect(rows().some(row => row.textContent?.includes('詳細'))).toBe(false);
    expect(rows().some(row => row.querySelector('select') !== null)).toBe(false);
    expect(document.querySelector('[data-testid="ssbj-role-notice"]')).not.toBeNull();
  });
});

describe('SsbjJudgements（詳細のダイアログに保存していない入力があるまま画面を離れる前の確認）', () => {
  const beforeUnloadPrevented = () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it('詳細を開いただけでは止めず、入力を変えると止め、閉じると止めない', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    click(buttonIn(rowOf('REQ-CLM-020'), '詳細'));
    await settle();
    expect(beforeUnloadPrevented()).toBe(false);
    setSelectValue(selectLabeled('重要性'), 'unconfirmed');
    expect(beforeUnloadPrevented()).toBe(true);
    keyDown(document.activeElement ?? document.body, 'Escape');
    await settle();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(beforeUnloadPrevented()).toBe(false);
  });

  it('アプリの中のリンクで移ろうとすると、未保存の判断を要求項目マスターの内容（要求 ID ではなく）で示して止める', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    click(buttonIn(rowOf('REQ-CLM-020'), '詳細'));
    await settle();
    setSelectValue(selectLabeled('重要性'), 'unconfirmed');
    const backLink = Array.from(document.querySelectorAll('a')).find(a => a.textContent?.includes('レポート詳細へ戻る'))!;
    click(backLink);
    await settle();
    const dialog = document.querySelector('[data-testid="ssbj-unsaved-changes-dialog"]');
    expect(dialog?.textContent).toContain('保存していない判断があります');
    expect(dialog?.textContent).toContain('「スコープ 3 のカテゴリー別の内訳」の判断が保存されていません。');
  });
});

describe('SsbjJudgements（まとめて付ける・選択欄の幅）', () => {
  const checkboxOf = (requirementId: string) =>
    rowOf(requirementId).querySelector<HTMLElement>(`[role="checkbox"][aria-label="${refOf(requirementId)} を選ぶ"]`)!;
  const bulkBar = () => document.querySelector<HTMLElement>('[data-testid="ssbj-judgement-bulk-bar"]');
  const bulkSelect = (label: string) => {
    const labelElement = Array.from(bulkBar()!.querySelectorAll('label')).find(element => element.textContent === label)!;
    return bulkBar()!.querySelector<HTMLSelectElement>(`#${CSS.escape(labelElement.htmlFor)}`)!;
  };

  it('選んだ要求に該当性・重要性をまとめて付け、保存できた要求を選択から外す', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    expect(bulkBar()).toBeNull();
    click(checkboxOf('REQ-GEN-002'));
    click(checkboxOf('REQ-CLM-002'));
    expect(bulkBar()?.textContent).toContain('選んだ要求 2 件に');
    expect(buttonIn(bulkBar()!, 'まとめて付ける').disabled).toBe(true);
    setSelectValue(bulkSelect('該当性'), 'applicable');
    setSelectValue(bulkSelect('重要性'), 'material');
    await act(async () => { click(buttonIn(bulkBar()!, 'まとめて付ける')); });
    await settle();
    expect(saveSsbjJudgementQuickChange).toHaveBeenCalledTimes(2);
    const saved = vi.mocked(saveSsbjJudgementQuickChange).mock.calls.map(call => call[2]);
    expect(saved.map(judgement => [judgement.requirementId, judgement.applicability, judgement.materiality])).toEqual([
      ['REQ-GEN-002', 'applicable', 'material'],
      ['REQ-CLM-002', 'applicable', 'material'],
    ]);
    expect(rowOf('REQ-GEN-002').querySelector<HTMLSelectElement>(`select[aria-label="${refOf('REQ-GEN-002')} の該当性"]`)!.value).toBe('applicable');
    expect(bulkBar()).toBeNull();
    expect(document.querySelector('[role="status"]')).toBeNull();
  });

  it('保存できなかった要求は理由を出して選んだままにする', async () => {
    vi.mocked(saveSsbjJudgementQuickChange).mockImplementation(async (_report, _savedAt, judgement) => {
      if (judgement.requirementId === 'REQ-CLM-002') throw new Error('他の画面で先に変更されました');
      return { ...judgement, updatedAt: SAVED_AT };
    });
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    click(checkboxOf('REQ-GEN-002'));
    click(checkboxOf('REQ-CLM-002'));
    setSelectValue(bulkSelect('該当性'), 'not_applicable');
    await act(async () => { click(buttonIn(bulkBar()!, 'まとめて付ける')); });
    await settle();
    expect(bulkBar()?.textContent).toContain('選んだ要求 1 件に');
    expect(bulkBar()?.textContent).toContain('1 件を保存しました。1 件は保存できませんでした');
    // 探しやすいよう、項番号に要求の名前を添える（要求 ID は出さない）。
    expect(bulkBar()?.textContent).toContain(`${refOf('REQ-CLM-002')}（${findSsbjRequirement('REQ-CLM-002')!.summary}）: 他の画面で先に変更されました`);
    expect(bulkBar()?.textContent).not.toContain('REQ-');
    expect(checkboxOf('REQ-CLM-002').getAttribute('aria-checked')).toBe('true');
    expect(checkboxOf('REQ-GEN-002').getAttribute('aria-checked')).toBe('false');
  });

  it('「未判断」で選んでから「要確認」に絞り込むと、隠れた要求の選択を外し、隠れた要求には値を付けない', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    const filterSelect = () => document.getElementById('ssbj-judgements-filter') as HTMLSelectElement;
    setSelectValue(filterSelect(), 'undecided');
    click(checkboxOf('REQ-GEN-002'));
    click(checkboxOf('REQ-CLM-002'));
    expect(bulkBar()?.textContent).toContain('選んだ要求 2 件に');

    setSelectValue(filterSelect(), 'needs_review');
    expect(rows().some(row => row.dataset.requirementId === 'REQ-GEN-002')).toBe(false);
    expect(bulkBar()).toBeNull();
    click(checkboxOf('REQ-APP-002'));
    expect(bulkBar()?.textContent).toContain('選んだ要求 1 件に');
    setSelectValue(bulkSelect('重要性'), 'material');
    await act(async () => { click(buttonIn(bulkBar()!, 'まとめて付ける')); });
    await settle();
    expect(vi.mocked(saveSsbjJudgementQuickChange).mock.calls.map(call => call[2].requirementId)).toEqual(['REQ-APP-002']);

    // 「すべて」に戻しても、隠れていた要求は選んだままにしていない。
    setSelectValue(filterSelect(), 'all');
    expect(checkboxOf('REQ-GEN-002').getAttribute('aria-checked')).toBe('false');
    expect(checkboxOf('REQ-CLM-002').getAttribute('aria-checked')).toBe('false');
  });

  it('選んだ要求が一覧の保存で絞り込みから外れたら、帯の件数に数えず、まとめて付けもしない', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    setSelectValue(document.getElementById('ssbj-judgements-filter') as HTMLSelectElement, 'undecided');
    click(checkboxOf('REQ-GEN-002'));
    click(checkboxOf('REQ-CLM-002'));
    // REQ-GEN-002 の該当性を一覧で付けると「要確認」になり、「未判断」の表示から外れる。
    await act(async () => {
      setSelectValue(rowOf('REQ-GEN-002')!.querySelector<HTMLSelectElement>(`select[aria-label="${refOf('REQ-GEN-002')} の該当性"]`)!, 'applicable');
    });
    await settle();
    expect(rows().some(row => row.dataset.requirementId === 'REQ-GEN-002')).toBe(false);
    expect(bulkBar()?.textContent).toContain('選んだ要求 1 件に');
    vi.mocked(saveSsbjJudgementQuickChange).mockClear();
    setSelectValue(bulkSelect('重要性'), 'material');
    await act(async () => { click(buttonIn(bulkBar()!, 'まとめて付ける')); });
    await settle();
    expect(vi.mocked(saveSsbjJudgementQuickChange).mock.calls.map(call => call[2].requirementId)).toEqual(['REQ-CLM-002']);
  });

  it('章の見出しのチェックで、表示中のその章の要求をまとめて選ぶ・外す', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    const governance = document.querySelector<HTMLElement>('[role="region"][aria-label="ガバナンス"]')!;
    const all = governance.querySelector<HTMLElement>('[role="checkbox"][aria-label="ガバナンスの要求をすべて選ぶ"]')!;
    const count = governance.querySelectorAll('[data-testid="ssbj-judgement-row"]').length;
    click(all);
    expect(bulkBar()?.textContent).toContain(`選んだ要求 ${count} 件に`);
    click(all);
    expect(bulkBar()).toBeNull();
  });

  it('承認済みのレポートでは、チェックもまとめての帯も出さない', async () => {
    vi.mocked(getSsbjReport).mockResolvedValue({ ...report, review: { ...FICTIONAL_DRAFT_REVIEW, status: 'approved' } });
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    // 右側（プレビューと OGT の値）の「内部メモも表示する」は数えない。
    expect(Array.from(document.querySelectorAll('[role="checkbox"]')).filter(element => !element.closest('aside'))).toEqual([]);
    expect(document.querySelector('[data-testid="ssbj-judgement-toolbar"]')?.textContent).not.toContain('まとめて付けられます');
  });
});

describe('SsbjJudgements（タブの説明と試行版の注記）', () => {
  it('画面の頭に「このタブで記入すること」の説明を出し、試行版の注記は出さない', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    const intro = document.querySelector('[data-testid="ssbj-tab-intro"]');
    expect(intro?.textContent).toContain('このタブで記入すること');
    expect(intro?.textContent).toContain('終わったら');
    expect(document.body.textContent).not.toContain('SSBJレポートは社内確認用の試行版です');
    expect(intro?.textContent).toContain('SSBJ の開示要求の一覧（試行版）の要求ごとに');
    expect(document.body.textContent).not.toContain('要求項目マスター');
    // 中身の注意書き（ソフトが自動で決めないこと）は残す。
    expect(document.body.textContent).toContain('判断はソフトが自動で決めることはなく');
  });
});

describe('SsbjJudgements（右のプレビュー・保存の知らせ）', () => {
  // jsdom には scrollIntoView が無いので、使うテストでだけ置き、終わったら外す。
  afterEach(() => { delete (Element.prototype as Partial<Element>).scrollIntoView; });
  const previewRow = (requirementId: string) =>
    document.querySelector<HTMLElement>(`aside [data-ssbj-preview-target="judgement:${requirementId}"]`);

  it('右側（プレビューと OGT の値）を最初から開いている', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    expect(document.querySelector('aside[aria-label="プレビューと OGT の値"]')).not.toBeNull();
  });

  it('右のプレビューで判断の行を押すと、左のその要求の行へ移って「詳細」を開く（絞り込みで隠れていれば外す）', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    vi.mocked(getSsbjWorkingPreview).mockResolvedValue({ kind: 'working', draftRevision: 1, snapshot: { ...fictionalSnapshot, sections: { ...fictionalSnapshot.sections, judgements: JUDGEMENTS } } });
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    setSelectValue(document.getElementById('ssbj-judgements-filter') as HTMLSelectElement, 'undecided');
    expect(rows().some(row => row.dataset.requirementId === 'REQ-CLM-020')).toBe(false);
    click(previewRow('REQ-CLM-020')!);
    await flush();
    expect((document.getElementById('ssbj-judgements-filter') as HTMLSelectElement).value).toBe('all');
    expect(scrollIntoView).toHaveBeenCalled();
    expect(scrollIntoView.mock.contexts[0]).toBe(rowOf('REQ-CLM-020'));
    expect(dialog().textContent).toContain(`判断の編集（${refOf('REQ-CLM-020')}）`);
    // 開いている要求は、右のプレビューでも枠で囲む。
    expect(previewRow('REQ-CLM-020')?.getAttribute('data-active')).toBe('true');
  });

  it('承認済みのレポートでは、右のプレビューで押しても移るだけで「詳細」は開かない', async () => {
    Element.prototype.scrollIntoView = vi.fn();
    vi.mocked(getSsbjReport).mockResolvedValue({ ...report, review: { ...FICTIONAL_DRAFT_REVIEW, status: 'approved' } });
    vi.mocked(getSsbjWorkingPreview).mockResolvedValue({ kind: 'working', draftRevision: 1, snapshot: fictionalSnapshot });
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    click(previewRow('REQ-CLM-020')!);
    await flush();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it('保存したらトーストで知らせる（詳細・一覧の選択・まとめて付ける）', async () => {
    rendered = render(<SsbjJudgements reportId={report.id} />);
    await settle();
    setSelectValue(rowOf('REQ-GEN-002').querySelector<HTMLSelectElement>(`select[aria-label="${refOf('REQ-GEN-002')} の該当性"]`)!, 'applicable');
    await settle();
    expect(document.body.textContent).toContain('判断を保存しました');

    click(buttonIn(rowOf('REQ-CLM-026'), '詳細'));
    await flush();
    setSelectValue(selectLabeled('該当性'), 'not_applicable');
    await act(async () => { click(buttonIn(dialog(), '変更を保存')); });
    await settle();
    expect(saveSsbjJudgement).toHaveBeenCalled();
    expect(document.body.textContent).toContain('判断を保存しました');

    const checkbox = (requirementId: string) =>
      rowOf(requirementId).querySelector<HTMLElement>(`[role="checkbox"][aria-label="${refOf(requirementId)} を選ぶ"]`)!;
    click(checkbox('REQ-CLM-002'));
    click(checkbox('REQ-CLM-003'));
    const bar = document.querySelector<HTMLElement>('[data-testid="ssbj-judgement-bulk-bar"]')!;
    const applicability = Array.from(bar.querySelectorAll('label')).find(element => element.textContent === '該当性')!;
    setSelectValue(bar.querySelector<HTMLSelectElement>(`#${CSS.escape(applicability.htmlFor)}`)!, 'applicable');
    await act(async () => { click(buttonIn(bar, 'まとめて付ける')); });
    await settle();
    expect(document.body.textContent).toContain('2 件に判断を付けました');
  });
});
