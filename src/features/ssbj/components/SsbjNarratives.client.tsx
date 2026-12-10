'use client';

// ガバナンス・戦略等の文章（企業固有の補足を含む）の画面（T05。/ssbj/[reportId]/narratives）。
// 要求項目マスターの文章の項目を章ごとに並べ、項目ごとに開示する文章と内部メモを編集する。
// 同じ章で文章以外の画面で答える要求（リスク・機会、GHG、基本情報など）は、どこで答えるかを案内する。
// 変更は作業中の内容で、保存版にはレポート詳細の「保存版を作成」で残す（docs/ssbj-spec.md §8）。
// 右側（SsbjEditorLayout）に、編集中の文章をその場で反映したプレビューと、OGT の値（参照用）を出す。
// 保存していない文章がある間は、見出しの横に「未保存 n」を出し、画面を離れる操作を止めて聞く
// （タブを閉じる・再読み込みはブラウザの確認、アプリの中の移動は SsbjUnsavedChangesDialog）。
// 左で扱っている項目（編集を始めた・フォーカスした）へ右のプレビューも動き、右の項目を押すと左のその入力カードへ移る。
// 項目の「保存して次へ」で保存したら、画面の並びで次の入力済みでない項目の編集を開く。
// 一覧の上に目次（SsbjNarrativeToc。スクロールしても付いてこない）を出し、項目ごとの状態の印からその項目へ移れる。
// 編集中のカードは 1 つにする（hooks/useSsbjNarrativeEditing.ts）。カードの「編集」・右のプレビューの項目・「保存して次へ」で
// 別のカードを開くとき、編集中のカードに変更が無ければ閉じてから開き、変更があれば SsbjUnsavedChangesDialog で確かめる。
// 項目へ移ったときは、固定した上のバーとタブのすぐ下に来る（カードと、章・項目の目印の scroll-margin-top）。
// ほかの画面の右のプレビューで文章の項目を押して移ってきたときは、読み込み後にその項目まで動かす（useSsbjHashTarget）。

import { useCallback, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Link from 'next/link';
import { ArrowLeft, FileCheck2 } from 'lucide-react';
import { PageHeading } from '@/components/layout/PageHeading';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { LoadingIndicator } from '@/components/ui/PageLoading';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { useSsbjEditorItemFocus } from '../hooks/useSsbjEditorItemFocus';
import { useSsbjHashTarget } from '../hooks/useSsbjHashTarget';
import { useSsbjNarrativeDrafts } from '../hooks/useSsbjNarrativeDrafts';
import { useSsbjNarrativeEditing } from '../hooks/useSsbjNarrativeEditing';
import { useSsbjNarratives } from '../hooks/useSsbjNarratives';
import { useSsbjReport } from '../hooks/useSsbjReport';
import { saveSsbjNarrative } from '../services/narrativeService';
import {
  SSBJ_SECTION_IDS,
  SSBJ_SECTION_LABELS,
  type SsbjDisclosableText,
  type SsbjItemId,
  type SsbjNarrativeTemplateInput,
  type SsbjRequirement,
  type SsbjSectionId,
} from '../types';
import {
  mergeSsbjNarrativeDrafts,
  ssbjNarrativeAnchorId,
  ssbjNarrativeEntriesOfSection,
  ssbjNarrativeIsRemaining,
  ssbjNextNarrativeToEdit,
} from '../utils/narrative';
import { ssbjScrollBehavior } from '../utils/editorScroll';
import { useSsbjMyRole } from '../hooks/useSsbjMyRole';
import { isSsbjReadOnly } from '../utils/reportStatus';
import { SSBJ_REQUIREMENTS, formatRequirementReferences, ssbjItemLabel } from '../utils/requirementMaster';
import { SSBJ_STICKY_SCROLL_MARGIN } from '../utils/stickyTop';
import { SsbjEditorLayout } from './SsbjEditorLayout.client';
import { SsbjLockedNotice } from './SsbjLockedNotice';
import { SsbjRoleNotice } from './SsbjRoleNotice';
import { SsbjNarrativeItemCard, type SsbjNarrativeItemCardHandle } from './SsbjNarrativeItemCard.client';
import { SsbjNarrativeToc } from './SsbjNarrativeToc';
import { SsbjTabIntro } from './SsbjTabIntro';
import { SsbjUnsavedChangesDialog } from './SsbjUnsavedChangesDialog.client';

// 文章以外で答える要求の案内先（path はレポート配下のパス。null は画面で入力しないもの）。
const OTHER_TARGETS: Record<Exclude<SsbjRequirement['inputTarget']['kind'], 'narrative'>, { label: string; path: string | null }> = {
  basic_info: { label: '基本情報', path: '' },
  risks_opportunities: { label: 'リスク・機会', path: 'risks' },
  time_horizons: { label: 'リスク・機会（時間軸の定義）', path: 'risks' },
  ghg: { label: 'GHG排出量の候補値', path: 'ghg' },
  external_emissions: { label: '外部で算定した排出量', path: 'external' },
  notice: { label: 'プレビュー・出力の注記（入力は不要）', path: null },
};

const OtherRequirements = ({ reportId, requirements }: { reportId: string; requirements: SsbjRequirement[] }) => {
  const others = requirements.filter(requirement => requirement.inputTarget.kind !== 'narrative');
  if (others.length === 0) return null;
  return (
    <div className="rounded-md border border-border px-4 py-3 text-xs text-text-muted">
      <p className="m-0 mb-1 font-semibold">文章以外の画面で入力する要求項目</p>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {others.map(requirement => {
          const kind = requirement.inputTarget.kind as keyof typeof OTHER_TARGETS;
          const target = OTHER_TARGETS[kind];
          return (
            <li key={requirement.id}>
              {/* 要求 ID は画面に出さず、項番号を添える。 */}
              {requirement.summary}（{formatRequirementReferences(requirement)}） →{' '}
              {target.path === null ? target.label : (
                <Link
                  href={`/ssbj/${encodeURIComponent(reportId)}${target.path ? `/${target.path}` : ''}`}
                  className="font-semibold text-primary hover:underline"
                >
                  {target.label}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export const SsbjNarratives = ({ reportId }: { reportId: string }) => {
  const { report, isLoading: reportLoading, errorMessage: reportError, isNotFound } = useSsbjReport(reportId);
  // 承認済みか、SSBJ のロールが入力担当でも管理者でもなければ、編集の操作を出さない（DB も止める）。
  const myRole = useSsbjMyRole();
  const { narratives, isLoading: narrativesLoading, errorMessage: narrativesError, replace } =
    useSsbjNarratives(report?.id ?? null);

  // 編集中（未保存）の文章。プレビューにだけ反映する。
  const { drafts, handleDraftChange, dirtyItemIds, handleDirtyChange } = useSsbjNarrativeDrafts();
  const leaveGuard = useUnsavedChangesGuard(dirtyItemIds.length > 0);
  const dirtyLabels = dirtyItemIds.map(ssbjItemLabel);
  const itemFocus = useSsbjEditorItemFocus<SsbjItemId>();

  const save = async (itemId: SsbjItemId, text: SsbjDisclosableText, templateInput: SsbjNarrativeTemplateInput | null) => {
    if (!report) return;
    replace(await saveSsbjNarrative(report, itemId, text, templateInput));
  };

  // 項目ごとのカードの操作（「保存して次へ」で次の項目の編集を開くため。別のカードを開く前に、編集中のカードを閉じるため）。
  const cardHandles = useRef(new Map<SsbjItemId, SsbjNarrativeItemCardHandle>());
  const cardRefOf = useCallback((itemId: SsbjItemId) => (handle: SsbjNarrativeItemCardHandle | null) => {
    if (handle) cardHandles.current.set(itemId, handle);
    else cardHandles.current.delete(itemId);
  }, []);
  // 編集中のカードを 1 つにする（別のカードを開く前に、編集中のカードを閉じるか、変更があれば確かめる）。
  const closeCard = useCallback((itemId: SsbjItemId) => cardHandles.current.get(itemId)?.closeEdit(), []);
  const editing = useSsbjNarrativeEditing(dirtyItemIds, closeCard);
  const confirmingLabel = editing.confirmingItemId
    ? ssbjItemLabel(editing.confirmingItemId)
    : null;
  // 目次と一覧に使う、章ごとの項目（保存済みの内容）。「済みでない項目だけ表示」では一覧だけを絞り、目次は全項目を出す。
  const [onlyRemaining, setOnlyRemaining] = useState(false);
  const entriesBySection = SSBJ_SECTION_IDS.map(sectionId => ({
    sectionId,
    entries: ssbjNarrativeEntriesOfSection(sectionId, narratives),
  }));
  // 絞り込みで一覧から外す項目。未保存の入力がある項目は外さない（外すとカードが消え、書きかけの入力が失われるため）。
  const hiddenItemIds = new Set<SsbjItemId>(onlyRemaining
    ? entriesBySection.flatMap(section => section.entries)
      .filter(entry => !ssbjNarrativeIsRemaining(entry) && !dirtyItemIds.includes(entry.itemId))
      .map(entry => entry.itemId)
    : []);
  // 一覧から外れている項目へ移る（目次の印・右のプレビューで押したとき）。絞り込みを外してカードを描いてから、
  // 目次からはその項目まで動かし、プレビューからは今までどおり編集を始める。
  const revealItem = (itemId: SsbjItemId, mode: 'scroll' | 'edit') => {
    flushSync(() => setOnlyRemaining(false));
    if (mode === 'edit') {
      itemFocus.requestEdit(itemId);
      return;
    }
    document.getElementById(ssbjNarrativeAnchorId(itemId))?.scrollIntoView?.({ block: 'start', behavior: ssbjScrollBehavior() });
  };
  const selectFromPreview = (itemId: SsbjItemId) => editing.requestOpen(itemId, () => {
    if (hiddenItemIds.has(itemId)) revealItem(itemId, 'edit');
    else itemFocus.requestEdit(itemId);
  });
  // カードの「編集」。ほかのカードを閉じたときは、閉じた分だけ位置が動くので、開くカードへ移る。
  const requestEditFromCard = (itemId: SsbjItemId) => editing.requestOpen(itemId, closedOther => {
    cardHandles.current.get(itemId)?.openForEdit({ inPlace: !closedOther });
  });
  const saveAndNext = (itemId: SsbjItemId) => {
    const next = ssbjNextNarrativeToEdit(entriesBySection.flatMap(section => section.entries), itemId);
    if (next) editing.requestOpen(next, () => cardHandles.current.get(next)?.openForEdit(), itemId);
  };

  useSsbjHashTarget(!reportLoading && !narrativesLoading && report !== null && !narrativesError);

  const requirementsOf = (sectionId: SsbjSectionId | null) =>
    SSBJ_REQUIREMENTS.filter(requirement => requirement.sectionId === sectionId);

  return (
    // 中の sticky（右側のプレビュー）が画面に付いてくるよう、.page-content の overflow は
    // レイアウト（app/(app)/ssbj/[reportId]/layout.tsx）がレポートの中の全画面でまとめて戻す。
    <div className="page-content gt-scroll relative">
      <PageHeading
        title="ガバナンス・戦略等の文章"
        titleAside={dirtyItemIds.length > 0 ? (
          <Badge variant="warning" data-testid="ssbj-narratives-unsaved-count">未保存 {dirtyItemIds.length}</Badge>
        ) : null}
        description={report?.title ?? 'SSBJレポート'}
        showFiscalYear={false}
        primaryAction={null}
      />
      <SsbjUnsavedChangesDialog
        open={leaveGuard.isConfirming}
        itemLabels={dirtyLabels}
        onStay={leaveGuard.cancelLeave}
        onLeave={leaveGuard.confirmLeave}
      />
      {/* 編集中のカードに変更があるまま、別のカードを開こうとしたときの確認（「破棄して移動」で前のカードを閉じて開く）。 */}
      <SsbjUnsavedChangesDialog
        open={confirmingLabel !== null}
        itemLabels={confirmingLabel !== null ? [confirmingLabel] : []}
        onStay={editing.cancel}
        onLeave={editing.confirmDiscard}
      />
      <div className="flex flex-col gap-4">
        <Link
          href={`/ssbj/${encodeURIComponent(reportId)}`}
          className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft size={16} /> レポート詳細へ戻る
        </Link>
        <SsbjTabIntro path="narratives" />
        {report && <SsbjLockedNotice report={report} />}
        {report && <SsbjRoleNotice role={myRole.role} isLoading={myRole.isLoading} />}
        {(reportError || narrativesError) && (
          <div role="alert" className="rounded-md bg-danger-light px-4 py-3 text-sm text-danger">
            {reportError || narrativesError}
          </div>
        )}
        {reportLoading || narrativesLoading ? (
          <Card><LoadingIndicator label="ガバナンス・戦略等の文章を読み込んでいます..." /></Card>
        ) : isNotFound ? (
          <Card className="flex flex-col items-center justify-center py-16 text-center">
            <FileCheck2 aria-hidden="true" size={48} className="mb-3 text-text-muted opacity-50" />
            <p className="text-lg font-bold text-text-muted">SSBJレポートが見つかりません</p>
          </Card>
        ) : report && !narrativesError ? (
          <SsbjEditorLayout
            report={report}
            overrides={{ narratives: mergeSsbjNarrativeDrafts(narratives, drafts) }}
            hasUnsavedDrafts={Object.keys(drafts).length > 0}
            screen="narratives"
            itemFocus={{
              activeItemId: itemFocus.activeItemId,
              editingItemIds: Object.keys(drafts) as SsbjItemId[],
              onSelect: selectFromPreview,
            }}
          >
            <Card>
              {/* 日本語の文を JSX の途中で改行すると、表示で改行が空白になるため 1 行で書く */}
              <p className="m-0 text-sm text-text-muted">
                「〜していない」場合は、非該当ではなく「していない」と書いて入力済みにします。
              </p>
            </Card>
            <SsbjNarrativeToc
              sections={entriesBySection}
              onlyRemaining={onlyRemaining}
              onOnlyRemainingChange={setOnlyRemaining}
              hiddenItemIds={hiddenItemIds}
              onReveal={itemId => revealItem(itemId, 'scroll')}
            />
            {entriesBySection.map(({ sectionId, entries }) => {
              const shown = entries.filter(entry => !hiddenItemIds.has(entry.itemId));
              return (
              <section key={sectionId} id={`ssbj-narratives-${sectionId}`} className={`flex flex-col gap-3 ${SSBJ_STICKY_SCROLL_MARGIN}`}>
                <h2 className="m-0 text-base font-bold">{SSBJ_SECTION_LABELS[sectionId]}</h2>
                {onlyRemaining && shown.length === 0 && (
                  <p className="m-0 text-sm text-text-muted">この章の項目は、すべて済みです。</p>
                )}
                {shown.map(entry => (
                  <div key={entry.itemId} id={ssbjNarrativeAnchorId(entry.itemId)} className={SSBJ_STICKY_SCROLL_MARGIN}>
                    <SsbjNarrativeItemCard
                      entry={entry}
                      onSave={save}
                      readOnly={isSsbjReadOnly(report.review, myRole.role)}
                      onDraftChange={handleDraftChange}
                      onDirtyChange={handleDirtyChange}
                      isActive={itemFocus.activeItemId === entry.itemId}
                      onActivate={itemFocus.activate}
                      editRequest={itemFocus.editRequest}
                      onSaveAndNext={saveAndNext}
                      onRequestEdit={requestEditFromCard}
                      onEditingChange={editing.handleEditingChange}
                      ref={cardRefOf(entry.itemId)}
                    />
                  </div>
                ))}
                <OtherRequirements reportId={reportId} requirements={requirementsOf(sectionId)} />
              </section>
              );
            })}
            <section className="flex flex-col gap-3">
              <h2 className="m-0 text-base font-bold">全般</h2>
              <OtherRequirements reportId={reportId} requirements={requirementsOf(null)} />
            </section>
          </SsbjEditorLayout>
        ) : null}
      </div>
    </div>
  );
};
