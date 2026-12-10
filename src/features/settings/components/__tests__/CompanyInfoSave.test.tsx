// @vitest-environment jsdom
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { click, render, setInputValue, type RenderResult } from '@/lib/testing/render';
import { CurrentUserContext, type CurrentUserContextValue } from '@/contexts/currentUserContextValue';
import { CompanyInfo } from '../CompanyInfo.client';

// 企業情報を保存するときの入力値の扱いを確かめる。
// 前後の空白は除いて保存し、法人番号は IME で入れた全角数字も 13 桁の数字として受け付けて半角で保存する。

const supabaseMock = vi.hoisted(() => ({
  updatePayloads: [] as Record<string, unknown>[],
}));

const ORGANIZATION_ROW = {
  id: 'org-1',
  name: '株式会社テスト',
  corporateNumber: null,
  industrySector: null,
  address: null,
  envManagerName: null,
  fiscalYearStartMonth: 4,
};

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({ single: async () => ({ data: ORGANIZATION_ROW, error: null }) }),
      update: (payload: Record<string, unknown>) => {
        supabaseMock.updatePayloads.push(payload);
        return {
          eq: () => ({
            select: () => ({
              single: async () => ({ data: { ...ORGANIZATION_ROW, ...payload }, error: null }),
            }),
          }),
        };
      },
    }),
  }),
}));

const ADMIN: CurrentUserContextValue = {
  profile: {
    id: 'admin-1',
    organizationId: 'org-1',
    email: 'admin@example.com',
    fullName: null,
    role: 'admin',
    organizationName: '株式会社テスト',
  },
  role: 'admin',
  isLoading: false,
  refresh: async () => {},
};

const flush = async () => {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });
};

const buttonByText = (container: HTMLElement, text: string) => {
  const button = Array.from(container.querySelectorAll('button')).find(
    candidate => candidate.textContent?.trim() === text,
  );
  if (!button) throw new Error(`「${text}」ボタンが見つかりません`);
  return button;
};

const inputById = (container: HTMLElement, id: string) => {
  const input = container.querySelector<HTMLInputElement>(`#${id}`);
  if (!input) throw new Error(`#${id} の入力欄が見つかりません`);
  return input;
};

describe('CompanyInfo の保存', () => {
  let view: RenderResult | null = null;
  const showToast = vi.fn();

  const openEditor = async () => {
    view = render(
      <CurrentUserContext.Provider value={ADMIN}>
        <CompanyInfo showToast={showToast} />
      </CurrentUserContext.Provider>,
    );
    await flush();
    click(buttonByText(view.container, '編集'));
    return view.container;
  };

  const save = async (container: HTMLElement) => {
    click(buttonByText(container, '保存'));
    await flush();
  };

  beforeEach(() => {
    supabaseMock.updatePayloads = [];
  });

  afterEach(() => {
    view?.unmount();
    view = null;
    showToast.mockReset();
  });

  it('前後に空白を入れて保存したとき、空白を除いた値で保存する', async () => {
    const container = await openEditor();
    setInputValue(inputById(container, 'companyName'), '  株式会社サンプル  ');
    setInputValue(inputById(container, 'industrySector'), ' 製造業 ');
    setInputValue(inputById(container, 'address'), '　東京都千代田区　');
    setInputValue(inputById(container, 'envManagerName'), ' 山田 太郎 ');
    await save(container);

    expect(supabaseMock.updatePayloads[0]).toMatchObject({
      name: '株式会社サンプル',
      industrySector: '製造業',
      address: '東京都千代田区',
      envManagerName: '山田 太郎',
    });
  });

  it('法人番号を全角数字 13 桁で入れたとき、桁数のエラーを出さない', async () => {
    const container = await openEditor();
    setInputValue(inputById(container, 'corporateNumber'), '１２３４５６７８９０１２３');
    await save(container);

    expect(container.textContent).not.toContain('法人番号は13桁の数字である必要があります。');
  });

  it('法人番号を全角数字 13 桁で入れて保存したとき、半角数字で保存する', async () => {
    const container = await openEditor();
    setInputValue(inputById(container, 'corporateNumber'), '１２３４５６７８９０１２３');
    await save(container);

    expect(supabaseMock.updatePayloads[0]).toMatchObject({ corporateNumber: '1234567890123' });
  });

  it('法人番号に数字以外が含まれるとき、桁数のエラーを出して保存しない', async () => {
    const container = await openEditor();
    setInputValue(inputById(container, 'corporateNumber'), '①２３４５６７８９０１２３');
    await save(container);

    expect(container.textContent).toContain('法人番号は13桁の数字である必要があります。');
    expect(supabaseMock.updatePayloads).toEqual([]);
  });
});
