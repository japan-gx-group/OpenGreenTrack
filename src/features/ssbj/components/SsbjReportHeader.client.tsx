'use client';

// レポートの中の画面（詳細・各入力画面・プレビュー・保存履歴・操作履歴）の上に共通で出す部品。レイアウト
// （app/(app)/ssbj/[reportId]/layout.tsx）が画面本体の前に描く（画面本体には手を入れない）。値は SsbjReportOverviewProvider が読んだものを使う。
// - 画面を移るタブ（入力の画面には進み具合の数）。閲覧者には閲覧できる画面のタブだけを、数を付けずに出す
// - タブの行の右端に「機能を調べる」（SsbjFeatureSearch。閲覧者には閲覧者が見られる画面の機能だけ）
// - 差し戻されて作成中に戻っているときは、最新の差戻しの理由・誰が・いつを帯で出す（閲覧者には出さない）
// 印刷ビューには何も出さない。
// タブは md 以上で、上のバー（AppTopBar。これも固定）のすぐ下に固定する（スマホの幅では流す）。差戻しの帯は固定しない（画面の高さを取りすぎるため）。
// sticky は親の箱の中でしか付いてこないので、タブの箱は画面の本体と同じ親（main）に直接置く（外側の箱は display: contents）。
// 固定した高さは、中の sticky と項目へ移ったときの余白が使えるよう CSS 変数で渡す（hooks/useSsbjStickyTop.ts）。

import { useRef } from 'react';
import { useSsbjReportOverview } from '../hooks/useSsbjReportOverview';
import { useSsbjStickyTop } from '../hooks/useSsbjStickyTop';
import { SsbjFeatureSearch } from './SsbjFeatureSearch.client';
import { SsbjReopenNotice } from './SsbjReopenNotice.client';
import { SsbjReportTabs } from './SsbjReportTabs';

export const SsbjReportHeader = () => {
  const overview = useSsbjReportOverview();
  const tabsBarRef = useRef<HTMLDivElement>(null);
  // ロールが分かるまでは出さない（閲覧者に作業中の内容の画面のタブを一瞬でも見せないため）。
  const shown = !!overview && !overview.route.isPrint && !overview.role.isLoading;
  useSsbjStickyTop('tabs', tabsBarRef, shown);
  if (!overview || !shown) return null;
  const notice = overview.workingAccess ? overview.reopen.notice : null;
  return (
    <div data-testid="ssbj-report-header" className="contents">
      <div
        ref={tabsBarRef}
        data-testid="ssbj-report-tabs-bar"
        className="z-20 bg-bg-main px-4 pt-4 md:sticky md:top-(--ssbj-top-bar-height,0px) md:px-[26px] md:pt-[22px]"
      >
        <SsbjReportTabs
          reportId={overview.reportId}
          current={overview.route.current}
          workingAccess={overview.workingAccess}
          progress={overview.workingAccess ? overview.progress.progress : null}
          aside={<SsbjFeatureSearch reportId={overview.reportId} workingAccess={overview.workingAccess} />}
        />
      </div>
      {notice && (
        <div className="px-4 pt-3 md:px-[26px]">
          <SsbjReopenNotice reportId={overview.reportId} notice={notice} current={overview.route.current} />
        </div>
      )}
    </div>
  );
};
