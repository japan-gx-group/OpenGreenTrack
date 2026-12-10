'use client';

// ガバナンス・戦略等の文章の画面で、編集中のカードを 1 つにするフック（右のプレビューの「編集中」も 1 つになる）。
// 別のカードを開く（カードの「編集」・右のプレビューの項目・「保存して次へ」）とき、ほかに編集中のカードがあれば、
// - 変更が無ければ、そのカードを閉じてから開く。
// - 変更があれば、確認（SsbjUnsavedChangesDialog の「編集に戻る」「破棄して移動」）を待つ。「破棄して移動」では、
//   前のカードを閉じて（変更を捨てて）から開く。「編集に戻る」では何もしない。
// どのカードを編集しているかは、カードが編集を始めた・やめたときの知らせ（handleEditingChange）で親が持つ。
// 「保存して次へ」は保存が終わってから前の描画の関数で呼ばれるので、描画をまたいで最新の値を読めるよう、
// 編集中のカードと未保存のカードは ref に持つ（画面に出す値ではないため）。

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SsbjItemId } from '../types';

/** カードを開く操作。closedOther は、ほかのカードを閉じてから開くか（閉じたカードの分だけ位置が動くので、開くカードへ移るのに使う）。 */
export type SsbjNarrativeOpen = (closedOther: boolean) => void;

export interface SsbjNarrativeEditing {
  /**
   * itemId のカードを open で開く。ほかに編集中のカードがあれば、閉じてから開くか、確認を待つ。
   * from は「保存して次へ」で保存したカード（保存して閉じる途中なので、編集中に数えない）。
   */
  requestOpen: (itemId: SsbjItemId, open: SsbjNarrativeOpen, from?: SsbjItemId) => void;
  /** 確認を待っている間の、保存していない入力のあるカード（確認に名前を出す）。待っていなければ null。 */
  confirmingItemId: SsbjItemId | null;
  /** 前のカードの変更を捨てて閉じ、待っていたカードを開く（「破棄して移動」）。 */
  confirmDiscard: () => void;
  /** 開くのをやめて、前のカードの編集に戻る（「編集に戻る」）。 */
  cancel: () => void;
  /** カードが編集を始めた・やめた（SsbjNarrativeItemCard の onEditingChange）。 */
  handleEditingChange: (itemId: SsbjItemId, editing: boolean) => void;
}

/**
 * dirtyItemIds は保存していない入力のあるカード（useSsbjNarrativeDrafts）。close はそのカードの編集をやめさせる（入力は捨てる）。
 * close は描画をまたいで同じ関数にする（useCallback）。
 */
export function useSsbjNarrativeEditing(
  dirtyItemIds: readonly SsbjItemId[],
  close: (itemId: SsbjItemId) => void,
): SsbjNarrativeEditing {
  const editingRef = useRef<SsbjItemId | null>(null);
  const dirtyRef = useRef(dirtyItemIds);
  useEffect(() => { dirtyRef.current = dirtyItemIds; }, [dirtyItemIds]);
  const [pending, setPending] = useState<{ current: SsbjItemId; open: SsbjNarrativeOpen } | null>(null);

  const handleEditingChange = useCallback((itemId: SsbjItemId, editing: boolean) => {
    if (editing) editingRef.current = itemId;
    else if (editingRef.current === itemId) editingRef.current = null;
  }, []);

  const requestOpen = useCallback((itemId: SsbjItemId, open: SsbjNarrativeOpen, from?: SsbjItemId) => {
    const current = editingRef.current;
    if (current === null || current === itemId || current === from) {
      open(false);
      return;
    }
    if (dirtyRef.current.includes(current)) {
      setPending({ current, open });
      return;
    }
    close(current);
    open(true);
  }, [close]);

  const confirmDiscard = useCallback(() => {
    if (!pending) return;
    setPending(null);
    close(pending.current);
    pending.open(true);
  }, [pending, close]);

  const cancel = useCallback(() => setPending(null), []);

  return { requestOpen, confirmingItemId: pending?.current ?? null, confirmDiscard, cancel, handleEditingChange };
}
