// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, type RenderResult } from '@/lib/testing/render';
import { SSBJ_TARGET_FLASH_CLASSES, SSBJ_TARGET_FLASH_MS } from '../../utils/editorScroll';
import { useSsbjHashTarget } from '../useSsbjHashTarget';

// 右のプレビューでほかの画面の項目を押して移ってきたとき（URL の # がその項目のアンカー）、
// 画面の読み込みが終わってから 1 回だけ、その項目まで動かして短く枠を光らせることを検証する。

const ANCHOR = 'ssbj-target-risk-5b1f0000-0000-4000-8000-000000000101';

const Screen = ({ ready }: { ready: boolean }) => {
  useSsbjHashTarget(ready);
  return ready ? <div id={ANCHOR}>リスク</div> : <p>読み込んでいます</p>;
};

let rendered: RenderResult | null = null;
const scrollIntoView = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  Element.prototype.scrollIntoView = scrollIntoView;
  window.history.replaceState(null, '', `/ssbj/report/risks#${ANCHOR}`);
});
afterEach(() => {
  rendered?.unmount();
  rendered = null;
  delete (Element.prototype as Partial<Element>).scrollIntoView;
  window.history.replaceState(null, '', '/');
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe('useSsbjHashTarget', () => {
  it('読み込みが終わってから、# の項目まで動かして短く枠を光らせる（編集は開かない）', () => {
    rendered = render(<Screen ready={false} />);
    expect(scrollIntoView).not.toHaveBeenCalled();

    rendered.rerender(<Screen ready />);
    const target = document.getElementById(ANCHOR)!;
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(target);
    expect(SSBJ_TARGET_FLASH_CLASSES.every(name => target.classList.contains(name))).toBe(true);

    vi.advanceTimersByTime(SSBJ_TARGET_FLASH_MS);
    expect(SSBJ_TARGET_FLASH_CLASSES.some(name => target.classList.contains(name))).toBe(false);
  });

  it('読み込み直して描き直しても、もう一度は動かさない。# が無ければ何もしない', () => {
    rendered = render(<Screen ready />);
    rendered.rerender(<Screen ready={false} />);
    rendered.rerender(<Screen ready />);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    rendered.unmount();

    window.history.replaceState(null, '', '/ssbj/report/risks');
    rendered = render(<Screen ready />);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });
});
