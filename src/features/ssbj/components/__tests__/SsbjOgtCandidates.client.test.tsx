// @vitest-environment jsdom
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { click, render, type RenderResult } from '@/lib/testing/render';
import {
  FICTIONAL_DRAFT_REVIEW,
  fictionalGhgAdoption,
  fictionalOgtCandidates,
  fictionalReportBasicInfo,
  fictionalSupplierReferences,
  fictionalReductionTarget,
} from '../../__fixtures__/fictionalReport';

vi.mock('../../services/reportService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/reportService')>()), getSsbjReport: vi.fn(),
}));
vi.mock('../../services/ogtCandidateService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/ogtCandidateService')>()), getOgtCandidates: vi.fn(),
}));
vi.mock('../../services/ogtAdoptionService', () => ({
  getOgtAdoption: vi.fn(),
  adoptOgtCandidates: vi.fn(),
  clearOgtAdoption: vi.fn(),
}));


// 採用・取り消しは SSBJ のロールが入力担当か管理者のときだけ出す。ここでは入力担当として操作する。
vi.mock('../../services/memberRoleService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/memberRoleService')>()),
  getMySsbjRole: vi.fn(async () => 'editor'),
}));

import { getOgtCandidates } from '../../services/ogtCandidateService';
import { adoptOgtCandidates, clearOgtAdoption, getOgtAdoption } from '../../services/ogtAdoptionService';
import { getMySsbjRole } from '../../services/memberRoleService';
import { getSsbjReport } from '../../services/reportService';
import { ogtCandidateFingerprint } from '../../utils/ogtAdoption';
import { SsbjOgtCandidates } from '../SsbjOgtCandidates.client';

const report = { ...fictionalReportBasicInfo, fiscalYearLabel: '2024年度',
  periodStart: '2024-04-01', periodEnd: '2025-03-31', draftRevision: 1, basicInfoRevision: 0, review: FICTIONAL_DRAFT_REVIEW };
let rendered: RenderResult | null = null;
const flush = async () => { await act(async () => { await Promise.resolve(); }); };
const settle = async () => { for (let i = 0; i < 4; i += 1) await flush(); };

const buttonByText = (root: ParentNode, text: string): HTMLButtonElement => {
  const button = Array.from(root.querySelectorAll('button')).find(element => element.textContent?.includes(text));
  if (!button) throw new Error(`ボタン「${text}」が見つかりません`);
  return button;
};

/** 確認ダイアログ（ポータルで document.body に出る）の中のボタン。文字列は完全一致で探す。 */
const dialogButton = (text: string): HTMLButtonElement => {
  const dialog = document.body.querySelector('[role="dialog"]');
  const button = Array.from(dialog?.querySelectorAll('button') ?? []).find(element => element.textContent?.trim() === text);
  if (!button) throw new Error(`ダイアログのボタン「${text}」が見つかりません`);
  return button;
};

beforeEach(() => {
  vi.mocked(getSsbjReport).mockResolvedValue(report);
  vi.mocked(getOgtCandidates).mockResolvedValue({
    candidates: fictionalOgtCandidates,
    suppliers: fictionalSupplierReferences,
    reductionTarget: fictionalReductionTarget,
  });
  vi.mocked(getOgtAdoption).mockResolvedValue(null);
  vi.mocked(adoptOgtCandidates).mockResolvedValue({ adoptedAt: '2025-06-03T02:00:00+00:00' });
  vi.mocked(clearOgtAdoption).mockResolvedValue();
});
afterEach(() => { rendered?.unmount(); rendered = null; vi.clearAllMocks(); });

describe('SsbjOgtCandidates', () => {
  it('レポートの年度で取得し、Scope 2 の基準別・回答済み 0・未算定・参考値を表示する', async () => {
    rendered = render(<SsbjOgtCandidates reportId={report.id} />);
    await settle();
    expect(getOgtCandidates).toHaveBeenCalledWith(expect.objectContaining({ fiscalYearId: report.fiscalYearId }));
    const content = rendered.container.textContent ?? '';
    // 既定ではロケーション基準の値を Scope 2 の行に出し、両方の基準の値を並べる。
    expect(content).toContain('Scope 2（ロケーション基準）1,150.000 t-CO2e');
    expect(content).toContain('ロケーション基準 1,150.000 t-CO2e／マーケット基準 1,172.400 t-CO2e');
    expect(content).not.toContain('ロケーション基準・マーケット基準は不明');
    expect(content).toContain('0 t-CO2e');
    expect(content).toContain('未算定');
    expect(content).toContain('Scope 3 の候補値・合計には加算していません');
    // OGT の削減目標（R2-32）も、採用する前に確かめられる。
    expect(content).toContain('OGT の削減目標');
    expect(content).toContain('基準年度比 12.5% 削減');
    // 2 画面エディタの右のプレビューで OGT の値・削減目標を押して移ってくる先（採用欄・削減目標の欄）の目印。
    expect(rendered.container.querySelector('#ssbj-ogt-adoption')?.textContent).toContain('レポートへの採用');
    expect(rendered.container.querySelector('#ssbj-reduction-target')?.textContent).toContain('OGT の削減目標');
  });

  it('OGT に削減目標が無ければ、採用すると「未設定」として入ることを出す', async () => {
    vi.mocked(getOgtCandidates).mockResolvedValue({
      candidates: fictionalOgtCandidates, suppliers: fictionalSupplierReferences, reductionTarget: { status: 'not_set' },
    });
    rendered = render(<SsbjOgtCandidates reportId={report.id} />);
    await settle();
    expect(rendered.container.textContent).toContain('OGT に削減目標が登録されていません');
  });

  it('基準別の値が無い候補値では、基準の切り替えを出さず「不明」と表示する', async () => {
    vi.mocked(getOgtCandidates).mockResolvedValue({
      candidates: fictionalOgtCandidates.map(candidate => {
        if (candidate.scope !== 2) return candidate;
        const method = { ...candidate.method };
        delete method.basisTotals;
        return { ...candidate, method };
      }),
      suppliers: fictionalSupplierReferences,
      reductionTarget: fictionalReductionTarget,
    });
    rendered = render(<SsbjOgtCandidates reportId={report.id} />);
    await settle();
    const content = rendered.container.textContent ?? '';
    expect(content).toContain('ロケーション基準・マーケット基準は不明');
    expect(content).toContain('Scope 21,165.750 t-CO2e');
    expect(rendered.container.querySelector('#scope2-basis-view')).toBeNull();
  });

  it('存在しない・他組織のレポートでは候補値を取得しない', async () => {
    vi.mocked(getSsbjReport).mockResolvedValue(null);
    rendered = render(<SsbjOgtCandidates reportId="other-org" />);
    await settle();
    expect(rendered.container.textContent).toContain('SSBJレポートが見つかりません');
    expect(getOgtCandidates).not.toHaveBeenCalled();
  });
});

describe('SsbjOgtCandidates（採用）', () => {
  it('確認のうえ、表示中の候補値の指紋だけを送って採用し、採用状況を読み直して、トーストで知らせる', async () => {
    rendered = render(<SsbjOgtCandidates reportId={report.id} />);
    await settle();
    expect(rendered.container.textContent).toContain('まだ採用していません');

    await act(async () => { click(buttonByText(rendered!.container, '表示中の候補値を採用する')); });
    // 確認ダイアログを経ずに採用しない。
    expect(adoptOgtCandidates).not.toHaveBeenCalled();
    vi.mocked(getOgtAdoption).mockResolvedValue(fictionalGhgAdoption);
    await act(async () => { click(dialogButton('採用する')); await Promise.resolve(); });
    await settle();

    expect(adoptOgtCandidates).toHaveBeenCalledWith(
      report.id,
      ogtCandidateFingerprint(fictionalOgtCandidates, fictionalSupplierReferences, fictionalReductionTarget),
    );
    expect(getOgtAdoption).toHaveBeenCalledTimes(2);
    expect(rendered.container.textContent).toContain('採用済み');
    expect(rendered.container.textContent).toContain('採用した値は、表示中の候補値と同じです');
    expect(rendered.container.textContent).toContain('OGT の値を採用しました');
  });

  it('採用した後で OGT の値が変わったら、変わった区分を知らせる（採用値は自動で変えない）', async () => {
    vi.mocked(getOgtCandidates).mockResolvedValue({
      candidates: fictionalOgtCandidates.map((candidate, index) =>
        index === 0 ? { ...candidate, value: { state: 'answered' as const, value: '900.000' } } : candidate),
      suppliers: fictionalSupplierReferences,
      reductionTarget: fictionalReductionTarget,
    });
    vi.mocked(getOgtAdoption).mockResolvedValue(fictionalGhgAdoption);
    rendered = render(<SsbjOgtCandidates reportId={report.id} />);
    await settle();
    const alert = Array.from(rendered.container.querySelectorAll('[role="alert"]'))
      .find(element => element.textContent?.includes('採用した後で OGT の値が変わりました'));
    expect(alert?.textContent).toContain('Scope 1');
    expect(adoptOgtCandidates).not.toHaveBeenCalled();
  });

  it('サーバが「表示から変わった」と拒否したら、理由を表示して採用済みにしない', async () => {
    vi.mocked(adoptOgtCandidates).mockRejectedValue(new Error('OGT の値が画面の表示から変わりました'));
    rendered = render(<SsbjOgtCandidates reportId={report.id} />);
    await settle();
    await act(async () => { click(buttonByText(rendered!.container, '表示中の候補値を採用する')); });
    await act(async () => { click(dialogButton('採用する')); await Promise.resolve(); });
    await settle();
    expect(document.body.textContent).toContain('OGT の値が画面の表示から変わりました');
    expect(rendered.container.textContent).toContain('まだ採用していません');
    expect(rendered.container.textContent).not.toContain('OGT の値を採用しました');
  });

  it('採用済みなら取り消せる', async () => {
    vi.mocked(getOgtAdoption).mockResolvedValue(fictionalGhgAdoption);
    rendered = render(<SsbjOgtCandidates reportId={report.id} />);
    await settle();
    await act(async () => { click(buttonByText(rendered!.container, '採用を取り消す')); });
    vi.mocked(getOgtAdoption).mockResolvedValue(null);
    await act(async () => { click(dialogButton('取り消す')); await Promise.resolve(); });
    await settle();
    expect(clearOgtAdoption).toHaveBeenCalledWith(report.id);
    expect(rendered.container.textContent).toContain('まだ採用していません');
    expect(rendered.container.textContent).toContain('OGT の値の採用を取り消しました');
  });
});

describe('SsbjOgtCandidates（SSBJ のロール）', () => {
  it('入力担当か管理者でなければ、採用・取り消しを出さない（候補値の確認はできる）', async () => {
    vi.mocked(getMySsbjRole).mockResolvedValueOnce('approver');
    vi.mocked(getOgtAdoption).mockResolvedValue(fictionalGhgAdoption);
    rendered = render(<SsbjOgtCandidates reportId={report.id} />);
    await settle();
    const text = rendered.container.textContent ?? '';
    expect(text).not.toContain('採用を取り消す');
    expect(text).not.toContain('表示中の候補値で採用し直す');
    expect(text).toContain('Scope 1');
  });
});

describe('SsbjOgtCandidates（承認ロック）', () => {
  it('承認済みのレポートでは採用・取り消しを出さず、ロックの案内を出す', async () => {
    vi.mocked(getSsbjReport).mockResolvedValue({ ...report, review: { status: 'approved' as const, approverUserId: 'u', approvedAt: '2025-06-05T00:00:00.000Z', approvedByUserId: 'u',
      approvedVersionId: null, statusChangedAt: null, reviewRequestedByUserId: null } });
    rendered = render(<SsbjOgtCandidates reportId={report.id} />);
    await settle();
    expect(rendered.container.textContent).toContain('Scope別の候補値');
    expect(rendered.container.textContent).not.toContain('表示中の候補値を採用する');
    expect(rendered.container.querySelector('[data-testid="ssbj-locked-notice"]')).not.toBeNull();
  });
});

describe('SsbjOgtCandidates（タブの説明と試行版の注記）', () => {
  it('画面の頭に「このタブで記入すること」の説明を出し、試行版の注記は出さない', async () => {
    rendered = render(<SsbjOgtCandidates reportId={report.id} />);
    await settle();
    const intro = document.querySelector('[data-testid="ssbj-tab-intro"]');
    expect(intro?.textContent).toContain('このタブで記入すること');
    expect(intro?.textContent).toContain('終わったら');
    expect(document.body.textContent).not.toContain('SSBJレポートは社内確認用の試行版です');
    expect(intro?.textContent).toContain('先に要るもの');
  });
});
