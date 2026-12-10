// @vitest-environment jsdom
import React, { act, useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, type RenderResult } from '@/lib/testing/render';
import { AppRefreshContext } from '@/contexts/appRefreshContextValue';
import { useActivityHistory, type ActivityHistory } from '../useActivityHistory';

// 画面を開いたときの「拠点」と「入力履歴」の取得で、片方だけが失敗したときの扱いを固定する。
// どちらが取れなかったのかを文言で伝え、取れた側は画面に出す（片方の失敗でもう片方を捨てない）。

type QueryResult = { data: unknown; error: { message: string } | null };

const supabaseMock = vi.hoisted(() => ({
  results: {} as Record<string, QueryResult>,
}));

// supabase-js のクエリビルダーのまね。どのメソッドをつないでも同じビルダーを返し、
// await したときにテーブルごとに決めた結果を返す。
const queryFor = (table: string) => {
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'in', 'eq', 'order', 'range', 'single']) {
    builder[method] = () => builder;
  }
  builder.then = (resolve: (value: QueryResult) => unknown, reject: (reason: unknown) => unknown) =>
    Promise.resolve(supabaseMock.results[table] ?? { data: [], error: null }).then(resolve, reject);
  return builder;
};

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } } }) },
    from: (table: string) => queryFor(table),
  }),
}));

const LOCATION_ROW = { id: 'loc-1', name: '東京本社', region: 'kanto' };
const ACTIVITY_ROW = {
  id: 'rec-1',
  locationId: 'loc-1',
  energyType: 'electricity',
  amount: 1000,
  unit: 'kWh',
  periodStart: '2025-04-01',
  periodEnd: '2025-04-30',
  note: null,
  emissionFactorId: null,
  scope3CategoryId: null,
  ideaFactorId: null,
  createdAt: '2025-05-01T09:00:00+09:00',
  locations: { id: 'loc-1', name: '東京本社' },
  idea_factors: null,
  activity_record_evidence: [{ count: 0 }],
};
const FAILED: QueryResult = { data: null, error: { message: 'network error' } };

const succeedLocations = () => {
  supabaseMock.results.locations = { data: [LOCATION_ROW], error: null };
};
const failLocations = () => {
  supabaseMock.results.locations = FAILED;
};
const succeedHistory = () => {
  supabaseMock.results.activity_records = { data: [ACTIVITY_ROW], error: null };
};
const failHistory = () => {
  supabaseMock.results.activity_records = FAILED;
};

let latest: ActivityHistory | null = null;
let mounted: RenderResult | null = null;
const showToast = vi.fn();

const Probe = () => {
  const history = useActivityHistory(showToast);
  useEffect(() => {
    latest = history;
  });
  return null;
};

const mount = async () => {
  mounted = render(
    <AppRefreshContext.Provider value={{ refreshToken: 0, requestRefresh: () => {} }}>
      <Probe />
    </AppRefreshContext.Provider>,
  );
  // 取得（組織の特定 → 履歴 → 排出量の順に await が続く）の解決を待つ。
  for (let i = 0; i < 10; i += 1) {
    await act(async () => {});
  }
};

describe('useActivityHistory の初回取得', () => {
  beforeEach(() => {
    supabaseMock.results = {
      profiles: { data: { organizationId: 'org-1' }, error: null },
      emission_results: { data: [], error: null },
    };
  });

  afterEach(() => {
    mounted?.unmount();
    mounted = null;
    latest = null;
    showToast.mockReset();
  });

  it('拠点の取得だけが失敗したとき、拠点の取得に失敗したことを知らせる', async () => {
    failLocations();
    succeedHistory();
    await mount();

    expect(showToast).toHaveBeenCalledExactlyOnceWith(
      '拠点の取得に失敗しました。時間をおいて再度お試しください。',
      'error',
    );
  });

  it('拠点の取得だけが失敗したとき、取得できた入力履歴は表示する', async () => {
    failLocations();
    succeedHistory();
    await mount();

    expect(latest?.history.map(item => item.id)).toEqual(['rec-1']);
  });

  it('入力履歴の取得だけが失敗したとき、入力履歴の取得に失敗したことを知らせる', async () => {
    succeedLocations();
    failHistory();
    await mount();

    expect(showToast).toHaveBeenCalledExactlyOnceWith(
      '入力履歴の取得に失敗しました。時間をおいて再度お試しください。',
      'error',
    );
  });

  it('入力履歴の取得だけが失敗したとき、取得できた拠点は入力の候補に出す', async () => {
    succeedLocations();
    failHistory();
    await mount();

    expect(latest?.manualEntryLocations.map(location => location.id)).toEqual(['loc-1']);
  });

  it('両方の取得が失敗したとき、両方に失敗したことを 1 回だけ知らせる', async () => {
    failLocations();
    failHistory();
    await mount();

    expect(showToast).toHaveBeenCalledExactlyOnceWith(
      '拠点・入力履歴の取得に失敗しました。時間をおいて再度お試しください。',
      'error',
    );
  });

  it('両方の取得が成功したとき、失敗の案内を出さない', async () => {
    succeedLocations();
    succeedHistory();
    await mount();

    expect(showToast).not.toHaveBeenCalled();
  });
});
