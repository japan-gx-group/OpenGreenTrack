'use client';

// 2 画面エディタの右のプレビューで、項目を押せるようにする表示と、直近の保存版から変わった項目の印（文章の項目は
// SsbjPreviewNarrativeItem.client.tsx）。プレビューの部品は interaction を受けたときだけ使う。プレビュー画面・印刷ビュー・
// 保存版の表示では渡さないので、見た目は変わらない。
// - 押せる項目: 目印（data-ssbj-preview-target）を付け、マウスを乗せると薄い背景、キーボードでは項目を選んで Enter（かスペース）。
//   項目の中のリンク・ボタンを押したとき、文字を選択している（文をコピーしようとしている）ときは移らない。
// - 変わった項目: bg-info-soft の面と左の border-info の線（表の行は行の背景）、項目名の横に「保存版から変更」。
// - 左で編集している項目: 文章の項目と同じく primary の枠で囲む。

import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { cn } from 'cn';
import { SSBJ_PREVIEW_TARGET_ATTRIBUTE } from '../utils/previewTarget';

/** 2 画面エディタの右のプレビューだけが渡す、項目の印と押したときの動き。 */
export interface SsbjPreviewInteraction {
  /** 直近の保存版から変わった項目のキー（utils/previewTarget.ts）。 */
  changedKeys: ReadonlySet<string>;
  /** 左で編集している項目のキー。 */
  activeKey: string | null;
  /** 項目を押した。 */
  onSelect: (key: string) => void;
}

/** 変わった項目か。interaction が無い（プレビュー画面・印刷ビュー・保存版の表示）ときは常に false。 */
export const isSsbjPreviewChanged = (interaction: SsbjPreviewInteraction | undefined, key: string): boolean =>
  interaction?.changedKeys.has(key) ?? false;

/** 項目名の横に添える「保存版から変更」。 */
export const SsbjPreviewChangedLabel = () => (
  <span data-testid="ssbj-preview-changed" className="ml-2 text-xs font-semibold text-info">保存版から変更</span>
);

/** 変わった項目なら「保存版から変更」を出す。 */
export const SsbjPreviewChangedMark = ({ interaction, changedKey }: {
  interaction: SsbjPreviewInteraction | undefined;
  changedKey: string;
}) => (isSsbjPreviewChanged(interaction, changedKey) ? <SsbjPreviewChangedLabel /> : null);

const hasTextSelection = (): boolean => {
  const selection = typeof window === 'undefined' ? null : window.getSelection();
  return !!selection && !selection.isCollapsed && selection.toString() !== '';
};

/** 押したのが項目の中のリンク・ボタン・入力欄か（それらは自分の動きをさせ、項目へは移らない）。 */
const isOnInnerControl = (event: MouseEvent<HTMLElement>): boolean =>
  event.target instanceof Element
  && event.target !== event.currentTarget
  && event.target.closest('a, button, input, select, textarea') !== null;

/**
 * 押せる項目の要素に付ける属性と動き。表の行（TableRow）にも、ブロックの要素にもそのまま広げて使う。
 * label は読み上げる項目の名前（「〜」へ移る）。
 */
export const ssbjPreviewTargetProps = (interaction: SsbjPreviewInteraction, key: string, label: string) => {
  const isActive = interaction.activeKey === key;
  return {
    [SSBJ_PREVIEW_TARGET_ATTRIBUTE]: key,
    'data-active': isActive || undefined,
    role: 'button',
    tabIndex: 0,
    'aria-label': `「${label}」へ移る`,
    'aria-current': isActive ? ('true' as const) : undefined,
    onClick: (event: MouseEvent<HTMLElement>) => {
      if (isOnInnerControl(event) || hasTextSelection()) return;
      interaction.onSelect(key);
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if ((event.key !== 'Enter' && event.key !== ' ') || event.target !== event.currentTarget) return;
      event.preventDefault();
      interaction.onSelect(key);
    },
  };
};

/** 押せる項目の見た目（変わった・左で編集している・マウスを乗せた）。row は表の行（線は引かず、行の背景で示す）。 */
export const ssbjPreviewTargetClassName = ({ changed, active, row = false }: { changed: boolean; active: boolean; row?: boolean }): string =>
  cn(
    'cursor-pointer focus-visible:outline-2 focus-visible:outline-ring',
    changed && (row ? 'bg-info-soft hover:bg-info-soft' : 'border-l-4 border-l-info bg-info-soft'),
    active && 'ring-2 ring-primary',
    active && !changed && 'bg-primary-light',
    !changed && !active && 'hover:bg-bg-subtle',
  );

/**
 * ブロックの項目（欄全体・カード）を押せるようにする。interaction が無ければ、そのまま中身だけを描く。
 * changedKey は枠の印に使うキー（既定は targetKey）。null なら枠には印を出さない（GHG の欄のように、変わった行を中で示すもの）。
 */
export const SsbjPreviewTarget = ({
  interaction,
  targetKey,
  changedKey = targetKey,
  label,
  className,
  children,
}: {
  interaction: SsbjPreviewInteraction | undefined;
  targetKey: string;
  changedKey?: string | null;
  label: string;
  className?: string;
  children: ReactNode;
}) => {
  if (!interaction) return <>{children}</>;
  return (
    <div
      {...ssbjPreviewTargetProps(interaction, targetKey, label)}
      className={cn(
        'rounded-md px-2 py-1',
        ssbjPreviewTargetClassName({
          changed: changedKey !== null && isSsbjPreviewChanged(interaction, changedKey),
          active: interaction.activeKey === targetKey,
        }),
        className,
      )}
    >
      {children}
    </div>
  );
};
