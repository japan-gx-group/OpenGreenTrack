// @vitest-environment jsdom
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { click, keyDown, render, type RenderResult } from '@/lib/testing/render';
import {
  FICTIONAL_DRAFT_REVIEW,
  fictionalGhgAdoption,
  fictionalNarratives,
  fictionalOgtCandidates,
  fictionalReportBasicInfo,
  fictionalRisksOpportunities,
  fictionalSnapshot,
  fictionalSupplierReferences,
  fictionalReductionTarget,
} from '../../__fixtures__/fictionalReport';
import type { SsbjNarrative } from '../../types';
import { SSBJ_EDITOR_PANEL_OPEN_KEY } from '../../hooks/useSsbjEditorPanelOpen';

// 2 画面のエディタ: 右側のプレビューが、この画面の最新の入力（未保存の編集を含む）を重ねて描くこと、
// OGT の値（カンペ）を出すこと、採用後に OGT の値が変わっていれば上部で知らせること、右側を閉じられることを検証する。
// あわせて、直近の保存版から変わった項目の印、プレビューの項目を押したときの移り先、右側の開け閉めを覚えることを検証する。

const navigation = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: navigation.push }) }));
vi.mock('../../services/previewService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/previewService')>()),
  getSsbjWorkingPreview: vi.fn(),
  getSsbjVersionPreview: vi.fn(),
}));
vi.mock('../../services/versionExportService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/versionExportService')>()), listSsbjVersions: vi.fn(),
}));
vi.mock('../../services/ogtCandidateService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/ogtCandidateService')>()), getOgtCandidates: vi.fn(),
}));
vi.mock('../../services/ogtAdoptionService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/ogtAdoptionService')>()), getOgtAdoption: vi.fn(),
}));

import { getOgtAdoption } from '../../services/ogtAdoptionService';
import { getOgtCandidates } from '../../services/ogtCandidateService';
import { getSsbjVersionPreview, getSsbjWorkingPreview } from '../../services/previewService';
import { listSsbjVersions } from '../../services/versionExportService';
import type { SsbjEditorScreen } from '../../utils/previewTarget';
import { SsbjEditorLayout } from '../SsbjEditorLayout.client';

const report = { ...fictionalReportBasicInfo, title: '画面で直したレポート名', fiscalYearLabel: '2024年度',
  periodStart: '2024-04-01', periodEnd: '2025-03-31', draftRevision: 5, basicInfoRevision: 0, review: FICTIONAL_DRAFT_REVIEW };
const draft: SsbjNarrative = {
  itemId: 'governance.oversight_body',
  text: { disclosure: { state: 'answered', value: '入力中でまだ保存していない文章。' }, internalNote: null },
};
// 画面が持っている文章の一覧（保存済みの一覧に、入力中の文章を重ねたもの）。
const narratives = [draft, ...fictionalNarratives.filter(narrative => narrative.itemId !== draft.itemId)];
const RISK = fictionalRisksOpportunities[0];
const VERSION = { id: 'version-3', versionNumber: 3, createdAt: '2025-06-03T00:00:00.000Z', note: null,
  sourceVersionId: null, createdByUserId: null, creatorName: '不明' };

let rendered: RenderResult | null = null;
const settle = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
const renderLayout = async (
  hasUnsavedDrafts = true,
  props: { screen?: SsbjEditorScreen; onSelectTarget?: (key: string) => void; activeTargetKey?: string | null } = {},
) => {
  rendered = render(
    <SsbjEditorLayout
      report={report}
      overrides={{ narratives }}
      hasUnsavedDrafts={hasUnsavedDrafts}
      screen={props.screen ?? 'narratives'}
      onSelectTarget={props.onSelectTarget}
      activeTargetKey={props.activeTargetKey}
    >
      <p>左側の入力</p>
    </SsbjEditorLayout>,
  );
  await settle();
  return rendered;
};

const preview = () => document.querySelector('[data-testid="ssbj-editor-preview"]')!;
const target = (key: string) => preview().querySelector<HTMLElement>(`[data-ssbj-preview-target="${key}"]`)!;
const isMarked = (element: Element) => element.querySelector('[data-testid="ssbj-preview-changed"]') !== null;

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(getSsbjWorkingPreview).mockResolvedValue({ kind: 'working', draftRevision: 5, snapshot: fictionalSnapshot });
  vi.mocked(listSsbjVersions).mockResolvedValue([VERSION]);
  vi.mocked(getSsbjVersionPreview).mockResolvedValue({
    kind: 'version', versionId: VERSION.id, versionNumber: 3, createdAt: VERSION.createdAt, snapshot: fictionalSnapshot,
  });
  vi.mocked(getOgtCandidates).mockResolvedValue({ candidates: fictionalOgtCandidates, suppliers: fictionalSupplierReferences, reductionTarget: fictionalReductionTarget });
  vi.mocked(getOgtAdoption).mockResolvedValue(fictionalGhgAdoption);
});
afterEach(() => { rendered?.unmount(); rendered = null; vi.clearAllMocks(); vi.restoreAllMocks(); });

describe('SsbjEditorLayout', () => {
  it('プレビューに、この画面の最新の入力（未保存の文章・基本情報）を重ね、未保存を含むことを明示する', async () => {
    const { container } = await renderLayout();
    const preview = container.querySelector('[data-testid="ssbj-editor-preview"]')!;
    expect(preview.textContent).toContain('入力中でまだ保存していない文章。');
    expect(preview.textContent).not.toContain('当社では、取締役会が気候関連のリスク及び機会を監督している。');
    expect(preview.textContent).toContain('画面で直したレポート名');
    expect(container.querySelector('[data-testid="ssbj-editor-unsaved"]')).not.toBeNull();
    expect(container.textContent).toContain('左側の入力');
  });

  it('採用した値と OGT の最新の値が同じなら、上部の知らせは出さない', async () => {
    const { container } = await renderLayout(false);
    expect(container.querySelector('[data-testid="ssbj-ogt-change-banner"]')).toBeNull();
    expect(container.querySelector('[data-testid="ssbj-editor-unsaved"]')).toBeNull();
  });

  it('採用後に OGT の値が変わっていれば上部で知らせ、OGT の値のタブで最新の値と採用した値を並べる', async () => {
    const changed = fictionalOgtCandidates.map(candidate =>
      candidate.scope === 1 ? { ...candidate, value: { state: 'answered' as const, value: '900.000' } } : candidate);
    vi.mocked(getOgtCandidates).mockResolvedValue({ candidates: changed, suppliers: fictionalSupplierReferences, reductionTarget: fictionalReductionTarget });
    const { container } = await renderLayout();
    expect(container.querySelector('[data-testid="ssbj-ogt-change-banner"]')?.textContent).toContain('Scope 1');

    const tab = Array.from(container.querySelectorAll('[role="tab"]')).find(element => element.textContent === 'OGT の値')!;
    act(() => { tab.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); });
    const reference = container.querySelector('[data-testid="ssbj-ogt-reference"]')!;
    const scope1 = Array.from(reference.querySelectorAll('tbody tr')).find(row => row.textContent?.startsWith('Scope 1'))!;
    expect(scope1.textContent).toContain('900.000 t-CO2e');
    expect(scope1.textContent).toContain('812.345 t-CO2e');
  });

  it('「読み直す」の間は前のプレビューを出したまま、ボタンを止めて「読み直しています」と出す', async () => {
    const { container } = await renderLayout();
    const reloadButton = () => Array.from(container.querySelectorAll('button')).find(button => button.textContent?.includes('読み直す'))!;
    let finish: (source: Awaited<ReturnType<typeof getSsbjWorkingPreview>>) => void = () => {};
    vi.mocked(getSsbjWorkingPreview).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    click(reloadButton());
    // 中身を消さない（消すと高さが無くなり、右の枠のスクロールの位置が先頭に戻る）。
    expect(container.querySelector('[data-testid="ssbj-editor-preview"]')?.textContent).toContain('入力中でまだ保存していない文章。');
    expect(container.querySelector('[data-testid="ssbj-editor-refreshing"]')?.textContent).toBe('読み直しています');
    expect(reloadButton().disabled).toBe(true);

    await act(async () => {
      finish({ kind: 'working', draftRevision: 6, snapshot: fictionalSnapshot });
    });
    await settle();
    expect(container.querySelector('[data-testid="ssbj-editor-refreshing"]')).toBeNull();
    expect(reloadButton().disabled).toBe(false);
    expect(container.querySelector('[data-testid="ssbj-editor-preview"]')?.textContent).toContain('入力中でまだ保存していない文章。');
  });

  it('右側は、xl の幅で固定した上のバーとタブのすぐ下に付いてくる', async () => {
    const { container } = await renderLayout();
    const side = container.querySelector('[data-testid="ssbj-editor-side"]')!;
    expect(side.classList.contains('xl:sticky')).toBe(true);
    expect(side.classList.contains('xl:top-(--ssbj-sticky-top,0px)')).toBe(true);
    expect(side.firstElementChild?.classList.contains('xl:max-h-[calc(100vh-var(--ssbj-sticky-top,0px)-1rem)]')).toBe(true);
  });

  it('右側を閉じて、入力に広く使える', async () => {
    const { container } = await renderLayout();
    const toggle = Array.from(container.querySelectorAll('button')).find(button => button.textContent?.includes('閉じる'))!;
    click(toggle);
    expect(container.querySelector('aside')).toBeNull();
    expect(container.textContent).toContain('左側の入力');
  });
});

describe('SsbjEditorLayout（直近の保存版から変わった項目）', () => {
  it('直近の保存版から変わった項目（入力中の文章・基本情報）にだけ印を出し、比べた版を知らせる', async () => {
    await renderLayout();
    expect(document.querySelector('[data-testid="ssbj-editor-changes-note"]')?.textContent)
      .toContain('青い所は、直近の保存版（版 3）から変わったところです。');
    const narrative = target('narrative:governance.oversight_body');
    expect(isMarked(narrative)).toBe(true);
    expect(narrative.className).toContain('bg-info-soft');
    expect(narrative.className).toContain('border-l-info');
    // 保存版と同じ項目には印を出さない。
    expect(isMarked(target('narrative:metrics_targets.internal_carbon_price'))).toBe(false);
    expect(isMarked(target(`risk:${RISK.id}`))).toBe(false);
    expect(target(`risk:${RISK.id}`).className).not.toContain('bg-info-soft');
    // 基本情報（レポート名を画面で直した）は、欄の見出しに印を出す。
    const basicInfo = Array.from(preview().querySelectorAll('h2')).find(heading => heading.textContent?.startsWith('基本情報'))!;
    expect(isMarked(basicInfo)).toBe(true);
    expect(listSsbjVersions).toHaveBeenCalledWith(report.id);
    expect(getSsbjVersionPreview).toHaveBeenCalledWith(report.id, VERSION.id);
  });

  it('保存版がまだ無ければ、入力したところをすべて青で示す', async () => {
    vi.mocked(listSsbjVersions).mockResolvedValue([]);
    await renderLayout();
    expect(document.querySelector('[data-testid="ssbj-editor-changes-note"]')?.textContent)
      .toContain('まだ保存版がありません。入力したところを青で示しています。');
    expect(isMarked(target(`risk:${RISK.id}`))).toBe(true);
    expect(isMarked(target('narrative:governance.oversight_body'))).toBe(true);
    expect(getSsbjVersionPreview).not.toHaveBeenCalled();
  });

  it('直近の保存版を読めなければ、印を出さずにそう知らせる', async () => {
    vi.mocked(listSsbjVersions).mockRejectedValue(new Error('保存履歴の取得に失敗しました'));
    await renderLayout();
    expect(document.querySelector('[data-testid="ssbj-editor-changes-note"]')?.textContent).toContain('読み込めなかった');
    expect(preview().querySelector('[data-testid="ssbj-preview-changed"]')).toBeNull();
  });
});

describe('SsbjEditorLayout（プレビューの項目を押す）', () => {
  it('ほかの画面の項目を押すと、その画面のその項目へ移る（キーボードの Enter でも）', async () => {
    await renderLayout(false, { screen: 'narratives' });
    const risk = target(`risk:${RISK.id}`);
    expect(risk.getAttribute('role')).toBe('button');
    expect(risk.getAttribute('tabindex')).toBe('0');
    click(risk);
    expect(navigation.push).toHaveBeenCalledWith(`/ssbj/${report.id}/risks#ssbj-target-risk-${RISK.id}`);

    keyDown(target('report'), 'Enter');
    expect(navigation.push).toHaveBeenLastCalledWith(`/ssbj/${report.id}#ssbj-basic-info`);
    click(target('ghg'));
    expect(navigation.push).toHaveBeenLastCalledWith(`/ssbj/${report.id}/ghg#ssbj-ogt-adoption`);
  });

  it('文章の画面以外では、文章の項目を押すと文章の画面のその項目へ移る', async () => {
    await renderLayout(false, { screen: 'risks' });
    click(target('narrative:governance.oversight_body'));
    expect(navigation.push).toHaveBeenCalledWith(`/ssbj/${report.id}/narratives#ssbj-narrative-governance-oversight_body`);
  });

  it('今いる画面の項目を押すと、移らずに画面へ任せる。左で編集している項目は右でも枠で囲む', async () => {
    const onSelectTarget = vi.fn();
    await renderLayout(false, { screen: 'risks', onSelectTarget, activeTargetKey: `risk:${RISK.id}` });
    const risk = target(`risk:${RISK.id}`);
    expect(risk.getAttribute('data-active')).toBe('true');
    expect(risk.className).toContain('ring-primary');
    click(risk);
    keyDown(target('time_horizons'), 'Enter');
    expect(onSelectTarget.mock.calls).toEqual([[`risk:${RISK.id}`], ['time_horizons']]);
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it('保存していない入力があるときは、ほかの画面へは移らずに知らせる', async () => {
    await renderLayout(true, { screen: 'narratives' });
    click(target(`risk:${RISK.id}`));
    expect(navigation.push).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid="ssbj-editor-leave-blocked"]')?.textContent).toContain('ほかの画面へは移りません');
  });
});

describe('SsbjEditorLayout（右側の開け閉めを覚える）', () => {
  const toggleButton = () => Array.from(document.querySelectorAll('button'))
    .find(button => button.textContent?.includes('プレビューと OGT の値を'))!;

  it('閉じたことをブラウザに覚え、次に開いた画面でも閉じたままにする', async () => {
    await renderLayout(false);
    expect(document.querySelector('aside')).not.toBeNull();
    click(toggleButton());
    expect(window.localStorage.getItem(SSBJ_EDITOR_PANEL_OPEN_KEY)).toBe('false');
    rendered?.unmount();
    await renderLayout(false, { screen: 'judgements' });
    expect(document.querySelector('aside')).toBeNull();
    click(toggleButton());
    expect(window.localStorage.getItem(SSBJ_EDITOR_PANEL_OPEN_KEY)).toBe('true');
    expect(document.querySelector('aside')).not.toBeNull();
  });

  it('localStorage が使えなければ、開いた状態から始め、その画面の中で開け閉めできる', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('使えません'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('使えません'); });
    await renderLayout(false);
    expect(document.querySelector('aside')).not.toBeNull();
    click(toggleButton());
    expect(document.querySelector('aside')).toBeNull();
  });
});
