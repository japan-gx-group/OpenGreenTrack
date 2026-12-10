'use client';

// 項目ごとの根拠文書参照。保管先などの内部記録は開示用参照文とは別に表示する。
// どの文章の項目の根拠かは、「章」と「項目」（その章の文章の項目を名前で選ぶ）の 2 つの選択で決め、保存する項目 ID（`章.項目`）は
// アプリが選んだ項目から決める（利用者に識別子を入力させない。画面にも項目 ID を出さない）。保存の形と検証は変えていない。
// 以前に識別子を手で入れた、要求項目マスターに無い項目の根拠は、編集するときに「（一覧に無い項目）」として選べるように残す
// （勝手に書き換えない）。新しく選べるのはマスターの項目だけ。
// 登録・保存・削除が終わったら、トーストで知らせる。
// 右のプレビューで根拠文書を押すと、左のその行へ移り、編集できれば編集のダイアログを開く。
// ほかの画面の右のプレビューから移ってきたときは、読み込み後にその行まで動かす（useSsbjHashTarget）。
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, FileCheck2, FileSearch, Pencil, Plus, Trash2 } from 'lucide-react';
import { PageHeading } from '@/components/layout/PageHeading';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LoadingIndicator } from '@/components/ui/PageLoading';
import { Toast } from '@/components/ui/Toast.client';
import { useToast } from '@/hooks/useToast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { formatDateTime } from '@/lib/datetime';
import { useSsbjEvidence } from '../hooks/useSsbjEvidence';
import { useSsbjFileHash } from '../hooks/useSsbjFileHash';
import { useSsbjHashTarget } from '../hooks/useSsbjHashTarget';
import { useSsbjReport } from '../hooks/useSsbjReport';
import { createSsbjEvidence, deleteSsbjEvidence, updateSsbjEvidence } from '../services/evidenceService';
import {
  SSBJ_FIELD_STATES, SSBJ_SECTION_IDS, SSBJ_SECTION_LABELS,
  type SsbjEvidence, type SsbjFieldState, type SsbjSectionId,
} from '../types';
import { revealSsbjAnchor } from '../utils/editorScroll';
import { formatFieldValue, SSBJ_FIELD_STATE_LABELS } from '../utils/fieldValue';
import {
  EMPTY_SSBJ_EVIDENCE_FORM, normalizeSsbjEvidenceInput, toSsbjEvidenceFormValues,
  validateSsbjEvidenceInput, type SsbjEvidenceFormValues,
} from '../utils/evidence';
import { isSsbjItemId } from '../utils/ids';
import { SSBJ_PREVIEW_KEYS, ssbjPreviewAnchorId } from '../utils/previewTarget';
import { findSsbjNarrativeItem, ssbjNarrativeItemsOfSection } from '../utils/requirementMaster';
import { formatLinkTargetWithLabel } from '../utils/riskOpportunity';
import { SsbjTabIntro } from './SsbjTabIntro';
import { useSsbjMyRole } from '../hooks/useSsbjMyRole';
import { isSsbjReadOnly } from '../utils/reportStatus';
import { SsbjLockedNotice } from './SsbjLockedNotice';
import { SsbjRoleNotice } from './SsbjRoleNotice';
import { SsbjEditorLayout } from './SsbjEditorLayout.client';
import { SsbjEvidenceFileFields } from './SsbjEvidenceFileFields.client';
import { SsbjEvidenceFileVerifyDialog } from './SsbjEvidenceFileVerifyDialog.client';

const Detail = ({ label, value, mono = false }: { label: string; value: string | null; mono?: boolean }) => (
  <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
    <dt className="w-40 shrink-0 text-xs font-semibold text-text-muted">{label}</dt>
    <dd className={`m-0 whitespace-pre-wrap [overflow-wrap:anywhere] ${mono ? 'font-mono text-xs' : 'text-sm'}`}>{value ?? '未入力'}</dd>
  </div>
);

export const SsbjEvidencePage = ({ reportId }: { reportId: string }) => {
  const { toast, showToast } = useToast();
  const { report, isLoading: isReportLoading, errorMessage: reportError, isNotFound } = useSsbjReport(reportId);
  // 承認済みか、SSBJ のロールが入力担当でも管理者でもなければ、編集の操作を出さない（DB も止める）。
  const myRole = useSsbjMyRole();
  const list = useSsbjEvidence(reportId, report !== null);
  const [editing, setEditing] = useState<SsbjEvidence | 'new' | null>(null);
  const [deleting, setDeleting] = useState<SsbjEvidence | null>(null);
  const [verifying, setVerifying] = useState<SsbjEvidence | null>(null);
  const fileHash = useSsbjFileHash();
  const [form, setForm] = useState<SsbjEvidenceFormValues>(EMPTY_SSBJ_EVIDENCE_FORM);
  const [formError, setFormError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const setField = <K extends keyof SsbjEvidenceFormValues>(key: K, value: SsbjEvidenceFormValues[K]) =>
    setForm(previous => ({ ...previous, [key]: value }));

  const openForm = (item: SsbjEvidence | 'new') => {
    setForm(item === 'new' ? EMPTY_SSBJ_EVIDENCE_FORM : toSsbjEvidenceFormValues(item));
    setFormError('');
    fileHash.reset();
    setEditing(item);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!report || !editing || isSaving || fileHash.isHashing) return;
    const input = normalizeSsbjEvidenceInput(form);
    const errors = validateSsbjEvidenceInput(input);
    if (errors.length) { setFormError(errors.join('。')); return; }
    setIsSaving(true);
    setFormError('');
    try {
      const saved = editing === 'new'
        ? await createSsbjEvidence(report, input)
        : await updateSsbjEvidence(editing.id, input);
      list.upsert(saved);
      setEditing(null);
      showToast(editing === 'new' ? '根拠文書を登録しました' : '根拠文書を保存しました', 'success');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : '根拠文書の保存に失敗しました');
    } finally {
      setIsSaving(false);
    }
  };

  const remove = async () => {
    if (!deleting || isDeleting) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      await deleteSsbjEvidence(deleting.id);
      list.remove(deleting.id);
      setDeleting(null);
      showToast('根拠文書を削除しました', 'success');
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : '根拠文書の削除に失敗しました');
    } finally {
      setIsDeleting(false);
    }
  };

  useSsbjHashTarget(!isReportLoading && report !== null && !list.isLoading && !list.errorMessage);

  // 右のプレビューで押した根拠文書へ移り、編集できれば編集のダイアログを開く（閲覧だけのロール・承認済みは移るだけ）。
  const selectFromPreview = (key: string) => {
    if (!report) return;
    revealSsbjAnchor(ssbjPreviewAnchorId(key));
    const item = list.items.find(candidate => SSBJ_PREVIEW_KEYS.evidence(candidate.id) === key);
    if (item && !isSsbjReadOnly(report.review, myRole.role)) openForm(item);
  };

  // 項目 ID は `章.項目`。章だけ選んで項目をまだ選んでいない間は `章.`（項目は空）にしておく。
  const dot = form.itemId.indexOf('.');
  const section = form.itemId.slice(0, dot) as SsbjSectionId;
  const chosenItemId = isSsbjItemId(form.itemId) ? form.itemId : '';
  // 編集前から保存されていた、要求項目マスターに無い項目（同じ章を選んでいる間だけ選択肢に出す）。
  const savedUnknownItemId = editing !== null && editing !== 'new' && !findSsbjNarrativeItem(editing.itemId)
    && editing.itemId.startsWith(`${section}.`) ? editing.itemId : null;

  return (
    <div className="page-content gt-scroll relative">
      <PageHeading
        title="根拠文書・主管部署"
        description={report?.title ?? 'SSBJレポートの根拠情報'}
        showFiscalYear={false}
        primaryAction={report && !isSsbjReadOnly(report.review, myRole.role)
          ? <Button type="button" onClick={() => openForm('new')}><Plus size={16} />根拠文書を追加</Button>
          : null}
      />
      <Toast toast={toast} />
      <div className="flex flex-col gap-4">
        <Link href={`/ssbj/${encodeURIComponent(reportId)}`} className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
          <ArrowLeft size={16} /> レポート詳細へ戻る
        </Link>
        <SsbjTabIntro path="evidence" />
        {report && <SsbjLockedNotice report={report} />}
        {report && <SsbjRoleNotice role={myRole.role} isLoading={myRole.isLoading} />}
        {(reportError || list.errorMessage) && <p role="alert" className="rounded-md bg-danger-light px-4 py-3 text-sm text-danger">{reportError || list.errorMessage}</p>}
        {isReportLoading || (report && list.isLoading) ? (
          <Card><LoadingIndicator label="根拠文書を読み込んでいます..." /></Card>
        ) : isNotFound ? (
          <Card className="flex flex-col items-center justify-center py-16 text-center">
            <FileCheck2 aria-hidden="true" size={48} className="mb-3 text-text-muted opacity-50" />
            <p className="text-lg font-bold text-text-muted">SSBJレポートが見つかりません</p>
          </Card>
        ) : report && !list.errorMessage ? (
          <SsbjEditorLayout
            report={report}
            overrides={{ evidence: list.items }}
            screen="evidence"
            onSelectTarget={selectFromPreview}
            activeTargetKey={editing && editing !== 'new' ? SSBJ_PREVIEW_KEYS.evidence(editing.id) : null}
          >
            <Card id="ssbj-evidence-list">
              <h2 className="mb-4 text-base font-bold">登録済みの根拠文書（{list.items.length}件）</h2>
              {list.items.length === 0 ? <p className="text-sm text-text-muted">根拠文書はまだ登録されていません。</p> : (
                <ul className="flex flex-col gap-3">
                  {list.items.map(item => (
                    <li key={item.id} id={ssbjPreviewAnchorId(SSBJ_PREVIEW_KEYS.evidence(item.id))} className="rounded-lg border border-border p-4">
                      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                        <div><p className="text-xs text-text-muted">{formatLinkTargetWithLabel(item.itemId)} · 資料名（内部記録）</p><h3 className="text-sm font-bold">{item.documentTitle}</h3></div>
                        <div className="flex flex-wrap gap-2">
                          {/* 照合は何も保存しないため、承認済みでも出す。 */}
                          {item.fileSha256 && <Button type="button" variant="outline" size="sm" onClick={() => setVerifying(item)}><FileSearch size={14} />照合</Button>}
                          {!isSsbjReadOnly(report.review, myRole.role) && (
                            <>
                              <Button type="button" variant="outline" size="sm" onClick={() => openForm(item)}><Pencil size={14} />編集</Button>
                              <Button type="button" variant="outline" size="sm" onClick={() => { setDeleteError(''); setDeleting(item); }}><Trash2 size={14} />削除</Button>
                            </>
                          )}
                        </div>
                      </div>
                      <dl className="flex flex-col gap-2">
                        <Detail label="開示用参照文" value={formatFieldValue(item.disclosure)} />
                        <Detail label="版（内部記録）" value={item.documentVersion} />
                        <Detail label="保管先（内部記録）" value={item.internalLocation} />
                        <Detail label="参照位置（内部記録）" value={item.referencePosition} />
                        <Detail label="主管部署（内部記録）" value={item.ownerDepartment} />
                        <Detail
                          label="ファイル（内部記録）"
                          value={item.fileName && `${item.fileName}${item.fileRecordedAt ? `（${formatDateTime(item.fileRecordedAt)} に記録）` : ''}`}
                        />
                        <Detail label="SHA-256（内部記録）" value={item.fileSha256} mono />
                        <Detail label="保管先での版 ID（内部記録）" value={item.fileStorageVersionId} />
                        <Detail label="保存担当（内部記録）" value={item.fileStoredBy} />
                      </dl>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </SsbjEditorLayout>
        ) : null}
      </div>

      <Dialog open={editing !== null} onOpenChange={open => { if (!open && !isSaving) setEditing(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <form onSubmit={event => void save(event)} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>{editing === 'new' ? '根拠文書の登録' : '根拠文書の編集'}</DialogTitle>
              <DialogDescription>変更は作業中の内容です。固定版に残すにはレポート詳細で「保存版を作成」を押してください。</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-1"><Label htmlFor="evidence-section">章</Label>
              {/* 章を変えたら、項目は選び直してもらう（別の章の項目を残さない）。 */}
              <Select value={section} onValueChange={value => setField('itemId', `${value}.`)} disabled={isSaving}>
                <SelectTrigger id="evidence-section" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{SSBJ_SECTION_IDS.map(id => <SelectItem key={id} value={id}>{SSBJ_SECTION_LABELS[id]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1"><Label htmlFor="evidence-item">項目 *</Label>
              <Select value={chosenItemId} onValueChange={value => setField('itemId', value)} disabled={isSaving}>
                <SelectTrigger id="evidence-item" className="w-full"><SelectValue placeholder="項目を選んでください" /></SelectTrigger>
                <SelectContent>
                  {ssbjNarrativeItemsOfSection(section).map(item => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}
                  {savedUnknownItemId && <SelectItem value={savedUnknownItemId}>（一覧に無い項目）</SelectItem>}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1"><Label htmlFor="evidence-title">資料名（内部記録） *</Label><Input id="evidence-title" value={form.documentTitle} onChange={event => setField('documentTitle', event.target.value)} disabled={isSaving} required /></div>
            <div className="flex flex-col gap-1"><Label htmlFor="evidence-version">版（任意・内部記録）</Label><Input id="evidence-version" value={form.documentVersion} onChange={event => setField('documentVersion', event.target.value)} disabled={isSaving} /></div>
            <div className="flex flex-col gap-1"><Label htmlFor="evidence-location">保管先（任意・内部記録）</Label><Input id="evidence-location" value={form.internalLocation} onChange={event => setField('internalLocation', event.target.value)} disabled={isSaving} /></div>
            <div className="flex flex-col gap-1"><Label htmlFor="evidence-position">参照位置（任意・内部記録）</Label><Input id="evidence-position" value={form.referencePosition} onChange={event => setField('referencePosition', event.target.value)} disabled={isSaving} /></div>
            <div className="flex flex-col gap-1"><Label htmlFor="evidence-department">主管部署（任意・内部記録）</Label><Input id="evidence-department" value={form.ownerDepartment} onChange={event => setField('ownerDepartment', event.target.value)} disabled={isSaving} /></div>
            <div className="flex flex-col gap-1"><Label htmlFor="evidence-state">開示用参照文の状態</Label>
              <Select value={form.disclosureState} onValueChange={value => setField('disclosureState', value as SsbjFieldState)} disabled={isSaving}>
                <SelectTrigger id="evidence-state" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{SSBJ_FIELD_STATES.map(state => <SelectItem key={state} value={state}>{SSBJ_FIELD_STATE_LABELS[state]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {form.disclosureState === 'answered' && <div className="flex flex-col gap-1"><Label htmlFor="evidence-disclosure">開示用参照文</Label><Textarea id="evidence-disclosure" value={form.disclosureText} onChange={event => setField('disclosureText', event.target.value)} disabled={isSaving} required /></div>}
            <SsbjEvidenceFileFields
              values={form}
              saved={editing !== null && editing !== 'new' ? editing : null}
              fileHash={fileHash}
              disabled={isSaving}
              onChange={patch => setForm(previous => ({ ...previous, ...patch }))}
            />
            {formError && <p role="alert" className="text-sm text-danger">{formError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={isSaving} onClick={() => setEditing(null)}>キャンセル</Button>
              <Button type="submit" disabled={isSaving || fileHash.isHashing}>{isSaving ? '保存中...' : '保存する'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleting !== null} onOpenChange={open => { if (!open && !isDeleting) setDeleting(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>根拠文書を削除</DialogTitle><DialogDescription>「{deleting?.documentTitle}」を作業中の内容から削除します。保存済みの固定版は変わりません。</DialogDescription></DialogHeader>
          {deleteError && <p role="alert" className="text-sm text-danger">{deleteError}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isDeleting} onClick={() => setDeleting(null)}>キャンセル</Button>
            <Button type="button" variant="destructive" disabled={isDeleting} onClick={() => void remove()}>{isDeleting ? '削除中...' : '削除する'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 開くたびに前の照合結果を消すため、対象ごとに作り直す。 */}
      <SsbjEvidenceFileVerifyDialog key={verifying?.id ?? 'closed'} evidence={verifying} onClose={() => setVerifying(null)} />
    </div>
  );
};
