'use client';

// SSBJ レポートの状態と承認の欄（詳細画面）。状態・承認者・承認の記録を出し、今の状態でできる操作
// （レビュー依頼・取り下げ・承認・差戻し）を出す。承認すると、その時点の内容で保存版を作り、作業中の内容を編集できなくする。
// SSBJ のロールで出し分ける（docs/authorization-matrix.md §2.2。サーバも同じ判定をする）: レビュー依頼・取り下げは
// 入力担当か管理者、承認・差戻しは管理者か、指定された承認者（承認担当）。承認者に選べるのは承認担当か管理者だけ。
// 書く人と承認する人を分けるため、承認者に自分は選べず、レビューを依頼した本人・依頼の後に内容を変更した人は承認できない。
// 差戻しはダイアログで理由を必須にする。
// 作成中は、依頼できる人に依頼の前の点検表（SsbjReviewChecklist。詳細画面が渡す）を承認者の選択と依頼ボタンの上に出す。依頼は止めない。

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatDateTime } from '@/lib/datetime';
import { useSsbjApprovalBlocker } from '../hooks/useSsbjApprovalBlocker';
import { useSsbjMemberRoleMap } from '../hooks/useSsbjMemberRoleMap';
import { useSsbjReportMembers, useSsbjReportMyRole } from '../hooks/useSsbjReportOverview';
import { useSsbjReportStatus } from '../hooks/useSsbjReportStatus';
import { memberName } from '../services/memberService';
import type { SsbjReportStatusChangeResult } from '../services/reportWorkflowClient';
import type { SsbjReportWorkingRecord } from '../types';
import { canApproveSsbj, effectiveSsbjRole } from '../utils/memberRole';
import { SSBJ_STATUS_ACTION_LABELS, ssbjStatusActions } from '../utils/reportStatus';
import { SsbjReopenDialog } from './SsbjReopenDialog.client';
import { SsbjReportStatusBadge } from './SsbjReportStatusBadge';

const DESCRIPTIONS = {
  draft: '入力が終わったら、自分以外の承認者（承認担当か管理者）を選んでレビューを依頼します。',
  in_review: '承認者が内容を確認しています。承認すると、その時点の内容で保存版を作り、編集できなくなります。',
  approved: '承認済みのため、作業中の内容を編集できません。変更するには、承認者か管理者が差戻します。',
} as const;

interface SsbjReportStatusCardProps {
  report: SsbjReportWorkingRecord;
  /** 状態を変えた後（レポートを読み直させる）。 */
  onChanged: (result: SsbjReportStatusChangeResult) => void;
  /** 基本情報の編集中など、未保存の入力があるとき true（承認・依頼させない）。 */
  disabled: boolean;
  /** 作成中のとき、承認者の選択と依頼ボタンの上に出す依頼の前の点検表（依頼できる人にだけ渡す。依頼は止めない）。 */
  checklist?: ReactNode;
}

export const SsbjReportStatusCard = ({ report, onChanged, disabled, checklist }: SsbjReportStatusCardProps) => {
  // レポートの中の画面では、レイアウトの SsbjReportOverviewProvider が読んだ利用者の一覧とロールを使う（読み直さない）。
  const { members, currentUserId, errorMessage: membersError } = useSsbjReportMembers();
  const myRole = useSsbjReportMyRole();
  const memberRoles = useSsbjMemberRoleMap();
  const status = useSsbjReportStatus(report, onChanged);
  const approval = useSsbjApprovalBlocker(report.id, report.review.status, report.draftRevision);
  const [reopenOpen, setReopenOpen] = useState<boolean>(false);
  const { review } = report;
  const actions = ssbjStatusActions(review, currentUserId, myRole.role, approval.blocker);
  const reasons = [...new Set(actions.flatMap(option => (option.allowed || !option.reason ? [] : [option.reason])))];
  // 承認者に選べるのは、自分以外の承認担当か管理者。前回の承認者が選べない人だったときは、未選択から始める。
  const approverOptions = members.filter(member => member.id !== currentUserId &&
    canApproveSsbj(effectiveSsbjRole(member.role, memberRoles.roles.get(member.id) ?? null)));
  const approverValue = approverOptions.some(member => member.id === status.approverUserId) ? status.approverUserId : '';
  const errorMessage = status.errorMessage || membersError || myRole.errorMessage || memberRoles.errorMessage ||
    approval.errorMessage;

  const runAction = (action: (typeof actions)[number]['action']) => {
    if (action === 'reopen') {
      setReopenOpen(true);
      return;
    }
    void status.run(action, action === 'submit' ? { approverUserId: approverValue } : {});
  };

  const confirmReopen = async (reason: string) => {
    const result = await status.run('reopen', { comment: reason });
    if (result) setReopenOpen(false);
  };

  return (
    <Card id="ssbj-report-status" data-testid="ssbj-report-status-card">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-base font-bold">状態と承認</h2>
        <SsbjReportStatusBadge status={review.status} />
      </div>
      <p className="m-0 mb-3 text-sm text-text-muted">{DESCRIPTIONS[review.status]}</p>

      <dl className="m-0 mb-4 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
        <dt className="text-xs font-semibold text-text-muted">承認者</dt>
        <dd className="m-0">{review.approverUserId ? memberName(members, review.approverUserId) : '未指定'}</dd>
        {review.status !== 'draft' && review.reviewRequestedByUserId && (
          <>
            <dt className="text-xs font-semibold text-text-muted">レビューの依頼</dt>
            <dd className="m-0">{memberName(members, review.reviewRequestedByUserId)}</dd>
          </>
        )}
        {review.status === 'approved' && review.approvedAt && (
          <>
            <dt className="text-xs font-semibold text-text-muted">承認</dt>
            <dd className="m-0">
              {memberName(members, review.approvedByUserId)}（{formatDateTime(review.approvedAt)}）
              {review.approvedVersionId && (
                <>
                  {' '}・{' '}
                  <Link
                    href={`/ssbj/${encodeURIComponent(report.id)}/preview?source=${encodeURIComponent(review.approvedVersionId)}`}
                    className="font-semibold text-primary hover:underline"
                  >
                    承認した保存版を見る
                  </Link>
                </>
              )}
            </dd>
          </>
        )}
      </dl>

      <div className="flex flex-col gap-3">
        {review.status === 'draft' && checklist}
        {review.status === 'draft' && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ssbj-status-approver">承認者（自分以外）</Label>
            <select
              id="ssbj-status-approver"
              className="gt-field gt-field-select"
              value={approverValue}
              disabled={status.isSaving || disabled}
              onChange={event => status.setApproverUserId(event.target.value)}
            >
              <option value="">選んでください</option>
              {approverOptions.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
            </select>
            {!memberRoles.isLoading && approverOptions.length === 0 && (
              <p className="m-0 text-xs text-text-muted">
                承認者に選べる人（自分以外の承認担当か管理者）がいません。管理者が「SSBJ の権限」で承認担当を割り当てます。
              </p>
            )}
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ssbj-status-comment">コメント（任意。操作履歴に残ります）</Label>
          <Textarea
            id="ssbj-status-comment"
            rows={2}
            maxLength={1000}
            value={status.comment}
            disabled={status.isSaving || disabled}
            onChange={event => status.setComment(event.target.value)}
          />
        </div>
        {errorMessage && !reopenOpen && <p role="alert" className="m-0 text-sm text-danger">{errorMessage}</p>}
        {disabled && (
          <p className="m-0 text-xs text-text-muted">基本情報の編集中は操作できません。先に変更を保存するか、キャンセルしてください。</p>
        )}
        <div className="flex flex-wrap gap-2">
          {actions.map(option => (
            <Button
              key={option.action}
              type="button"
              variant={option.action === 'approve' || option.action === 'submit' ? 'default' : 'outline'}
              disabled={!option.allowed || status.isSaving || disabled}
              onClick={() => runAction(option.action)}
            >
              {status.isSaving ? '処理中...' : SSBJ_STATUS_ACTION_LABELS[option.action]}
            </Button>
          ))}
        </div>
        {reasons.map(reason => <p key={reason} className="m-0 text-xs text-text-muted">{reason}</p>)}
      </div>

      {/* 開くたびに理由の入力を空から始めるため、開いている間だけ描く。 */}
      {reopenOpen && (
        <SsbjReopenDialog
          open
          approved={review.status === 'approved'}
          isBusy={status.isSaving}
          errorMessage={status.errorMessage}
          onConfirm={reason => void confirmReopen(reason)}
          onCancel={() => setReopenOpen(false)}
        />
      )}
    </Card>
  );
};
