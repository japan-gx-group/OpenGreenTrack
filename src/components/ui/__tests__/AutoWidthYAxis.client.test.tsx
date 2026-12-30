// @vitest-environment jsdom
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Bar, BarChart, usePlotArea } from 'recharts';
import { formatEmissionsAxisTick } from '@/lib/emissionsChartFormat';
import { render, type RenderResult } from '@/lib/testing/render';
import { AutoWidthYAxis } from '../AutoWidthYAxis.client';

// 目盛りの桁数に応じた軸の幅を確かめる。jsdom は文字の幅を測れない（常に 0）ため、
// 1 文字 10px とみなす。実際の文字幅で欠けないことは、ブラウザの画面で確かめる。
const CHAR_WIDTH = 10;
// recharts が "auto" の幅に足す、目盛り線の長さ（6）と余白（2）
const TICK_SPACE = 8;

// 左の余白を 0 にしているので、描画領域の左端がそのまま軸の幅になる。
const AxisWidthProbe = () => <g data-axis-width={usePlotArea()?.x} />;
const axisWidth = (container: HTMLElement) =>
  Number(container.querySelector('[data-axis-width]')?.getAttribute('data-axis-width'));

const chart = (max: number | null) => (
  <BarChart width={600} height={300} data={max === null ? [] : [{ name: '4月', value: max }]} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
    <AutoWidthYAxis tick={{ fontSize: 12, fill: 'black' }} tickFormatter={formatEmissionsAxisTick} />
    <Bar dataKey="value" isAnimationActive={false} />
    <AxisWidthProbe />
  </BarChart>
);

const tickLabels = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('.recharts-yAxis-tick-labels text')).map((tick) => tick.textContent);

describe('AutoWidthYAxis', () => {
  let rendered: RenderResult | null = null;

  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return new DOMRect(0, 0, (this.textContent?.length ?? 0) * CHAR_WIDTH, 12);
    });
  });

  afterEach(() => {
    rendered?.unmount();
    rendered = null;
    vi.restoreAllMocks();
  });

  it.each([
    [0.04, '0.04'],
    [8_000, '8,000'],
    [800_000, '800,000'],
  ])('最大の目盛りが 7 文字以内（%d）なら、幅を 60 のままにする', (max, topLabel) => {
    rendered = render(chart(max));
    expect(tickLabels(rendered.container)).toContain(topLabel);
    expect(axisWidth(rendered.container)).toBe(60);
  });

  it.each([
    // データは 100 万未満でも、目盛りは 100 万に切り上がる
    [930_000, '1,000,000'],
    [1_000_000, '1,000,000'],
    [10_000_000, '10,000,000'],
  ])('最大の目盛りが 100 万以上（データの最大値 %d）なら、いちばん長い目盛りに合わせて幅を広げる', (max, topLabel) => {
    rendered = render(chart(max));
    expect(tickLabels(rendered.container)).toContain(topLabel);
    expect(axisWidth(rendered.container)).toBe(topLabel.length * CHAR_WIDTH + TICK_SPACE);
  });

  it('Strict Mode（開発時の既定）でも、最初の描画から幅を広げる', () => {
    rendered = render(<StrictMode>{chart(10_000_000)}</StrictMode>);
    expect(axisWidth(rendered.container)).toBe('10,000,000'.length * CHAR_WIDTH + TICK_SPACE);
  });

  it.each([false, true])('データが空の間は幅を 60 にし、届いたら広げる（Strict Mode: %s）', (strict) => {
    const ui = (max: number | null) => (strict ? <StrictMode>{chart(max)}</StrictMode> : chart(max));
    rendered = render(ui(null));
    expect(axisWidth(rendered.container)).toBe(60);

    rendered.rerender(ui(10_000_000));
    expect(axisWidth(rendered.container)).toBe('10,000,000'.length * CHAR_WIDTH + TICK_SPACE);
  });

  it('データが小さくなったら、幅を 60 に戻す', () => {
    rendered = render(chart(1_000_000));
    expect(axisWidth(rendered.container)).toBeGreaterThan(60);

    rendered.rerender(chart(8_000));
    expect(tickLabels(rendered.container)).toContain('8,000');
    expect(axisWidth(rendered.container)).toBe(60);
  });
});
