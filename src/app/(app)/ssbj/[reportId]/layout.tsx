import type { ReactNode } from 'react';
import { SsbjReportHeader } from '@/features/ssbj/components/SsbjReportHeader.client';
import { SsbjReportOverviewProvider } from '@/features/ssbj/components/SsbjReportOverviewProvider.client';

// SSBJ レポートの中の画面（/ssbj/[reportId]/**）に共通のレイアウト。レポートに共通の情報（ロール・最新の差戻しなど）を
// SsbjReportOverviewProvider が 1 回だけ読み、画面の上の共通部品（SsbjReportHeader）と各画面が使う。
// レイアウトは画面を移っても描き直されないので、画面ごとに読み直さない。印刷ビューでは SsbjReportHeader は何も出さない。
//
// 画面全体はウィンドウがスクロールする（.page-content は高さが決まっておらずスクロールしない）。
// .page-content の overflow-y: auto（globals.css）のままだと、中の sticky（判断の件数・絞り込み・まとめての帯、右側のプレビュー）が
// この要素に貼り付いて画面に付いてこないため、レポートの中の全画面で overflow を戻す（画面ごとには指定しない）。
// 包む箱は display: contents にして、各画面の .page-content を今までどおり main の直下の箱として並べる（flex の伸び方を変えない）。
export default async function SsbjReportLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ reportId: string }>;
}) {
  const { reportId } = await params;
  return (
    <SsbjReportOverviewProvider reportId={reportId}>
      <SsbjReportHeader />
      <div data-testid="ssbj-report-screen" className="contents [&_.page-content]:overflow-y-visible">{children}</div>
    </SsbjReportOverviewProvider>
  );
}
