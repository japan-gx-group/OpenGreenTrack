'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Building2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeading } from '@/components/layout/PageHeading';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { RefreshingIndicator } from '@/components/ui/RefreshingIndicator';
import { LoadingIndicator } from '@/components/ui/PageLoading';
import { useFiscalYear } from '@/hooks/useFiscalYear';
import { useAppRefresh } from '@/hooks/useAppRefresh';
import { formatEmissionsNumber } from '@/lib/emissionsFormat';
import { formatEmissionsAxisTick, formatEmissionsTooltipValue } from '@/lib/emissionsChartFormat';
import { getLocationById } from '@/features/locations/services/locationService';
import { LocationStatusBadge } from '@/features/locations/components/LocationStatusBadge';
import {
  getLocationDetailData,
  type LocationDetailData,
} from '@/features/locations/services/locationDetailService';
import {
  getLocationTypeLabel,
  getRegionLabel,
  type LocationRecord,
} from '@/features/locations/types';

/** 取得できた集計と、その集計を取得した年度。ラベルは表示中のデータの年度と対にして出すために対で持つ。 */
interface LoadedDetail {
  aggregation: LocationDetailData;
  fiscalYear: string;
}

// 取得前の state の初期値（取得を始める前は「読み込み中」、エラーは無し）。useState の初期化と、
// 拠点が切り替わったときのリセットで同じ値を使い、片方だけ変えてずれることを防ぐ。
const LOADING_BEFORE_FIRST_FETCH = true;
const NO_ERROR_MESSAGE = '';

const formatAmount = (value: number) =>
  new Intl.NumberFormat('ja-JP', {
    maximumFractionDigits: 3,
  }).format(value);

// Scope別サマリーカードの表示定義。ドット色はダッシュボードのKPIバンドと同じトークンを使う。
const SCOPE_CARDS = [
  { key: 'scope1', title: 'Scope 1', dotColor: 'var(--color-scope-1)' },
  { key: 'scope2', title: 'Scope 2', dotColor: 'var(--color-scope-2)' },
  { key: 'scope3', title: 'Scope 3', dotColor: 'var(--color-scope-3)' },
  { key: 'total', title: '合計', dotColor: 'var(--color-primary)' },
] as const;

// 拠点の ID（uuid）の形。形が違う URL は問い合わせずに「拠点が見つかりません」にする（問い合わせると
// uuid の変換エラーが一瞬出て、集計の問い合わせも無駄に走るため）。Postgres の uuid と同じく、
// 版と variant の桁は問わない（デモデータの拠点 ID は 11111111-aaaa-0000-0000-… の形）。
const LOCATION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const LocationDetail = ({ locationId }: { locationId: string }) => {
  const isValidLocationId = LOCATION_ID_PATTERN.test(locationId);
  const { fiscalYear, fiscalYearId, fiscalYears, isLoading: isFiscalYearLoading, fiscalYearError, refresh: refreshFiscalYears } = useFiscalYear();
  // ヘッダーの「最新データに更新」で増える。他の全データページと同じく、取得 effect の依存に入れて再取得する。
  const { refreshToken } = useAppRefresh();
  // 年度が1件も無い（初期セットアップ直後・最後の年度を削除した後）。fiscalYear が空文字の
  // ままだと集計データの取得 effect が走らず「読み込んでいます...」から抜けられないため、
  // Context のロード完了後に判定して空状態の案内へ切り替える。
  const hasNoFiscalYear = !isFiscalYearLoading && fiscalYears.length === 0;

  const [location, setLocation] = useState<LocationRecord | null>(null);
  const [isLocationLoading, setIsLocationLoading] = useState(LOADING_BEFORE_FIRST_FETCH);
  const [locationErrorMessage, setLocationErrorMessage] = useState(NO_ERROR_MESSAGE);

  const [loadedDetail, setLoadedDetail] = useState<LoadedDetail | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(LOADING_BEFORE_FIRST_FETCH);
  const [detailErrorMessage, setDetailErrorMessage] = useState(NO_ERROR_MESSAGE);

  // 別の拠点へ切り替わったら、前の拠点の表示内容を引き継がない。拠点の取得も集計の取得も
  // 終わるまでは、前の拠点の名前・バッジ・数値が新しい URL の画面に出てしまうため。
  // 描画中に state を調整する方式（React 公式の「props の変化に合わせて state を調整する」）にして、
  // 切替後の最初の描画から空にする（effect で空にすると、前の拠点が 1 回描かれてしまう）。
  // 「最新データに更新」（refreshToken）では空にしない。更新中は直前の表示を保つ（下の stale-while-revalidate）。
  const [previousLocationId, setPreviousLocationId] = useState(locationId);
  if (previousLocationId !== locationId) {
    setPreviousLocationId(locationId);
    setLocation(null);
    setIsLocationLoading(LOADING_BEFORE_FIRST_FETCH);
    setLocationErrorMessage(NO_ERROR_MESSAGE);
    setLoadedDetail(null);
    setIsDetailLoading(LOADING_BEFORE_FIRST_FETCH);
    setDetailErrorMessage(NO_ERROR_MESSAGE);
  }

  // 拠点そのものの取得。存在しない・他組織の拠点は null（Not Found 表示）。
  useEffect(() => {
    if (!isValidLocationId) return;
    let isMounted = true;

    const loadLocation = async () => {
      setIsLocationLoading(true);
      setLocationErrorMessage('');

      try {
        const record = await getLocationById(locationId);
        if (isMounted) {
          setLocation(record);
        }
      } catch (error) {
        if (isMounted) {
          setLocationErrorMessage(
            error instanceof Error ? error.message : '拠点の取得に失敗しました',
          );
        }
      } finally {
        if (isMounted) {
          setIsLocationLoading(false);
        }
      }
    };

    void loadLocation();

    return () => {
      isMounted = false;
    };
  }, [isValidLocationId, locationId, refreshToken]);

  // 集計データの取得。年度切替（Headerの年度セレクタ）に追従する。
  // 切替中は直前のデータを保持して白画面を避け、RefreshingIndicator で更新中を明示する
  // （stale-while-revalidate。ダッシュボードと同じ方針）。
  useEffect(() => {
    if (!isValidLocationId) return;
    // FiscalYearContext のロード完了前は fiscalYear が空文字。このまま取得すると
    // 不正な年度クエリでエラー表示になるため、実際の年度が入るまで待つ。
    if (fiscalYear === '') return;

    let isMounted = true;

    const loadDetail = async () => {
      setIsDetailLoading(true);
      setDetailErrorMessage('');

      try {
        const data = await getLocationDetailData(fiscalYear, locationId, fiscalYearId);
        if (isMounted) {
          setLoadedDetail({ aggregation: data, fiscalYear });
        }
      } catch (error) {
        if (isMounted) {
          setLoadedDetail(null);
          setDetailErrorMessage(
            error instanceof Error ? error.message : '拠点別データの取得に失敗しました',
          );
        }
      } finally {
        if (isMounted) {
          setIsDetailLoading(false);
        }
      }
    };

    void loadDetail();

    return () => {
      isMounted = false;
    };
  }, [fiscalYear, fiscalYearId, isValidLocationId, locationId, refreshToken]);

  const isNotFound = !isValidLocationId || (!isLocationLoading && !locationErrorMessage && location === null);
  const displayedDetail = loadedDetail?.aggregation ?? null;
  // 見出しの年度は、いま選んでいる年度ではなく、表示中のデータの年度にする。年度の切替中は
  // 直前の年度のデータを保持するため、選択中の年度を出すと「2024年度」の見出しに 2026 年度の数値が並ぶ。
  const displayedFiscalYear = loadedDetail?.fiscalYear ?? fiscalYear;
  const hasScope3 = displayedDetail?.hasScope3 ?? false;
  const visibleScopeCards = SCOPE_CARDS.filter(card => card.key !== 'scope3' || hasScope3);
  const chartData = displayedDetail?.monthlyData ?? [];

  return (
    <>
      <div className="page-content gt-scroll relative">
        <PageHeading
          title={location ? location.name : '拠点詳細'}
          description="拠点別の Scope 内訳と活動量"
          primaryAction={null}
        />
        <div className="flex flex-col" style={{ gap: '14px' }}>
        {/* 戻るリンク + 拠点の基本情報（種別・地域） */}
        <div className="flex items-center justify-between shrink-0">
          <Link
            href="/locations"
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
          >
            <ArrowLeft size={16} /> 拠点一覧へ戻る
          </Link>
          {location && (
            <div className="flex items-center gap-2 text-sm">
              <Badge variant="neutral">{getLocationTypeLabel(location.type)}</Badge>
              <Badge variant="neutral">{getRegionLabel(location.region)}</Badge>
              <LocationStatusBadge status={location.status} />
            </div>
          )}
        </div>

        {locationErrorMessage && (
          <div
            className="rounded-md px-4 py-3 text-sm"
            style={{ border: '1px solid var(--color-danger)', backgroundColor: 'var(--color-bg-card)', color: 'var(--color-danger)' }}
          >
            {locationErrorMessage}
          </div>
        )}

        {/* 存在しない・他組織の拠点（RLSで不可視）は Not Found 表示にする */}
        {isNotFound ? (
          <Card className="flex flex-col items-center justify-center py-16 text-center">
            <Building2 size={48} className="text-text-muted mb-3 opacity-50" />
            <p className="font-bold text-text-muted text-lg">拠点が見つかりません</p>
            <p className="text-sm text-text-muted mt-2">
              拠点が削除されたか、URLが正しくない可能性があります。
            </p>
            <Link href="/locations" className="gt-btn mt-6">
              拠点一覧へ戻る
            </Link>
          </Card>
        ) : fiscalYearError ? (
          <Card className="text-sm text-text-muted">
            <p className="m-0">年度を取得できませんでした。通信状態を確認して再試行してください。</p>
            <Button type="button" variant="outline" className="mt-4" onClick={() => void refreshFiscalYears()}>
              再試行
            </Button>
          </Card>
        ) : hasNoFiscalYear ? (
          /* 年度未登録の空状態（拠点そのものは表示できるが、年度別の集計は出せない） */
          <Card className="text-sm text-text-muted">
            <p className="m-0">算定年度が登録されていません。企業設定から年度を追加してください。</p>
            <Link href="/settings/company" className="gt-btn mt-4">
              企業設定へ
            </Link>
          </Card>
        ) : (
          <>
            {detailErrorMessage && (
              <div
                className="rounded-md px-4 py-3 text-sm"
                style={{ border: '1px solid var(--color-danger)', backgroundColor: 'var(--color-bg-card)', color: 'var(--color-danger)' }}
              >
                {detailErrorMessage}
              </div>
            )}

            <RefreshingIndicator show={isDetailLoading && Boolean(displayedDetail)} />

            {!displayedDetail ? (
              !detailErrorMessage && (
                <Card className="text-sm text-text-muted">
                  {isDetailLoading || isLocationLoading ? (
                    <LoadingIndicator label="拠点別データを読み込んでいます..." />
                  ) : (
                    '表示できる排出量データがありません。'
                  )}
                </Card>
              )
            ) : !displayedDetail.hasData ? (
              /* 選択中年度に活動量データが1件も無い場合の空状態 */
              <Card className="flex flex-col items-center justify-center py-16 text-center">
                <Building2 size={48} className="text-text-muted mb-3 opacity-50" />
                <p className="font-bold text-text-muted text-lg">
                  {displayedFiscalYear}年度の活動量データはまだ登録されていません
                </p>
                <p className="text-sm text-text-muted mt-2">
                  データ入力画面から活動量を登録すると、この拠点のScope内訳が表示されます。
                </p>
              </Card>
            ) : (
              <>
                {/* ===== Scope別 年間排出量サマリー ===== */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 shrink-0">
                  {visibleScopeCards.map(card => (
                    <Card key={card.key}>
                      <div className="flex items-center gap-2 text-xs text-text-muted">
                        <span
                          style={{
                            width: '10px',
                            height: '10px',
                            borderRadius: '3px',
                            backgroundColor: card.dotColor,
                          }}
                        />
                        {card.title}
                      </div>
                      <div className="flex items-baseline gap-2 mt-3">
                        <span
                          style={{ fontFamily: 'var(--font-serif)', fontWeight: 600, fontSize: '30px', lineHeight: 1 }}
                        >
                          {formatEmissionsNumber(displayedDetail.totals[card.key])}
                        </span>
                        <span className="text-xs text-text-muted">t-CO2e</span>
                      </div>
                    </Card>
                  ))}
                </div>

                {/* ===== 月別×Scope別 積み上げチャート ===== */}
                <Card className="flex flex-col shrink-0" style={{ padding: '24px 26px' }}>
                  <div className="flex justify-between items-baseline">
                    <h2 style={{ fontFamily: 'var(--font-serif)', fontWeight: 600, fontSize: '19px', margin: 0 }}>
                      月別排出量推移（{displayedFiscalYear}年度）
                    </h2>
                    <div className="flex items-center" style={{ gap: '16px', fontSize: '12px', color: 'var(--color-text-muted)' }}>
                      <span className="flex items-center" style={{ gap: '6px' }}>
                        <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: 'var(--color-scope-1)' }} />
                        Scope 1
                      </span>
                      <span className="flex items-center" style={{ gap: '6px' }}>
                        <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: 'var(--color-scope-2)' }} />
                        Scope 2
                      </span>
                      {hasScope3 && (
                        <span className="flex items-center" style={{ gap: '6px' }}>
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: 'var(--color-scope-3)' }} />
                          Scope 3
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ fontSize: '11px', color: 'var(--color-text-label)', marginTop: '12px' }}>t-CO2e</div>
                  <div className="w-full" style={{ height: '270px', marginTop: '8px' }}>
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <BarChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--color-text-label)' }} />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: 'var(--color-text-label)' }}
                          // 目盛りにカンマが付くため、「10,000」以上の目盛りが左端で欠けない幅にする。
                          width={60}
                          tickFormatter={formatEmissionsAxisTick}
                        />
                        <Tooltip
                          formatter={value => formatEmissionsTooltipValue(value)}
                          contentStyle={{
                            backgroundColor: 'var(--color-bg-card)',
                            border: '1px solid var(--color-border)',
                            borderRadius: 'var(--radius-md)',
                            fontSize: '12px',
                          }}
                        />
                        <Bar dataKey="scope1" stackId="a" fill="var(--color-scope-1)" maxBarSize={44} name="Scope 1" />
                        {/* Scope 3 が無い場合は Scope 2 が積み上げの最上段になるため、角丸を付け替える。 */}
                        <Bar
                          dataKey="scope2"
                          stackId="a"
                          fill="var(--color-scope-2)"
                          maxBarSize={44}
                          name="Scope 2"
                          radius={hasScope3 ? undefined : [4, 4, 0, 0]}
                        />
                        {hasScope3 && (
                          <Bar dataKey="scope3" stackId="a" fill="var(--color-scope-3)" radius={[4, 4, 0, 0]} maxBarSize={44} name="Scope 3" />
                        )}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  {hasScope3 && (
                    <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginTop: '8px' }}>
                      ※ Scope 3 はこの拠点の活動量データに紐づく算定結果のみです。組織全体のScope 3集計（年度単位）とは一致しない場合があります。
                    </p>
                  )}
                </Card>

                {/* ===== カテゴリ別の内訳 =====
                    エネルギー・燃料だけでなく水道・廃棄物・出張なども並ぶため「エネルギー種別」とは呼ばない。 */}
                <Card className="flex flex-col shrink-0" style={{ padding: '24px 26px' }}>
                  <div className="flex justify-between items-baseline">
                    <h3 style={{ fontFamily: 'var(--font-serif)', fontWeight: 600, fontSize: '19px', margin: 0 }}>
                      カテゴリ別内訳
                    </h3>
                    <span style={{ fontSize: '12px', color: 'var(--color-text-label)' }}>
                      計 {formatEmissionsNumber(displayedDetail.totals.total)} t-CO2e
                    </span>
                  </div>

                  <div className="overflow-x-auto mt-4">
                    <table className="text-sm w-full">
                      <thead>
                        <tr className="border-b border-border text-left text-text-muted">
                          <th className="font-medium pb-2 pr-4">カテゴリ</th>
                          <th className="font-medium pb-2 pr-4 text-right">活動量</th>
                          <th className="font-medium pb-2 pr-4 text-right">排出量（t-CO2e）</th>
                          <th className="font-medium pb-2 pl-4 w-[30%]">構成比</th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayedDetail.energyBreakdown.map(row => (
                          <tr key={row.energyType} className="border-b border-border-light">
                            <td className="py-3 pr-4 font-bold">{row.label}</td>
                            <td className="py-3 pr-4 text-right">
                              {row.amounts
                                .map(entry => `${formatAmount(entry.amount)} ${entry.unit}`)
                                .join(' / ')}
                            </td>
                            <td className="py-3 pr-4 text-right font-medium">{formatEmissionsNumber(row.emissions)}</td>
                            <td className="py-3 pl-4">
                              <div className="flex items-center gap-3">
                                <div
                                  className="rounded-full flex-1"
                                  style={{
                                    height: '8px',
                                    backgroundColor: 'var(--color-chart-track)',
                                    overflow: 'hidden',
                                  }}
                                >
                                  <div
                                    className="rounded-full"
                                    style={{
                                      width: `${row.percent}%`,
                                      height: '100%',
                                      backgroundColor: 'var(--color-primary)',
                                    }}
                                  />
                                </div>
                                <span className="text-xs text-text-muted w-12 text-right">
                                  {row.percent.toFixed(1)}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginTop: '12px' }}>
                    ※ 排出量が0のカテゴリは、活動量は登録済みで算定が未実行の可能性があります。
                  </p>
                </Card>
              </>
            )}
          </>
        )}
        </div>
      </div>
    </>
  );
};
