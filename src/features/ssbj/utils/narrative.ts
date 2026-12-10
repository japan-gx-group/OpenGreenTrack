// ガバナンス・戦略等の文章（企業固有の補足を含む。T05）の純関数: 入力の正規化・検証と、要求項目マスターの項目への当てはめ。
// 画面・プレビュー・CSV が同じ並び（マスターの順）と同じ「行が無い項目は未入力」の扱いで文章を出すため、ここに一本化する。

import type {
  SsbjDisclosableText,
  SsbjFieldState,
  SsbjItemId,
  SsbjNarrative,
  SsbjNarrativeItem,
  SsbjNarrativeTemplateInput,
  SsbjSectionId,
} from '../types';
import { isSsbjItemId, sectionOfItem } from './ids';
import { normalizeSsbjNarrativeTemplateInput } from './narrativeTemplateChoice';
import { SSBJ_NARRATIVE_ITEMS, findSsbjNarrativeItem } from './requirementMaster';

export const SSBJ_NARRATIVE_TEXT_MAX_LENGTH = 5000;

// テンプレートの下書き（narrativeTemplateChoice.ts。選んでいない欄と、文例の書き換える部分）の、埋める部分の書き方。
const TEMPLATE_PLACEHOLDER = /【[^【】]*】/g;

/** 本文に残っている、テンプレートの埋める部分（【 】）。 */
export const ssbjTemplatePlaceholders = (text: string): string[] => text.match(TEMPLATE_PLACEHOLDER) ?? [];

/**
 * 1 項目の編集フォームの値。本文は「入力済み」のときだけ保存する。
 * templateInput は選択式テンプレートの選択（使っていなければ null。状態にかかわらず保存する作業用の情報）。
 */
export type SsbjNarrativeFormValues = {
  state: SsbjFieldState;
  text: string;
  internalNote: string;
  templateInput: SsbjNarrativeTemplateInput | null;
};

/** 行がまだ無い項目の文章（未入力）。 */
export const EMPTY_SSBJ_DISCLOSABLE_TEXT: SsbjDisclosableText = { disclosure: { state: 'unanswered' }, internalNote: null };

export const toSsbjNarrativeFormValues = (
  text: SsbjDisclosableText,
  templateInput: SsbjNarrativeTemplateInput | null = null,
): SsbjNarrativeFormValues => ({
  state: text.disclosure.state,
  text: text.disclosure.state === 'answered' ? text.disclosure.value : '',
  internalNote: text.internalNote ?? '',
  templateInput,
});

/**
 * 入力済み以外の状態で保存すると、入力した本文が消えるか（normalizeSsbjNarrativeInput が本文を捨てるため）。
 * 画面はこのとき保存の前に警告し、利用者が取り消せるようにする（書きかけの文章は内部メモに移せば残る）。
 */
export const ssbjNarrativeTextWillBeDiscarded = (values: SsbjNarrativeFormValues): boolean =>
  values.state !== 'answered' && values.text.trim() !== '';

/** 入力値を保存用に整える。入力済み以外は本文を捨て、空の内部メモは null にする。 */
export const normalizeSsbjNarrativeInput = (values: SsbjNarrativeFormValues): SsbjDisclosableText => {
  const internalNote = values.internalNote.trim();
  return {
    disclosure: values.state === 'answered' ? { state: 'answered', value: values.text.trim() } : { state: values.state },
    internalNote: internalNote === '' ? null : internalNote,
  };
};

/** 正規化済みの入力と項目 ID を検証する。問題が無ければ空配列。 */
export const validateSsbjNarrativeInput = (itemId: string, input: SsbjDisclosableText): string[] => {
  const errors: string[] = [];
  if (!isSsbjItemId(itemId) || !findSsbjNarrativeItem(itemId)) {
    errors.push('要求項目マスターに無い項目です');
  }
  if (input.disclosure.state === 'answered') {
    if (input.disclosure.value === '') {
      errors.push('開示する文章を入力してください（まだ書かない場合は状態を「未入力」などにしてください）');
    } else if (input.disclosure.value.length > SSBJ_NARRATIVE_TEXT_MAX_LENGTH) {
      errors.push(`開示する文章は${SSBJ_NARRATIVE_TEXT_MAX_LENGTH}文字以内で入力してください`);
    }
    // テンプレートの埋める部分が残ったまま「入力済み」にさせない。
    // 「未確認」では本文を保存しないので、書きかけの文章を残す方法は内部メモに移すことだと案内する。
    const placeholders = ssbjTemplatePlaceholders(input.disclosure.value);
    if (placeholders.length > 0) {
      errors.push(
        `テンプレートの【 】の部分（${placeholders.length} か所）を自社の内容に置き換えてください` +
        '（書きかけのまま残す場合は、文章を内部メモに移してから、状態を「未確認」にして保存してください）',
      );
    }
  }
  if ((input.internalNote?.length ?? 0) > SSBJ_NARRATIVE_TEXT_MAX_LENGTH) {
    errors.push(`内部メモは${SSBJ_NARRATIVE_TEXT_MAX_LENGTH}文字以内で入力してください`);
  }
  return errors;
};

/**
 * 表示・出力する 1 項目。マスターに無い項目（ID の見直しで消えた項目など）は item が null。
 * templateInput は作業中データの選択式テンプレートの選択（保存版から作った項目・使っていない項目は null）。
 */
export type SsbjNarrativeEntry = {
  itemId: SsbjItemId;
  item: SsbjNarrativeItem | null;
  text: SsbjDisclosableText;
  templateInput: SsbjNarrativeTemplateInput | null;
};

/**
 * 章の文章を、マスターの項目の順に並べる。保存された文章が無い項目は未入力として出し、
 * マスターに無い項目の文章は最後に足す（黙って落とさない）。
 */
export const ssbjNarrativeEntriesOfSection = (
  sectionId: SsbjSectionId,
  narratives: readonly SsbjNarrative[],
): SsbjNarrativeEntry[] => {
  const byItem = new Map(narratives.map(narrative => [narrative.itemId, narrative]));
  const entries: SsbjNarrativeEntry[] = SSBJ_NARRATIVE_ITEMS
    .filter(item => sectionOfItem(item.id) === sectionId)
    .map(item => {
      const narrative = byItem.get(item.id);
      return {
        itemId: item.id,
        item,
        text: narrative?.text ?? EMPTY_SSBJ_DISCLOSABLE_TEXT,
        templateInput: narrative?.templateInput ?? null,
      };
    });
  for (const narrative of narratives) {
    if (sectionOfItem(narrative.itemId) === sectionId && !findSsbjNarrativeItem(narrative.itemId)) {
      entries.push({ itemId: narrative.itemId, item: null, text: narrative.text, templateInput: narrative.templateInput ?? null });
    }
  }
  return entries;
};

/**
 * 保存済みの文章に、編集中（未保存）の文章を重ねる（2 画面エディタのプレビュー用）。保存はしない。
 * 編集中の項目は、保存済みの文章の代わりに編集中の内容を出す。
 */
export const mergeSsbjNarrativeDrafts = (
  narratives: readonly SsbjNarrative[],
  drafts: Readonly<Partial<Record<SsbjItemId, SsbjDisclosableText>>>,
): SsbjNarrative[] => {
  const draftIds = Object.keys(drafts) as SsbjItemId[];
  if (draftIds.length === 0) return [...narratives];
  const merged = narratives.filter(narrative => !(narrative.itemId in drafts));
  for (const itemId of draftIds) {
    const text = drafts[itemId];
    if (text) merged.push({ itemId, text });
  }
  return merged;
};

const sameDisclosableText = (a: SsbjDisclosableText, b: SsbjDisclosableText): boolean =>
  a.disclosure.state === b.disclosure.state
  && (a.disclosure.state === 'answered' ? a.disclosure.value : null)
    === (b.disclosure.state === 'answered' ? b.disclosure.value : null)
  && a.internalNote === b.internalNote;

// DB（jsonb）から読んだ選択はキーの順が入力の順と違うことがあるので、キーの順によらずに比べる。
const sortedEntries = (record: Record<string, string>): string =>
  JSON.stringify(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

const sameTemplateInput = (a: SsbjNarrativeTemplateInput | null, b: SsbjNarrativeTemplateInput | null): boolean => {
  if (a === null || b === null) return a === b;
  return a.version === b.version
    && sortedEntries(a.choices) === sortedEntries(b.choices)
    && sortedEntries(a.texts) === sortedEntries(b.texts);
};

/**
 * 編集中のフォームに、保存済みの内容と違う（保存しないと消える）入力があるか。画面を離れる前の確認と「未保存 n」に使う。
 * 保存したときと同じ正規化をしてから比べる（前後の空白だけの違いは未保存にしない）。
 * 「入力済み」以外の状態で残っている本文（保存すると消える本文）と、選択式テンプレートの選択の違いも未保存として扱う。
 */
export const isSsbjNarrativeFormDirty = (
  itemId: string,
  saved: SsbjDisclosableText,
  savedTemplateInput: SsbjNarrativeTemplateInput | null,
  values: SsbjNarrativeFormValues,
): boolean =>
  !sameDisclosableText(normalizeSsbjNarrativeInput(values), saved)
  || ssbjNarrativeTextWillBeDiscarded(values)
  || !sameTemplateInput(
    normalizeSsbjNarrativeTemplateInput(itemId, values.templateInput),
    normalizeSsbjNarrativeTemplateInput(itemId, savedTemplateInput),
  );

/**
 * 文章の状態が「済み」か（入力済みか非該当）。「非該当」も、該当しないと決めた（状態が決まった）ので済みとする。
 * 進み具合（utils/reportProgress.ts）・目次・「保存して次へ」が同じ数え方を使う。
 */
export const ssbjNarrativeStateIsDone = (state: SsbjFieldState): boolean =>
  state === 'answered' || state === 'not_applicable';

/**
 * 進み具合に数える文章の項目か（要求に答える項目）。企業固有の補足は任意なので数えない。
 * 進み具合（utils/reportProgress.ts）・目次・「保存して次へ」が同じ対象を使う。
 */
export const ssbjNarrativeItemCountsForProgress = (item: SsbjNarrativeItem): boolean => item.kind === 'requirement';

/**
 * 残っている項目か（進み具合に数える要求の項目のうち、済みでないもの）。「保存して次へ」の行き先と、
 * 目次の「済みでない項目だけ表示」で一覧に残す項目に使う。マスターに無い項目（item が null。編集できない）は残さない。
 */
export const ssbjNarrativeIsRemaining = (entry: SsbjNarrativeEntry): boolean =>
  entry.item !== null
  && ssbjNarrativeItemCountsForProgress(entry.item)
  && !ssbjNarrativeStateIsDone(entry.text.disclosure.state);

/**
 * 「保存して次へ」で次に開く項目。画面の並び（章の順・マスターの順）で current より後ろにある、
 * 残っている項目（ssbjNarrativeIsRemaining）のうち最初のもの。無ければ null（最後まで書き終えた）。
 * 数え方は進み具合と同じなので、非該当の項目と任意の企業固有の補足には止まらない。
 */
export const ssbjNextNarrativeToEdit = (
  entries: readonly SsbjNarrativeEntry[],
  current: SsbjItemId,
): SsbjItemId | null => {
  const index = entries.findIndex(entry => entry.itemId === current);
  if (index < 0) return null;
  return entries.slice(index + 1).find(ssbjNarrativeIsRemaining)?.itemId ?? null;
};

/**
 * 項目の並びのうち、済み（入力済みか非該当）の数と、進み具合に数える項目の数。目次の進み具合に使う。
 * 画面のタブ（utils/reportProgress.ts）と同じ数え方: 要求に答える項目だけを数え、任意の企業固有の補足とマスターに無い項目は数えない。
 */
export const ssbjNarrativeProgress = (entries: readonly SsbjNarrativeEntry[]): { done: number; total: number } => {
  const items = entries.filter(entry => entry.item !== null && ssbjNarrativeItemCountsForProgress(entry.item));
  return { done: items.filter(entry => ssbjNarrativeStateIsDone(entry.text.disclosure.state)).length, total: items.length };
};

/** 項目のカードへ移るためのアンカーの ID（項目 ID の「.」は、URL の # で扱いやすいように「-」にする）。 */
export const ssbjNarrativeAnchorId = (itemId: SsbjItemId): string => `ssbj-narrative-${itemId.replace(/\./g, '-')}`;
