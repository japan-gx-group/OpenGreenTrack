// @vitest-environment jsdom
import React, { act, useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@/lib/testing/render';
import { refreshDashboardAggregates } from '@/features/scope-analysis/services/scope3MethodService';
import type { ActivityEntryInput, SavedManualActivityRecord } from '../../types';
import {
  useActivityRecordEditor,
  type ActivityRecordEditor,
  type UseActivityRecordEditorParams,
} from '../useActivityRecordEditor';

// 編集・削除の後続処理（再算定・集計の更新）が失敗したら、エラーのトーストになることのテスト。

vi.mock('../../services/activityRecordService', () => ({
  deleteActivityRecord: vi.fn(),
  updateManualActivityRecord: vi.fn(),
  updateScope3ActivityRecord: vi.fn(),
}));

vi.mock('@/features/scope-analysis/services/scope3MethodService', () => ({
  refreshDashboardAggregates: vi.fn(),
}));

const record: SavedManualActivityRecord = {
  id: 'rec-1',
  locationId: 'loc-1',
  locationName: '大阪支社',
  energyType: 'electricity',
  amount: 100,
  unit: 'kWh',
  periodStart: '2024-11-01',
  periodEnd: '2024-11-30',
  note: null,
  createdAt: '2025-01-15T00:00:00Z',
  emissionFactorId: null,
  emissions: null,
  appliedFactorName: null,
  appliedFactorValue: null,
  appliedFactorUnit: null,
  scope3CategoryId: null,
  ideaFactorId: null,
  ideaProductName: null,
  evidenceCount: 0,
};

const entry: ActivityEntryInput = {
  kind: 'scope12',
  input: {
    locationId: 'loc-1',
    energyType: 'electricity',
    amount: 200,
    unit: 'kWh',
    periodStart: '2024-11-01',
    periodEnd: '2024-11-30',
    note: null,
    emissionFactorId: null,
  },
};

let latest: ActivityRecordEditor | null = null;

const Probe = (params: UseActivityRecordEditorParams) => {
  const editor = useActivityRecordEditor(params);
  useEffect(() => {
    latest = editor;
  });
  return null;
};

const setup = (failed: boolean) => {
  const showToast = vi.fn();
  render(
    <Probe
      fiscalYears={[{ id: 'fy-1', year: '2024', label: '2024年度', startDate: '2024-04-01', endDate: '2025-03-31' }]}
      runAutoCalculation={vi.fn(async () => ({ messages: ['計算の結果'], failed }))}
      refreshHistory={vi.fn(async () => {})}
      showToast={showToast}
    />,
  );
  act(() => latest!.open(record));
  return { showToast };
};

describe('useActivityRecordEditor の通知の種別', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    latest = null;
    vi.mocked(refreshDashboardAggregates).mockReset();
  });

  it.each([
    [true, 'error'],
    [false, 'success'],
  ])('編集後の計算が失敗=%s なら %s で通知する', async (failed, type) => {
    const { showToast } = setup(failed);

    await act(() => latest!.save(entry));

    expect(showToast).toHaveBeenLastCalledWith('活動量を更新しました。\n計算の結果', type);
  });

  it('削除後の集計の更新に失敗したら error で通知する', async () => {
    vi.mocked(refreshDashboardAggregates).mockRejectedValue(new Error('接続できません'));
    const { showToast } = setup(false);

    await act(() => latest!.deleteRecord());

    expect(showToast).toHaveBeenLastCalledWith(expect.stringContaining('集計の更新に失敗しました'), 'error');
  });
});
