// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it } from 'vitest';
import { render } from '@/lib/testing/render';
import { DataInputToast } from '../DataInputToast.client';

// データ入力画面のトーストが、成功と失敗を見た目と読み上げの両方で区別することのテスト。

describe('DataInputToast', () => {
  it('成功は緑のチェックのアイコンを status の中に出す', () => {
    const { container, unmount } = render(
      <DataInputToast toast={{ message: '保存しました', type: 'success' }} />,
    );

    const region = container.querySelector('[role="status"]');
    expect(region?.textContent).toBe('保存しました');
    expect(region?.getAttribute('aria-live')).toBe('polite');
    expect(region?.querySelector('svg.lucide-circle-check.text-primary')).not.toBeNull();
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('');
    unmount();
  });

  it('失敗は警告のアイコンを alert の中に出す', () => {
    const { container, unmount } = render(
      <DataInputToast toast={{ message: '保存に失敗しました', type: 'error' }} />,
    );

    const region = container.querySelector('[role="alert"]');
    expect(region?.textContent).toBe('保存に失敗しました');
    expect(region?.querySelector('svg.lucide-circle-alert.text-danger')).not.toBeNull();
    expect(region?.querySelector('.text-primary')).toBeNull();
    expect(container.querySelector('[role="status"]')?.textContent).toBe('');
    unmount();
  });

  // 中身ごと差し込んだ live region は読み上げられないことがあるため、領域は出したままにする。
  it('トーストが無い間も読み上げの領域を残し、差し替わっても作り直さない', () => {
    const { container, rerender, unmount } = render(<DataInputToast toast={null} />);
    const status = container.querySelector('[role="status"]');
    const alert = container.querySelector('[role="alert"]');
    expect(status).not.toBeNull();
    expect(alert).not.toBeNull();
    expect(container.querySelector('.toast')).toBeNull();

    rerender(<DataInputToast toast={{ message: '取得に失敗しました', type: 'error' }} />);
    rerender(<DataInputToast toast={{ message: '保存しました', type: 'success' }} />);

    expect(container.querySelector('[role="status"]')).toBe(status);
    expect(container.querySelector('[role="alert"]')).toBe(alert);
    expect(status?.textContent).toBe('保存しました');
    expect(alert?.textContent).toBe('');
    unmount();
  });

  it('同じ種別の差し替えでは文言だけを入れ替える', () => {
    const { container, rerender, unmount } = render(
      <DataInputToast toast={{ message: '1件目', type: 'error' }} />,
    );
    const toast = container.querySelector('.toast');

    rerender(<DataInputToast toast={{ message: '2件目', type: 'error' }} />);

    expect(container.querySelector('.toast')).toBe(toast);
    expect(toast?.textContent).toBe('2件目');
    unmount();
  });
});
