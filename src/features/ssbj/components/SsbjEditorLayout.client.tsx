'use client';

// SSBJ の入力画面の 2 画面構成（docs/ssbj-spec.md §13「2 画面のエディタ」）。左に入力、右にタブで
// 「プレビュー」（入力中の内容をその場で反映した、レポートの形の表示）と「OGT の値」（参照用のカンペ）を出す。
// 採用した OGT の値が採用後に変わっていれば、入力画面の上部で知らせる。
//
// プレビューは、作業中の内容（サーバで組み立てたもの）を土台に、この画面が持っている最新の入力（保存済みの一覧と、
// 編集中で未保存の内容）を overrides で重ねて描く。保存はしない。別の画面で変えた内容は「読み直す」で取り込む。
//
// itemFocus を渡す画面（文章の画面）では、左で扱っている項目が右のプレビューで見えていなければ、右の枠をそこまで
// スクロールする（右の枠だけを動かし、左の入力の位置は変えない。右が枠で区切られない狭い画面では動かさない）。
// 文章以外の画面も、左で編集している項目（activeTargetKey）へ同じように右を動かし、枠で囲む。
//
// 右側は、xl の幅で画面をスクロールしても付いてくる。固定した上のバーとタブ（--ssbj-sticky-top。hooks/useSsbjStickyTop.ts）の
// すぐ下に付き、高さは画面の残り（下に 1rem 空ける）に収めて、中だけをスクロールする。どの入力画面でも付いてくるよう、
// .page-content の overflow はレイアウト（app/(app)/ssbj/[reportId]/layout.tsx）が戻す。
// 「読み直す」の間は、前のプレビューを出したままにする（中身を消すと高さが無くなり、右の枠のスクロールの位置が先頭に戻るため）。
//
// 右のプレビューでは、直近の保存版（版番号が最大のもの。まだ無ければ空）から変わった項目を青く示す（utils/previewChanges.ts）。
// 比べる後の内容は、プレビューに描いている作業中の内容（左で入力中・未保存の文章も含む）。
// プレビューの項目はどれも押せる。今いる画面（screen）の項目なら onSelectTarget に任せ（左のその行・カードへ移り、編集できれば
// 編集を開く）、ほかの画面の項目ならその画面の、その項目のアンカーへ移る（移った先は useSsbjHashTarget が動かす）。
// 保存していない入力があるときは、ほかの画面へは移らずに知らせる（ボタンからの移動は、画面を離れる前の確認で止められないため）。
// 右側の開け閉めは、そのブラウザで覚える（全部の画面で共通。useSsbjEditorPanelOpen）。

import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { PanelRightClose, PanelRightOpen, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { LoadingIndicator } from '@/components/ui/PageLoading';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useOgtAdoption } from '../hooks/useOgtAdoption';
import { useOgtCandidates } from '../hooks/useOgtCandidates';
import { useSsbjEditorPanelOpen } from '../hooks/useSsbjEditorPanelOpen';
import { useSsbjLatestVersion } from '../hooks/useSsbjLatestVersion';
import { useSsbjPreviewSource } from '../hooks/useSsbjPreviewSource';
import type { SsbjPreviewSource } from '../services/previewService';
import type { SsbjReportWorkingRecord, SsbjSnapshotSections } from '../types';
import { ssbjPreviewScrollTop, ssbjScrollBehavior } from '../utils/editorScroll';
import { changedOgtValueLabels } from '../utils/ogtAdoption';
import { ssbjWorkingChangedKeys } from '../utils/previewChanges';
import {
  SSBJ_PREVIEW_KEYS,
  SSBJ_PREVIEW_TARGET_ATTRIBUTE,
  ssbjPreviewTargetPath,
  ssbjPreviewTargetScreen,
  type SsbjEditorScreen,
} from '../utils/previewTarget';
import { SsbjOgtChangeBanner } from './SsbjOgtChangeBanner';
import { SsbjOgtReferencePanel } from './SsbjOgtReferencePanel';
import { SsbjPreviewDocument } from './SsbjPreviewDocument';
import type { SsbjPreviewItemFocus } from './SsbjPreviewNarratives';
import type { SsbjPreviewInteraction } from './SsbjPreviewTarget.client';

const WORKING = { kind: 'working' } as const;

/** 土台のプレビューに、この画面の最新の入力を重ねる。 */
export const overlaySsbjPreview = (
  source: SsbjPreviewSource,
  report: SsbjReportWorkingRecord,
  overrides: Partial<SsbjSnapshotSections>,
): SsbjPreviewSource => {
  if (source.kind !== 'working') return source;
  return {
    ...source,
    snapshot: {
      ...source.snapshot,
      // 基本情報も画面が持っている最新の値にする（状態・版数の列は表示に使われないので、そのまま重ねてよい）。
      report: { ...source.snapshot.report, ...report },
      sections: { ...source.snapshot.sections, ...overrides },
    },
  };
};

interface SsbjEditorLayoutProps {
  report: SsbjReportWorkingRecord;
  /** この画面が持っている最新の入力（保存済みの一覧・編集中の内容）。プレビューで土台の内容の代わりに使う。 */
  overrides: Partial<SsbjSnapshotSections>;
  /** 編集中で未保存の入力をプレビューに含めているか。ある間は、右のプレビューからほかの画面へは移らない。 */
  hasUnsavedDrafts?: boolean;
  /** この画面。右のプレビューで押した項目が、この画面の項目か、ほかの画面の項目かを分ける。 */
  screen: SsbjEditorScreen;
  /** 右のプレビューで、この画面の項目を押した（左のその行・カードへ移り、編集できれば編集を開く）。文章の項目は itemFocus が扱う。 */
  onSelectTarget?: (key: string) => void;
  /** 左で編集している項目のキー（utils/previewTarget.ts）。右でもそこまで動かし、枠で囲む。文章の画面は itemFocus を使う。 */
  activeTargetKey?: string | null;
  /** 左の入力と右のプレビューの項目を結ぶ（文章の画面）。 */
  itemFocus?: SsbjPreviewItemFocus;
  children: ReactNode;
}

const EMPTY_KEYS: ReadonlySet<string> = new Set();

export const SsbjEditorLayout = ({
  report, overrides, hasUnsavedDrafts = false, screen, onSelectTarget, activeTargetKey = null, itemFocus, children,
}: SsbjEditorLayoutProps) => {
  const panel = useSsbjEditorPanelOpen();
  const isPanelOpen = panel.isOpen;
  const [showInternalNotes, setShowInternalNotes] = useState(false);
  // 保存していない入力があるため、ほかの画面へ移らなかった（知らせを出す）。未保存の入力が無くなったら消す。
  const [isLeaveBlocked, setIsLeaveBlocked] = useState(false);
  const [hadUnsavedDrafts, setHadUnsavedDrafts] = useState(hasUnsavedDrafts);
  if (hadUnsavedDrafts !== hasUnsavedDrafts) {
    setHadUnsavedDrafts(hasUnsavedDrafts);
    if (!hasUnsavedDrafts) setIsLeaveBlocked(false);
  }
  const router = useRouter();
  const preview = useSsbjPreviewSource(report.id, WORKING);
  const latest = useSsbjLatestVersion(report.id, preview.source);
  const ogt = useOgtCandidates(report);
  const { adoption } = useOgtAdoption(report.id);
  const changedLabels = adoption && ogt.data ? changedOgtValueLabels(adoption, ogt.data.candidates, ogt.data.suppliers, ogt.data.reductionTarget) : [];
  const scrollerRef = useRef<HTMLDivElement>(null);
  const activeItemId = itemFocus?.activeItemId ?? null;
  const activeKey = activeItemId ? SSBJ_PREVIEW_KEYS.narrative(activeItemId) : activeTargetKey;
  const hasPreview = preview.source !== null;

  // 左で扱う項目が変わったら、右のプレビューをその項目まで動かす。
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!activeKey || !scroller || scroller.scrollHeight <= scroller.clientHeight) return;
    const target = scroller.querySelector(`[${SSBJ_PREVIEW_TARGET_ATTRIBUTE}="${activeKey}"]`);
    if (!target) return;
    const top = ssbjPreviewScrollTop(scroller.getBoundingClientRect(), target.getBoundingClientRect(), scroller.scrollTop);
    if (top !== null) scroller.scrollTo?.({ top, behavior: ssbjScrollBehavior() });
  }, [activeKey, hasPreview, isPanelOpen]);

  const shown = preview.source ? overlaySsbjPreview(preview.source, report, overrides) : null;
  // 変わった項目は、直近の保存版を読み終えてから数える（読み込み中・読めなかったときは印を出さない）。
  // 入力のたびに比べ直すので、文字の入力を先に描き、比べるのはその後にする（useDeferredValue）。
  const deferredShown = useDeferredValue(shown);
  const latestReady = !latest.isLoading && !latest.errorMessage;
  const changedKeys = useMemo(
    () => (deferredShown && latestReady ? ssbjWorkingChangedKeys(latest.version?.snapshot ?? null, deferredShown.snapshot) : EMPTY_KEYS),
    [deferredShown, latestReady, latest.version],
  );

  const selectTarget = (key: string) => {
    const targetScreen = ssbjPreviewTargetScreen(key);
    if (targetScreen === null) return;
    if (targetScreen === screen) {
      onSelectTarget?.(key);
      return;
    }
    if (hasUnsavedDrafts) {
      setIsLeaveBlocked(true);
      return;
    }
    const path = ssbjPreviewTargetPath(report.id, key);
    if (path) router.push(path);
  };
  const interaction: SsbjPreviewInteraction = { changedKeys, activeKey, onSelect: selectTarget };

  return (
    <div className="flex flex-col gap-4">
      <SsbjOgtChangeBanner reportId={report.id} changedLabels={changedLabels} />
      <div className="flex justify-end">
        <Button type="button" variant="outline" size="sm" onClick={panel.toggle}>
          {isPanelOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
          {isPanelOpen ? 'プレビューと OGT の値を閉じる' : 'プレビューと OGT の値を開く'}
        </Button>
      </div>
      <div className={isPanelOpen ? 'grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]' : 'flex flex-col gap-4'}>
        <div className="flex min-w-0 flex-col gap-4">{children}</div>
        {isPanelOpen && (
          <aside
            aria-label="プレビューと OGT の値"
            data-testid="ssbj-editor-side"
            className="min-w-0 xl:sticky xl:top-(--ssbj-sticky-top,0px) xl:self-start"
          >
            <Card ref={scrollerRef} className="xl:max-h-[calc(100vh-var(--ssbj-sticky-top,0px)-1rem)] xl:overflow-y-auto">
              <Tabs defaultValue="preview">
                <TabsList>
                  <TabsTrigger value="preview">プレビュー</TabsTrigger>
                  <TabsTrigger value="ogt">OGT の値</TabsTrigger>
                </TabsList>
                <TabsContent value="preview" className="mt-3 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id={`ssbj-editor-internal-${report.id}`}
                        checked={showInternalNotes}
                        onCheckedChange={checked => setShowInternalNotes(checked === true)}
                      />
                      <Label htmlFor={`ssbj-editor-internal-${report.id}`}>内部メモも表示する</Label>
                    </div>
                    <div className="flex items-center gap-2">
                      {preview.isRefreshing && (
                        <span role="status" data-testid="ssbj-editor-refreshing" className="text-xs text-text-muted">読み直しています</span>
                      )}
                      <Button type="button" variant="outline" size="sm" disabled={preview.isLoading} onClick={preview.reload}>
                        <RefreshCw size={14} /> 読み直す
                      </Button>
                    </div>
                  </div>
                  {hasUnsavedDrafts && (
                    <p data-testid="ssbj-editor-unsaved" className="m-0 rounded-md bg-warning-soft px-3 py-2 text-xs text-warning">
                      入力中で未保存の文章も表示しています。保存するまで、作業中の内容・保存版には入りません。
                    </p>
                  )}
                  {isLeaveBlocked && (
                    <p role="alert" data-testid="ssbj-editor-leave-blocked" className="m-0 rounded-md bg-warning-soft px-3 py-2 text-xs text-warning">
                      保存していない入力があるため、ほかの画面へは移りません。保存するか、編集をやめてから押してください。
                    </p>
                  )}
                  {preview.errorMessage && <p role="alert" className="m-0 text-sm text-danger">{preview.errorMessage}</p>}
                  {shown && (latest.errorMessage ? (
                    <p data-testid="ssbj-editor-changes-note" className="m-0 text-xs text-text-muted">
                      直近の保存版を読み込めなかったため、変わったところを青で示していません。
                    </p>
                  ) : !latest.isLoading && (
                    <p data-testid="ssbj-editor-changes-note" className="m-0 rounded-md bg-info-soft px-3 py-2 text-xs text-info">
                      {latest.version
                        ? `青い所は、直近の保存版（版 ${latest.version.versionNumber}）から変わったところです。`
                        : 'まだ保存版がありません。入力したところを青で示しています。'}
                      項目を押すと、その入力へ移ります。
                    </p>
                  ))}
                  {shown ? (
                    <div data-testid="ssbj-editor-preview">
                      <SsbjPreviewDocument
                        source={shown}
                        showInternalNotes={showInternalNotes}
                        itemFocus={itemFocus}
                        interaction={interaction}
                      />
                    </div>
                  ) : !preview.errorMessage && <LoadingIndicator label="プレビューを読み込んでいます..." />}
                </TabsContent>
                <TabsContent value="ogt" className="mt-3">
                  <SsbjOgtReferencePanel
                    reportId={report.id}
                    data={ogt.data}
                    adoption={adoption}
                    changedLabels={changedLabels}
                    isLoading={ogt.isLoading}
                    errorMessage={ogt.errorMessage}
                    onRefresh={ogt.refresh}
                  />
                </TabsContent>
              </Tabs>
            </Card>
          </aside>
        )}
      </div>
    </div>
  );
};
