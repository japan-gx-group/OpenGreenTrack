// @vitest-environment jsdom
import React, { act, useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@/lib/testing/render';
import { createEmptyRunResult, type CalculationRunResult } from '../../services/autoCalculation';
import { useCalculationScheduler } from '../useCalculationScheduler';
import {
  useActivityCalculation,
  type ActivityCalculation,
  type UseActivityCalculationParams,
} from '../useActivityCalculation';

// 算定の失敗が、呼び出し側へ失敗として伝わり、トーストもエラーになることのテスト。

vi.mock('../useCalculationScheduler', () => ({ useCalculationScheduler: vi.fn() }));

const run = vi.fn<(ids: string[]) => Promise<CalculationRunResult>>();
let onRetryFinished: (result: CalculationRunResult, gaveUp: boolean) => void;
let latest: ActivityCalculation | null = null;

const failedResult = (): CalculationRunResult => ({ ...createEmptyRunResult(), failures: ['接続できません'] });

const Probe = (params: UseActivityCalculationParams) => {
  const calculation = useActivityCalculation(params);
  useEffect(() => {
    latest = calculation;
  });
  return null;
};

const setup = () => {
  const showToast = vi.fn();
  render(
    <Probe
      organizationId="org-1"
      fiscalYears={[]}
      uncalculatedItems={[]}
      refreshHistory={vi.fn(async () => {})}
      showToast={showToast}
    />,
  );
  return { showToast };
};

describe('useActivityCalculation の失敗の伝え方', () => {
  beforeEach(() => {
    run.mockReset();
    vi.mocked(useCalculationScheduler).mockImplementation((options) => {
      onRetryFinished = options.onRetryFinished;
      return { state: { isRunning: false, retryAt: null, pendingFiscalYearIds: [] }, run, runNow: run };
    });
  });

  afterEach(() => {
    document.body.innerHTML = '';
    latest = null;
  });

  it.each([
    ['失敗がある', failedResult(), true],
    ['失敗が無い', createEmptyRunResult(), false],
  ])('runAutoCalculation は%sことを返す', async (_label, result, failed) => {
    run.mockResolvedValue(result);
    setup();

    await expect(latest!.runAutoCalculation([])).resolves.toMatchObject({ failed });
  });

  it.each([
    ['失敗したら error', failedResult(), 'error'],
    ['成功したら success', createEmptyRunResult(), 'success'],
  ])('手動の再計算は%sで通知する', async (_label, result, type) => {
    run.mockResolvedValue(result);
    const { showToast } = setup();

    await act(() => latest!.recalculateUncalculated());

    expect(showToast).toHaveBeenLastCalledWith(expect.any(String), type);
  });

  it('自動再試行が失敗で終わったら error で通知する', () => {
    const { showToast } = setup();

    act(() => onRetryFinished(failedResult(), false));

    expect(showToast).toHaveBeenLastCalledWith(expect.stringContaining('接続できません'), 'error');
  });
});
