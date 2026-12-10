'use client';

// 右のプレビューで、ほかの画面の項目を押して移ってきたとき（URL の # がその項目のアンカー）、画面の読み込みが終わったら
// その項目まで動かし、短く枠を光らせる（編集は開かない）。読み込み中は項目が無いので、ready になってから 1 回だけ行う。

import { useEffect, useRef } from 'react';
import { revealSsbjAnchor } from '../utils/editorScroll';

const anchorOfLocation = (): string => {
  if (typeof window === 'undefined') return '';
  const hash = window.location.hash.slice(1);
  try {
    return decodeURIComponent(hash);
  } catch {
    return hash;
  }
};

/** ready: 画面の項目を描き終えたか（読み込み中・エラーの間は false）。 */
export function useSsbjHashTarget(ready: boolean): void {
  const handledRef = useRef(false);

  useEffect(() => {
    if (!ready || handledRef.current) return;
    const anchor = anchorOfLocation();
    if (anchor === '') return;
    handledRef.current = true;
    revealSsbjAnchor(anchor);
  }, [ready]);
}
