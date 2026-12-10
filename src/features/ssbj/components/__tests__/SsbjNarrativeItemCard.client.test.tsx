// @vitest-environment jsdom
import React, { act, createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { click, render, type RenderResult } from '@/lib/testing/render';
import { fictionalNarratives } from '../../__fixtures__/fictionalReport';
import { ssbjNarrativeEntriesOfSection } from '../../utils/narrative';
import { SsbjNarrativeItemCard, type SsbjNarrativeItemCardHandle } from '../SsbjNarrativeItemCard.client';

// 画面全体（SsbjNarratives）のテストで確かめにくい、カード単体の後片付けを確かめる。

let rendered: RenderResult | null = null;
afterEach(() => { rendered?.unmount(); rendered = null; });

const setTextareaValue = (textarea: HTMLTextAreaElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(textarea, value);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

describe('SsbjNarrativeItemCard（未保存の知らせの後片付け）', () => {
  const entry = ssbjNarrativeEntriesOfSection('governance', fictionalNarratives)
    .find(candidate => candidate.itemId === 'governance.oversight_body')!;

  it('未保存のままカードが外れたら、未保存でなくなったと知らせる', () => {
    const onDirtyChange = vi.fn();
    rendered = render(<SsbjNarrativeItemCard entry={entry} onSave={vi.fn()} onDirtyChange={onDirtyChange} />);
    const editButton = Array.from(document.querySelectorAll('button')).find(button => button.textContent?.includes('編集'))!;
    click(editButton);
    setTextareaValue(document.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]')!, '書きかけ');
    expect(onDirtyChange).toHaveBeenLastCalledWith('governance.oversight_body', true);
    rendered.unmount();
    rendered = null;
    expect(onDirtyChange).toHaveBeenLastCalledWith('governance.oversight_body', false);
  });

  it('未保存でないカードが外れても、何も知らせない', () => {
    const onDirtyChange = vi.fn();
    rendered = render(<SsbjNarrativeItemCard entry={entry} onSave={vi.fn()} onDirtyChange={onDirtyChange} />);
    rendered.unmount();
    rendered = null;
    expect(onDirtyChange).not.toHaveBeenCalled();
  });
});

describe('SsbjNarrativeItemCard（編集中のカードを 1 つにするための知らせと操作）', () => {
  const entry = ssbjNarrativeEntriesOfSection('governance', fictionalNarratives)
    .find(candidate => candidate.itemId === 'governance.oversight_body')!;
  const editButton = () => Array.from(document.querySelectorAll('button')).find(button => button.textContent?.trim() === '編集');
  const textarea = () => document.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]');

  it('「編集」は、onRequestEdit があれば親に頼み、自分では開かない', () => {
    const onRequestEdit = vi.fn();
    rendered = render(<SsbjNarrativeItemCard entry={entry} onSave={vi.fn()} onRequestEdit={onRequestEdit} />);
    click(editButton()!);
    expect(onRequestEdit).toHaveBeenCalledWith('governance.oversight_body');
    expect(textarea()).toBeNull();
  });

  it('ref の openForEdit で開いて欄に入り、closeEdit で入力を捨てて閉じる。始めた・やめたことを知らせる', () => {
    const ref = createRef<SsbjNarrativeItemCardHandle>();
    const onEditingChange = vi.fn();
    const onDraftChange = vi.fn();
    rendered = render(
      <SsbjNarrativeItemCard entry={entry} onSave={vi.fn()} onEditingChange={onEditingChange} onDraftChange={onDraftChange} ref={ref} />,
    );
    expect(onEditingChange).not.toHaveBeenCalled();

    act(() => { ref.current!.openForEdit(); });
    expect(textarea()).not.toBeNull();
    expect(document.activeElement).toBe(textarea());
    expect(onEditingChange).toHaveBeenLastCalledWith('governance.oversight_body', true);

    setTextareaValue(textarea()!, '捨てる文章');
    act(() => { ref.current!.closeEdit(); });
    expect(textarea()).toBeNull();
    expect(onEditingChange).toHaveBeenLastCalledWith('governance.oversight_body', false);
    expect(onDraftChange).toHaveBeenLastCalledWith('governance.oversight_body', null);
    expect(document.body.textContent).not.toContain('捨てる文章');
  });

  it('openForEdit の inPlace では、その場で開き、欄へは移らない', () => {
    const ref = createRef<SsbjNarrativeItemCardHandle>();
    rendered = render(<SsbjNarrativeItemCard entry={entry} onSave={vi.fn()} ref={ref} />);
    act(() => { ref.current!.openForEdit({ inPlace: true }); });
    expect(textarea()).not.toBeNull();
    expect(document.activeElement).not.toBe(textarea());
  });

  it('編集中のままカードが外れたら、編集をやめた・編集中の内容が無くなったと知らせる', () => {
    const onEditingChange = vi.fn();
    const onDraftChange = vi.fn();
    rendered = render(
      <SsbjNarrativeItemCard entry={entry} onSave={vi.fn()} onEditingChange={onEditingChange} onDraftChange={onDraftChange} />,
    );
    click(editButton()!);
    expect(onDraftChange.mock.lastCall?.[1]).not.toBeNull();
    rendered.unmount();
    rendered = null;
    expect(onEditingChange).toHaveBeenLastCalledWith('governance.oversight_body', false);
    expect(onDraftChange).toHaveBeenLastCalledWith('governance.oversight_body', null);
  });
});

describe('SsbjNarrativeItemCard（項目 ID・要求 ID を出さない）', () => {
  it('見出しは項目名、要求の行は項番号だけを添え、項目 ID・要求 ID は出さない', () => {
    const entry = ssbjNarrativeEntriesOfSection('governance', fictionalNarratives)
      .find(candidate => candidate.itemId === 'governance.oversight_body')!;
    rendered = render(<SsbjNarrativeItemCard entry={entry} onSave={vi.fn()} />);
    const text = rendered.container.textContent ?? '';
    expect(rendered.container.querySelector('h3')?.textContent).toBe('監督する機関・責任者');
    expect(text).toContain('（一般基準 9(1)）');
    expect(text).not.toMatch(/REQ-|governance\./);
  });

  it('要求項目マスターに無い項目は、見出しを「一覧に無い項目」にする（項目 ID を出さない）', () => {
    const [entry] = ssbjNarrativeEntriesOfSection('governance', [{
      itemId: 'governance.removed_item', text: { disclosure: { state: 'answered', value: '以前の文章' }, internalNote: null },
    }]).filter(candidate => candidate.item === null);
    rendered = render(<SsbjNarrativeItemCard entry={entry} onSave={vi.fn()} />);
    expect(rendered.container.querySelector('h3')?.textContent).toBe('一覧に無い項目');
    expect(rendered.container.textContent).toContain('以前の文章');
    expect(rendered.container.textContent).not.toContain('governance.removed_item');
  });
});
