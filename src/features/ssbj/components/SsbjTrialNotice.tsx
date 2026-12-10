// SSBJ 画面の上部に出す位置付けの注記。R1 は社内確認用の試行版であり、
// 準拠や対外提出を保証しないことを利用者に見せる（docs/ssbj-spec.md §1）。
// 出すのは、SSBJ レポートの一覧・概要（詳細画面）・プレビューだけ。全部の画面に出すと繰り返しになり読まれなくなるため、
// 入口（一覧）・レポートの顔（概要）・外に出す形（プレビュー）に絞る。プレビュー本文と印刷・PDF の注記（SsbjPreviewDocument）は別に出す。

import { Info } from 'lucide-react';

export const SsbjTrialNotice = () => (
  <div
    role="note"
    className="flex items-start gap-2 rounded-md bg-info-soft px-4 py-3 text-sm text-info"
  >
    <Info aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
    <p className="m-0">
      SSBJレポートは社内確認用の試行版です。SSBJ基準への準拠や、対外提出の完了を保証しません。
    </p>
  </div>
);
