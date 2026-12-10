// @vitest-environment jsdom
import React, { act, useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, type RenderResult } from '@/lib/testing/render';
import { useSsbjStickyTop, type SsbjStickyPart } from '../useSsbjStickyTop';

// 上に固定する部品（上のバー・タブ）の高さを測って、CSS 変数（--ssbj-top-bar-height・--ssbj-sticky-top）に置くことを確かめる。
// jsdom は大きさを計算しないので、要素の data-height を高さとして返し、position は style で決める。

const Part = ({ part, height, sticky = true, enabled = true }: {
  part: SsbjStickyPart; height: number; sticky?: boolean; enabled?: boolean;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  useSsbjStickyTop(part, ref, enabled);
  return <div ref={ref} data-part={part} data-height={height} style={{ position: sticky ? 'sticky' : 'static' }} />;
};

const variable = (name: string) => document.documentElement.style.getPropertyValue(name);

let observed: { callback: ResizeObserverCallback; target: Element | null }[] = [];
let rendered: RenderResult | null = null;

beforeEach(() => {
  observed = [];
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return { height: Number(this.dataset.height ?? 0) } as DOMRect;
  });
  vi.stubGlobal('ResizeObserver', class {
    private readonly entry: { callback: ResizeObserverCallback; target: Element | null };
    constructor(callback: ResizeObserverCallback) {
      this.entry = { callback, target: null };
      observed.push(this.entry);
    }
    observe(target: Element) { this.entry.target = target; }
    disconnect() { observed = observed.filter(entry => entry !== this.entry); }
    unobserve() {}
  });
});
afterEach(() => {
  rendered?.unmount();
  rendered = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('useSsbjStickyTop', () => {
  it('上のバーだけ（レポートの外の SSBJ の画面）なら、その高さを置く', () => {
    rendered = render(<Part part="topBar" height={53} />);
    expect(variable('--ssbj-top-bar-height')).toBe('53px');
    expect(variable('--ssbj-sticky-top')).toBe('53px');
  });

  it('上のバーとタブがあれば、タブは上のバーの高さの下に並べ、固定の高さは足したものにする', () => {
    rendered = render(<><Part part="topBar" height={53} /><Part part="tabs" height={72} /></>);
    expect(variable('--ssbj-top-bar-height')).toBe('53px');
    expect(variable('--ssbj-sticky-top')).toBe('125px');
  });

  it('固定されていない（md 未満で流れる）部品は 0px として数える', () => {
    rendered = render(<><Part part="topBar" height={80} sticky={false} /><Part part="tabs" height={72} sticky={false} /></>);
    expect(variable('--ssbj-top-bar-height')).toBe('0px');
    expect(variable('--ssbj-sticky-top')).toBe('0px');
  });

  it('高さが変わったら測り直す', () => {
    rendered = render(<><Part part="topBar" height={53} /><Part part="tabs" height={72} /></>);
    const tabs = document.querySelector<HTMLElement>('[data-part="tabs"]')!;
    tabs.dataset.height = '90';
    act(() => {
      observed.filter(entry => entry.target === tabs)
        .forEach(entry => entry.callback([], {} as ResizeObserver));
    });
    expect(variable('--ssbj-sticky-top')).toBe('143px');
  });

  it('部品が外れたらその分を除き、どれも無くなったら変数を消す。enabled でない部品は数えない', () => {
    const tree = (tabs: boolean, topBar = true) => (
      <><Part part="topBar" height={53} enabled={topBar} />{tabs && <Part part="tabs" height={72} />}</>
    );
    rendered = render(tree(true));
    expect(variable('--ssbj-sticky-top')).toBe('125px');
    rendered.rerender(tree(false));
    expect(variable('--ssbj-sticky-top')).toBe('53px');
    rendered.rerender(tree(false, false));
    expect(variable('--ssbj-top-bar-height')).toBe('');
    expect(variable('--ssbj-sticky-top')).toBe('');
    expect(observed).toHaveLength(0);
  });
});
