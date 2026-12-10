// @vitest-environment jsdom
import React, { act, useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, type RenderResult } from '@/lib/testing/render';
import { NOTIFICATION_POLL_INTERVAL_MS, useNotifications } from '../useNotifications';

// お知らせベルの自動更新（useNotifications）の回帰テスト。
// 画面を開いたままでも算定・取込の完了/失敗に気づけるよう、表示中のタブでは一定間隔で読み直し、
// 裏に回ったタブでは読み直しを止め、表に戻ったらすぐ読み直すことを固定する。
//
// 実DBは使わず、@/lib/supabase/client を差し替える。算定バッチの読み出し（batchQuery）を
// テストごとに制御し、IDEA 取込（importQuery）は特に指定しない限り 0 件とする。既読の基準は jsdom の localStorage をそのまま使う。

type QueryResult = { data: unknown[] | null; error: { message: string } | null };

const batchQuery = vi.hoisted(() => vi.fn<() => Promise<QueryResult>>());
const importQuery = vi.hoisted(() => vi.fn<() => Promise<QueryResult>>());

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: (table: string) => {
      const builder = {
        select: () => builder,
        order: () => builder,
        limit: () => (table === 'calculation_batches' ? batchQuery() : importQuery()),
      };
      return builder;
    },
  }),
}));

const READ_MARKER_KEY = 'opengreentrack.notifications.readAt';

const completedBatch = (id: string, completedAt: string) => ({
  id,
  status: 'completed',
  processedCount: 1,
  errorMessage: null,
  startedAt: completedAt,
  completedAt,
});

const rows = (...batches: ReturnType<typeof completedBatch>[]): Promise<QueryResult> =>
  Promise.resolve({ data: batches, error: null });

let latest: ReturnType<typeof useNotifications> | null = null;

const Probe = ({ refreshToken }: { refreshToken: number }) => {
  const result = useNotifications(refreshToken);
  // 描画中に外の変数へ書くと React の純粋性の規則に反するため、描画後に書き出す。
  useEffect(() => {
    latest = result;
  });
  return null;
};

let visibility: DocumentVisibilityState = 'visible';

const setVisibility = async (next: DocumentVisibilityState) => {
  visibility = next;
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
};

const flush = async () => {
  await act(async () => {});
};

const advance = async (ms: number) => {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
};

const ids = () => latest?.notifications.map(item => item.id);

describe('useNotifications', () => {
  let view: RenderResult | null = null;

  beforeEach(() => {
    vi.useFakeTimers();
    visibility = 'visible';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
    batchQuery.mockReset();
    importQuery.mockReset().mockImplementation(() => Promise.resolve({ data: [], error: null }));
    window.localStorage.clear();
    latest = null;
  });

  afterEach(() => {
    view?.unmount();
    view = null;
    window.localStorage.clear();
    // 差し替えた visibilityState（インスタンス側の定義）を消し、jsdom 本来の値に戻す。
    delete (document as { visibilityState?: DocumentVisibilityState }).visibilityState;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const mount = async (refreshToken = 0) => {
    view = render(<Probe refreshToken={refreshToken} />);
    await flush();
  };

  it('マウントしたとき、お知らせを読み込む', async () => {
    batchQuery.mockImplementation(() => rows(completedBatch('a', '2026-11-01T00:00:00Z')));

    await mount();

    expect(ids()).toEqual(['batch:a']);
  });

  it('表示中のタブで一定間隔が経ったとき、読み直して新しいお知らせを反映する', async () => {
    batchQuery.mockImplementationOnce(() => rows(completedBatch('a', '2026-11-01T00:00:00Z')));
    await mount();

    batchQuery.mockImplementationOnce(() =>
      rows(completedBatch('b', '2026-11-02T00:00:00Z'), completedBatch('a', '2026-11-01T00:00:00Z')),
    );
    await advance(NOTIFICATION_POLL_INTERVAL_MS);

    expect(ids()).toEqual(['batch:b', 'batch:a']);
  });

  it('一定間隔が経つ前のとき、読み直さない', async () => {
    batchQuery.mockImplementation(() => rows());
    await mount();

    await advance(NOTIFICATION_POLL_INTERVAL_MS - 1);

    expect(batchQuery).toHaveBeenCalledTimes(1);
  });

  it('読み直したとき、別のタブでベルを開いて更新された既読の基準も取り込む', async () => {
    batchQuery.mockImplementation(() => rows(completedBatch('a', '2026-11-01T00:00:00Z')));
    await mount();

    window.localStorage.setItem(READ_MARKER_KEY, '2026-11-01T00:00:00Z');
    await advance(NOTIFICATION_POLL_INTERVAL_MS);

    expect(latest?.readMarker).toBe('2026-11-01T00:00:00Z');
  });

  it('タブが裏に回っているとき、間隔が経っても読み直さない', async () => {
    batchQuery.mockImplementation(() => rows());
    await mount();

    await setVisibility('hidden');
    await advance(NOTIFICATION_POLL_INTERVAL_MS * 3);

    expect(batchQuery).toHaveBeenCalledTimes(1);
  });

  it('タブが表に戻ったとき、すぐ読み直す', async () => {
    batchQuery.mockImplementation(() => rows());
    await mount();
    await setVisibility('hidden');

    await setVisibility('visible');

    expect(batchQuery).toHaveBeenCalledTimes(2);
  });

  it('タブが表に戻ったあと、間隔の読み直しを再開する', async () => {
    batchQuery.mockImplementation(() => rows());
    await mount();
    await setVisibility('hidden');
    await setVisibility('visible');

    await advance(NOTIFICATION_POLL_INTERVAL_MS);

    expect(batchQuery).toHaveBeenCalledTimes(3);
  });

  it('裏のタブで開いたとき、初回の読み込みだけ行い、表に出るまで間隔の読み直しをしない', async () => {
    visibility = 'hidden';
    batchQuery.mockImplementation(() => rows());
    await mount();

    await advance(NOTIFICATION_POLL_INTERVAL_MS * 2);

    expect(batchQuery).toHaveBeenCalledTimes(1);
  });

  it('表示中のまま visibilitychange が重ねて来たとき、間隔の読み直しを二重に走らせない', async () => {
    batchQuery.mockImplementation(() => rows());
    await mount();
    await setVisibility('visible');
    await setVisibility('visible');
    const callsAfterEvents = batchQuery.mock.calls.length;

    await advance(NOTIFICATION_POLL_INTERVAL_MS);

    expect(batchQuery).toHaveBeenCalledTimes(callsAfterEvents + 1);
  });

  it('更新ボタンで refreshToken が変わったとき、読み直す', async () => {
    batchQuery.mockImplementation(() => rows());
    await mount(0);

    view?.rerender(<Probe refreshToken={1} />);
    await flush();

    expect(batchQuery).toHaveBeenCalledTimes(2);
  });

  it('読み直しが失敗したとき、表示中のお知らせを消さない', async () => {
    batchQuery.mockImplementationOnce(() => rows(completedBatch('a', '2026-11-01T00:00:00Z')));
    await mount();

    // 両方のテーブルが読めない（supabase-js は通信断でも reject せず error を入れて返す）
    batchQuery.mockImplementationOnce(() =>
      Promise.resolve({ data: null, error: { message: 'fetch failed' } }),
    );
    importQuery.mockImplementationOnce(() =>
      Promise.resolve({ data: null, error: { message: 'fetch failed' } }),
    );
    await advance(NOTIFICATION_POLL_INTERVAL_MS);

    expect(ids()).toEqual(['batch:a']);
  });

  it('後から始めた読み込みが失敗したとき、先に始めて成功した読み込みの結果は反映する', async () => {
    batchQuery.mockImplementationOnce(() => rows());
    await mount(0);
    let resolvePoll: (result: QueryResult) => void = () => {};
    batchQuery
      .mockImplementationOnce(() => new Promise<QueryResult>(resolve => { resolvePoll = resolve; }))
      .mockImplementationOnce(() => Promise.reject(new Error('network')));
    importQuery
      .mockImplementationOnce(() => Promise.resolve({ data: [], error: null }))
      .mockImplementationOnce(() => Promise.reject(new Error('network')));
    await advance(NOTIFICATION_POLL_INTERVAL_MS);
    view?.rerender(<Probe refreshToken={1} />);
    await flush();

    await act(async () => {
      resolvePoll({ data: [completedBatch('polled', '2026-11-02T00:00:00Z')], error: null });
    });

    expect(ids()).toEqual(['batch:polled']);
  });

  it('先に始めた読み込みが後から返ってきたとき、新しい結果を古い結果で上書きしない', async () => {
    let resolveFirst: (result: QueryResult) => void = () => {};
    batchQuery
      .mockImplementationOnce(() => new Promise<QueryResult>(resolve => { resolveFirst = resolve; }))
      .mockImplementationOnce(() => rows(completedBatch('new', '2026-11-02T00:00:00Z')));
    await mount(0);
    view?.rerender(<Probe refreshToken={1} />);
    await flush();

    await act(async () => {
      resolveFirst({ data: [completedBatch('old', '2026-11-01T00:00:00Z')], error: null });
    });

    expect(ids()).toEqual(['batch:new']);
  });

  it('アンマウントしたあと、間隔が経ってもタブが表に戻っても読み直さない', async () => {
    batchQuery.mockImplementation(() => rows());
    await mount();

    view?.unmount();
    view = null;
    await advance(NOTIFICATION_POLL_INTERVAL_MS * 2);
    await setVisibility('visible');

    expect(batchQuery).toHaveBeenCalledTimes(1);
  });

  it('markRead を呼んだとき、既読の基準を localStorage に保存する', async () => {
    batchQuery.mockImplementation(() => rows(completedBatch('a', '2026-11-01T00:00:00Z')));
    await mount();

    await act(async () => {
      latest?.markRead('2026-11-01T00:00:00Z');
    });

    expect(window.localStorage.getItem(READ_MARKER_KEY)).toBe('2026-11-01T00:00:00Z');
  });

  it('markRead を呼んだとき、既読の基準を表示にも反映する', async () => {
    batchQuery.mockImplementation(() => rows(completedBatch('a', '2026-11-01T00:00:00Z')));
    await mount();

    await act(async () => {
      latest?.markRead('2026-11-01T00:00:00Z');
    });

    expect(latest?.readMarker).toBe('2026-11-01T00:00:00Z');
  });

  it('localStorage が使えないとき、既読にしたお知らせが読み直しで未読に戻らない', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    batchQuery.mockImplementation(() => rows(completedBatch('a', '2026-11-01T00:00:00Z')));
    await mount();
    await act(async () => {
      latest?.markRead('2026-11-01T00:00:00Z');
    });

    await advance(NOTIFICATION_POLL_INTERVAL_MS);

    expect(latest?.readMarker).toBe('2026-11-01T00:00:00Z');
  });

  it('保存されている既読の基準が表示中より古いとき、読み直しで基準を巻き戻さない', async () => {
    batchQuery.mockImplementation(() => rows(completedBatch('b', '2026-11-02T00:00:00Z')));
    await mount();
    await act(async () => {
      latest?.markRead('2026-11-02T00:00:00Z');
    });
    // 保存に失敗して古い値が残った状態（容量超過など）
    window.localStorage.setItem(READ_MARKER_KEY, '2026-11-01T00:00:00Z');

    await advance(NOTIFICATION_POLL_INTERVAL_MS);

    expect(latest?.readMarker).toBe('2026-11-02T00:00:00Z');
  });
});
