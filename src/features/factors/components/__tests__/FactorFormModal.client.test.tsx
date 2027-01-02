// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { click, keyDown, render } from '@/lib/testing/render';
import type { FactorFormController } from '../../hooks/useFactorForm';
import { FactorFormModal } from '../FactorFormModal.client';

// 登録・編集フォームが共通シェル（FactorModal）に載っていて、
// 他のモーダルと同じ操作性（Escape・dialog セマンティクス・フォーカス移動）を持つことを検証する。
// フォームの入力・保存の流れは Factors.client.test.tsx が実物のフックを通して検証する。

const controller = (overrides: Partial<FactorFormController> = {}): FactorFormController => ({
  isModalOpen: true,
  editingFactorId: null,
  values: {
    name: '',
    energyType: '電気',
    scope: 'Scope 2',
    factorValue: 0,
    unit: 't-CO2/kWh',
    applicableYear: 2026,
    region: '全国',
    source: '自社設定',
    status: '有効',
    isCustom: true,
  },
  setValues: () => {},
  isSaving: false,
  openCreate: () => {},
  openEdit: () => {},
  close: () => {},
  submit: async () => {},
  recalculationPrompt: null,
  confirmRecalculation: async () => {},
  cancelRecalculation: () => {},
  ...overrides,
});

describe('FactorFormModal', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.body.style.overflow = '';
  });

  it('isModalOpen=false のときは何も描画しない', () => {
    const { container, unmount } = render(
      <FactorFormModal form={controller({ isModalOpen: false })} availableYears={[2026]} />,
    );
    expect(container.firstChild).toBeNull();
    unmount();
  });

  it('dialog としてタイトルと紐づき、開くと閉じるボタンにフォーカスする', () => {
    const { container, unmount } = render(
      <FactorFormModal form={controller({ editingFactorId: 'f1' })} availableYears={[2026]} />,
    );

    const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const heading = container.querySelector('h3')!;
    expect(heading.textContent).toBe('排出係数の編集');
    expect(dialog.getAttribute('aria-labelledby')).toBe(heading.id);
    expect(document.activeElement).toBe(container.querySelector('button[aria-label="閉じる"]'));
    unmount();
  });

  it('Escape で close が呼ばれ、IME 変換中の Escape では呼ばれない', () => {
    const close = vi.fn();
    const { unmount } = render(
      <FactorFormModal form={controller({ close })} availableYears={[2026]} />,
    );

    keyDown(document, 'Escape', { isComposing: true });
    expect(close).not.toHaveBeenCalled();

    keyDown(document, 'Escape');
    expect(close).toHaveBeenCalledTimes(1);
    unmount();
  });
  it('係数値を変えた保存の前に、算定済みの件数と再算定するかの選択肢を出す', () => {
    const confirmRecalculation = vi.fn(async () => {});
    const cancelRecalculation = vi.fn();
    const { container, unmount } = render(
      <FactorFormModal
        form={controller({
          editingFactorId: 'f1',
          recalculationPrompt: { calculatedCount: 12 },
          confirmRecalculation,
          cancelRecalculation,
        })}
        availableYears={[2026]}
      />,
    );

    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'この係数で算定済みのデータが 12 件あります',
    );
    // 確認中は通常の「更新」ボタンを出さない（確認を飛ばして保存できないようにする）
    expect(container.querySelector('button[type="submit"]')).toBeNull();

    const buttonByText = (text: string) =>
      Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find((button) =>
        button.textContent?.includes(text),
      )!;
    click(buttonByText('保存して再算定する'));
    expect(confirmRecalculation).toHaveBeenLastCalledWith(true);
    click(buttonByText('保存のみ'));
    expect(confirmRecalculation).toHaveBeenLastCalledWith(false);
    click(buttonByText('戻る'));
    expect(cancelRecalculation).toHaveBeenCalledTimes(1);
    unmount();
  });

  // 見出しをクリックすると入力欄にフォーカスが移り、読み上げでも入力欄の名前として読まれるよう、
  // 各 <label> の htmlFor と同じ id の入力欄があることを確かめる（Testing Library は入れていない）。
  it.each([
    { label: '係数名称', tagName: 'INPUT' },
    { label: 'エネルギー種別・活動カテゴリ', tagName: 'SELECT' },
    { label: '係数値', tagName: 'INPUT' },
    { label: '単位', tagName: 'SELECT' },
    { label: '適用年度', tagName: 'SELECT' },
    { label: 'データソース', tagName: 'INPUT' },
  ])('「$label」の見出しを表示したとき、htmlFor で同じ欄の中の入力欄に結び付ける', ({ label, tagName }) => {
    const { container, unmount } = render(<FactorFormModal form={controller()} availableYears={[2026]} />);

    const labelElement = Array.from(container.querySelectorAll('label')).find(
      element => element.textContent?.replace('*', '').trim() === label,
    );
    expect(labelElement, `「${label}」の見出しが見つかりません`).toBeDefined();
    const control = labelElement!.htmlFor ? container.querySelector(`#${labelElement!.htmlFor}`) : null;

    expect(control?.tagName).toBe(tagName);
    // 別の見出しの入力欄を指していないこと（同じ種類の select どうしを取り違えても tagName では気づけない）
    expect(labelElement!.parentElement?.contains(control)).toBe(true);
    unmount();
  });

  // disabled の欄はフォーカスを受け取れず、見出しをクリックしても移らない。
  // 「Scope区分」と同じく、編集はできないままフォーカスは当たる readOnly にする。
  it('「データソース」の欄を表示したとき、disabled ではなく readOnly にする', () => {
    const { container, unmount } = render(<FactorFormModal form={controller()} availableYears={[2026]} />);

    const source = container.querySelector<HTMLInputElement>('#factor-source');

    expect({
      disabled: source?.disabled,
      readOnly: source?.readOnly,
      ariaReadOnly: source?.getAttribute('aria-readonly'),
    }).toEqual({ disabled: false, readOnly: true, ariaReadOnly: 'true' });
    unmount();
  });
});
