// @vitest-environment jsdom
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { click, render, type RenderResult } from '@/lib/testing/render';
import { FICTIONAL_DRAFT_REVIEW, fictionalNarratives, fictionalReportBasicInfo, fictionalSnapshot } from '../../__fixtures__/fictionalReport';

// 右のプレビューから別の画面へ移る（router.push）ため、App Router の外で描くテストでは移動だけを差し替える。
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('../../services/reportService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/reportService')>()), getSsbjReport: vi.fn(),
}));
vi.mock('../../services/narrativeService', () => ({ listSsbjNarratives: vi.fn(), saveSsbjNarrative: vi.fn() }));
// 右側のプレビュー・OGT の値（SsbjEditorLayout）が読む I/O。
vi.mock('../../services/previewService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/previewService')>()), getSsbjWorkingPreview: vi.fn(),
}));
vi.mock('../../services/ogtCandidateService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/ogtCandidateService')>()),
  getOgtCandidates: vi.fn(async () => ({ candidates: [], suppliers: [] })),
}));
vi.mock('../../services/ogtAdoptionService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/ogtAdoptionService')>()), getOgtAdoption: vi.fn(async () => null),
}));


// SSBJ のロールは、既定で入力担当として操作する（編集の操作を出す）。
vi.mock('../../services/memberRoleService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/memberRoleService')>()),
  getMySsbjRole: vi.fn(async () => 'editor'),
}));
import { listSsbjNarratives, saveSsbjNarrative } from '../../services/narrativeService';
import { getSsbjWorkingPreview } from '../../services/previewService';
import { getSsbjReport } from '../../services/reportService';
import { SSBJ_NARRATIVE_CHOICE_TEMPLATE_VERSION } from '../../utils/narrativeTemplateChoice';
import { SSBJ_NARRATIVE_ITEMS } from '../../utils/requirementMaster';
import { SSBJ_SECTION_IDS } from '../../types';
import { ssbjNarrativeEntriesOfSection, ssbjNarrativeIsRemaining } from '../../utils/narrative';
import { ssbjReportProgress } from '../../utils/reportProgress';
import { SsbjNarratives } from '../SsbjNarratives.client';
import { getMySsbjRole } from '../../services/memberRoleService';

const report = { ...fictionalReportBasicInfo, fiscalYearLabel: '2024年度',
  periodStart: '2024-04-01', periodEnd: '2025-03-31', draftRevision: 1, basicInfoRevision: 0, review: FICTIONAL_DRAFT_REVIEW };
let rendered: RenderResult | null = null;
const flush = async () => { await act(async () => { await Promise.resolve(); }); };
const settle = async () => { for (let i = 0; i < 4; i += 1) await flush(); };

/** React の onChange を発火させる（ネイティブの setter で値を入れてからイベントを流す）。 */
const setSelectValue = (select: HTMLSelectElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
};

const setTextareaValue = (textarea: HTMLTextAreaElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(textarea, value);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

const setInputValue = (element: HTMLInputElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

const cards = () => Array.from(document.querySelectorAll<HTMLElement>('[data-testid="ssbj-narrative-item"]'));
const cardOf = (label: string) => {
  const card = cards().find(element => element.querySelector('h3')?.textContent === label);
  if (!card) throw new Error(`項目「${label}」が見つかりません`);
  return card;
};
const buttonIn = (root: ParentNode, text: string) => {
  const button = Array.from(root.querySelectorAll('button')).find(element => element.textContent?.trim().endsWith(text));
  if (!button) throw new Error(`ボタン「${text}」が見つかりません`);
  return button;
};

beforeEach(() => {
  vi.mocked(getSsbjReport).mockResolvedValue(report);
  vi.mocked(listSsbjNarratives).mockResolvedValue(fictionalNarratives);
  vi.mocked(getSsbjWorkingPreview).mockResolvedValue({ kind: 'working', draftRevision: 1, snapshot: fictionalSnapshot });
});
afterEach(() => { rendered?.unmount(); rendered = null; vi.clearAllMocks(); });

describe('SsbjNarratives', () => {
  it('マスターの全項目を章ごとに並べ、文章の無い項目は未入力、要求と項番号を出す（項目 ID・要求 ID は出さない）', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    expect(cards()).toHaveLength(SSBJ_NARRATIVE_ITEMS.length);
    const oversight = cardOf('監督する機関・責任者');
    expect(oversight.textContent).toContain('当社では、取締役会が気候関連のリスク及び機会を監督している。');
    expect(oversight.textContent).toContain('（一般基準 9(1)）');
    expect(oversight.textContent).toContain('気候基準 10(1)');
    expect(oversight.querySelector('button[aria-label="項目 ID をコピー"]')).toBeNull();
    // 文章の画面（文章以外の画面で入力する要求の案内を含む）には、項目 ID・要求 ID を出さない。
    const shown = rendered.container.textContent ?? '';
    expect(shown).not.toMatch(/REQ-|governance\.|strategy\.|risk_management\.|metrics_targets\./);
    expect(cardOf('経営者の役割').textContent).toContain('未入力');
    expect(cardOf('ビジネス・モデルとバリュー・チェーンへの影響').textContent).toContain('未確認');
  });

  it('文章以外の画面で答える要求は、どこで答えるかを案内する', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const link = Array.from(rendered.container.querySelectorAll('a')).find(a => a.textContent === 'リスク・機会');
    expect(link?.getAttribute('href')).toBe(`/ssbj/${report.id}/risks`);
    // 要求は名前と項番号で案内する（要求 ID は出さない）。
    expect(link?.closest('li')?.textContent).toMatch(/^企業の見通しに影響しうると識別したリスク・機会（一般基準 14\(1\)） → リスク・機会$/);
  });

  it('項目を編集して保存すると、その項目だけを保存して表示を差し替える', async () => {
    vi.mocked(saveSsbjNarrative).mockImplementation(async (_report, itemId, text) => ({ itemId, text }));
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('経営者の役割');
    click(buttonIn(card, '編集'));
    setSelectValue(card.querySelector('select')!, 'answered');
    setTextareaValue(card.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]')!, ' 管理本部長に委任している。 ');
    await act(async () => { click(buttonIn(card, '保存')); });
    await settle();
    expect(saveSsbjNarrative).toHaveBeenCalledWith(
      expect.objectContaining({ id: report.id, organizationId: report.organizationId }),
      'governance.management_role',
      { disclosure: { state: 'answered', value: '管理本部長に委任している。' }, internalNote: null },
      null,
    );
    expect(cardOf('経営者の役割').textContent).toContain('管理本部長に委任している。');
  });

  it('入力済みなのに本文が空なら保存せず、理由を出す', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('経営者の役割');
    click(buttonIn(card, '編集'));
    setSelectValue(card.querySelector('select')!, 'answered');
    await act(async () => { click(buttonIn(card, '保存')); });
    expect(saveSsbjNarrative).not.toHaveBeenCalled();
    expect(card.querySelector('[role="alert"]')?.textContent).toContain('開示する文章を入力してください');
  });

  it('存在しない・他組織のレポートでは文章を取得しない', async () => {
    vi.mocked(getSsbjReport).mockResolvedValue(null);
    rendered = render(<SsbjNarratives reportId="other" />);
    await settle();
    expect(rendered.container.textContent).toContain('SSBJレポートが見つかりません');
    expect(listSsbjNarratives).not.toHaveBeenCalled();
  });
});

describe('SsbjNarratives（穴埋めテンプレート・2 画面エディタ・承認ロック）', () => {
  const preview = () => document.querySelector('[data-testid="ssbj-editor-preview"]')?.textContent ?? '';

  it('選択肢を選ばずに下書きを入れると【 】の数を出し、置き換えないまま入力済みでは保存しない', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('経営者の役割');
    click(buttonIn(card, '編集'));
    click(buttonIn(card, '選択肢から下書きを作る'));
    click(buttonIn(card, '下書きを本文に挿入'));
    const textarea = card.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]')!;
    expect(textarea.value).toBe('【管理を任せている先】【管理のための統制・手続】');
    expect(card.querySelector('select')?.value).toBe('answered');
    expect(card.querySelector('[data-testid="ssbj-template-placeholders"]')?.textContent).toContain('2 か所');
    await act(async () => { click(buttonIn(card, '保存')); });
    expect(saveSsbjNarrative).not.toHaveBeenCalled();
    expect(card.querySelector('[role="alert"]')?.textContent).toContain('【 】の部分（2 か所）');
  });

  describe('本文が入力された状態から、入力済み以外で保存する', () => {
    const DRAFT = '当社では、管理本部長に【任せている内容（例: 気候関連のリスク及び機会の評価・管理）】を委任している。';
    const discardDialog = () => document.querySelector<HTMLElement>('[data-testid="ssbj-narrative-discard-dialog"]');

    /** テンプレートの一部だけを書き換えた本文を入れ、状態を「未確認」にして保存を押す（指摘の再現手順）。 */
    const saveDraftAsUnconfirmed = async (card: HTMLElement) => {
      click(buttonIn(card, '編集'));
      click(buttonIn(card, '選択肢から下書きを作る'));
      click(buttonIn(card, '下書きを本文に挿入'));
      setTextareaValue(card.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]')!, DRAFT);
      await act(async () => { click(buttonIn(card, '保存')); });
      expect(card.querySelector('[role="alert"]')?.textContent).toContain('文章を内部メモに移してから');
      setSelectValue(card.querySelector('select')!, 'unconfirmed');
      setTextareaValue(card.querySelector<HTMLTextAreaElement>(`textarea[id$="-internal-note"]`)!, '親会社と調整中');
      await act(async () => { click(buttonIn(card, '保存')); });
    };

    it('保存の前に、本文が保存されないことを警告する', async () => {
      rendered = render(<SsbjNarratives reportId={report.id} />);
      await settle();
      await saveDraftAsUnconfirmed(cardOf('経営者の役割'));
      expect(saveSsbjNarrative).not.toHaveBeenCalled();
      expect(discardDialog()?.textContent).toContain('「未確認」で保存すると、本文は保存されず空になります。');
      expect(discardDialog()?.textContent).toContain('書きかけの文章を残す場合は、内部メモに移してから保存してください。');
    });

    it('取り消すと保存せず、入力した本文を残したまま編集に戻る', async () => {
      rendered = render(<SsbjNarratives reportId={report.id} />);
      await settle();
      const card = cardOf('経営者の役割');
      await saveDraftAsUnconfirmed(card);
      click(buttonIn(discardDialog()!, '編集に戻る'));
      await settle();
      expect(discardDialog()).toBeNull();
      expect(saveSsbjNarrative).not.toHaveBeenCalled();
      setSelectValue(card.querySelector('select')!, 'answered');
      expect(card.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]')?.value).toBe(DRAFT);
    });

    it('確認して保存を続けると、本文は保存せず内部メモは残し、未確認の本文を開示欄にもプレビューにも出さない', async () => {
      vi.mocked(saveSsbjNarrative).mockImplementation(async (_report, itemId, text) => ({ itemId, text }));
      rendered = render(<SsbjNarratives reportId={report.id} />);
      await settle();
      await saveDraftAsUnconfirmed(cardOf('経営者の役割'));
      expect(preview()).not.toContain('管理本部長に【');
      await act(async () => { click(buttonIn(discardDialog()!, '本文を空にして保存')); });
      await settle();
      expect(saveSsbjNarrative).toHaveBeenCalledTimes(1);
      expect(saveSsbjNarrative).toHaveBeenCalledWith(
        expect.objectContaining({ id: report.id }),
        'governance.management_role',
        { disclosure: { state: 'unconfirmed' }, internalNote: '親会社と調整中' },
        null,
      );
      const card = cardOf('経営者の役割');
      expect(card.querySelector('form')).toBeNull();
      expect(card.textContent).toContain('未確認');
      expect(card.textContent).toContain('親会社と調整中');
      expect(card.textContent).not.toContain('管理本部長に【');
    });

    it('入力した本文が無ければ、警告せずに保存する', async () => {
      vi.mocked(saveSsbjNarrative).mockImplementation(async (_report, itemId, text) => ({ itemId, text }));
      rendered = render(<SsbjNarratives reportId={report.id} />);
      await settle();
      const card = cardOf('経営者の役割');
      click(buttonIn(card, '編集'));
      setSelectValue(card.querySelector('select')!, 'unconfirmed');
      await act(async () => { click(buttonIn(card, '保存')); });
      await settle();
      expect(discardDialog()).toBeNull();
      expect(saveSsbjNarrative).toHaveBeenCalledWith(
        expect.anything(), 'governance.management_role', { disclosure: { state: 'unconfirmed' }, internalNote: null }, null,
      );
    });
  });

  it('編集中の文章を右側のプレビューにその場で出し、キャンセルすると保存済みの文章に戻す', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('監督する機関・責任者');
    click(buttonIn(card, '編集'));
    setTextareaValue(card.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]')!, '入力途中の監督体制の文章。');
    await settle();
    expect(preview()).toContain('入力途中の監督体制の文章。');
    expect(document.querySelector('[data-testid="ssbj-editor-unsaved"]')).not.toBeNull();
    click(buttonIn(card, 'キャンセル'));
    await settle();
    expect(preview()).not.toContain('入力途中の監督体制の文章。');
    expect(preview()).toContain('当社では、取締役会が気候関連のリスク及び機会を監督している。');
  });

  it('承認済みのレポートでは編集の操作を出さず、ロックの案内を出す', async () => {
    vi.mocked(getSsbjReport).mockResolvedValue({
      ...report,
      review: { ...report.review, status: 'approved', approverUserId: 'u', approvedAt: '2025-06-05T00:00:00.000Z', approvedByUserId: 'u' },
    });
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    expect(cards().length).toBeGreaterThan(0);
    expect(cards().some(card => Array.from(card.querySelectorAll('button')).some(button => button.textContent?.includes('編集')))).toBe(false);
    expect(document.querySelector('[data-testid="ssbj-locked-notice"]')).not.toBeNull();
  });

  describe('選択式テンプレート', () => {
    const choicesOf = (card: HTMLElement) => card.querySelector<HTMLElement>('[data-testid="ssbj-template-choices"]');
    const choiceSelects = (card: HTMLElement) => Array.from(choicesOf(card)!.querySelectorAll('select'));
    const bodyOf = (card: HTMLElement) => card.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]')!;
    const riskProcessDraft =
      '年 1 回、各部門へのヒアリングでリスクを識別している。識別したリスクは、発生可能性と影響の大きさで評価し、優先順位を付けている。' +
      'リスクの識別・評価に、シナリオ分析は用いていない。前期からプロセスを変更していない。';

    beforeEach(() => {
      vi.mocked(saveSsbjNarrative).mockImplementation(
        async (_report, itemId, text, templateInput) => ({ itemId, text, templateInput: templateInput ?? null }),
      );
    });

    it('選択肢から下書きを作って本文に入れ、編集・保存し、選んだ内容を再表示する', async () => {
      rendered = render(<SsbjNarratives reportId={report.id} />);
      await settle();
      const card = cardOf('リスクの識別・評価・管理のプロセス');
      click(buttonIn(card, '編集'));
      click(buttonIn(card, '選択肢から下書きを作る'));
      expect(choicesOf(card)?.querySelector('[role="note"]')?.textContent).toContain('開示する内容は自動では確定しません');
      const values = ['yearly', 'hearing', 'likelihood_and_impact', 'not_used', 'unchanged'];
      choiceSelects(card).forEach((select, index) => setSelectValue(select, values[index]));
      expect(card.querySelector('[data-testid="ssbj-template-draft"]')?.textContent).toBe(riskProcessDraft);
      click(buttonIn(card, '下書きを本文に挿入'));
      expect(bodyOf(card).value).toBe(riskProcessDraft);
      setTextareaValue(bodyOf(card), `${riskProcessDraft}リスク管理委員会が結果を確認している。`);
      await act(async () => { click(buttonIn(card, '保存')); });
      await settle();
      expect(saveSsbjNarrative).toHaveBeenCalledWith(
        expect.anything(),
        'risk_management.risk_process',
        { disclosure: { state: 'answered', value: `${riskProcessDraft}リスク管理委員会が結果を確認している。` }, internalNote: null },
        {
          version: SSBJ_NARRATIVE_CHOICE_TEMPLATE_VERSION,
          choices: { frequency: 'yearly', method: 'hearing', assessment: 'likelihood_and_impact', scenario: 'not_used', change: 'unchanged' },
          texts: {},
        },
      );
      const saved = cardOf('リスクの識別・評価・管理のプロセス');
      expect(saved.querySelector('form')).toBeNull();
      expect(saved.textContent).toContain('リスク管理委員会が結果を確認している。');
      expect(saved.querySelector('[data-testid="ssbj-template-chosen"]')?.textContent).toContain('識別の頻度: 年 1 回');
    });

    it('下書きを一度も編集しないまま入力済みで保存しようとすると、確認してからでないと保存しない', async () => {
      rendered = render(<SsbjNarratives reportId={report.id} />);
      await settle();
      const card = cardOf('リスクの識別・評価・管理のプロセス');
      click(buttonIn(card, '編集'));
      click(buttonIn(card, '選択肢から下書きを作る'));
      const values = ['yearly', 'hearing', 'likelihood_and_impact', 'not_used', 'unchanged'];
      choiceSelects(card).forEach((select, index) => setSelectValue(select, values[index]));
      click(buttonIn(card, '下書きを本文に挿入'));
      await act(async () => { click(buttonIn(card, '保存')); });
      await settle();
      expect(saveSsbjNarrative).not.toHaveBeenCalled();
      const confirm = document.querySelector<HTMLElement>('[data-testid="ssbj-narrative-unedited-draft-dialog"]')!;
      expect(confirm.textContent).toContain('選択肢から作った下書きのままです');

      // 「編集に戻る」では保存しない。確かめて「このまま保存」を押したときだけ保存する。
      click(buttonIn(confirm, '編集に戻る'));
      await settle();
      expect(saveSsbjNarrative).not.toHaveBeenCalled();
      await act(async () => { click(buttonIn(card, '保存')); });
      await settle();
      await act(async () => {
        click(buttonIn(document.querySelector<HTMLElement>('[data-testid="ssbj-narrative-unedited-draft-dialog"]')!, 'このまま保存'));
      });
      await settle();
      expect(saveSsbjNarrative).toHaveBeenCalledWith(
        expect.anything(), 'risk_management.risk_process',
        { disclosure: { state: 'answered', value: riskProcessDraft }, internalNote: null }, expect.anything(),
      );
    });

    it('下書きの前後に空白を足しただけでは、編集したことにしない', async () => {
      rendered = render(<SsbjNarratives reportId={report.id} />);
      await settle();
      const card = cardOf('リスクの識別・評価・管理のプロセス');
      click(buttonIn(card, '編集'));
      click(buttonIn(card, '選択肢から下書きを作る'));
      const values = ['yearly', 'hearing', 'likelihood_and_impact', 'not_used', 'unchanged'];
      choiceSelects(card).forEach((select, index) => setSelectValue(select, values[index]));
      click(buttonIn(card, '下書きを本文に挿入'));
      setTextareaValue(bodyOf(card), ` ${riskProcessDraft}\n\n`);
      await act(async () => { click(buttonIn(card, '保存')); });
      await settle();
      expect(saveSsbjNarrative).not.toHaveBeenCalled();
      expect(document.querySelector('[data-testid="ssbj-narrative-unedited-draft-dialog"]')).not.toBeNull();
    });

    it('補足入力で Enter を押しても、項目の保存を走らせない（日本語入力の確定は止めない）', async () => {
      rendered = render(<SsbjNarratives reportId={report.id} />);
      await settle();
      const card = cardOf('ビジネス・モデルとバリュー・チェーンへの影響');
      click(buttonIn(card, '編集'));
      click(buttonIn(card, '選択肢から下書きを作る'));
      const supplement = choicesOf(card)!.querySelector<HTMLInputElement>('input')!;
      const pressEnter = (isComposing: boolean) =>
        supplement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing }));
      expect(pressEnter(false)).toBe(false);
      expect(pressEnter(true)).toBe(true);
    });

    it('選んでいない欄は【 】のまま入り、置き換えるまで入力済みで保存できない', async () => {
      rendered = render(<SsbjNarratives reportId={report.id} />);
      await settle();
      const card = cardOf('リスクの識別・評価・管理のプロセス');
      click(buttonIn(card, '編集'));
      click(buttonIn(card, '選択肢から下書きを作る'));
      setSelectValue(choiceSelects(card)[0], 'yearly');
      expect(choicesOf(card)?.textContent).toContain('未選択の欄');
      click(buttonIn(card, '下書きを本文に挿入'));
      expect(bodyOf(card).value).toContain('【識別の方法】');
      await act(async () => { click(buttonIn(card, '保存')); });
      await settle();
      expect(saveSsbjNarrative).not.toHaveBeenCalled();
      expect(card.querySelector('[role="alert"]')?.textContent).toContain('【 】の部分');
    });

    it('本文が書いてあれば、下書きは後ろに足し、自由入力の本文を上書きしない', async () => {
      rendered = render(<SsbjNarratives reportId={report.id} />);
      await settle();
      const card = cardOf('監督する機関・責任者');
      click(buttonIn(card, '編集'));
      click(buttonIn(card, '選択肢から下書きを作る'));
      setSelectValue(choiceSelects(card)[0], 'sustainability');
      setSelectValue(choiceSelects(card)[1], 'board');
      click(buttonIn(card, '下書きを本文の末尾に追加'));
      expect(bodyOf(card).value).toBe(
        '当社では、取締役会が気候関連のリスク及び機会を監督している。\n\n' +
        'サステナビリティ関連（気候関連を含む）のリスク及び機会は、取締役会が監督している。',
      );
    });

    it('保存済みの選択は、編集を始めると選択肢に戻す（記入例も残す）', async () => {
      vi.mocked(listSsbjNarratives).mockResolvedValue([
        ...fictionalNarratives.filter(narrative => narrative.itemId !== 'governance.oversight_body'),
        {
          ...fictionalNarratives.find(narrative => narrative.itemId === 'governance.oversight_body')!,
          templateInput: { version: SSBJ_NARRATIVE_CHOICE_TEMPLATE_VERSION, choices: { body: 'other' }, texts: { body: '経営会議' } },
        },
      ]);
      rendered = render(<SsbjNarratives reportId={report.id} />);
      await settle();
      const card = cardOf('監督する機関・責任者');
      expect(card.querySelector('[data-testid="ssbj-template-chosen"]')?.textContent).toContain('監督する機関・責任者: 経営会議');
      expect(card.textContent).toContain('記載例（架空の会社）');
      click(buttonIn(card, '編集'));
      expect(choiceSelects(card)[1].value).toBe('other');
      expect(choicesOf(card)?.querySelector<HTMLInputElement>('input')?.value).toBe('経営会議');
    });

    it('選んだ選択肢で使わない欄は出さず、入力が残っていても保存しない', async () => {
      rendered = render(<SsbjNarratives reportId={report.id} />);
      await settle();
      const card = cardOf('監督のための情報の入手方法と頻度');
      click(buttonIn(card, '編集'));
      click(buttonIn(card, '選択肢から下書きを作る'));
      expect(choiceSelects(card)).toHaveLength(1);
      setSelectValue(choiceSelects(card)[0], 'reported');
      expect(choiceSelects(card)).toHaveLength(4);
      setInputValue(choicesOf(card)!.querySelector('input')!, '管理本部長');
      setSelectValue(choiceSelects(card)[1], 'yearly');
      setSelectValue(choiceSelects(card)[0], 'not_reported');
      expect(choiceSelects(card)).toHaveLength(1);
      expect(choicesOf(card)!.querySelector('input')).toBeNull();
      await act(async () => { click(buttonIn(card, '保存')); });
      await settle();
      expect(saveSsbjNarrative).toHaveBeenCalledWith(
        expect.anything(), 'governance.oversight_information', expect.anything(),
        { version: SSBJ_NARRATIVE_CHOICE_TEMPLATE_VERSION, choices: { reporting: 'not_reported' }, texts: {} },
      );
      expect(cardOf('監督のための情報の入手方法と頻度').querySelector('[data-testid="ssbj-template-chosen"]')?.textContent)
        .not.toContain('管理本部長');
    });

    // 全項目にテンプレートがあることは utils のテストで確かめる。ここでは、最初からある項目・後から足した項目・補足で画面を確かめる。
    it('入口は「選択肢から下書きを作る」の 1 つにし、【 】の文例だけを入れるボタンは出さない', async () => {
      rendered = render(<SsbjNarratives reportId={report.id} />);
      await settle();
      for (const label of ['監督する機関・責任者', '内部炭素価格', 'ガバナンスの補足（企業固有）']) {
        const card = cardOf(label);
        click(buttonIn(card, '編集'));
        const labels = Array.from(card.querySelectorAll('button')).map(button => button.textContent?.trim() ?? '');
        expect(labels, label).toContain('選択肢から下書きを作る');
        expect(labels.some(text => text.includes('テンプレートを入れる')), label).toBe(false);
        click(buttonIn(card, 'キャンセル'));
      }
    });

    it('企業固有の補足は、型を選んで入れ、型を変えて入れ直すと本文の後ろに足す', async () => {
      rendered = render(<SsbjNarratives reportId={report.id} />);
      await settle();
      const card = cardOf('ガバナンスの補足（企業固有）');
      click(buttonIn(card, '編集'));
      click(buttonIn(card, '選択肢から下書きを作る'));
      setSelectValue(choiceSelects(card)[0], 'parent_policy');
      click(buttonIn(card, '下書きを本文に挿入'));
      setSelectValue(choiceSelects(card)[0], 'own_structure');
      click(buttonIn(card, '下書きを本文の末尾に追加'));
      expect(bodyOf(card).value).toBe(
        '当社は、親会社の【方針・規程の名称】に従って、リスク及び機会を管理している。\n\n当社独自の体制・手続として、【体制・手続の内容】を設けている。',
      );
    });
  });
});

describe('SsbjNarratives（SSBJ のロール）', () => {
  it('承認担当には内容を見せるが、編集の操作を出さず、編集できない理由を出す', async () => {
    vi.mocked(getMySsbjRole).mockResolvedValueOnce('approver');
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    expect(rendered.container.querySelector('[data-testid="ssbj-role-notice"]')?.textContent)
      .toContain('SSBJ のロールが承認担当のため');
    expect(Array.from(rendered.container.querySelectorAll('button')).some(button => button.textContent?.trim().endsWith('編集')))
      .toBe(false);
    expect(rendered.container.textContent).toContain('取締役会');
  });
});

describe('SsbjNarratives（保存していない文章があるまま画面を離れる前の確認）', () => {
  const unsavedBadge = () => document.querySelector('[data-testid="ssbj-narratives-unsaved-count"]');
  const leaveDialog = () => document.querySelector('[data-testid="ssbj-unsaved-changes-dialog"]');
  const backLink = () => Array.from(document.querySelectorAll('a')).find(a => a.textContent?.includes('レポート詳細へ戻る'))!;
  const beforeUnloadPrevented = () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it('編集を始めただけでは未保存にせず、移動も止めない', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    click(buttonIn(cardOf('監督する機関・責任者'), '編集'));
    expect(unsavedBadge()).toBeNull();
    expect(beforeUnloadPrevented()).toBe(false);
  });

  // 編集中のカードは 1 つなので、未保存の数は 1 まで（2 つ目を開く前に、前のカードを閉じるか確かめる）。
  it('書き換えると見出しの横に「未保存 n」を出し、タブを閉じる・再読み込みを止める。キャンセルすると消える', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const first = cardOf('監督する機関・責任者');
    click(buttonIn(first, '編集'));
    setTextareaValue(first.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]')!, '書きかけの文章');
    expect(unsavedBadge()?.textContent).toBe('未保存 1');
    expect(beforeUnloadPrevented()).toBe(true);

    click(buttonIn(first, 'キャンセル'));
    expect(unsavedBadge()).toBeNull();
    expect(beforeUnloadPrevented()).toBe(false);
  });

  it('アプリの中のリンクで移ろうとすると、どの項目が未保存かを示して止め、「編集に戻る」で入力を残す', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('経営者の役割');
    click(buttonIn(card, '編集'));
    setSelectValue(card.querySelector('select')!, 'answered');
    setTextareaValue(card.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]')!, '書きかけの文章');

    click(backLink());
    await settle();
    const dialog = leaveDialog();
    expect(dialog?.textContent).toContain('保存していない文章があります');
    expect(dialog?.textContent).toContain('「経営者の役割」の文章が保存されていません。');
    expect(dialog?.textContent).toContain('移動すると、書いた内容は消えます。');
    expect(buttonIn(dialog!, '破棄して移動')).toBeTruthy();

    click(buttonIn(dialog!, '編集に戻る'));
    await settle();
    expect(leaveDialog()).toBeNull();
    expect(card.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]')?.value).toBe('書きかけの文章');
  });

  it('保存すると未保存が消え、移動を止めない', async () => {
    vi.mocked(saveSsbjNarrative).mockImplementation(async (_report, itemId, text) => ({ itemId, text }));
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('経営者の役割');
    click(buttonIn(card, '編集'));
    setSelectValue(card.querySelector('select')!, 'answered');
    setTextareaValue(card.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]')!, '管理本部長に委任している。');
    expect(unsavedBadge()?.textContent).toBe('未保存 1');
    await act(async () => { click(buttonIn(card, '保存')); });
    await settle();
    expect(unsavedBadge()).toBeNull();
    expect(beforeUnloadPrevented()).toBe(false);
  });
});

describe('SsbjNarratives（書いている項目へ、右のプレビューも一緒に動く）', () => {
  const previewItem = (itemId: string) =>
    document.querySelector<HTMLElement>(`[data-testid="ssbj-editor-preview"] [data-ssbj-item-id="${itemId}"]`);
  const activePreviewItems = () =>
    Array.from(document.querySelectorAll('[data-testid="ssbj-editor-preview"] [data-ssbj-item-id][data-active]'))
      .map(element => element.getAttribute('data-ssbj-item-id'));
  const textareaOf = (card: HTMLElement) => card.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]');

  it('プレビューの各項目に項目 ID の目印を付け、左で編集を始めた項目を右でも目立たせて「編集中」と出す', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    expect(previewItem('governance.oversight_body')).not.toBeNull();
    expect(activePreviewItems()).toEqual([]);

    const card = cardOf('監督する機関・責任者');
    click(buttonIn(card, '編集'));
    act(() => { textareaOf(card)!.focus(); });
    expect(activePreviewItems()).toEqual(['governance.oversight_body']);
    expect(previewItem('governance.oversight_body')?.textContent).toContain('編集中');
    expect(card.getAttribute('data-active')).toBe('true');
  });

  it('右の項目を押すと、左のその入力カードで編集を始め、文章の欄へフォーカスを移す', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('監督する機関・責任者');
    expect(textareaOf(card)).toBeNull();

    click(previewItem('governance.oversight_body')!.querySelector('button')!);
    expect(textareaOf(card)).not.toBeNull();
    expect(document.activeElement).toBe(textareaOf(card));
    expect(card.getAttribute('data-active')).toBe('true');
    expect(activePreviewItems()).toEqual(['governance.oversight_body']);
  });

  it('未入力の項目でも文章の欄へ移り、編集中のカードはそのまま（書きかけを消さない）', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('経営者の役割');
    click(previewItem('governance.management_role')!);
    expect(card.querySelector('select')?.value).toBe('unanswered');
    expect(document.activeElement).toBe(textareaOf(card));
    setTextareaValue(textareaOf(card)!, '書きかけの文章');
    expect(card.querySelector('select')?.value).toBe('answered');
    click(previewItem('governance.management_role')!);
    expect(textareaOf(card)?.value).toBe('書きかけの文章');
    expect(document.activeElement).toBe(textareaOf(card));
  });

  it('編集中のカードに、開示する文章の字数を上限と並べて出す', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('経営者の役割');
    click(buttonIn(card, '編集'));
    expect(card.querySelector('[data-testid="ssbj-narrative-text-length"]')).toBeNull();
    setSelectValue(card.querySelector('select')!, 'answered');
    setTextareaValue(textareaOf(card)!, '管理本部長に委任している。');
    expect(card.querySelector('[data-testid="ssbj-narrative-text-length"]')?.textContent).toBe('13 / 5000 字');
  });

  it('承認済みのレポートでは、右の項目を押すと左のカードへ移るだけで、編集は始めない', async () => {
    vi.mocked(getSsbjReport).mockResolvedValue({
      ...report,
      review: { ...report.review, status: 'approved', approverUserId: 'u', approvedAt: '2025-06-05T00:00:00.000Z', approvedByUserId: 'u' },
    });
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('監督する機関・責任者');
    click(previewItem('governance.oversight_body')!);
    expect(textareaOf(card)).toBeNull();
    expect(document.activeElement).toBe(card);
    expect(card.getAttribute('data-active')).toBe('true');
  });
});

describe('SsbjNarratives（書き始めれば入力済み・保存して次へ・キーで保存）', () => {
  const textareaIn = (card: HTMLElement) => card.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]')!;
  const keyDown = (target: Element, init: KeyboardEventInit) => {
    act(() => { target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })); });
  };

  it('状態を選ばなくても本文を書け、書き始めると入力済み、全部消すと未入力になる', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('経営者の役割');
    click(buttonIn(card, '編集'));
    const textarea = textareaIn(card);
    expect(card.querySelector('select')?.value).toBe('unanswered');
    expect(textarea.disabled).toBe(false);
    setTextareaValue(textarea, '管');
    expect(card.querySelector('select')?.value).toBe('answered');
    setTextareaValue(textarea, '');
    expect(card.querySelector('select')?.value).toBe('unanswered');
  });

  it('本文のある項目を「非該当」にしても前の本文を隠さず、1 文字打っても前の本文が残る', async () => {
    vi.mocked(saveSsbjNarrative).mockImplementation(async (_report, itemId, text) => ({ itemId, text }));
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('監督する機関・責任者');
    const saved = '当社では、取締役会が気候関連のリスク及び機会を監督している。';
    click(buttonIn(card, '編集'));
    setSelectValue(card.querySelector('select')!, 'not_applicable');
    expect(textareaIn(card).value).toBe(saved);
    expect(card.querySelector('[data-testid="ssbj-narrative-text-not-saved"]')?.textContent)
      .toContain('状態が「非該当」のため、この本文は保存されません。');
    // 欄に出ている前の本文の後ろに 1 文字打つ（前の本文は置き換わらない）。
    setTextareaValue(textareaIn(card), `${saved}あ`);
    expect(textareaIn(card).value).toBe(`${saved}あ`);
    expect(card.querySelector('select')?.value).toBe('answered');
    expect(card.querySelector('[data-testid="ssbj-narrative-text-not-saved"]')).toBeNull();
    await act(async () => { click(buttonIn(card, '保存')); });
    await settle();
    expect(saveSsbjNarrative).toHaveBeenCalledWith(expect.anything(), 'governance.oversight_body',
      expect.objectContaining({ disclosure: { state: 'answered', value: `${saved}あ` } }), null);
  });

  it('「非該当」にしても、下書きは前の本文の後ろに足す（前の本文を置き換えない）', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('監督する機関・責任者');
    const saved = '当社では、取締役会が気候関連のリスク及び機会を監督している。';
    click(buttonIn(card, '編集'));
    setSelectValue(card.querySelector('select')!, 'not_applicable');
    click(buttonIn(card, '選択肢から下書きを作る'));
    click(buttonIn(card, '下書きを本文の末尾に追加'));
    expect(textareaIn(card).value.startsWith(`${saved}\n\n`)).toBe(true);
    expect(card.querySelector('select')?.value).toBe('answered');
  });

  it('未確認の項目でも書き始めると入力済みになり、そのまま保存できる', async () => {
    vi.mocked(saveSsbjNarrative).mockImplementation(async (_report, itemId, text) => ({ itemId, text }));
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('ビジネス・モデルとバリュー・チェーンへの影響');
    click(buttonIn(card, '編集'));
    expect(card.querySelector('select')?.value).toBe('unconfirmed');
    setTextareaValue(textareaIn(card), '物流費が上がる。');
    await act(async () => { click(buttonIn(card, '保存')); });
    await settle();
    expect(saveSsbjNarrative).toHaveBeenCalledWith(expect.anything(), 'strategy.business_model_impact',
      expect.objectContaining({ disclosure: { state: 'answered', value: '物流費が上がる。' } }), null);
  });

  it('「保存して次へ」で保存すると、後ろの入力済みでない項目の編集を開く', async () => {
    vi.mocked(saveSsbjNarrative).mockImplementation(async (_report, itemId, text) => ({ itemId, text }));
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('監督のための情報の入手方法と頻度');
    click(buttonIn(card, '編集'));
    setTextareaValue(textareaIn(card), '年 2 回報告を受ける。');
    await act(async () => { click(buttonIn(card, '保存して次へ')); });
    await settle();
    expect(saveSsbjNarrative).toHaveBeenCalledTimes(1);
    expect(textareaIn(cardOf('監督のための情報の入手方法と頻度'))).toBeNull();
    const next = cardOf('経営者の役割');
    expect(textareaIn(next)).not.toBeNull();
    expect(document.activeElement).toBe(textareaIn(next));
  });

  it('Ctrl+S・⌘S で保存し、何も変えていなければ Esc で編集をやめる', async () => {
    vi.mocked(saveSsbjNarrative).mockImplementation(async (_report, itemId, text) => ({ itemId, text }));
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('経営者の役割');
    click(buttonIn(card, '編集'));
    keyDown(textareaIn(card), { key: 'Escape' });
    expect(textareaIn(card)).toBeNull();

    click(buttonIn(card, '編集'));
    setTextareaValue(textareaIn(card), '委任している。');
    keyDown(textareaIn(card), { key: 'Escape' });
    expect(textareaIn(card)).not.toBeNull();
    await act(async () => { keyDown(textareaIn(card), { key: 's', metaKey: true }); });
    await settle();
    expect(saveSsbjNarrative).toHaveBeenCalledWith(expect.anything(), 'governance.management_role',
      expect.objectContaining({ disclosure: { state: 'answered', value: '委任している。' } }), null);
    expect(textareaIn(card)).toBeNull();
  });

  it('日本語の変換中の Ctrl+S・Esc では、保存も編集の終了もしない', async () => {
    vi.mocked(saveSsbjNarrative).mockImplementation(async (_report, itemId, text) => ({ itemId, text }));
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('経営者の役割');
    click(buttonIn(card, '編集'));
    // 何も変えていなくても、変換の取り消しの Esc では閉じない（変換確定直後の keyCode 229 も同じ）。
    keyDown(textareaIn(card), { key: 'Escape', isComposing: true });
    keyDown(textareaIn(card), { key: 'Escape', keyCode: 229 });
    expect(textareaIn(card)).not.toBeNull();

    setTextareaValue(textareaIn(card), '委任している。');
    await act(async () => { keyDown(textareaIn(card), { key: 's', ctrlKey: true, isComposing: true }); });
    await act(async () => { keyDown(textareaIn(card), { key: 's', ctrlKey: true, keyCode: 229 }); });
    await settle();
    expect(saveSsbjNarrative).not.toHaveBeenCalled();
    expect(textareaIn(card)).not.toBeNull();

    // 変換を終えた後の Ctrl+S では保存する。
    await act(async () => { keyDown(textareaIn(card), { key: 's', ctrlKey: true }); });
    await settle();
    expect(saveSsbjNarrative).toHaveBeenCalledTimes(1);
  });
});

describe('SsbjNarratives（編集中のカードは 1 つ）', () => {
  const textareaOf = (card: HTMLElement) => card.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]');
  const editingCards = () => cards().filter(card => textareaOf(card) !== null).map(card => card.querySelector('h3')?.textContent);
  const editingInPreview = () =>
    Array.from(document.querySelectorAll('[data-testid="ssbj-editor-preview"] [data-ssbj-item-id]'))
      .filter(element => element.textContent?.includes('編集中'))
      .map(element => element.getAttribute('data-ssbj-item-id'));
  const switchDialog = () => document.querySelector<HTMLElement>('[data-testid="ssbj-unsaved-changes-dialog"]');
  const preview = () => document.querySelector('[data-testid="ssbj-editor-preview"]')?.textContent ?? '';
  const previewButton = (itemId: string) => document.querySelector<HTMLElement>(
    `[data-testid="ssbj-editor-preview"] [data-ssbj-item-id="${itemId}"] button`,
  )!;

  it('変更の無いカードを編集しているときに別のカードの「編集」を押すと、前のカードを閉じてから開く', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    click(buttonIn(cardOf('監督する機関・責任者'), '編集'));
    await settle();
    expect(editingInPreview()).toEqual(['governance.oversight_body']);

    click(buttonIn(cardOf('経営者の役割'), '編集'));
    await settle();
    expect(switchDialog()).toBeNull();
    expect(editingCards()).toEqual(['経営者の役割']);
    expect(editingInPreview()).toEqual(['governance.management_role']);
    // 前のカードを閉じて位置が動くので、開いたカードの文章の欄へ移る。
    expect(document.activeElement).toBe(textareaOf(cardOf('経営者の役割')));
  });

  it('ほかに編集中のカードが無ければ、「編集」はその場で開く（欄へは移らない）', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    click(buttonIn(cardOf('経営者の役割'), '編集'));
    expect(editingCards()).toEqual(['経営者の役割']);
    expect(document.activeElement).not.toBe(textareaOf(cardOf('経営者の役割')));
  });

  it('変更のあるカードがあるときに別のカードを開こうとすると確認を出し、「編集に戻る」では書きかけを残して開かない', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const first = cardOf('監督する機関・責任者');
    click(buttonIn(first, '編集'));
    setTextareaValue(textareaOf(first)!, '書きかけの文章');

    click(buttonIn(cardOf('経営者の役割'), '編集'));
    await settle();
    expect(switchDialog()?.textContent).toContain('「監督する機関・責任者」の文章が保存されていません。');
    expect(editingCards()).toEqual(['監督する機関・責任者']);

    click(buttonIn(switchDialog()!, '編集に戻る'));
    await settle();
    expect(switchDialog()).toBeNull();
    expect(editingCards()).toEqual(['監督する機関・責任者']);
    expect(textareaOf(cardOf('監督する機関・責任者'))?.value).toBe('書きかけの文章');
    expect(saveSsbjNarrative).not.toHaveBeenCalled();
  });

  it('「破棄して移動」で、前のカードの変更を捨てて閉じ、新しいカードを開く', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const first = cardOf('監督する機関・責任者');
    click(buttonIn(first, '編集'));
    setTextareaValue(textareaOf(first)!, '書きかけの文章');

    click(buttonIn(cardOf('経営者の役割'), '編集'));
    await settle();
    click(buttonIn(switchDialog()!, '破棄して移動'));
    await settle();
    expect(switchDialog()).toBeNull();
    expect(editingCards()).toEqual(['経営者の役割']);
    expect(cardOf('監督する機関・責任者').textContent).toContain('当社では、取締役会が気候関連のリスク及び機会を監督している。');
    expect(cardOf('監督する機関・責任者').textContent).not.toContain('書きかけの文章');
    expect(document.querySelector('[data-testid="ssbj-narratives-unsaved-count"]')).toBeNull();
    expect(editingInPreview()).toEqual(['governance.management_role']);
    expect(preview()).not.toContain('書きかけの文章');
    expect(saveSsbjNarrative).not.toHaveBeenCalled();

    // 捨てたカードを開き直すと、保存済みの内容から始まる。
    click(buttonIn(cardOf('監督する機関・責任者'), '編集'));
    await settle();
    expect(textareaOf(cardOf('監督する機関・責任者'))?.value).toBe('当社では、取締役会が気候関連のリスク及び機会を監督している。');
  });

  it('右のプレビューの項目を押したときも、前のカードを閉じる（変更があれば確かめてから開く）', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    click(buttonIn(cardOf('監督する機関・責任者'), '編集'));
    await settle();
    click(previewButton('governance.management_role'));
    await settle();
    expect(editingCards()).toEqual(['経営者の役割']);
    expect(document.activeElement).toBe(textareaOf(cardOf('経営者の役割')));

    setTextareaValue(textareaOf(cardOf('経営者の役割'))!, '書きかけの文章');
    click(previewButton('governance.oversight_body'));
    await settle();
    expect(switchDialog()?.textContent).toContain('「経営者の役割」の文章が保存されていません。');
    expect(editingCards()).toEqual(['経営者の役割']);
    click(buttonIn(switchDialog()!, '破棄して移動'));
    await settle();
    expect(editingCards()).toEqual(['監督する機関・責任者']);
    expect(editingInPreview()).toEqual(['governance.oversight_body']);
    expect(document.activeElement).toBe(textareaOf(cardOf('監督する機関・責任者')));
  });

  it('「保存して次へ」で次の項目を開いても、編集中のカードは 1 つ', async () => {
    vi.mocked(saveSsbjNarrative).mockImplementation(async (_report, itemId, text) => ({ itemId, text }));
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('監督のための情報の入手方法と頻度');
    click(buttonIn(card, '編集'));
    setTextareaValue(textareaOf(card)!, '年 2 回報告を受ける。');
    await act(async () => { click(buttonIn(card, '保存して次へ')); });
    await settle();
    expect(switchDialog()).toBeNull();
    expect(editingCards()).toEqual(['経営者の役割']);
    expect(editingInPreview()).toEqual(['governance.management_role']);

    // 開いた次の項目から、もう一度「保存して次へ」。
    const next = cardOf('経営者の役割');
    setTextareaValue(textareaOf(next)!, '管理本部長に委任している。');
    await act(async () => { click(buttonIn(next, '保存して次へ')); });
    await settle();
    expect(editingCards()).toHaveLength(1);
    expect(editingInPreview()).toHaveLength(1);
    expect(editingCards()).not.toContain('経営者の役割');
  });

  it('移った先のカードと、章・項目の目印は、固定した上のバーとタブのすぐ下に来る（scroll-margin-top）', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const margin = 'scroll-mt-[calc(var(--ssbj-sticky-top,0px)+16px)]';
    const card = cardOf('経営者の役割');
    expect(card.classList.contains(margin)).toBe(true);
    expect(card.parentElement?.id).toBe('ssbj-narrative-governance-management_role');
    expect(card.parentElement?.classList.contains(margin)).toBe(true);
    expect(document.getElementById('ssbj-narratives-governance')?.classList.contains(margin)).toBe(true);
  });
});

describe('SsbjNarratives（目次）', () => {
  const toc = () => document.querySelector<HTMLElement>('[data-testid="ssbj-narrative-toc"]')!;

  const onlyRemaining = () => toc().querySelector<HTMLElement>('#ssbj-narratives-only-remaining')!;
  const remainingCount = () => SSBJ_SECTION_IDS
    .flatMap(sectionId => ssbjNarrativeEntriesOfSection(sectionId, fictionalNarratives))
    .filter(ssbjNarrativeIsRemaining).length;

  it('済みの数（画面のタブと同じ数え方）と、項目ごとの状態の印を出し、印からその項目へ移れる', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const { narratives } = ssbjReportProgress({ narratives: fictionalNarratives });
    expect(toc().textContent).toContain(`済み ${narratives.done} / ${narratives.total} 項目`);
    const mark = toc().querySelector<HTMLAnchorElement>('a[aria-label="経営者の役割（未入力）"]')!;
    expect(mark.dataset.state).toBe('unanswered');
    expect(document.getElementById(mark.getAttribute('href')!.slice(1))?.textContent).toContain('経営者の役割');
    expect(toc().querySelector('a[aria-label="監督する機関・責任者（入力済み）"]')).not.toBeNull();
    expect(toc().querySelector('a[aria-label="ビジネス・モデルとバリュー・チェーンへの影響（未確認）"]')).not.toBeNull();
  });

  it('目次はスクロールしても付いてこない（固定した上のバーとタブの下で、移った項目を隠さない）', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    expect(Array.from(toc().classList).some(name => name.includes('sticky'))).toBe(false);
    // 印からその項目へ移る働きは残す。
    expect(toc().querySelector('a[aria-label="経営者の役割（未入力）"]')?.getAttribute('href'))
      .toBe('#ssbj-narrative-governance-management_role');
  });

  it('「済みでない項目だけ表示」で、入力済み・非該当の項目と任意の補足を一覧から外す（目次は全項目のまま）', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    click(onlyRemaining());
    expect(cards()).toHaveLength(remainingCount());
    expect(cards().some(card => card.querySelector('h3')?.textContent === '監督する機関・責任者')).toBe(false);
    expect(cards().some(card => card.querySelector('h3')?.textContent === '経営者の役割')).toBe(true);
    expect(toc().querySelectorAll('a[data-state]')).toHaveLength(SSBJ_NARRATIVE_ITEMS.length);
  });

  it('未保存の入力がある項目は、「済みでない項目だけ表示」でも外さない（書きかけを消さない）', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const card = cardOf('監督する機関・責任者');
    click(buttonIn(card, '編集'));
    setTextareaValue(card.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]')!, '書き直している文章');
    click(onlyRemaining());
    const kept = cardOf('監督する機関・責任者');
    expect(kept.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]')?.value).toBe('書き直している文章');
    expect(cards().some(other => other.querySelector('h3')?.textContent === '経営者の役割')).toBe(true);
  });

  it('絞り込みで外れた項目の印を押すと、絞り込みを外してその項目のカードを出す', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    click(onlyRemaining());
    expect(cards().some(card => card.querySelector('h3')?.textContent === '監督する機関・責任者')).toBe(false);
    click(toc().querySelector<HTMLElement>('a[aria-label="監督する機関・責任者（入力済み）"]')!);
    expect(onlyRemaining().getAttribute('data-state')).toBe('unchecked');
    expect(cards()).toHaveLength(SSBJ_NARRATIVE_ITEMS.length);
    expect(cardOf('監督する機関・責任者')).not.toBeNull();
  });

  it('絞り込みで外れた項目を右のプレビューで押すと、絞り込みを外してその項目の編集を始める', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    click(onlyRemaining());
    const previewItem = document.querySelector<HTMLElement>(
      '[data-testid="ssbj-editor-preview"] [data-ssbj-item-id="governance.oversight_body"]',
    )!;
    click(previewItem);
    const card = cardOf('監督する機関・責任者');
    const textarea = card.querySelector<HTMLTextAreaElement>('textarea[aria-label="開示する文章"]');
    expect(textarea).not.toBeNull();
    expect(document.activeElement).toBe(textarea);
    expect(onlyRemaining().getAttribute('data-state')).toBe('unchecked');
  });
});

describe('SsbjNarratives（タブの説明と試行版の注記）', () => {
  it('画面の頭に「このタブで記入すること」の説明を出し、試行版の注記は出さない', async () => {
    rendered = render(<SsbjNarratives reportId={report.id} />);
    await settle();
    const intro = document.querySelector('[data-testid="ssbj-tab-intro"]');
    expect(intro?.textContent).toContain('このタブで記入すること');
    expect(intro?.textContent).toContain('終わったら');
    expect(document.body.textContent).not.toContain('SSBJレポートは社内確認用の試行版です');
    expect(intro?.textContent).toContain('SSBJ の開示要求の一覧（試行版）の項目ごとに、開示する文章を書きます。');
    expect(document.body.textContent).not.toContain('要求項目マスター');
    // 中身の注意書きは、説明の下（一覧の頭）に残す。
    expect(document.body.textContent).toContain('非該当ではなく「していない」と書いて入力済みにします。');
  });
});
