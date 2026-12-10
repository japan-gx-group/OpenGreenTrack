// 「機能を調べる」で選んだ機能の、画面の中の場所（目印の id）へ移って、短く枠を光らせる。
// 移った先の画面は読み込みの後に描くので、移った時点では目印がまだ無いことが多い（Next の #… のスクロールが効かない）。
// そこで、URL が移った先の画面になり、目印の要素が現れるまで少しずつ待ってからスクロールする（待つのは SSBJ_FEATURE_ANCHOR_TIMEOUT_MS まで）。
// 画面を移ると部品は消えるので、待つのは部品の外（このモジュール）で持つ。新しく選び直したら、前の待ちはやめる。
// 目印が最後まで現れない（例: 保存版が 1 つで「版を比べる」が無い）ときは、画面の頭のまま何もしない。

import { ssbjScrollBehavior } from './editorScroll';

/** 目印が現れるのを確かめる間隔（ms）。 */
const POLL_MS = 100;
/** 目印が現れるのを待つ長さ（ms）。 */
export const SSBJ_FEATURE_ANCHOR_TIMEOUT_MS = 5000;
/** 枠を光らせておく長さ（ms）。 */
export const SSBJ_FEATURE_HIGHLIGHT_MS = 1600;
/** 光らせる枠（トークンの色。R5）。 */
export const SSBJ_FEATURE_HIGHLIGHT_CLASSES = ['outline-2', 'outline-offset-4', 'outline-primary'] as const;

let cancelPending: (() => void) | null = null;

/**
 * href（移る先の URL。パスと #目印）の画面で、id = anchor の要素が現れたらそこまでスクロールし、短く枠を光らせる。
 * 返り値で待つのをやめられる。
 */
export const focusSsbjFeatureAnchor = (href: string, anchor: string): (() => void) => {
  cancelPending?.();
  const pathname = new URL(href, window.location.href).pathname;
  const startedAt = Date.now();
  let timer: number | null = null;

  const stop = () => {
    if (timer !== null) window.clearInterval(timer);
    timer = null;
    if (cancelPending === stop) cancelPending = null;
  };

  const tryFocus = (): boolean => {
    if (window.location.pathname !== pathname) return false;
    const element = document.getElementById(anchor);
    if (!element) return false;
    element.scrollIntoView?.({ block: 'center', behavior: ssbjScrollBehavior() });
    element.classList.add(...SSBJ_FEATURE_HIGHLIGHT_CLASSES);
    window.setTimeout(() => element.classList.remove(...SSBJ_FEATURE_HIGHLIGHT_CLASSES), SSBJ_FEATURE_HIGHLIGHT_MS);
    return true;
  };

  timer = window.setInterval(() => {
    if (tryFocus() || Date.now() - startedAt >= SSBJ_FEATURE_ANCHOR_TIMEOUT_MS) stop();
  }, POLL_MS);
  cancelPending = stop;
  return stop;
};
