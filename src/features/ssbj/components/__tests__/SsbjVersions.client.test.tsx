// @vitest-environment jsdom
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { click, keyDown, render, type RenderResult } from '@/lib/testing/render';
import {
  FICTIONAL_DRAFT_REVIEW,
  fictionalVersion,
  fictionalVersionBeforeBasicInfoAdditions,
} from '../../__fixtures__/fictionalReport';

vi.mock('../../hooks/useSsbjReport', () => ({ useSsbjReport: vi.fn() }));
vi.mock('../../services/versionExportService', () => ({
  listSsbjVersions: vi.fn(),
  listSsbjCsvHistory: vi.fn(),
  getSsbjCsvVersion: vi.fn(),
  getSsbjApprovedVersion: vi.fn(),
  recordSsbjCsvGeneration: vi.fn(),
}));
vi.mock('../../services/versionCsv', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/versionCsv')>()),
  downloadSsbjVersionCsv: vi.fn(),
}));
vi.mock('../../services/versionClient', () => ({ saveSsbjReportVersion: vi.fn() }));
vi.mock('../../services/auditLogService', () => ({ recordSsbjExport: vi.fn(), listSsbjAuditLogs: vi.fn(async () => []),
  listSsbjVersionAuditLogs: vi.fn(async () => []), listAllSsbjAuditLogs: vi.fn(async () => []),
}));
vi.mock('../../services/auditTrailService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/auditTrailService')>()),
  getSsbjAuditTrailDetails: vi.fn(async () => ({ details: [], scope3Direct: [], factors: [] })),
}));
vi.mock('../../services/memberService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/memberService')>()),
  listSsbjMembers: vi.fn(async () => [{ id: 'user-1', name: '架空 太郎' }]),
  getCurrentSsbjUserId: vi.fn(async () => 'user-1'),
}));
vi.mock('../../services/reportWorkflowClient', () => ({ restoreSsbjReportVersion: vi.fn() }));
// 新版の作成と復元は SSBJ のロールが入力担当か管理者のときだけ出す。既定は入力担当として操作する。
vi.mock('../../services/memberRoleService', () => ({ getMySsbjRole: vi.fn(async () => 'editor') }));
vi.mock('../../services/versionXlsx', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/versionXlsx')>()),
  buildSsbjWorkbook: vi.fn(async () => ({})),
  downloadSsbjWorkbook: vi.fn(),
}));

import { useSsbjReport } from '../../hooks/useSsbjReport';
import {
  getSsbjApprovedVersion,
  getSsbjCsvVersion,
  listSsbjCsvHistory,
  listSsbjVersions,
  recordSsbjCsvGeneration,
} from '../../services/versionExportService';
import { fictionalDisclosedTexts, fictionalInternalTexts } from '../../__fixtures__/fictionalReportTexts';
import { toSsbjDisclosedSnapshot } from '../../utils/disclosedSnapshot';
import { downloadSsbjVersionCsv } from '../../services/versionCsv';
import { saveSsbjReportVersion } from '../../services/versionClient';
import { listSsbjVersionAuditLogs, recordSsbjExport } from '../../services/auditLogService';
import { restoreSsbjReportVersion } from '../../services/reportWorkflowClient';
import { getMySsbjRole } from '../../services/memberRoleService';
import { buildSsbjWorkbook, downloadSsbjWorkbook } from '../../services/versionXlsx';
import { getSsbjAuditTrailDetails } from '../../services/auditTrailService';
import type { SsbjReportReview } from '../../types';
import { SsbjVersions } from '../SsbjVersions.client';

let rendered: RenderResult | null = null;

const reloadReport = vi.fn();
const buttonWith = (root: ParentNode, text: string) => {
  const button = Array.from(root.querySelectorAll('button')).find(item => item.textContent?.includes(text));
  if (!button) throw new Error(`ボタン「${text}」がありません`);
  return button;
};
// 「その他の操作」（shadcn の DropdownMenu）。メニューは開いている間だけ body の直下に描かれる。
const menu = () => document.querySelector<HTMLElement>('[role="menu"]');
const openMoreMenu = (root: ParentNode) => { keyDown(buttonWith(root, 'その他の操作'), 'Enter'); };
const menuItem = (text: string) => {
  const item = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find(element => element.textContent?.includes(text));
  if (!item) throw new Error(`メニューの項目「${text}」がありません`);
  return item;
};
// jsdom は PointerEvent が無いので、同名のイベントを MouseEvent で発火する（メニューの外を押した扱い）。
const pointerDownOutside = () => {
  act(() => { document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 })); });
};

const renderScreen = async (review: SsbjReportReview = FICTIONAL_DRAFT_REVIEW) => {
  vi.mocked(useSsbjReport).mockReturnValue({
    report: { ...fictionalVersion.snapshot.report, draftRevision: 3, basicInfoRevision: 0, review },
    setReport: vi.fn(),
    reload: reloadReport,
    isLoading: false,
    errorMessage: '',
    isNotFound: false,
  });
  vi.mocked(listSsbjVersions).mockResolvedValue([{
    id: fictionalVersion.id,
    versionNumber: 1,
    createdAt: fictionalVersion.createdAt,
    note: null,
    sourceVersionId: null,
    createdByUserId: 'user-1',
    creatorName: '作成者',
  }]);
  vi.mocked(listSsbjCsvHistory).mockResolvedValue([]);
  vi.mocked(getSsbjCsvVersion).mockResolvedValue(fictionalVersion);
  rendered = render(<SsbjVersions reportId={fictionalVersion.reportId} />);
  await act(async () => { await Promise.resolve(); });
  return rendered;
};

afterEach(() => {
  rendered?.unmount();
  rendered = null;
  vi.clearAllMocks();
});

describe('SsbjVersions', () => {
  it('見えないレポートでは固定版を取得せず出力もしない', () => {
    vi.mocked(useSsbjReport).mockReturnValue({
      report: null,
      setReport: vi.fn(),
      reload: vi.fn(),
      isLoading: false,
      errorMessage: '',
      isNotFound: true,
    });
    rendered = render(<SsbjVersions reportId="5b1f0000-0000-4000-8000-0000000000ff" />);
    expect(rendered.container.textContent).toContain('SSBJレポートが見つかりません');
    expect(listSsbjVersions).not.toHaveBeenCalled();
    expect(getSsbjCsvVersion).not.toHaveBeenCalled();
  });

  it('履歴記録に失敗するとCSVをダウンロードしない', async () => {
    vi.mocked(recordSsbjCsvGeneration).mockRejectedValue(new Error('CSV生成履歴を保存できません'));
    const { container } = await renderScreen();
    const button = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes('CSVを出力'));
    if (!button) throw new Error('CSV出力ボタンがありません');
    await act(async () => { click(button); await Promise.resolve(); });
    expect(recordSsbjCsvGeneration).toHaveBeenCalledWith(fictionalVersion, 'csv');
    expect(downloadSsbjVersionCsv).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('CSV生成履歴を保存できません');
  });

  it('指定版のCSVを出力し、操作履歴と出力履歴に記録して表示する', async () => {
    vi.mocked(recordSsbjCsvGeneration).mockResolvedValue({
      id: 'log-1', versionId: fictionalVersion.id, versionNumber: 1, format: 'csv', createdAt: fictionalVersion.createdAt,
    });
    const { container } = await renderScreen();
    const button = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes('CSVを出力'));
    if (!button) throw new Error('CSV出力ボタンがありません');
    await act(async () => { click(button); await Promise.resolve(); });
    expect(getSsbjCsvVersion).toHaveBeenCalledWith(fictionalVersion.reportId, fictionalVersion.id);
    expect(recordSsbjExport).toHaveBeenCalledWith(fictionalVersion.reportId, 'csv', fictionalVersion.id);
    expect(downloadSsbjVersionCsv).toHaveBeenCalledOnce();
    expect(container.textContent).toContain('出力履歴');
    expect(container.textContent).toContain(`CSV · 版 1`);
    // 出力履歴も版番号で出し、版 ID は画面に出さない（出力した CSV には残る）。
    expect(container.textContent).not.toContain(fictionalVersion.id);
  });

  it('指定版の Excel を CSV と同じ行から作って出力する', async () => {
    vi.mocked(recordSsbjCsvGeneration).mockResolvedValue({
      id: 'log-2', versionId: fictionalVersion.id, versionNumber: 1, format: 'xlsx', createdAt: fictionalVersion.createdAt,
    });
    const { container } = await renderScreen();
    await act(async () => { click(buttonWith(container, 'Excelを出力')); await Promise.resolve(); });
    await act(async () => { await Promise.resolve(); });
    expect(recordSsbjExport).toHaveBeenCalledWith(fictionalVersion.reportId, 'xlsx', fictionalVersion.id);
    expect(recordSsbjCsvGeneration).toHaveBeenCalledWith(fictionalVersion, 'xlsx');
    const [sheets] = vi.mocked(buildSsbjWorkbook).mock.calls[0];
    expect(sheets[0].name).toBe('SSBJレポート');
    expect(sheets[0].rows).toContainEqual(['版ID', fictionalVersion.id]);
    expect(downloadSsbjWorkbook).toHaveBeenCalledOnce();
    expect(downloadSsbjVersionCsv).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Excel · 版 1');
  });

  it('操作履歴に記録できなければ出力しない', async () => {
    vi.mocked(recordSsbjExport).mockRejectedValue(new Error('出力の記録を保存できなかったため、出力を中止しました'));
    const { container } = await renderScreen();
    await act(async () => { click(buttonWith(container, 'CSVを出力')); await Promise.resolve(); });
    expect(downloadSsbjVersionCsv).not.toHaveBeenCalled();
    expect(recordSsbjCsvGeneration).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('出力を中止しました');
  });

  it('確認後に作業中の内容をその版に戻し、戻す前の内容を保存した版と、読み直しを伝える', async () => {
    vi.mocked(restoreSsbjReportVersion).mockResolvedValue({
      restoredVersionNumber: 1, backupVersionId: 'backup-1', backupVersionNumber: 4, draftRevision: 9,
    });
    const { container } = await renderScreen();
    openMoreMenu(container);
    await act(async () => { click(menuItem('この版の内容に戻す')); await Promise.resolve(); });
    expect(menu()).toBeNull();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('自動で残します');
    // 保存版に含めない選択式テンプレートの選択は残らないことも伝える（「失われるものは無い」と読ませない）。
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('選択式テンプレートで選んだ内容は保存版に含めないため、戻すと消えます');
    await act(async () => { click(buttonWith(document.querySelector('[role="dialog"]')!, 'この版の内容に戻す')); await Promise.resolve(); });
    expect(restoreSsbjReportVersion).toHaveBeenCalledWith(fictionalVersion.reportId, fictionalVersion.id, 3);
    expect(container.textContent).toContain('版 1 の内容に戻しました');
    expect(container.textContent).toContain('版 4 として保存しています');
    expect(reloadReport).toHaveBeenCalledOnce();
  });

  it('承認済みのレポートでは、復元の操作を出さない（新版の作成と出力はできる）', async () => {
    const { container } = await renderScreen({
      ...FICTIONAL_DRAFT_REVIEW, status: 'approved', approverUserId: 'user-1', approvedAt: '2025-06-05T00:00:00.000Z',
      approvedByUserId: 'user-1', approvedVersionId: fictionalVersion.id,
    });
    openMoreMenu(container);
    expect(menu()?.textContent).not.toContain('この版の内容に戻す');
    expect(menu()?.textContent).toContain('この版から新版を作成');
    expect(container.textContent).toContain('承認した版');
    expect(container.querySelector('[data-testid="ssbj-locked-notice"]')).not.toBeNull();
  });

  it('版の行は、内容を見る・出力だけを並べ、新版の作成と復元は「その他の操作」に畳む。版 ID は出さない', async () => {
    const { container } = await renderScreen();
    const row = container.querySelector('li')!;
    const trigger = buttonWith(row, 'その他の操作');
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(row.textContent).not.toContain('この版から新版を作成');
    expect(row.textContent).not.toContain('この版の内容に戻す');
    openMoreMenu(row);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(menu()?.textContent).toContain('この版から新版を作成');
    expect(menu()?.textContent).toContain('この版の内容に戻す');
    expect(menu()?.textContent).not.toContain('CSVを出力');
    // 版は版番号で見分ける。版 ID は CSV・Excel・証跡一式の出力と印刷ビューにだけ残す。
    expect(row.textContent).not.toContain(fictionalVersion.id.slice(0, 8));
    expect(row.textContent).not.toContain('版 ID');
    expect(row.querySelector('button[aria-label="版 ID をコピー"]')).toBeNull();
  });

  it('「その他の操作」は Esc・メニューの外を押すと閉じ、キーボードで項目を選べる（選ぶと閉じて確認を開く）', async () => {
    const { container } = await renderScreen();
    const trigger = buttonWith(container, 'その他の操作');

    openMoreMenu(container);
    expect(menu()).not.toBeNull();
    keyDown(menu()!, 'Escape');
    expect(menu()).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    openMoreMenu(container);
    expect(menu()).not.toBeNull();
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    pointerDownOutside();
    expect(menu()).toBeNull();

    // 下矢印で開くと先頭の項目に入り、もう一度下矢印で次の項目へ移って Enter で選ぶ。
    keyDown(trigger, 'ArrowDown');
    expect(document.activeElement?.textContent).toContain('この版から新版を作成');
    // 項目の間を移るフォーカスは、Radix がタイマーで移すので 1 拍待つ。
    await act(async () => { keyDown(document.activeElement!, 'ArrowDown'); await new Promise(resolve => setTimeout(resolve, 0)); });
    expect(document.activeElement?.textContent).toContain('この版の内容に戻す');
    await act(async () => { keyDown(document.activeElement!, 'Enter'); await Promise.resolve(); });
    expect(menu()).toBeNull();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('自動で残します');
  });

  it('SSBJ のロールが入力担当か管理者でなければ、新版の作成と復元を出さない（内容の確認と出力はできる）', async () => {
    vi.mocked(getMySsbjRole).mockResolvedValueOnce('approver');
    const { container } = await renderScreen();
    expect(container.textContent).not.toContain('この版から新版を作成');
    expect(container.textContent).not.toContain('この版の内容に戻す');
    expect(container.textContent).toContain('内容を見る');
    expect(container.textContent).toContain('CSVを出力');
  });

  it('証跡一式は、内部記録を含めない既定で確認してから、操作履歴に記録して Excel を出す', async () => {
    // 前のテストで記録の失敗にした実装を戻す（clearAllMocks は実装を戻さない）。
    vi.mocked(recordSsbjExport).mockResolvedValue(undefined as never);
    const { container } = await renderScreen();
    await act(async () => { click(buttonWith(container, '証跡一式を出力')); await Promise.resolve(); });
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('版 1 の証跡一式を出力');
    expect(dialog?.querySelector('[role="checkbox"]')?.getAttribute('aria-checked')).toBe('false');
    expect(recordSsbjExport).not.toHaveBeenCalled();

    await act(async () => { click(buttonWith(document, 'Excel を出力')); });
    for (let i = 0; i < 12; i += 1) await act(async () => { await Promise.resolve(); });
    expect(getSsbjAuditTrailDetails).toHaveBeenCalledWith(fictionalVersion.snapshot.report.fiscalYearId);
    expect(recordSsbjExport).toHaveBeenCalledWith(fictionalVersion.reportId, 'trail_xlsx', fictionalVersion.id);
    const sheets = vi.mocked(buildSsbjWorkbook).mock.calls.at(-1)?.[0] ?? [];
    expect(sheets.map(sheet => sheet.name)).toEqual(['サマリ', '明細', '係数', '根拠', '操作履歴']);
    expect(JSON.stringify(sheets[0].rows)).toContain('"内部メモ・内部記録","含めない"');
    expect(document.querySelector('[role="dialog"] [role="alert"]')?.textContent ?? '').toBe('');
    expect(vi.mocked(recordSsbjExport).mock.invocationCallOrder.at(-1)!)
      .toBeLessThan(vi.mocked(downloadSsbjWorkbook).mock.invocationCallOrder.at(-1)!);
  });

  it('証跡一式の確認では、承認の状況をサマリと同じ言葉で出す（承認した後に作成中に戻した版・承認していない版）', async () => {
    vi.mocked(listSsbjVersionAuditLogs).mockResolvedValueOnce([{
      id: 10, reportId: fictionalVersion.reportId, actorUserId: 'approver-1', action: 'status_change', targetType: 'report',
      targetId: fictionalVersion.reportId, changedColumns: null,
      details: { operation: 'approve', from: 'in_review', to: 'approved', versionId: fictionalVersion.id },
      createdAt: '2025-06-05T00:00:00Z',
    }]);
    const { container } = await renderScreen();
    await act(async () => { click(buttonWith(container, '証跡一式を出力')); await Promise.resolve(); });
    for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); });
    expect(document.querySelector('[data-testid="ssbj-trail-approval"]')?.textContent).toContain('現在の承認版ではありません');
    await act(async () => { click(buttonWith(document, 'キャンセル')); });

    await act(async () => { click(buttonWith(container, '証跡一式を出力')); await Promise.resolve(); });
    for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); });
    expect(document.querySelector('[data-testid="ssbj-trail-approval"]')?.textContent).toContain('承認していない版です');
  });

  it('証跡一式は、操作履歴に記録できなければ出さない', async () => {
    vi.mocked(recordSsbjExport).mockRejectedValueOnce(new Error('出力の記録を保存できなかったため、出力を中止しました'));
    const { container } = await renderScreen();
    await act(async () => { click(buttonWith(container, '証跡一式を出力')); await Promise.resolve(); });
    await act(async () => { click(buttonWith(document, 'Excel を出力')); });
    for (let i = 0; i < 12; i += 1) await act(async () => { await Promise.resolve(); });
    expect(downloadSsbjWorkbook).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"] [role="alert"]')?.textContent).toContain('出力を中止しました');
  });

  it('保存版の内容をレポートの形で表示し、内部メモは選んだときだけ表示する', async () => {
    const { container } = await renderScreen();
    const button = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes('内容を見る'));
    if (!button) throw new Error('内容表示ボタンがありません');
    await act(async () => { click(button); await Promise.resolve(); });
    expect(container.textContent).toContain(`版 ${fictionalVersion.versionNumber} の保存内容`);
    expect(container.querySelector('[data-testid="ssbj-preview-source"]')?.textContent).toContain('保存版 第1版');
    expect(container.textContent).not.toContain('内部メモ（開示しない）');
    expect(container.textContent).not.toContain('影響額の試算は経営企画部で実施中（架空）。');
    const toggle = container.querySelector('button[role="checkbox"]');
    if (!toggle) throw new Error('内部メモの切替がありません');
    await act(async () => { click(toggle); await Promise.resolve(); });
    expect(container.textContent).toContain('内部メモ（開示しない）');
    expect(container.textContent).toContain('影響額の試算は経営企画部で実施中（架空）。');
  });

  it('任意項目を追加する前の保存版でも、キーの無い項目を「未入力」と表示する（undefined を出さない）', async () => {
    const { container } = await renderScreen();
    vi.mocked(getSsbjCsvVersion).mockResolvedValue(fictionalVersionBeforeBasicInfoAdditions);
    await act(async () => { click(buttonWith(container, '内容を見る')); await Promise.resolve(); });
    for (const label of ['親会社名', '親会社との関係', '親会社の持分比率', '測定アプローチ', '業種（SICS）']) {
      const term = Array.from(container.querySelectorAll('dt')).find(item => item.textContent === label);
      expect(term?.nextElementSibling?.textContent).toBe('未入力');
    }
    expect(container.textContent).not.toContain('undefined');
  });

  it('確認後に元版を指定して新版を作り、作業中データを変更しないと表示する', async () => {
    vi.mocked(saveSsbjReportVersion).mockResolvedValue({ id: fictionalVersion.id, versionNumber: 2 });
    const { container } = await renderScreen();
    openMoreMenu(container);
    await act(async () => { click(menuItem('この版から新版を作成')); await Promise.resolve(); });
    const confirm = Array.from(document.querySelectorAll('button')).find(item => item.textContent === '新版を作成');
    if (!confirm) throw new Error('確認ボタンがありません');
    await act(async () => { click(confirm); await Promise.resolve(); });
    expect(saveSsbjReportVersion).toHaveBeenCalledWith(fictionalVersion.reportId, 3, fictionalVersion.id);
    expect(container.textContent).toContain('作業中データは変更されていません');
  });
});

describe('SsbjVersions（閲覧者）', () => {
  const APPROVED_REVIEW: SsbjReportReview = {
    ...FICTIONAL_DRAFT_REVIEW, status: 'approved', approverUserId: 'user-1', approvedAt: '2025-06-05T00:00:00.000Z',
    approvedByUserId: 'user-1', approvedVersionId: fictionalVersion.id,
  };
  const approved = {
    id: fictionalVersion.id, reportId: fictionalVersion.reportId, versionNumber: 1, createdAt: fictionalVersion.createdAt,
    note: '承認時の保存版', sourceVersionId: null, createdByUserId: 'user-1', creatorName: '確認 三郎',
    snapshot: toSsbjDisclosedSnapshot(fictionalVersion.snapshot).snapshot,
  };
  const renderViewer = async () => {
    vi.mocked(getMySsbjRole).mockResolvedValueOnce('viewer');
    vi.mocked(getSsbjApprovedVersion).mockResolvedValue(approved);
    vi.mocked(recordSsbjExport).mockResolvedValue(undefined as never);
    vi.mocked(recordSsbjCsvGeneration).mockResolvedValue({
      id: 'log-1', versionId: fictionalVersion.id, versionNumber: 1, format: 'csv', createdAt: fictionalVersion.createdAt,
    });
    const screen = await renderScreen(APPROVED_REVIEW);
    await act(async () => { await Promise.resolve(); });
    return screen;
  };

  it('承認した保存版だけを API から読んで並べ、保存版の行・出力履歴・操作履歴へのリンクを読まない・出さない', async () => {
    const { container } = await renderViewer();
    expect(getSsbjApprovedVersion).toHaveBeenCalledWith(fictionalVersion.reportId);
    expect(listSsbjVersions).not.toHaveBeenCalled();
    expect(listSsbjCsvHistory).not.toHaveBeenCalled();
    expect(container.textContent).toContain('版 1');
    expect(container.textContent).toContain('承認した版');
    expect(container.textContent).toContain('作成者: 確認 三郎');
    expect(container.textContent).not.toContain('操作履歴を見る');
    expect(container.textContent).not.toContain('出力履歴');
    expect(container.textContent).not.toContain('この版から新版を作成');
    expect(container.textContent).not.toContain('この版の内容に戻す');
    expect(container.textContent).not.toContain('証跡一式を出力');
  });

  it('複製元の版が一覧に無い（閲覧者には承認した版だけを出す）ときは、版 ID を出さずに「別の保存版から作成」と出す', async () => {
    const sourceVersionId = '5b1f0000-0000-4000-8000-0000000009aa';
    vi.mocked(getMySsbjRole).mockResolvedValueOnce('viewer');
    vi.mocked(getSsbjApprovedVersion).mockResolvedValue({ ...approved, sourceVersionId });
    const { container } = await renderScreen(APPROVED_REVIEW);
    await act(async () => { await Promise.resolve(); });
    expect(container.textContent).toContain('別の保存版から作成');
    expect(container.textContent).not.toContain(sourceVersionId);
  });

  it('「内容を見る」は内部メモ・内部記録を除いた内容だけを出す', async () => {
    const { container } = await renderViewer();
    await act(async () => { click(buttonWith(container, '内容を見る')); await Promise.resolve(); });
    expect(getSsbjCsvVersion).not.toHaveBeenCalled();
    const text = container.textContent ?? '';
    expect(text).toContain(`版 ${fictionalVersion.versionNumber} の保存内容`);
    expect(fictionalDisclosedTexts.filter(value => !text.includes(value))).toEqual([]);
    expect(fictionalInternalTexts.filter(value => text.includes(value))).toEqual([]);
    expect(text).not.toContain('内部メモ（開示しない）');
  });

  it('CSV は内部記録の列を入れずに出し、操作履歴と出力履歴への記録は続ける', async () => {
    const { container } = await renderViewer();
    await act(async () => { click(buttonWith(container, 'CSVを出力')); await Promise.resolve(); });
    await act(async () => { await Promise.resolve(); });
    expect(recordSsbjExport).toHaveBeenCalledWith(fictionalVersion.reportId, 'csv', fictionalVersion.id);
    expect(recordSsbjCsvGeneration).toHaveBeenCalledWith(approved, 'csv');
    expect(downloadSsbjVersionCsv).toHaveBeenCalledOnce();
    const [, rows] = vi.mocked(downloadSsbjVersionCsv).mock.calls[0];
    expect(rows).toContainEqual(['章', '対象ID', '項目', '状態', '開示内容', '単位', '注記']);
    expect(rows.flat().some(cell => cell === '内部記録')).toBe(false);
    expect(fictionalInternalTexts.filter(value => rows.flat().includes(value))).toEqual([]);
    expect(container.textContent).not.toContain('出力履歴');
  });

  it('Excel も内部記録の列を入れずに出す', async () => {
    const { container } = await renderViewer();
    await act(async () => { click(buttonWith(container, 'Excelを出力')); await Promise.resolve(); });
    await act(async () => { await Promise.resolve(); });
    expect(recordSsbjExport).toHaveBeenCalledWith(fictionalVersion.reportId, 'xlsx', fictionalVersion.id);
    const [sheets] = vi.mocked(buildSsbjWorkbook).mock.calls[0];
    expect(sheets[0].rows).toContainEqual(['章', '対象ID', '項目', '状態', '開示内容', '単位', '注記']);
    expect(sheets[0].columnWidths).toHaveLength(7);
    expect(downloadSsbjWorkbook).toHaveBeenCalledOnce();
  });

  it('画面を開いた後に承認した版が変わっていたら、出力せずに開き直しを促す', async () => {
    const { container } = await renderViewer();
    vi.mocked(getSsbjApprovedVersion).mockResolvedValue({ ...approved, id: '5b1f0000-0000-4000-8000-0000000000aa' });
    await act(async () => { click(buttonWith(container, 'CSVを出力')); await Promise.resolve(); });
    await act(async () => { await Promise.resolve(); });
    expect(recordSsbjExport).not.toHaveBeenCalled();
    expect(downloadSsbjVersionCsv).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('画面を開き直してください');
  });
});

describe('SsbjVersions（タブの説明と試行版の注記）', () => {
  it('画面の頭に「このタブで記入すること」の説明を出し、試行版の注記は出さない', async () => {
    await renderScreen();
    const intro = document.querySelector('[data-testid="ssbj-tab-intro"]');
    expect(intro?.textContent).toContain('このタブで記入すること');
    expect(intro?.textContent).toContain('終わったら');
    expect(document.body.textContent).not.toContain('SSBJレポートは社内確認用の試行版です');
  });
});

describe('SsbjVersions（保存版の作成）', () => {
  it('概要と同じ「保存版を作成」をここにも出し、作ったら版の一覧を読み直して知らせる', async () => {
    vi.mocked(saveSsbjReportVersion).mockResolvedValue({ id: 'version-2', versionNumber: 2 });
    const { container } = await renderScreen();
    const card = container.querySelector<HTMLElement>('#ssbj-version-save');
    expect(card?.textContent).toContain('保存版の作成');
    vi.mocked(listSsbjVersions).mockClear();

    await act(async () => { click(buttonWith(card!, '保存版を作成')); await Promise.resolve(); });
    await act(async () => { await Promise.resolve(); });
    // 元の版を付けずに、今の作業中の内容（版数 3）を保存する（概要と同じ呼び方）。
    expect(saveSsbjReportVersion).toHaveBeenCalledWith(fictionalVersion.reportId, 3);
    expect(listSsbjVersions).toHaveBeenCalledWith(fictionalVersion.reportId);
    expect(container.querySelector('[role="status"]')?.textContent).toBe('版 2 として保存しました');
  });

  it('作れなかったら理由を出す', async () => {
    vi.mocked(saveSsbjReportVersion).mockRejectedValue(new Error('他の画面で内容が変わりました。画面を開き直してください'));
    const { container } = await renderScreen();
    await act(async () => { click(buttonWith(container.querySelector('#ssbj-version-save')!, '保存版を作成')); await Promise.resolve(); });
    expect(container.querySelector('#ssbj-version-save [role="alert"]')?.textContent).toContain('他の画面で内容が変わりました');
  });

  it('入力担当か管理者でなければ、保存版の作成を出さない', async () => {
    vi.mocked(getMySsbjRole).mockResolvedValueOnce('approver');
    const { container } = await renderScreen();
    expect(container.querySelector('#ssbj-version-save')).toBeNull();
    expect(container.textContent).toContain('固定版');
  });
});
