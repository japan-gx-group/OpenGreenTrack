// @vitest-environment jsdom
import React, { type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, type RenderResult } from '@/lib/testing/render';

// レポートの中の画面に共通のレイアウト。中の sticky（右のプレビュー・判断の帯）がどの画面でも付いてくるよう、
// 各画面の .page-content の overflow をまとめて戻すことと、上の共通部品をその外に描くことを確かめる。
// 共通の情報の読み込み（Provider）と上の部品の中身は、それぞれのテストで確かめる。

vi.mock('@/features/ssbj/components/SsbjReportOverviewProvider.client', () => ({
  SsbjReportOverviewProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/features/ssbj/components/SsbjReportHeader.client', () => ({
  SsbjReportHeader: () => <div data-testid="ssbj-report-header" />,
}));

import SsbjReportLayout from '../layout';

let rendered: RenderResult | null = null;
afterEach(() => { rendered?.unmount(); rendered = null; });

describe('SsbjReportLayout', () => {
  it('各画面の .page-content の overflow を、レポートの中の全画面でまとめて戻す（包む箱は箱を作らない）', async () => {
    const layout = await SsbjReportLayout({
      children: <div className="page-content">画面本体</div>,
      params: Promise.resolve({ reportId: '5b1f0000-0000-4000-8000-000000000005' }),
    });
    rendered = render(layout);

    const screen = rendered.container.querySelector('[data-testid="ssbj-report-screen"]')!;
    expect(screen.classList).toContain('contents');
    expect(screen.classList).toContain('[&_.page-content]:overflow-y-visible');
    expect(screen.querySelector('.page-content')?.textContent).toBe('画面本体');
    // 上の共通部品（タブ）は包む箱の外に描く（タブの箱を画面本体と同じ親に置き、sticky を効かせるため）。
    expect(screen.querySelector('[data-testid="ssbj-report-header"]')).toBeNull();
    expect(rendered.container.querySelector('[data-testid="ssbj-report-header"]')).not.toBeNull();
  });
});
