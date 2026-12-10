// @vitest-environment jsdom
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, type RenderResult } from '@/lib/testing/render';
import { useSsbjVersionCompareSeen } from '../useSsbjVersionCompareSeen';

// 「版を比べる」の「見た」を、比べる版の組ごとにこのブラウザ（localStorage）へ残すフック。
// 画面での使われ方は components/__tests__/SsbjVersionCompare.client.test.tsx で確かめる。ここでは記録の形を確かめる。

const REPORT_ID = 'report-1';
const KEY = 'ssbj:version-compare-seen:report-1:version-1:version-3';

type Seen = ReturnType<typeof useSsbjVersionCompareSeen>;
let current: Seen | null = null;
const Probe = ({ ids }: { ids: [string | null, string | null, string | null] }) => {
  current = useSsbjVersionCompareSeen(...ids);
  return null;
};

let view: RenderResult | null = null;
const mount = (ids: [string | null, string | null, string | null]) => {
  view = render(<Probe ids={ids} />);
};
const seenKeys = () => [...current!.seenKeys].sort();

afterEach(() => {
  view?.unmount();
  view = null;
  current = null;
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('useSsbjVersionCompareSeen', () => {
  it('レポートと前の版・後の版の ID を並べたキーに、見た項目のキーの配列を書く。最後の 1 つを外すと記録を消す', () => {
    mount([REPORT_ID, 'version-1', 'version-3']);
    act(() => current!.setSeen('文章:a', true));
    act(() => current!.setSeen('文章:b', true));
    expect(JSON.parse(window.localStorage.getItem(KEY)!)).toEqual(['文章:a', '文章:b']);

    act(() => current!.setSeen('文章:a', false));
    expect(JSON.parse(window.localStorage.getItem(KEY)!)).toEqual(['文章:b']);
    act(() => current!.setSeen('文章:b', false));
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it('組が決まったら読み込み、別の組を選ぶとその組の印に切り替える', () => {
    window.localStorage.setItem(KEY, JSON.stringify(['文章:a']));
    mount([REPORT_ID, 'version-1', 'version-3']);
    expect(seenKeys()).toEqual(['文章:a']);

    view!.rerender(<Probe ids={[REPORT_ID, 'version-1', 'version-2']} />);
    expect(seenKeys()).toEqual([]);
    act(() => current!.setSeen('文章:c', true));

    view!.rerender(<Probe ids={[REPORT_ID, 'version-1', 'version-3']} />);
    expect(seenKeys()).toEqual(['文章:a']);
  });

  it('組が決まっていない間は読まず、付け外ししても書かない', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem');
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    mount([null, 'version-1', 'version-3']);
    act(() => current!.setSeen('文章:a', true));
    expect(seenKeys()).toEqual([]);
    expect(getItem).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });

  it('記録が配列でなければ（手で書き換えたなど）、印が無いものとして読む', () => {
    window.localStorage.setItem(KEY, '{"文章:a":true}');
    mount([REPORT_ID, 'version-1', 'version-3']);
    expect(seenKeys()).toEqual([]);

    window.localStorage.setItem(KEY, 'not json');
    view!.rerender(<Probe ids={[REPORT_ID, 'version-1', 'version-2']} />);
    view!.rerender(<Probe ids={[REPORT_ID, 'version-1', 'version-3']} />);
    expect(seenKeys()).toEqual([]);
  });

  it('すべて外すと、その組の記録だけを消す', () => {
    const otherKey = 'ssbj:version-compare-seen:report-1:version-1:version-2';
    window.localStorage.setItem(KEY, JSON.stringify(['文章:a', '前に比べたときだけあった項目']));
    window.localStorage.setItem(otherKey, JSON.stringify(['文章:a']));
    mount([REPORT_ID, 'version-1', 'version-3']);
    act(() => current!.clearSeen());
    expect(seenKeys()).toEqual([]);
    expect(window.localStorage.getItem(KEY)).toBeNull();
    expect(window.localStorage.getItem(otherKey)).not.toBeNull();
  });
});
