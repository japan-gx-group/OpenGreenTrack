// @vitest-environment jsdom
import React, { act, useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@/lib/testing/render';
import { createEmptyRunResult } from '../../services/autoCalculation';
import {
  fetchProvisionalRecalculationTargets,
  requestProvisionalReset,
} from '../../services/provisionalRecalculation';
import {
  useProvisionalRecalculation,
  type ProvisionalRecalculation,
  type UseProvisionalRecalculationParams,
} from '../useProvisionalRecalculation';

// 再算定の差し戻し・算定のどちらが失敗しても、エラーのトーストになることのテスト。

vi.mock('@/hooks/useAppRefresh', () => ({ useAppRefresh: () => ({ refreshToken: 0 }) }));

vi.mock('../../services/provisionalRecalculation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/provisionalRecalculation')>()),
  fetchProvisionalRecalculationTargets: vi.fn(),
  requestProvisionalReset: vi.fn(),
}));

let latest: ProvisionalRecalculation | null = null;

const Probe = (params: UseProvisionalRecalculationParams) => {
  const recalculation = useProvisionalRecalculation(params);
  useEffect(() => {
    latest = recalculation;
  });
  return null;
};

const recalculate = async (failures: string[]) => {
  const showToast = vi.fn();
  render(
    <Probe
      runCalculationNow={vi.fn(async () => ({ ...createEmptyRunResult(), failures }))}
      refreshHistory={vi.fn(async () => {})}
      showToast={showToast}
    />,
  );
  await act(async () => {});
  await act(() => latest!.recalculate());
  return showToast;
};

describe('useProvisionalRecalculation の通知の種別', () => {
  beforeEach(() => {
    vi.mocked(fetchProvisionalRecalculationTargets).mockResolvedValue([
      { fiscalYearId: 'fy-1', fiscalYearLabel: '2025年度', recordCount: 1 },
    ]);
    vi.mocked(requestProvisionalReset).mockResolvedValue({ kind: 'reset', resetCount: 1 });
  });

  afterEach(() => {
    document.body.innerHTML = '';
    latest = null;
  });

  it('差し戻しも算定も成功したら success', async () => {
    expect(await recalculate([])).toHaveBeenLastCalledWith(expect.any(String), 'success');
  });

  it('算定に失敗したら error', async () => {
    expect(await recalculate(['接続できません'])).toHaveBeenLastCalledWith(expect.any(String), 'error');
  });

  it('差し戻しに失敗したら error', async () => {
    vi.mocked(requestProvisionalReset).mockResolvedValue({ kind: 'failed', message: '準備に失敗しました' });

    expect(await recalculate([])).toHaveBeenLastCalledWith('準備に失敗しました', 'error');
  });
});
