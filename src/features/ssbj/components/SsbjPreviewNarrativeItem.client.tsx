'use client';

// 2 画面エディタの右のプレビューで、文章の 1 項目を、左の入力カードへ移れるようにした表示（SsbjPreviewNarratives が itemFocus を
// 受けたときだけ使う）。項目 ID の目印を付け、左で扱っている項目を目立たせ、編集中なら「編集中」と出す。
// 項目のどこを押しても左へ移る。キーボードでは項目名のボタンで移る（押した click がこの枠まで伝わる）。
// プレビューの文を選んでコピーしようとしている（文字を選択している）ときは、項目名のボタン以外を押しても移らない。
// 直近の保存版から変わった項目（isChanged）は、ほかの項目と同じ印（SsbjPreviewTarget.client.tsx）で示す。
// 文章の画面以外の右のプレビューでは、押すと文章の画面のその項目へ移る（移り先は呼び出し側の onSelect が決める）。

import type { ReactNode } from 'react';
import { cn } from 'cn';
import type { SsbjItemId } from '../types';
import { SSBJ_PREVIEW_ITEM_ATTRIBUTE } from '../utils/editorScroll';
import { SSBJ_PREVIEW_KEYS, SSBJ_PREVIEW_TARGET_ATTRIBUTE } from '../utils/previewTarget';
import { SsbjPreviewChangedLabel } from './SsbjPreviewTarget.client';

interface SsbjPreviewNarrativeItemProps {
  itemId: SsbjItemId;
  label: string;
  /** 項目名の後ろに添える表示（項番号など）。 */
  labelNote?: ReactNode;
  isActive: boolean;
  isEditing: boolean;
  /** 直近の保存版から変わった項目か。 */
  isChanged?: boolean;
  onSelect: (itemId: SsbjItemId) => void;
  children: ReactNode;
}

const itemClassName = (isActive: boolean, isChanged: boolean): string =>
  cn(
    'flex cursor-pointer flex-col gap-1 rounded-md px-2 py-1',
    isChanged && 'border-l-4 border-l-info bg-info-soft',
    isActive && 'ring-2 ring-primary',
    isActive && !isChanged && 'bg-primary-light',
    !isActive && !isChanged && 'hover:bg-bg-subtle',
  );

const hasTextSelection = (): boolean => {
  const selection = typeof window === 'undefined' ? null : window.getSelection();
  return !!selection && !selection.isCollapsed && selection.toString() !== '';
};

export const SsbjPreviewNarrativeItem = ({
  itemId, label, labelNote, isActive, isEditing, isChanged = false, onSelect, children,
}: SsbjPreviewNarrativeItemProps) => (
  <div
    {...{ [SSBJ_PREVIEW_ITEM_ATTRIBUTE]: itemId, [SSBJ_PREVIEW_TARGET_ATTRIBUTE]: SSBJ_PREVIEW_KEYS.narrative(itemId) }}
    data-active={isActive || undefined}
    className={itemClassName(isActive, isChanged)}
    onClick={event => {
      const onButton = event.target instanceof Element && event.target.closest('button') !== null;
      if (!onButton && hasTextSelection()) return;
      onSelect(itemId);
    }}
  >
    <h4 className="m-0 text-sm font-bold">
      <button
        type="button"
        aria-current={isActive ? 'true' : undefined}
        aria-label={`「${label}」の入力へ移る`}
        className="cursor-pointer rounded-sm border-0 bg-transparent p-0 text-left font-bold text-inherit hover:underline focus-visible:outline-2 focus-visible:outline-ring"
      >
        {label}
      </button>
      {isEditing && <span className="ml-2 text-xs font-semibold text-primary">編集中</span>}
      {isChanged && <SsbjPreviewChangedLabel />}
      {labelNote}
    </h4>
    {children}
  </div>
);
