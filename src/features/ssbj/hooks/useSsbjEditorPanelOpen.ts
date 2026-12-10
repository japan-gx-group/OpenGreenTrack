'use client';

// 2 画面エディタの右側（プレビューと OGT の値）を開いているか。開け閉めをそのブラウザで覚え、どの画面（タブ）でも同じにする。
// localStorage が使えない（プライベートブラウズ・保存の拒否など）ときは、開いた状態から始め、その画面の中でだけ開け閉めする。
// 2 画面エディタは、画面の内容を読み込んでから（ブラウザの中だけで）描くので、最初の描画で localStorage を読んでよい。

import { useState } from 'react';

/** 開け閉めを覚える localStorage のキー。値は 'true' / 'false'。 */
export const SSBJ_EDITOR_PANEL_OPEN_KEY = 'ssbj:editor-panel-open';

const readStored = (): boolean => {
  try {
    return typeof window === 'undefined' || window.localStorage.getItem(SSBJ_EDITOR_PANEL_OPEN_KEY) !== 'false';
  } catch {
    return true;
  }
};

const writeStored = (open: boolean): void => {
  try {
    window.localStorage.setItem(SSBJ_EDITOR_PANEL_OPEN_KEY, open ? 'true' : 'false');
  } catch {
    // 覚えられなくても、この画面の中では開け閉めできる。
  }
};

export function useSsbjEditorPanelOpen(): { isOpen: boolean; toggle: () => void } {
  const [isOpen, setIsOpen] = useState<boolean>(readStored);

  const toggle = () => {
    const next = !isOpen;
    setIsOpen(next);
    writeStored(next);
  };

  return { isOpen, toggle };
}
