// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SSBJ_FEATURE_ANCHOR_TIMEOUT_MS,
  SSBJ_FEATURE_HIGHLIGHT_CLASSES,
  SSBJ_FEATURE_HIGHLIGHT_MS,
  focusSsbjFeatureAnchor,
} from '../featureAnchor';

// 「機能を調べる」で選んだ機能の場所へ移る: 移った先の画面になって目印が現れるまで待ってからスクロールし、短く枠を光らせる。
// 移る前の画面に同じ目印があっても、そこではスクロールしない。目印が現れなければ、決めた長さで待つのをやめる。

const addTarget = (id: string) => {
  const element = document.createElement('div');
  element.id = id;
  element.scrollIntoView = vi.fn();
  document.body.appendChild(element);
  return element;
};

beforeEach(() => {
  vi.useFakeTimers();
  window.history.pushState({}, '', '/ssbj/r-1');
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('focusSsbjFeatureAnchor', () => {
  it('移った先の画面で目印が現れたらスクロールし、枠を光らせて、しばらくして消す', () => {
    focusSsbjFeatureAnchor('/ssbj/r-1/versions#ssbj-version-compare', 'ssbj-version-compare');
    vi.advanceTimersByTime(300);
    // まだ移っていない・目印が無い間は何もしない。
    window.history.pushState({}, '', '/ssbj/r-1/versions');
    vi.advanceTimersByTime(300);
    const target = addTarget('ssbj-version-compare');
    vi.advanceTimersByTime(100);

    expect(target.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(target.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'center' }));
    expect([...target.classList]).toEqual(expect.arrayContaining([...SSBJ_FEATURE_HIGHLIGHT_CLASSES]));
    vi.advanceTimersByTime(SSBJ_FEATURE_HIGHLIGHT_MS);
    expect(target.classList.length).toBe(0);
    // 見つけた後は待つのをやめる（もう一度スクロールしない）。
    vi.advanceTimersByTime(1000);
    expect(target.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('移る前の画面に同じ目印があっても、そこではスクロールしない', () => {
    const before = addTarget('ssbj-version-save');
    focusSsbjFeatureAnchor('/ssbj/r-1/versions#ssbj-version-save', 'ssbj-version-save');
    vi.advanceTimersByTime(500);
    expect(before.scrollIntoView).not.toHaveBeenCalled();
  });

  it('目印が現れなければ、決めた長さで待つのをやめる。選び直したら前の待ちはやめる', () => {
    focusSsbjFeatureAnchor('/ssbj/r-1#ssbj-reopen-notice', 'ssbj-reopen-notice');
    vi.advanceTimersByTime(SSBJ_FEATURE_ANCHOR_TIMEOUT_MS + 200);
    const late = addTarget('ssbj-reopen-notice');
    vi.advanceTimersByTime(500);
    expect(late.scrollIntoView).not.toHaveBeenCalled();

    focusSsbjFeatureAnchor('/ssbj/r-1#ssbj-basic-info', 'ssbj-basic-info');
    focusSsbjFeatureAnchor('/ssbj/r-1#ssbj-report-status', 'ssbj-report-status');
    const first = addTarget('ssbj-basic-info');
    const second = addTarget('ssbj-report-status');
    vi.advanceTimersByTime(200);
    expect(first.scrollIntoView).not.toHaveBeenCalled();
    expect(second.scrollIntoView).toHaveBeenCalledTimes(1);
  });
});
