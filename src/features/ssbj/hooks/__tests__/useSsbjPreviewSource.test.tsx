// @vitest-environment jsdom
import React, { act, useImperativeHandle, type Ref } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, type RenderResult } from '@/lib/testing/render';
import { fictionalSnapshot } from '../../__fixtures__/fictionalReport';
import type { SsbjPreviewSource } from '../../services/previewService';
import type { SsbjPreviewSelection } from '../../utils/preview';

// プレビューに出す内容の読み込み。読み直し（reload）の間は前に読めた内容を返し続け（表示を消さず、スクロールの位置を動かさないため）、
// レポートや選択（保存版）が変わったときは前の内容を返さないことを確かめる。

vi.mock('../../services/previewService', () => ({ getSsbjWorkingPreview: vi.fn(), getSsbjVersionPreview: vi.fn() }));

import { getSsbjVersionPreview, getSsbjWorkingPreview } from '../../services/previewService';
import { useSsbjPreviewSource } from '../useSsbjPreviewSource';

const REPORT_ID = '5b1f0000-0000-4000-8000-000000000004';
const WORKING: SsbjPreviewSelection = { kind: 'working' };
const working = (draftRevision: number): SsbjPreviewSource => ({ kind: 'working', draftRevision, snapshot: fictionalSnapshot });
const version: SsbjPreviewSource = {
  kind: 'version', versionId: 'version-1', versionNumber: 1, createdAt: '2025-06-01T00:00:00.000Z', snapshot: fictionalSnapshot,
};

type Result = ReturnType<typeof useSsbjPreviewSource>;
/** 結果を外から読めるよう、描画のたびに最新の戻り値を ref に出す。 */
const Harness = ({ reportId, selection, resultRef }: {
  reportId: string | null; selection: SsbjPreviewSelection; resultRef: Ref<Result>;
}) => {
  const result = useSsbjPreviewSource(reportId, selection);
  useImperativeHandle(resultRef, () => result);
  return null;
};
const resultRef = React.createRef<Result>();
const Probe = ({ reportId, selection }: { reportId: string | null; selection: SsbjPreviewSelection }) => (
  <Harness reportId={reportId} selection={selection} resultRef={resultRef} />
);

/** 読み終わるのを外から決められる約束。 */
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((onResolve, onReject) => { resolve = onResolve; reject = onReject; });
  return { promise, resolve, reject };
};

let rendered: RenderResult | null = null;
const flush = async () => { for (let i = 0; i < 3; i += 1) await act(async () => { await Promise.resolve(); }); };

beforeEach(() => {
  vi.mocked(getSsbjWorkingPreview).mockResolvedValue(working(1));
  vi.mocked(getSsbjVersionPreview).mockResolvedValue(version);
});
afterEach(() => { rendered?.unmount(); rendered = null; vi.clearAllMocks(); });

describe('useSsbjPreviewSource', () => {
  it('最初の読み込みの間は何も返さず、読めたら内容を返す', async () => {
    const loading = deferred<SsbjPreviewSource>();
    vi.mocked(getSsbjWorkingPreview).mockReturnValueOnce(loading.promise);
    rendered = render(<Probe reportId={REPORT_ID} selection={WORKING} />);
    expect(resultRef.current).toMatchObject({ source: null, isLoading: true, isRefreshing: false });
    await act(async () => { loading.resolve(working(1)); });
    expect(resultRef.current).toMatchObject({ source: working(1), isLoading: false, isRefreshing: false, errorMessage: '' });
  });

  it('読み直している間も、前に読めた内容を返し続け、読み終わったら新しい内容にする', async () => {
    rendered = render(<Probe reportId={REPORT_ID} selection={WORKING} />);
    await flush();
    expect(resultRef.current!.source).toEqual(working(1));

    const reloading = deferred<SsbjPreviewSource>();
    vi.mocked(getSsbjWorkingPreview).mockReturnValueOnce(reloading.promise);
    act(() => { resultRef.current!.reload(); });
    expect(resultRef.current).toMatchObject({ source: working(1), isLoading: true, isRefreshing: true, errorMessage: '' });
    expect(getSsbjWorkingPreview).toHaveBeenCalledTimes(2);

    await act(async () => { reloading.resolve(working(2)); });
    expect(resultRef.current).toMatchObject({ source: working(2), isLoading: false, isRefreshing: false });
  });

  it('読み直しに失敗したら、前の内容は返さず、理由を返す', async () => {
    rendered = render(<Probe reportId={REPORT_ID} selection={WORKING} />);
    await flush();
    vi.mocked(getSsbjWorkingPreview).mockRejectedValueOnce(new Error('プレビューの取得に失敗しました'));
    act(() => { resultRef.current!.reload(); });
    await flush();
    expect(resultRef.current).toMatchObject({
      source: null, isLoading: false, isRefreshing: false, errorMessage: 'プレビューの取得に失敗しました',
    });
  });

  it('保存版に切り替えたときは、前の内容を返さず読み込みにする', async () => {
    rendered = render(<Probe reportId={REPORT_ID} selection={WORKING} />);
    await flush();
    const loading = deferred<SsbjPreviewSource>();
    vi.mocked(getSsbjVersionPreview).mockReturnValueOnce(loading.promise);
    rendered.rerender(<Probe reportId={REPORT_ID} selection={{ kind: 'version', versionId: 'version-1' }} />);
    expect(resultRef.current).toMatchObject({ source: null, isLoading: true, isRefreshing: false });
    await act(async () => { loading.resolve(version); });
    expect(resultRef.current!.source).toEqual(version);
  });

  it('レポートが無い（読まない）ときは、何も読まず、読み込み中にもしない', async () => {
    rendered = render(<Probe reportId={null} selection={WORKING} />);
    await flush();
    expect(resultRef.current).toMatchObject({ source: null, isLoading: false, isRefreshing: false, errorMessage: '' });
    expect(getSsbjWorkingPreview).not.toHaveBeenCalled();
  });
});
