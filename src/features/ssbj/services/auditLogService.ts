// SSBJ レポートの操作履歴（ssbj_audit_logs）の取得と、ファイル出力の記録（docs/ssbj-spec.md §13「操作履歴」）。
// ブラウザの Supabase クライアント（= Client Component）からのみ呼ぶこと。自組織の履歴だけが見える（RLS）。
// 履歴は DB のトリガーと RPC が書く。画面から書けるのはファイル出力の記録（record_ssbj_export）だけ。

import { createClient } from '@/lib/supabase/client';
import { fetchAllRows } from '@/lib/supabaseRows';
import { SSBJ_AUDIT_ACTIONS, type SsbjAuditAction, type SsbjAuditLog, type SsbjExportFormat } from '../types';

/** 画面に読み込む件数の上限（新しい順）。出力もこの範囲で行う。 */
export const SSBJ_AUDIT_LOG_LIMIT = 1000;

const SELECT_COLUMNS = 'id, reportId, actorUserId, action, targetType, targetId, changedColumns, details, createdAt';

type SsbjAuditLogRow = {
  id: number;
  reportId: string;
  actorUserId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  changedColumns: string[] | null;
  details: unknown;
  createdAt: string;
};

/** DB 行 → 操作履歴。操作の種類が不明な行は例外にする（DB の check 制約と食い違っている）。 */
export const toSsbjAuditLog = (row: SsbjAuditLogRow): SsbjAuditLog => {
  if (!(SSBJ_AUDIT_ACTIONS as readonly string[]).includes(row.action)) {
    throw new Error(`操作履歴の操作が不正です: ${row.action}`);
  }
  return {
    id: row.id,
    reportId: row.reportId,
    actorUserId: row.actorUserId,
    action: row.action as SsbjAuditAction,
    targetType: row.targetType,
    targetId: row.targetId,
    changedColumns: row.changedColumns,
    details: typeof row.details === 'object' && row.details !== null ? (row.details as Record<string, unknown>) : {},
    createdAt: row.createdAt,
  };
};

/** レポートの操作履歴（新しい順、最大 SSBJ_AUDIT_LOG_LIMIT 件）。 */
export const listSsbjAuditLogs = async (reportId: string): Promise<SsbjAuditLog[]> => {
  const { data, error } = await createClient()
    .from('ssbj_audit_logs')
    .select(SELECT_COLUMNS)
    .eq('reportId', reportId)
    .order('id', { ascending: false })
    .limit(SSBJ_AUDIT_LOG_LIMIT);
  if (error) throw new Error('操作履歴の取得に失敗しました');
  return ((data ?? []) as SsbjAuditLogRow[]).map(toSsbjAuditLog);
};

/**
 * 証跡一式（R2-33）用: 選んだ保存版の作成の記録と、その版を承認した記録（古い順）。件数の上限で落ちないよう、
 * レポート ID と保存版 ID で DB 側で絞る（版の作成は targetId = 版の ID、承認は details.versionId = 版の ID）。
 */
export const listSsbjVersionAuditLogs = async (reportId: string, versionId: string): Promise<SsbjAuditLog[]> => {
  const supabase = createClient();
  const logs = () => supabase.from('ssbj_audit_logs').select(SELECT_COLUMNS).eq('reportId', reportId);
  const errorMessage = '保存版の作成・承認の記録の取得に失敗しました';
  const [created, approved] = await Promise.all([
    fetchAllRows<SsbjAuditLogRow>((from, to) => logs()
      .eq('action', 'version_create').eq('targetType', 'version').eq('targetId', versionId)
      .order('id', { ascending: true }).range(from, to), errorMessage),
    fetchAllRows<SsbjAuditLogRow>((from, to) => logs()
      .eq('action', 'status_change').eq('details->>operation', 'approve').eq('details->>versionId', versionId)
      .order('id', { ascending: true }).range(from, to), errorMessage),
  ]);
  return [...created, ...approved].sort((a, b) => a.id - b.id).map(toSsbjAuditLog);
};

/**
 * 証跡一式（R2-33）用: レポートの操作履歴のすべて（出力した時点まで。新しい順）。PostgREST の上限（1 リクエスト 1,000 件）で
 * 切り詰められないよう、古い順に 1,000 件ずつ読む（読んでいる間に増えた記録で、ページの境目がずれないように）。
 */
export const listAllSsbjAuditLogs = async (reportId: string): Promise<SsbjAuditLog[]> => {
  const supabase = createClient();
  const rows = await fetchAllRows<SsbjAuditLogRow>((from, to) => supabase
    .from('ssbj_audit_logs').select(SELECT_COLUMNS).eq('reportId', reportId)
    .order('id', { ascending: true }).range(from, to), '操作履歴の取得に失敗しました');
  return rows.map(toSsbjAuditLog).reverse();
};

/**
 * レポートの最新の状態の変更 1 件（無ければ null）。差戻しの理由を画面の上に出すかの判定に使う
 * （状態の変更は必ず 1 件ずつ記録されるので、最新の 1 件が今の状態に至った操作になる）。
 */
export const getLatestSsbjStatusChange = async (reportId: string): Promise<SsbjAuditLog | null> => {
  const { data, error } = await createClient()
    .from('ssbj_audit_logs')
    .select(SELECT_COLUMNS)
    .eq('reportId', reportId)
    .eq('action', 'status_change')
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error('差戻しの理由の取得に失敗しました');
  return data ? toSsbjAuditLog(data as SsbjAuditLogRow) : null;
};

/**
 * 最新のレビュー依頼の日時（操作履歴の最後の状態の変更のうち、依頼 submit の記録）。依頼したことが無ければ null。
 * 保存履歴の「版を比べる」で、既定の比べる版（依頼より前の最後の版）を決めるために使う。閲覧者は操作履歴を読めない（RLS）ので呼ばない。
 */
export const getLatestSsbjReviewRequestAt = async (reportId: string): Promise<string | null> => {
  const { data, error } = await createClient()
    .from('ssbj_audit_logs')
    .select('createdAt')
    .eq('reportId', reportId)
    .eq('action', 'status_change')
    .eq('details->>operation', 'submit')
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error('レビュー依頼の記録の取得に失敗しました');
  const row = data as { createdAt: string } | null;
  return row?.createdAt ?? null;
};

/**
 * ファイルの出力を操作履歴に記録する（出力の直前に呼ぶ）。記録できなければ例外にし、呼び出し元は出力を中止する
 * （誰がいつ出力したかを残せない出力をさせないため）。
 */
export const recordSsbjExport = async (
  reportId: string,
  format: SsbjExportFormat,
  versionId: string | null = null,
): Promise<void> => {
  const { error } = await createClient().rpc('record_ssbj_export', {
    p_report_id: reportId,
    p_format: format,
    p_version_id: versionId,
  });
  if (error) throw new Error('出力の記録を保存できなかったため、出力を中止しました');
};
