'use client';

// SSBJ レポートの一覧画面（/ssbj）。ヘッダーで選択中の年度のレポートを一覧し、新規作成できる。
// 一覧の読込は useSsbjReports、作成フォームは useSsbjReportForm が持ち、ここは組み立てるだけ。
// 見出しの右に「機能を調べる」（SsbjFeatureSearch）を置く。レポートを選んでいないので、レポートの中の機能へは移れない。

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { FileCheck2, Plus, Users } from 'lucide-react';
import { PageHeading } from '@/components/layout/PageHeading';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { LoadingIndicator } from '@/components/ui/PageLoading';
import { Toast } from '@/components/ui/Toast.client';
import { useFiscalYear } from '@/hooks/useFiscalYear';
import { useToast } from '@/hooks/useToast';
import { useSsbjReportForm } from '../hooks/useSsbjReportForm';
import { useSsbjMyRole } from '../hooks/useSsbjMyRole';
import { useSsbjReports } from '../hooks/useSsbjReports';
import { createSsbjReport } from '../services/reportService';
import { canEditSsbj, canViewSsbjWorking } from '../utils/memberRole';
import { SsbjFeatureSearch } from './SsbjFeatureSearch.client';
import { SsbjReportCreateDialog } from './SsbjReportCreateDialog.client';
import { SsbjReportTable } from './SsbjReportTable';
import { SsbjTrialNotice } from './SsbjTrialNotice';

export const SsbjReports = () => {
  const { toast, showToast } = useToast();
  const { fiscalYearId, fiscalYears, isLoading: isFiscalYearLoading } = useFiscalYear();
  const selectedFiscalYear = fiscalYears.find(fiscalYear => fiscalYear.id === fiscalYearId) ?? null;
  // 年度が 1 件も無い（初期セットアップ直後など）。レポートは年度に結び付くため作成できない。
  const hasNoFiscalYear = !isFiscalYearLoading && fiscalYears.length === 0;

  const list = useSsbjReports(fiscalYearId, showToast);
  // 新規作成は、SSBJ のロールが入力担当か管理者のときだけ出す（DB も止める）。閲覧者の一覧には承認済みのレポートだけが出る。
  const myRole = useSsbjMyRole();
  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);

  const form = useSsbjReportForm(async input => {
    if (!selectedFiscalYear) {
      throw new Error('算定年度を選択してください');
    }
    const created = await createSsbjReport(selectedFiscalYear.id, input);
    list.addReport(created);
    showToast('SSBJレポートを作成しました', 'success');
  });

  const openCreate = () => {
    form.reset();
    setIsCreateOpen(true);
  };

  const handleCreate = async (event: FormEvent) => {
    if (await form.submit(event)) {
      setIsCreateOpen(false);
    }
  };

  const isInitialLoading = !hasNoFiscalYear && (!list.hasFetchedOnce || isFiscalYearLoading);

  return (
    <>
      <div className="page-content gt-scroll relative">
        <PageHeading
          title="SSBJレポート"
          description="サステナビリティ関連財務開示（SSBJ）の下書きを年度ごとに作成します"
          actions={<SsbjFeatureSearch reportId={null} workingAccess={!myRole.isLoading && canViewSsbjWorking(myRole.role)} />}
          primaryAction={canEditSsbj(myRole.role) ? (
            <Button id="ssbj-report-create" type="button" onClick={openCreate} disabled={!selectedFiscalYear}>
              <Plus size={15} strokeWidth={1.9} />
              新規作成
            </Button>
          ) : null}
        />

        <Toast toast={toast} />

        <div className="flex flex-col" style={{ gap: '14px' }}>
          <SsbjTrialNotice />

          <div className="flex justify-end">
            <Link href="/ssbj/roles" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
              <Users size={14} /> SSBJ の権限（ロールの割り当て）
            </Link>
          </div>

          {hasNoFiscalYear ? (
            <Card className="text-sm text-text-muted">
              <p className="m-0">算定年度が登録されていません。企業・メンバー設定の「算定年度の管理」で年度を追加してください（追加は管理者が行います）。</p>
              <Link href="/settings/company" className="gt-btn mt-4">
                企業設定へ
              </Link>
            </Card>
          ) : isInitialLoading ? (
            <Card>
              <LoadingIndicator label="SSBJレポートを読み込んでいます..." />
            </Card>
          ) : list.reports.length === 0 ? (
            <Card className="flex flex-col items-center justify-center py-16 text-center">
              <FileCheck2 aria-hidden="true" size={48} className="mb-3 text-text-muted opacity-50" />
              <p className="text-lg font-bold text-text-muted">
                {selectedFiscalYear?.label ?? '選択中の年度'}のSSBJレポートはまだありません
              </p>
              <p className="mt-2 text-sm text-text-muted">
                {canEditSsbj(myRole.role)
                  ? '「新規作成」からレポートを作成してください。'
                  : myRole.role === 'viewer'
                    ? 'SSBJ の閲覧者には、承認済みのレポートだけが表示されます。'
                    : 'レポートの作成は、SSBJ の入力担当か管理者が行います。'}
              </p>
            </Card>
          ) : (
            <Card>
              <SsbjReportTable reports={list.reports} />
            </Card>
          )}
        </div>
      </div>

      <SsbjReportCreateDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        fiscalYearLabel={selectedFiscalYear?.label ?? ''}
        form={form}
        onSubmit={event => void handleCreate(event)}
      />
    </>
  );
};
