'use client';

// プレビュー（T12）に出す内容の読み込み。選んだものが作業中の内容か保存版かを、結果の kind で必ず区別する。
// 同じレポート・同じ選択を読み直している間（reload の後）は、読み終わるまで前に読めた内容を返し続ける（isRefreshing）。
// 中身を消すと表示の高さが無くなり、スクロールの位置が先頭に戻るため。レポートや選択（保存版）が変わったときは、前の内容を返さない。

import { useEffect, useState } from 'react';
import { getSsbjVersionPreview, getSsbjWorkingPreview, type SsbjPreviewSource } from '../services/previewService';
import type { SsbjPreviewSelection } from '../utils/preview';

export const useSsbjPreviewSource = (reportId: string | null, selection: SsbjPreviewSelection) => {
  const [result, setResult] = useState<{
    key: string; target: string; source: SsbjPreviewSource | null; errorMessage: string;
  } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // 選択はオブジェクトの同一性ではなく中身で比べる（描画のたびに作り直されても読み直さないため）。
  const versionId = selection.kind === 'version' ? selection.versionId : null;
  // 何を読むか（レポートと選択）。key は、それに読み直しの回数を足したもの。
  const target = reportId ? `${reportId}:${versionId ?? 'working'}` : '';
  const key = reportId ? `${target}:${reloadKey}` : '';

  useEffect(() => {
    if (!reportId) return;
    let active = true;
    const load = versionId === null ? getSsbjWorkingPreview(reportId) : getSsbjVersionPreview(reportId, versionId);
    load.then(source => {
      if (active) setResult({ key, target, source, errorMessage: '' });
    }).catch((error: unknown) => {
      if (active) {
        setResult({ key, target, source: null,
          errorMessage: error instanceof Error ? error.message : 'プレビューの取得に失敗しました' });
      }
    });
    return () => { active = false; };
  }, [reportId, versionId, key, target]);

  const isCurrent = !!reportId && result?.key === key;
  // 同じものを読み直している間で、前に読めた内容があるとき。
  const isRefreshing = !!reportId && !isCurrent && result?.target === target && result.source !== null;

  return {
    source: isCurrent || isRefreshing ? result?.source ?? null : null,
    isLoading: !!reportId && !isCurrent,
    /** 読み直している間、前の内容（source）を返しているとき true（isLoading も true）。 */
    isRefreshing,
    errorMessage: isCurrent ? result?.errorMessage ?? '' : '',
    /** 作業中の内容を取り直す（別の画面で編集した後など）。 */
    reload: () => setReloadKey(value => value + 1),
  };
};
