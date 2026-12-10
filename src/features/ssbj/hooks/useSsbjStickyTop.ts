'use client';

// SSBJ の画面で上に固定する部品（上のバー・レポートの中の画面のタブ）の高さを測り、document.documentElement に CSS 変数で置く
// （変数の意味と使い方は utils/stickyTop.ts）。中の sticky（判断の帯・右のプレビュー）と、項目へ移ったときの余白が、
// 固定した部分の下に来るようにするため。
// - 部品が固定されていない（md 未満では CSS の md:sticky が効かず、流れる）ときは 0px として数える。
// - 高さが変わった（折り返し・進み具合の数の表示・幅の変化）ら、ResizeObserver で測り直す。
// - 部品が外れた（SSBJ 以外の画面・印刷ビューへ移った）らその分を除き、どれも無くなったら変数を消す。
// 上のバー（components/layout/AppTopBar）とタブ（SsbjReportHeader）は別のレイアウトで描くので、部品ごとの高さをこのモジュールで合わせる。

import { useEffect, type RefObject } from 'react';
import { SSBJ_STICKY_TOP_VAR, SSBJ_TOP_BAR_HEIGHT_VAR } from '../utils/stickyTop';

/** 上に固定する部品。topBar は上のバー、tabs はレポートの中の画面のタブ（上のバーのすぐ下に固定する）。 */
export type SsbjStickyPart = 'topBar' | 'tabs';

const heights = new Map<SsbjStickyPart, number>();

const setVariable = (name: string, value: string | null) => {
  const style = document.documentElement.style;
  if (value === null) style.removeProperty(name);
  // 同じ値を置き直さない（変数を使う部品の描き直しを起こさないため）。
  else if (style.getPropertyValue(name) !== value) style.setProperty(name, value);
};

const applySsbjStickyTop = () => {
  if (heights.size === 0) {
    setVariable(SSBJ_TOP_BAR_HEIGHT_VAR, null);
    setVariable(SSBJ_STICKY_TOP_VAR, null);
    return;
  }
  const topBar = heights.get('topBar') ?? 0;
  setVariable(SSBJ_TOP_BAR_HEIGHT_VAR, `${topBar}px`);
  setVariable(SSBJ_STICKY_TOP_VAR, `${topBar + (heights.get('tabs') ?? 0)}px`);
};

/** element が固定されている（position: sticky）ときの高さ。固定されていなければ 0。 */
const stickyHeightOf = (element: HTMLElement): number =>
  window.getComputedStyle(element).position === 'sticky' ? element.getBoundingClientRect().height : 0;

/**
 * 上に固定する部品の高さを測って、CSS 変数に足し込む。enabled が false の間と、外れた後は数えない。
 * ref の要素は、enabled が true の間に描かれている要素にする（描いていないときは enabled を false にする）。
 */
export const useSsbjStickyTop = (part: SsbjStickyPart, ref: RefObject<HTMLElement | null>, enabled: boolean): void => {
  useEffect(() => {
    const element = ref.current;
    if (!enabled || !element) return;
    const measure = () => {
      heights.set(part, stickyHeightOf(element));
      applySsbjStickyTop();
    };
    measure();
    // jsdom など ResizeObserver の無い環境では、最初に測った値のままにする。
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      heights.delete(part);
      applySsbjStickyTop();
    };
  }, [part, ref, enabled]);
};
