// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { render } from '@/lib/testing/render';
import { spokenText, visibleText } from '@/lib/testing/text';
import { KpiCard } from '../KpiCard';

// KPI カードの前年比ピルは「色で良し悪しを断定してよいのは年度終了後だけ」を守る。
// 分子＝表示年度の期中累計・分母＝前年度の通年実績のため、期中は分子が積み上がる途中にすぎず、
// 緑（削減）／赤（増加）を付けると実態より大きな削減・増加として読まれる。
// 増減率と向き（↑ / ↓）は事実なので出したまま、色だけ中立にして「（期中）」を添える。

const renderCard = (percent: number | null, fiscalYearEnded: boolean) =>
  render(
    <KpiCard
      id="total"
      label="総排出量"
      formattedValue="450"
      diff={{ percent, comparisonLabel: 'vs 2025年度' }}
      series={[1, 2, 3]}
      fiscalYearEnded={fiscalYearEnded}
    />,
  );

const pillOf = (container: HTMLElement) => container.querySelector<HTMLElement>('.gt-pill')!;

describe('KpiCard の前年比ピル', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  describe('年度終了後（評価が確定する）', () => {
    it('減っていれば success 色で出す', () => {
      const { container, unmount } = renderCard(-55, true);
      const pill = pillOf(container);
      expect(pill.className).toContain('gt-pill-good');
      expect(visibleText(pill)).toBe('↓55.0%');
      unmount();
    });

    it('増えていれば danger 色で出す', () => {
      const { container, unmount } = renderCard(12.5, true);
      const pill = pillOf(container);
      expect(pill.className).toContain('gt-pill-bad');
      expect(visibleText(pill)).toBe('↑12.5%');
      unmount();
    });
  });

  describe('期中（分子だけが積み上がる途中）', () => {
    it('減っていても success 色にせず「（期中）」を添えた中立色にする', () => {
      const { container, unmount } = renderCard(-55, false);
      const pill = pillOf(container);
      expect(pill.className).toContain('gt-pill-neutral');
      expect(pill.className).not.toContain('gt-pill-good');
      expect(visibleText(pill)).toBe('↓55.0%（期中）');
      unmount();
    });

    it('増えていても danger 色にせず「（期中）」を添えた中立色にする', () => {
      const { container, unmount } = renderCard(12.5, false);
      const pill = pillOf(container);
      expect(pill.className).toContain('gt-pill-neutral');
      expect(pill.className).not.toContain('gt-pill-bad');
      expect(visibleText(pill)).toBe('↑12.5%（期中）');
      unmount();
    });

    it('増減なしでも期中であることが分かるようにする', () => {
      const { container, unmount } = renderCard(0, false);
      expect(visibleText(pillOf(container))).toBe('—0.0%（期中）');
      unmount();
    });

    it('前年度のデータが無いときは「（期中）」を付けず、比較できない旨だけを出す', () => {
      const { container, unmount } = renderCard(null, false);
      const pill = pillOf(container);
      expect(pill.className).toContain('gt-pill-neutral');
      expect(visibleText(pill)).toBe('前年比データなし');
      unmount();
    });
  });

  // 増減の向きは矢印（aria-hidden）と色でしか見せていないため、読み上げ用に向きの言葉を添える。
  describe('読み上げ', () => {
    it('減っているとき、読み上げに「削減」を含める', () => {
      const { container, unmount } = renderCard(-55, true);
      expect(spokenText(pillOf(container))).toBe('削減55.0%');
      unmount();
    });

    it('増えているとき、読み上げに「増加」を含める', () => {
      const { container, unmount } = renderCard(12.5, true);
      expect(spokenText(pillOf(container))).toBe('増加12.5%');
      unmount();
    });

    it('期中に減っているとき、読み上げに「削減」と「（期中）」を含める', () => {
      const { container, unmount } = renderCard(-55, false);
      expect(spokenText(pillOf(container))).toBe('削減55.0%（期中）');
      unmount();
    });

    it('増減なしのとき、向きの言葉を付けない', () => {
      const { container, unmount } = renderCard(0, true);
      expect(spokenText(pillOf(container))).toBe('0.0%');
      unmount();
    });

    it('前年度のデータが無いとき、向きの言葉を付けない', () => {
      const { container, unmount } = renderCard(null, true);
      expect(spokenText(pillOf(container))).toBe('前年比データなし');
      unmount();
    });

    it('注記を出すとき、向きの言葉を付けない', () => {
      const { container, unmount } = render(
        <KpiCard
          id="scope3"
          label="Scope 3"
          formattedValue="0"
          diff={{ percent: -55, comparisonLabel: 'vs 2025年度' }}
          note={{ pill: '年次集計のみ', description: '月別内訳はありません' }}
          series={[0]}
          fiscalYearEnded
        />,
      );
      expect(spokenText(pillOf(container))).toBe('年次集計のみ');
      unmount();
    });
  });
});
