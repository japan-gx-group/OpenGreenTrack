'use client';

// SSBJ レポートのリスク・機会画面（/ssbj/[reportId]/risks）。複数のリスク・機会を登録・編集・削除し、
// リスクの種類・説明・時間軸・章 / 項目への関連を持たせる。あわせてレポートとしての時間軸の定義を編集する。
// 変更は作業中の内容で、保存版はレポート詳細の手動保存で作る。
// 基本情報の業種（SICS）から出した候補を、採用して登録・除外できる（SsbjRiskCandidates。判断の記録は useSsbjRiskCandidates）。
// 存在しない・他組織のレポートは「見つかりません」を表示し、他組織のレポートの存在を示唆しない。
// 読込は useSsbjReport / useSsbjRisksOpportunities / useSsbjTimeHorizons、入力は useSsbjRiskOpportunityForm /
// useSsbjTimeHorizonForm、削除は useSsbjRiskOpportunityDelete が持ち、ここは組み立てるだけ。
// 右のプレビューでリスク・機会・時間軸の定義を押すと、左のその行・カードへ移り、編集できれば編集を開く。
// ほかの画面の右のプレビューから移ってきたときは、読み込み後にその項目まで動かす（useSsbjHashTarget）。

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, FileCheck2, Plus } from 'lucide-react';
import { PageHeading } from '@/components/layout/PageHeading';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { LoadingIndicator } from '@/components/ui/PageLoading';
import { Toast } from '@/components/ui/Toast.client';
import { useToast } from '@/hooks/useToast';
import { useSsbjHashTarget } from '../hooks/useSsbjHashTarget';
import { useSsbjReport } from '../hooks/useSsbjReport';
import { useSsbjRiskCandidates } from '../hooks/useSsbjRiskCandidates';
import { useSsbjRiskOpportunityDelete } from '../hooks/useSsbjRiskOpportunityDelete';
import { useSsbjRiskOpportunityForm } from '../hooks/useSsbjRiskOpportunityForm';
import { useSsbjRisksOpportunities } from '../hooks/useSsbjRisksOpportunities';
import { useSsbjTimeHorizonForm } from '../hooks/useSsbjTimeHorizonForm';
import { useSsbjTimeHorizons } from '../hooks/useSsbjTimeHorizons';
import { createSsbjRiskOpportunity, updateSsbjRiskOpportunity } from '../services/riskOpportunityService';
import { saveSsbjTimeHorizons } from '../services/timeHorizonService';
import type { SsbjRiskOpportunityWorkingRecord } from '../types';
import {
  SSBJ_INDUSTRY_CANDIDATE_VERSION,
  ssbjRiskFormValuesFromCandidate,
  type SsbjIndustryCandidate,
} from '../utils/industryCandidates';
import { revealSsbjAnchor } from '../utils/editorScroll';
import { SSBJ_PREVIEW_KEYS, ssbjPreviewAnchorId } from '../utils/previewTarget';
import { toSsbjRiskOpportunityFormValues } from '../utils/riskOpportunity';
import { SsbjEditConflictError } from '../utils/writeError';
import { SsbjRiskCandidates } from './SsbjRiskCandidates.client';
import { SsbjRiskOpportunityDeleteDialog } from './SsbjRiskOpportunityDeleteDialog.client';
import { SsbjRiskOpportunityDialog } from './SsbjRiskOpportunityDialog.client';
import { SsbjRiskOpportunityList } from './SsbjRiskOpportunityList';
import { SsbjTimeHorizonCard } from './SsbjTimeHorizonCard.client';
import { SsbjTabIntro } from './SsbjTabIntro';
import { useSsbjMyRole } from '../hooks/useSsbjMyRole';
import { isSsbjReadOnly } from '../utils/reportStatus';
import { SsbjLockedNotice } from './SsbjLockedNotice';
import { SsbjRoleNotice } from './SsbjRoleNotice';
import { SsbjEditorLayout } from './SsbjEditorLayout.client';

export const SsbjRisksOpportunities = ({ reportId }: { reportId: string }) => {
  const { toast, showToast } = useToast();
  const { report, isLoading: isReportLoading, errorMessage: reportError, isNotFound } = useSsbjReport(reportId);
  // 承認済みか、SSBJ のロールが入力担当でも管理者でもなければ、編集の操作を出さない（DB も止める）。
  const myRole = useSsbjMyRole();
  const list = useSsbjRisksOpportunities(reportId, report !== null);
  // null: ダイアログを閉じている / 'new': 登録 / それ以外: 編集中の対象（開いた時点の updatedAt を更新の条件にする）
  const [editing, setEditing] = useState<SsbjRiskOpportunityWorkingRecord | 'new' | null>(null);
  // 候補を採用して登録しているときの候補（登録と採用の記録は一緒に保存する）。
  const [adoptingCandidate, setAdoptingCandidate] = useState<SsbjIndustryCandidate | null>(null);
  const candidates = useSsbjRiskCandidates(reportId, report !== null);
  const deletion = useSsbjRiskOpportunityDelete();
  const horizons = useSsbjTimeHorizons(reportId, report !== null);
  const [isEditingHorizons, setIsEditingHorizons] = useState<boolean>(false);

  const horizonForm = useSsbjTimeHorizonForm(async input => {
    if (!report) return;
    horizons.setDefinitions(await saveSsbjTimeHorizons(report, input));
    showToast('時間軸の定義を保存しました', 'success');
  });

  const startEditHorizons = () => {
    horizonForm.reset(horizons.definitions);
    setIsEditingHorizons(true);
  };

  const handleSaveHorizons = async (event: FormEvent) => {
    if (await horizonForm.submit(event)) {
      setIsEditingHorizons(false);
    }
  };

  const form = useSsbjRiskOpportunityForm(async input => {
    if (!report) return;
    try {
      const saved =
        editing && editing !== 'new'
          ? await updateSsbjRiskOpportunity(editing, input)
          : adoptingCandidate
            ? await candidates.adopt(report.id, adoptingCandidate, input)
            : await createSsbjRiskOpportunity(report, input);
      list.upsertItem(saved);
    } catch (error) {
      // 他の画面で先に保存されていた: 入力中の値はダイアログに残し、一覧だけ最新に読み直す
      // （ダイアログを閉じて開き直すと、最新の内容から編集し直せる）。
      if (error instanceof SsbjEditConflictError) list.reload();
      throw error;
    }
    showToast(editing === 'new' ? 'リスク・機会を登録しました' : 'リスク・機会を保存しました', 'success');
  });

  const openCreate = () => {
    form.reset();
    setAdoptingCandidate(null);
    setEditing('new');
  };

  const openAdopt = (candidate: SsbjIndustryCandidate) => {
    form.reset(ssbjRiskFormValuesFromCandidate(candidate));
    setAdoptingCandidate(candidate);
    setEditing('new');
  };

  const openEdit = (item: SsbjRiskOpportunityWorkingRecord) => {
    form.reset(toSsbjRiskOpportunityFormValues(item), item.linkTargets);
    setAdoptingCandidate(null);
    setEditing(item);
  };

  const closeDialog = () => {
    setEditing(null);
    setAdoptingCandidate(null);
  };

  const excludeCandidate = async (candidate: SsbjIndustryCandidate, reason: string) => {
    if (!report) return;
    await candidates.decide(report, {
      candidateId: candidate.id,
      candidateVersion: SSBJ_INDUSTRY_CANDIDATE_VERSION,
      industryCode: report.industryCode,
      decision: 'excluded',
      reason,
      riskOpportunityId: null,
    });
    showToast('候補を除外しました', 'success');
  };

  const undoCandidate = async (candidate: SsbjIndustryCandidate) => {
    if (!report) return;
    await candidates.undo(report.id, candidate.id);
    showToast('候補を未検討に戻しました', 'success');
  };

  const handleSubmit = async (event: FormEvent) => {
    if (await form.submit(event)) {
      closeDialog();
    }
  };

  const handleDelete = async () => {
    const deletedId = await deletion.confirm();
    if (deletedId) {
      list.removeItem(deletedId);
      showToast('リスク・機会を削除しました', 'success');
    }
  };

  const errorMessage = reportError || list.errorMessage || horizons.errorMessage || candidates.errorMessage;
  const isLoading =
    isReportLoading || (report !== null && (list.isLoading || horizons.isLoading || candidates.isLoading));
  useSsbjHashTarget(!isLoading && report !== null && !errorMessage);

  // 右のプレビューで押した項目へ移り、編集できれば編集を開く（閲覧だけのロール・承認済みは移るだけ）。
  const selectFromPreview = (key: string) => {
    if (!report) return;
    revealSsbjAnchor(ssbjPreviewAnchorId(key));
    if (isSsbjReadOnly(report.review, myRole.role)) return;
    if (key === SSBJ_PREVIEW_KEYS.timeHorizons) {
      if (!isEditingHorizons) startEditHorizons();
      return;
    }
    const item = list.items.find(candidate => SSBJ_PREVIEW_KEYS.risk(candidate.id) === key);
    if (item) openEdit(item);
  };
  // 左で編集しているもの（右のプレビューでも枠で囲む）。
  const activeTargetKey = editing && editing !== 'new'
    ? SSBJ_PREVIEW_KEYS.risk(editing.id)
    : isEditingHorizons ? SSBJ_PREVIEW_KEYS.timeHorizons : null;

  return (
    <div className="page-content gt-scroll relative">
      <PageHeading
        title="リスク・機会"
        description={report ? report.title : 'SSBJレポートのリスク・機会'}
        showFiscalYear={false}
        primaryAction={
          report && !isSsbjReadOnly(report.review, myRole.role) ? (
            <Button type="button" onClick={openCreate}>
              <Plus size={16} />
              リスク・機会を追加
            </Button>
          ) : null
        }
      />

      <Toast toast={toast} />

      <div className="flex flex-col" style={{ gap: '14px' }}>
        <Link
          href={`/ssbj/${encodeURIComponent(reportId)}`}
          className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft size={16} /> レポート詳細へ戻る
        </Link>

        <SsbjTabIntro path="risks" />
        {report && <SsbjLockedNotice report={report} />}
        {report && <SsbjRoleNotice role={myRole.role} isLoading={myRole.isLoading} />}

        {errorMessage && (
          <div role="alert" className="rounded-md bg-danger-light px-4 py-3 text-sm text-danger">
            {errorMessage}
          </div>
        )}

        {isLoading ? (
          <Card>
            <LoadingIndicator label="リスク・機会を読み込んでいます..." />
          </Card>
        ) : isNotFound ? (
          <Card className="flex flex-col items-center justify-center py-16 text-center">
            <FileCheck2 aria-hidden="true" size={48} className="mb-3 text-text-muted opacity-50" />
            <p className="text-lg font-bold text-text-muted">SSBJレポートが見つかりません</p>
            <p className="mt-2 text-sm text-text-muted">
              レポートが存在しないか、URLが正しくない可能性があります。
            </p>
            <Link href="/ssbj" className="gt-btn mt-6">
              SSBJレポート一覧へ戻る
            </Link>
          </Card>
        ) : report && !list.errorMessage && !horizons.errorMessage && !candidates.errorMessage ? (
          <SsbjEditorLayout
            report={report}
            overrides={{ risks_opportunities: list.items, time_horizons: horizons.definitions }}
            screen="risks"
            onSelectTarget={selectFromPreview}
            activeTargetKey={activeTargetKey}
          >
            <SsbjTimeHorizonCard
              definitions={horizons.definitions}
              isEditing={isEditingHorizons}
              form={horizonForm}
              onStartEdit={startEditHorizons}
              onCancel={() => setIsEditingHorizons(false)}
              onSubmit={event => void handleSaveHorizons(event)}
              readOnly={isSsbjReadOnly(report.review, myRole.role)}
            />
            <SsbjRiskCandidates
              reportId={reportId}
              industryCode={report.industryCode}
              decisions={candidates.decisions}
              items={list.items}
              readOnly={isSsbjReadOnly(report.review, myRole.role)}
              onAdopt={openAdopt}
              onExclude={excludeCandidate}
              onUndo={undoCandidate}
            />
            <Card id="ssbj-risks-list">
              <h2 className="m-0 mb-4 text-base font-bold">登録済みのリスク・機会（{list.items.length}件）</h2>
              <SsbjRiskOpportunityList
                items={list.items}
                onEdit={openEdit}
                onDelete={deletion.request}
                readOnly={isSsbjReadOnly(report.review, myRole.role)}
              />
            </Card>
          </SsbjEditorLayout>
        ) : null}
      </div>

      <SsbjRiskOpportunityDialog
        open={editing !== null}
        mode={editing === 'new' ? 'create' : 'edit'}
        onOpenChange={open => !open && closeDialog()}
        adoptingCandidateTitle={adoptingCandidate?.title ?? null}
        form={form}
        onSubmit={event => void handleSubmit(event)}
      />
      <SsbjRiskOpportunityDeleteDialog controller={deletion} onConfirm={() => void handleDelete()} />
    </div>
  );
};
