// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { click, keyDown, render, setInputValue, type RenderResult } from '@/lib/testing/render';

// SSBJ の「機能を調べる」: 虫眼鏡のボタンでダイアログを開き、入力に合わせて候補が変わり、押す・Enter でその画面へ移ることを検証する。
// 一覧から開いたとき（レポートを選んでいない）はレポートの中の機能へ移らないこと、閲覧者に閲覧できない画面の機能を出さないことも確かめる。
// 画面の移動（useRouter）と、移った先でのスクロール（utils/featureAnchor.ts）はモックする。

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../utils/featureAnchor', () => ({ focusSsbjFeatureAnchor: vi.fn() }));

import { focusSsbjFeatureAnchor } from '../../utils/featureAnchor';
import { SsbjFeatureSearch } from '../SsbjFeatureSearch.client';

const REPORT_ID = '5b1f0000-0000-4000-8000-000000000003';

let rendered: RenderResult | null = null;
afterEach(() => {
  rendered?.unmount();
  rendered = null;
  vi.clearAllMocks();
});

const openSearch = (props: { reportId: string | null; workingAccess: boolean }) => {
  rendered = render(<SsbjFeatureSearch {...props} />);
  click(rendered.container.querySelector('[data-testid="ssbj-feature-search-button"]')!);
};
const dialog = () => document.querySelector<HTMLElement>('[data-testid="ssbj-feature-search"]');
const input = () => dialog()!.querySelector<HTMLInputElement>('input')!;
const options = () => Array.from(document.querySelectorAll<HTMLElement>('[data-testid="ssbj-feature-option"]'));
const names = () => options().map(option => option.querySelector('span')?.textContent);
const selected = () => options().find(option => option.getAttribute('aria-selected') === 'true');

describe('SsbjFeatureSearch', () => {
  it('虫眼鏡のボタン（名前は「機能を調べる」）でダイアログを開き、入力が空ならよく使う機能を 6 件出す', () => {
    rendered = render(<SsbjFeatureSearch reportId={REPORT_ID} workingAccess />);
    const button = rendered.container.querySelector('[data-testid="ssbj-feature-search-button"]')!;
    expect(button.getAttribute('aria-label')).toBe('機能を調べる');
    expect(dialog()).toBeNull();

    click(button);
    expect(dialog()).not.toBeNull();
    expect(input().placeholder).toBe('調べたい機能を入力してください（例：版を比べる）');
    expect(dialog()!.textContent).toContain('よく使う機能');
    expect(options()).toHaveLength(6);
    expect(names()[0]).toBe('保存版を作成');
  });

  it('入力に合わせて候補が変わり、名前・説明・場所を出す', () => {
    openSearch({ reportId: REPORT_ID, workingAccess: true });
    setInputValue(input(), '差分');

    expect(names()[0]).toBe('版を比べる');
    expect(options()[0].textContent).toContain('2 つの保存版を選び、変わった項目だけを並べます。');
    expect(options()[0].textContent).toContain('保存履歴 › 版を比べる');
    expect(selected()).toBe(options()[0]);

    setInputValue(input(), 'ハッシュ');
    expect(names()).toEqual(['ファイルの照合（SHA-256）']);

    setInputValue(input(), '炎');
    expect(options()).toHaveLength(0);
    expect(dialog()!.textContent).toContain('見つかりませんでした');
  });

  it('Enter で選んでいる機能の画面へ移り、画面の中の場所までスクロールし、ダイアログを閉じる', () => {
    openSearch({ reportId: REPORT_ID, workingAccess: true });
    setInputValue(input(), '版の固定');
    expect(names()[0]).toBe('保存版を作成');
    keyDown(input(), 'Enter');

    expect(router.push).toHaveBeenCalledWith(`/ssbj/${REPORT_ID}#ssbj-version-save`);
    expect(focusSsbjFeatureAnchor).toHaveBeenCalledWith(`/ssbj/${REPORT_ID}#ssbj-version-save`, 'ssbj-version-save');
    expect(dialog()).toBeNull();
  });

  it('↑↓ で選ぶ候補を変えられ、端では反対の端へ回る。押しても移れる', () => {
    openSearch({ reportId: REPORT_ID, workingAccess: true });
    setInputValue(input(), '版');
    expect(selected()).toBe(options()[0]);
    keyDown(input(), 'ArrowDown');
    expect(selected()).toBe(options()[1]);
    keyDown(input(), 'ArrowUp');
    keyDown(input(), 'ArrowUp');
    expect(selected()).toBe(options()[options().length - 1]);

    setInputValue(input(), '差分');
    click(options()[0]);
    expect(router.push).toHaveBeenCalledWith(`/ssbj/${REPORT_ID}/versions#ssbj-version-compare`);
  });

  it('画面の中の場所が無い機能は、画面の頭へ移る（スクロールを待たない）', () => {
    openSearch({ reportId: REPORT_ID, workingAccess: true });
    setInputValue(input(), 'ナラティブ');
    keyDown(input(), 'Enter');
    expect(router.push).toHaveBeenCalledWith(`/ssbj/${REPORT_ID}/narratives`);
    expect(focusSsbjFeatureAnchor).not.toHaveBeenCalled();
  });

  it('一覧から開いたときは、レポートの中の機能を「レポートを開いてから」と出して移らず、一覧でできることへは移れる', () => {
    openSearch({ reportId: null, workingAccess: true });
    expect(names().slice(0, 2)).toEqual(['新しいレポートを作成', 'SSBJ の権限（ロール）']);

    setInputValue(input(), '差分');
    const compare = options()[0];
    expect(compare.textContent).toContain('レポートを開いてから使えます');
    expect(compare.getAttribute('aria-disabled')).toBe('true');
    click(compare);
    keyDown(input(), 'Enter');
    expect(router.push).not.toHaveBeenCalled();
    expect(dialog()).not.toBeNull();

    setInputValue(input(), '権限');
    keyDown(input(), 'Enter');
    expect(router.push).toHaveBeenCalledWith('/ssbj/roles');
  });

  it('閲覧者には、閲覧者が見られる画面の機能だけを出す', () => {
    openSearch({ reportId: REPORT_ID, workingAccess: false });
    expect(names()).not.toContain('保存版を作成');
    setInputValue(input(), '差分');
    expect(names()).not.toContain('版を比べる');
    setInputValue(input(), 'PDF');
    expect(names()[0]).toBe('印刷・PDFとして保存');
  });
});
