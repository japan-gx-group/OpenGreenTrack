'use client';

// 証跡一式（R2-33）の出力の状態と送信。保存版を選び、内部メモ・内部記録を含めるか（既定は含めない）を決めて出力する。
// 出力は操作履歴に記録してから行う（記録できなければ出力しない）。
// 承認の状況（今の承認版か・承認したことがあるか）は、その版の承認の記録から決め、確認のダイアログとサマリで同じ言葉を使う
// （utils/auditTrail.ts の ssbjTrailApprovalOf）。

import { useState } from 'react';
import { listAllSsbjAuditLogs, listSsbjVersionAuditLogs, recordSsbjExport } from '../services/auditLogService';
import { buildSsbjAuditTrailSheets, getSsbjAuditTrailDetails, ssbjAuditTrailFileName } from '../services/auditTrailService';
import { getCurrentSsbjUserId, listSsbjMembers, memberName } from '../services/memberService';
import { getSsbjCsvVersion } from '../services/versionExportService';
import { buildSsbjWorkbook, downloadSsbjWorkbook } from '../services/versionXlsx';
import { ssbjTrailApprovalOf, type SsbjTrailApproval } from '../utils/auditTrail';

export const useSsbjAuditTrailExport = (reportId: string, approvedVersionId: string | null) => {
  /** 出力の確認を開いている保存版。 */
  const [versionId, setVersionId] = useState<string | null>(null);
  /** 確認を開いている保存版の承認の状況（読み込み中・読めなかったときは null。どの版のものかと一緒に持つ）。 */
  const [approvalOf, setApprovalOf] = useState<{ versionId: string; approval: SsbjTrailApproval } | null>(null);
  const [internalRecords, setInternalRecords] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const open = (id: string) => {
    setVersionId(id);
    // 内部記録は、出力のたびに既定（含めない）に戻す（前回の選択のまま社外に渡さないため）。
    setInternalRecords(false);
    setErrorMessage('');
    // 承認の状況は、確認のダイアログに出すために読む。読めなくても出力はでき、出力の時に読み直してサマリに書く。
    listSsbjVersionAuditLogs(reportId, id)
      .then(logs => setApprovalOf({ versionId: id, approval: ssbjTrailApprovalOf(id, approvedVersionId, logs) }))
      .catch(() => undefined);
  };
  const close = () => { if (!isExporting) setVersionId(null); };

  const exportTrail = async (): Promise<boolean> => {
    if (!versionId || isExporting) return false;
    setIsExporting(true);
    setErrorMessage('');
    try {
      const version = await getSsbjCsvVersion(reportId, versionId);
      const [trail, versionLogs, allLogs, members, userId] = await Promise.all([
        getSsbjAuditTrailDetails(version.snapshot.report.fiscalYearId),
        listSsbjVersionAuditLogs(reportId, version.id),
        listAllSsbjAuditLogs(reportId),
        listSsbjMembers(),
        getCurrentSsbjUserId(),
      ]);
      const nameOf = (id: string | null) => memberName(members, id);
      const generatedAt = new Date().toISOString();
      const sheets = buildSsbjAuditTrailSheets({
        version,
        approval: ssbjTrailApprovalOf(version.id, approvedVersionId, versionLogs),
        generatedAt,
        generatedBy: nameOf(userId),
        internalRecords,
      }, trail, { version: versionLogs, all: allLogs }, nameOf);
      const workbook = await buildSsbjWorkbook(sheets);
      // 記録してから出力する（誰がいつ出力したかを残せない出力をさせない）。
      await recordSsbjExport(reportId, 'trail_xlsx', version.id);
      await downloadSsbjWorkbook(workbook, ssbjAuditTrailFileName(version.versionNumber, generatedAt));
      setVersionId(null);
      return true;
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : '証跡一式の出力に失敗しました');
      return false;
    } finally {
      setIsExporting(false);
    }
  };

  return {
    versionId,
    approval: approvalOf && approvalOf.versionId === versionId ? approvalOf.approval : null,
    internalRecords,
    setInternalRecords,
    isExporting,
    errorMessage,
    open,
    close,
    exportTrail,
  };
};
