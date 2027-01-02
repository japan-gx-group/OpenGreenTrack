// @vitest-environment jsdom
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, setInputValue, type RenderResult } from '@/lib/testing/render';
import {
  getScope3CategoryDrilldown,
  type Scope3MethodCategoryItem,
} from '../../services/scopeAnalysisService';
import { Scope3MethodPanel } from '../Scope3MethodPanel.client';

// Scope3MethodPanel の直接入力値モーダルと、製品別内訳が空のときの案内のコンポーネントテスト。
// 排出量欄の IME 正規化（全角数字が無言で弾かれ何も入力できない）を中心に、
// 「画面に何が出て、onSaveDirect に何が渡るか」を検証する。
// 正規化の規則そのもの（活動量入力と共通の normalizeAmountInput）は data-input 側で検証済みなので、
// ここでは「活動量入力と同じ扱いになっているか」を画面の振る舞いとして固定する。
// ドリルダウン取得（getScope3CategoryDrilldown）はモーダル経路では呼ばれない。内訳の案内のテストでだけ結果を差し替える。

vi.mock('../../services/scopeAnalysisService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/scopeAnalysisService')>()),
  getScope3CategoryDrilldown: vi.fn(),
}));

const ITEM: Scope3MethodCategoryItem = {
  categoryId: 1,
  name: '購入した製品・サービス',
  method: 'direct',
  directEmissions: null,
  directDataSourceNote: null,
  calculatedEmissions: 0,
  adoptedEmissions: 0,
};

const REJECTED_MESSAGE = '排出量は数字と小数点のみ入力できます。';

const renderPanel = (onSaveDirect = vi.fn()) => {
  const result = render(
    <Scope3MethodPanel
      items={[ITEM]}
      fiscalYearId="fy2024"
      onSwitchMethod={vi.fn()}
      onSaveDirect={onSaveDirect}
    />,
  );
  return { ...result, onSaveDirect };
};

const openModal = (container: HTMLElement): HTMLInputElement => {
  const editButton = [...container.querySelectorAll('button')].find(
    (button) => button.textContent?.trim() === '直接入力値',
  );
  expect(editButton, '「直接入力値」ボタンが見つかりません').toBeDefined();
  act(() => {
    editButton!.click();
  });
  const input = container.querySelector<HTMLInputElement>('input[inputmode="decimal"]');
  expect(input, '排出量入力欄が見つかりません').not.toBeNull();
  return input!;
};

/** 「保存する」でフォームを送信する（成功時はモーダルが閉じる）。 */
const submitModal = async (container: HTMLElement): Promise<void> => {
  const saveButton = [...container.querySelectorAll('button')].find(
    (button) => button.textContent?.trim() === '保存する',
  );
  expect(saveButton, '「保存する」ボタンが見つかりません').toBeDefined();
  await act(async () => {
    saveButton!.form?.requestSubmit();
  });
};

/** IME の composition イベントを発火する（変換の開始・確定を再現する）。 */
const fireComposition = (input: HTMLInputElement, type: 'compositionstart' | 'compositionend'): void => {
  act(() => {
    input.dispatchEvent(new CompositionEvent(type, { bubbles: true }));
  });
};

const rejectedMessage = (container: HTMLElement) =>
  container.querySelector('[data-testid="direct-emissions-rejected"]');

let mounted: RenderResult | null = null;

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  document.body.innerHTML = '';
});

describe('Scope3MethodPanel の排出量の表示', () => {
  it('直接入力値・算定値・採用値は小数3桁固定で表示する（整数・0 も末尾のゼロを出す）', () => {
    const result = render(
      <Scope3MethodPanel
        items={[{ ...ITEM, directEmissions: 9694, calculatedEmissions: 0, adoptedEmissions: 903.7 }]}
        fiscalYearId="fy2024"
        onSwitchMethod={vi.fn()}
        onSaveDirect={vi.fn()}
      />,
    );
    mounted = result;

    const text = result.container.textContent ?? '';
    expect(text).toContain('9,694.000');
    expect(text).toContain('0.000');
    expect(text).toContain('903.700');
  });

  it('小数3位までの値はそのまま表示する', () => {
    const result = render(
      <Scope3MethodPanel
        items={[{ ...ITEM, directEmissions: 12.345, calculatedEmissions: 30690.594, adoptedEmissions: 12.345 }]}
        fiscalYearId="fy2024"
        onSwitchMethod={vi.fn()}
        onSaveDirect={vi.fn()}
      />,
    );
    mounted = result;

    const text = result.container.textContent ?? '';
    expect(text).toContain('12.345');
    expect(text).toContain('30,690.594');
  });
});

describe('Scope3MethodPanel の製品別内訳が空のときの案内', () => {
  const openEmptyDrilldown = async (item: Scope3MethodCategoryItem): Promise<string> => {
    vi.mocked(getScope3CategoryDrilldown).mockResolvedValue({ products: [], totalEmissions: 0, productCount: 0 });
    const result = render(
      <Scope3MethodPanel items={[item]} fiscalYearId="fy2024" onSwitchMethod={vi.fn()} onSaveDirect={vi.fn()} />,
    );
    mounted = result;
    await act(async () => {
      result.container.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
    });
    return result.container.textContent ?? '';
  };

  it('標準係数で登録できるカテゴリでは、IDEA 原単位だけでなく標準係数の選択肢も案内する', async () => {
    const text = await openEmptyDrilldown({ ...ITEM, categoryId: 5, name: '事業から出る廃棄物' });

    expect(text).toContain('積上げ算定結果はまだありません');
    expect(text).toContain('「標準係数（燃料・廃棄物・出張・通勤）」の「廃棄物」、または「IDEA 原単位');
  });

  it('標準係数の選択肢が無いカテゴリでは、IDEA 原単位だけを案内する', async () => {
    const text = await openEmptyDrilldown(ITEM);

    expect(text).toContain('「IDEA 原単位（Scope 3 積上げ・カテゴリ1〜15）」の「カテゴリ1: 購入した製品・サービス」を選んで登録し');
    expect(text).not.toContain('標準係数');
  });
});

describe('Scope3MethodPanel 直接入力値モーダルの排出量欄', () => {
  it('半角数字はそのまま受け付ける', () => {
    const result = renderPanel();
    mounted = result;
    const input = openModal(result.container);

    setInputValue(input, '1250.5');

    expect(input.value).toBe('1250.5');
    expect(rejectedMessage(result.container)).toBeNull();
  });

  it('IME を使わない貼り付けでもカンマ・全角混じりを正規化して受け付ける', () => {
    const result = renderPanel();
    mounted = result;
    const input = openModal(result.container);

    setInputValue(input, '12,345');
    expect(input.value).toBe('12345');

    setInputValue(input, '１，２５０．５');
    expect(input.value).toBe('1250.5');
    expect(rejectedMessage(result.container)).toBeNull();
  });

  it('IME 変換中は入力を巻き戻さず、確定時に全角数字を半角へ正規化する', () => {
    const result = renderPanel();
    mounted = result;
    const input = openModal(result.container);

    fireComposition(input, 'compositionstart');
    setInputValue(input, '１２５０．５');
    // 変換中は見たまま表示する（巻き戻すと composition が壊れて入力不能になる）。
    expect(input.value).toBe('１２５０．５');

    fireComposition(input, 'compositionend');
    expect(input.value).toBe('1250.5');
    expect(rejectedMessage(result.container)).toBeNull();
  });

  it('正規化しても数字にならない確定入力は直前の値に戻し、理由を表示する', () => {
    const result = renderPanel();
    mounted = result;
    const input = openModal(result.container);

    setInputValue(input, '125');

    fireComposition(input, 'compositionstart');
    setInputValue(input, '125あ');
    fireComposition(input, 'compositionend');

    expect(input.value).toBe('125');
    expect(rejectedMessage(result.container)?.textContent).toBe(REJECTED_MESSAGE);

    // 数字を入れ直すと案内は消える。
    setInputValue(input, '126');
    expect(rejectedMessage(result.container)).toBeNull();
  });

  // 活動量入力と同じく NFKC 正規化は使わないので、上付き数字 10² が 102、丸数字 ① が 1 として
  // 通ることはない。数字ではない入力として弾き、理由を表示する。
  it('上付き数字・丸数字は数字に変換せず、直前の値に戻して理由を表示する', () => {
    const result = renderPanel();
    mounted = result;
    const input = openModal(result.container);

    setInputValue(input, '10');

    // 通常入力（IME を使わない経路）。
    setInputValue(input, '10²');
    expect(input.value).toBe('10');
    expect(rejectedMessage(result.container)?.textContent).toBe(REJECTED_MESSAGE);

    // IME 変換を確定する経路。
    fireComposition(input, 'compositionstart');
    setInputValue(input, '①');
    fireComposition(input, 'compositionend');
    expect(input.value).toBe('10');
    expect(rejectedMessage(result.container)?.textContent).toBe(REJECTED_MESSAGE);
  });

  // 戻す先を「直前に確定した値」として持ち続けると、欄を空にしてから数字以外を入れた瞬間に
  // 古い排出量が復活し、そのまま保存できてしまう。空欄のまま理由だけ出すことを固定する。
  it('欄を空にした後に数字以外を入れても、直前に入っていた値は復活しない', () => {
    const result = renderPanel();
    mounted = result;
    const input = openModal(result.container);

    setInputValue(input, '125');
    setInputValue(input, '');
    expect(input.value).toBe('');

    // 通常入力（IME を使わない経路）。
    setInputValue(input, 'a');
    expect(input.value).toBe('');
    expect(rejectedMessage(result.container)?.textContent).toBe(REJECTED_MESSAGE);

    // IME 変換を確定する経路でも、変換開始時点の空欄に戻す。
    fireComposition(input, 'compositionstart');
    setInputValue(input, 'あ');
    fireComposition(input, 'compositionend');
    expect(input.value).toBe('');
    expect(rejectedMessage(result.container)).not.toBeNull();
  });

  it('保存してモーダルを開き直した後に数字以外を入れても、保存前の値は復活しない', async () => {
    const onSaveDirect = vi.fn().mockResolvedValue(undefined);
    const result = renderPanel(onSaveDirect);
    mounted = result;
    const firstInput = openModal(result.container);

    fireComposition(firstInput, 'compositionstart');
    setInputValue(firstInput, '１２５');
    fireComposition(firstInput, 'compositionend');
    await submitModal(result.container);
    expect(onSaveDirect).toHaveBeenCalledWith(1, 125, '');
    // 保存成功でモーダルは閉じる。
    expect(result.container.querySelector('input[inputmode="decimal"]')).toBeNull();

    // 親の再取得が反映されるまで items は変わらないので、開き直すと欄は空のまま。
    const input = openModal(result.container);
    expect(input.value).toBe('');

    setInputValue(input, 'a');
    expect(input.value).toBe('');
    expect(rejectedMessage(result.container)?.textContent).toBe(REJECTED_MESSAGE);

    fireComposition(input, 'compositionstart');
    setInputValue(input, 'あ');
    fireComposition(input, 'compositionend');
    expect(input.value).toBe('');
    expect(rejectedMessage(result.container)).not.toBeNull();
  });

  it('IME 正規化で確定した値が onSaveDirect へ数値として渡る', async () => {
    const onSaveDirect = vi.fn().mockResolvedValue(undefined);
    const result = renderPanel(onSaveDirect);
    mounted = result;
    const input = openModal(result.container);

    fireComposition(input, 'compositionstart');
    setInputValue(input, '１２５０．５');
    fireComposition(input, 'compositionend');

    await submitModal(result.container);

    expect(onSaveDirect).toHaveBeenCalledWith(1, 1250.5, '');
  });
});

// 排出量の単位は、ほかの画面・機能仕様（表示単位は t-CO2e 固定）と同じ「t-CO2e」で出す（下付きの ₂ は使わない）。
describe('Scope3MethodPanel の単位の表記', () => {
  it('一覧を表示したとき、排出量の列見出しの単位を「t-CO2e」と表示する', () => {
    const result = renderPanel();
    mounted = result;

    const headers = Array.from(result.container.querySelectorAll('thead th'), (th) => th.textContent?.trim());
    expect(headers).toEqual(
      expect.arrayContaining(['直接入力値 (t-CO2e)', '積上げ算定値 (t-CO2e)', '採用値 (t-CO2e)']),
    );
  });

  it('直接入力値のモーダルを開いたとき、排出量の欄の見出しの単位を「t-CO2e」と表示する', () => {
    const result = renderPanel();
    mounted = result;

    const input = openModal(result.container);

    expect(input.closest('label')?.querySelector('span')?.textContent).toBe('排出量（t-CO2e）');
  });
});
