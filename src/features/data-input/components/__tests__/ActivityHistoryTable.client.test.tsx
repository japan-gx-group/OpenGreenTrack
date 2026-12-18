// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { render, type RenderResult } from '@/lib/testing/render';
import { ActivityHistoryTable } from '../ActivityHistoryTable.client';

// 入力履歴の一覧表の列見出し。項目の呼び方は、入力フォーム・絞り込み欄（「対象年月」）にそろえる。

describe('ActivityHistoryTable の列見出し', () => {
  let rendered: RenderResult | null = null;

  afterEach(() => {
    rendered?.unmount();
    rendered = null;
  });

  it('一覧を表示したとき、対象の年月の列見出しを入力フォームと同じ「対象年月」と表示する', () => {
    rendered = render(
      <ActivityHistoryTable rows={[]} totalCount={0} filteredCount={0} hasActiveFilters={false} onClearFilters={() => {}} />,
    );

    const headers = Array.from(rendered.container.querySelectorAll('thead th'), (th) => th.textContent?.trim());
    expect(headers).toContain('対象年月');
    expect(headers).not.toContain('対象期間');
  });
});
