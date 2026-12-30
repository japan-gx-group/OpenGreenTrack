// @vitest-environment jsdom
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, setInputValue, type RenderResult } from '@/lib/testing/render';
import { addFiscalYear } from '@/features/settings/services/fiscalYears';
import { FiscalYearList } from '../FiscalYearList.client';

// 算定年度の一覧は全員に見せ、追加・削除は管理者だけに出す（Server Action でも管理者に限られる）ことを確かめる。

const mocks = vi.hoisted(() => ({
  currentProfile: null as null | { id: string; role: string },
}));

vi.mock('@/features/settings/services/fiscalYears', () => ({
  addFiscalYear: vi.fn(),
  deleteFiscalYear: vi.fn(),
  listFiscalYearsWithUsage: vi.fn(async () => ({
    ok: true,
    data: {
      fiscalYearStartMonth: 4,
      years: [
        { id: 'fy-2026', label: '2026年度', startDate: '2026-04-01', endDate: '2027-03-31', hasData: false },
      ],
    },
  })),
}));

vi.mock('@/hooks/useCurrentUser', () => ({
  useCurrentUser: () => ({ profile: mocks.currentProfile }),
}));

vi.mock('@/hooks/useFiscalYear', () => ({
  useFiscalYear: () => ({ refresh: vi.fn() }),
}));

const flush = async () => {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });
};

describe('FiscalYearList の出し分け', () => {
  let view: RenderResult | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    view?.unmount();
    view = null;
  });

  it('メンバーには一覧だけを見せ、追加・削除の操作を出さない', async () => {
    mocks.currentProfile = { id: 'member-1', role: 'logger' };
    view = render(<FiscalYearList showToast={vi.fn()} />);
    await flush();
    expect(view.container.textContent).toContain('2026年度');
    expect(view.container.querySelector('#fiscal-year-input')).toBeNull();
    expect(view.container.querySelector('button[title="この年度を削除"]')).toBeNull();
    expect(view.container.textContent).toContain('年度の追加・削除は管理者のみできます。');
  });

  it('管理者には追加と削除の操作を出す', async () => {
    mocks.currentProfile = { id: 'admin-1', role: 'admin' };
    view = render(<FiscalYearList showToast={vi.fn()} />);
    await flush();
    expect(view.container.querySelector('#fiscal-year-input')).not.toBeNull();
    expect(view.container.querySelector('button[title="この年度を削除"]')).not.toBeNull();
    expect(view.container.textContent).not.toContain('年度の追加・削除は管理者のみできます。');
  });
});

// 年度の入力欄で Enter キーを押したときも、「追加」ボタンと同じように追加する。
// jsdom は Enter キーでのフォーム送信を再現しないため、form.requestSubmit() で送信する。
describe('FiscalYearList の年度の追加（フォームの送信）', () => {
  let view: RenderResult | null = null;

  const openAsAdmin = async () => {
    mocks.currentProfile = { id: 'admin-1', role: 'admin' };
    view = render(<FiscalYearList showToast={vi.fn()} />);
    await flush();
    const input = view.container.querySelector<HTMLInputElement>('#fiscal-year-input');
    if (!input) throw new Error('年度の入力欄が見つかりません');
    const form = input.closest('form');
    if (!form) throw new Error('年度の入力欄がフォームの中にありません');
    return { container: view.container, input, form };
  };

  const submit = async (form: HTMLFormElement) => {
    await act(async () => {
      form.requestSubmit();
    });
    await flush();
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(addFiscalYear).mockResolvedValue({
      ok: true,
      data: { id: 'fy-2027', label: '2027年度', startDate: '2027-04-01', endDate: '2028-03-31' },
    });
  });

  afterEach(() => {
    view?.unmount();
    view = null;
  });

  it('年度を入力してフォームを送信したとき、その年度を追加する', async () => {
    const { input, form } = await openAsAdmin();
    setInputValue(input, '2027');
    await submit(form);

    expect(addFiscalYear).toHaveBeenCalledExactlyOnceWith({ startYear: 2027 });
  });

  it('フォームを送信したとき、ブラウザの既定の送信（ページの読み込み直し）を止める', async () => {
    const { input, form } = await openAsAdmin();
    setInputValue(input, '2027');
    const submitEvent = new Event('submit', { bubbles: true, cancelable: true });
    await act(async () => {
      form.dispatchEvent(submitEvent);
    });
    await flush();

    expect(submitEvent.defaultPrevented).toBe(true);
  });

  it('入力が空のままフォームが送信されたとき、年度を追加しない', async () => {
    const { form } = await openAsAdmin();
    await submit(form);

    expect(addFiscalYear).not.toHaveBeenCalled();
  });

  it('「追加」ボタンを、年度の入力欄と同じフォームの送信ボタンにする', async () => {
    // 入力が空・不正で「追加」ボタンが押せないとき、ブラウザは Enter キーでフォームを送信しない。
    // この既定の動きに任せるため、「追加」ボタンが入力欄のフォームの送信ボタンであることを確かめる。
    const { container, form } = await openAsAdmin();
    const addButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === '追加',
    );

    expect(addButton?.type).toBe('submit');
    expect(addButton?.form).toBe(form);
  });
});
