'use client';

// レポートのいちばん新しい保存版（版番号が最大のもの）の内容の読み込み。2 画面エディタの右のプレビューで、
// 直近の保存版から変わった項目を示すために使う（utils/previewChanges.ts）。保存版の一覧と内容は、既存のサービスで読む。
// 保存版は詳細・保存履歴の画面で作るので、2 画面エディタの画面へ戻ったとき（描き直し）に読み直す。
// 同じ画面のままでは、作業中の内容を読み直したとき（trigger が変わったとき）にあわせて読み直す。
// trigger が null の間（作業中の内容の読み込み中）は読まず、前に読んだ結果を出したままにする。

import { useEffect, useState } from 'react';
import { getSsbjVersionPreview } from '../services/previewService';
import { listSsbjVersions } from '../services/versionExportService';
import type { SsbjReportSnapshotV1 } from '../types';

export interface SsbjLatestVersion {
  versionNumber: number;
  snapshot: SsbjReportSnapshotV1;
}

export interface SsbjLatestVersionState {
  /** 直近の保存版。まだ保存版が無ければ null（読み込み中・読めなかったときも null。isLoading・errorMessage で見分ける）。 */
  version: SsbjLatestVersion | null;
  isLoading: boolean;
  errorMessage: string;
}

const loadLatestVersion = async (reportId: string): Promise<SsbjLatestVersion | null> => {
  const versions = await listSsbjVersions(reportId);
  const latest = versions.reduce<(typeof versions)[number] | null>(
    (found, version) => (found === null || version.versionNumber > found.versionNumber ? version : found), null);
  if (!latest) return null;
  const source = await getSsbjVersionPreview(reportId, latest.id);
  return source.kind === 'version' ? { versionNumber: source.versionNumber, snapshot: source.snapshot } : null;
};

export const useSsbjLatestVersion = (reportId: string, trigger: unknown): SsbjLatestVersionState => {
  const [result, setResult] = useState<{ reportId: string; version: SsbjLatestVersion | null; errorMessage: string } | null>(null);
  const hasTrigger = trigger !== null && trigger !== undefined;

  useEffect(() => {
    if (!hasTrigger) return;
    let active = true;
    loadLatestVersion(reportId)
      .then(version => { if (active) setResult({ reportId, version, errorMessage: '' }); })
      .catch((error: unknown) => {
        if (active) {
          setResult({ reportId, version: null,
            errorMessage: error instanceof Error ? error.message : '保存版の取得に失敗しました' });
        }
      });
    return () => { active = false; };
  }, [reportId, trigger, hasTrigger]);

  const current = result?.reportId === reportId ? result : null;
  return {
    version: current?.version ?? null,
    isLoading: current === null,
    errorMessage: current?.errorMessage ?? '',
  };
};
