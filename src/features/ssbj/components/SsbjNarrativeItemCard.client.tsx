'use client';

// ガバナンス・戦略等の文章（企業固有の補足を含む。T05）の 1 項目のカード。対応する要求と項番号、記載ガイド・記載例、文章の表示と編集を出す。
// 未入力・未確認・非該当は状態のラベルで出し、空欄や「なし」にしない。内部メモは開示しないことを明示する（docs/ssbj-spec.md §5）。
// 編集中は、選択肢から下書きを作って本文に入れられ（SsbjNarrativeTemplateChoices）、残っている【 】の数を出す。
// 入口はこの 1 つで、何も選ばずに入れた下書きが【 】の穴埋めの文例になる。入力中の内容は onDraftChange で親に渡す
// （2 画面エディタのプレビューにその場で反映するため。保存はしない）。
// 入力済み以外の状態では本文を保存しないので、入力した本文が消える保存は、確認のダイアログで止める（取り消せば編集に戻る）。
// 選択式テンプレートの下書きを一度も編集しないまま入力済みで保存するときも、確認のダイアログで止める。
// 編集中に保存済みの内容と違う入力があるか（未保存か）を onDirtyChange で親に渡す（画面を離れる前の確認と「未保存 n」のため）。
// 2 画面エディタの右のプレビューと結ぶため、カードの中にフォーカスが入ったら onActivate で親に知らせ、扱っている間（isActive）は
// 枠で目立たせる。右のプレビューで押された（editRequest）ら、このカードへ移って編集を始める（編集させないときは移るだけ）。
// 編集中は、開示する文章の字数を上限と並べて出す。
// 本文の欄は状態にかかわらず書ける。書き始めると状態が「入力済み」になる（useSsbjNarrativeForm の setText）。
// 本文の欄には、状態にかかわらず入力中の本文を出す。「未確認」「非該当」にしても前の本文を隠さない
// （隠したまま書き始めると、前の本文が知らせなしに新しい文字で置き換わるため）。そのとき本文が保存されないことは欄の下で知らせる。
// 「保存して次へ」で保存したら、親（onSaveAndNext）が次の項目の編集を開く。親は ref の openForEdit で、
// その項目へ移って編集を始めさせる。編集中は Ctrl+S（Mac は ⌘S）で保存し、何も変えていなければ Esc で編集をやめる。
// 日本語入力の変換中のキー（変換の取り消しの Esc など）は変換の操作なので、保存・編集の終了には使わない。
// 編集中のカードは画面で 1 つにする（親の hooks/useSsbjNarrativeEditing.ts）。onRequestEdit を渡されたら、「編集」は親に頼み、
// 親が、ほかに編集中のカードがあれば閉じて（変更があれば確認して）から、ref の openForEdit で開く。親は ref の closeEdit でこのカードを閉じる。
// 編集を始めた・やめたことは onEditingChange で親に知らせる。移った先のカードは、固定した上のバーとタブのすぐ下に来る（scroll-margin-top）。

import { useEffect, useId, useImperativeHandle, useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { ListChecks, Pencil } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useSsbjNarrativeForm, type SsbjNarrativeSave } from '../hooks/useSsbjNarrativeForm';
import { SSBJ_FIELD_STATES, type SsbjDisclosableText, type SsbjFieldState, type SsbjItemId } from '../types';
import { SSBJ_FIELD_STATE_LABELS, formatFieldValue, isAnswered } from '../utils/fieldValue';
import {
  SSBJ_NARRATIVE_TEXT_MAX_LENGTH,
  isSsbjNarrativeFormDirty,
  normalizeSsbjNarrativeInput,
  ssbjTemplatePlaceholders,
  toSsbjNarrativeFormValues,
  type SsbjNarrativeEntry,
  type SsbjNarrativeFormValues,
} from '../utils/narrative';
import {
  describeSsbjNarrativeTemplateInput,
  findSsbjNarrativeChoiceTemplate,
  isCurrentSsbjNarrativeTemplateInput,
} from '../utils/narrativeTemplateChoice';
import { ssbjScrollBehavior } from '../utils/editorScroll';
import { formatParagraphReference, ssbjRequirementsOfItem } from '../utils/requirementMaster';
import { SSBJ_STICKY_SCROLL_MARGIN } from '../utils/stickyTop';
import { SsbjCopyableId } from './SsbjCopyableId.client';
import { SsbjNarrativeTemplateChoices } from './SsbjNarrativeTemplateChoices.client';

const PRIORITY_LABELS = { core: '◎', basic: '○' } as const;

interface SsbjNarrativeItemCardProps {
  entry: SsbjNarrativeEntry;
  onSave: SsbjNarrativeSave;
  /** 承認済みなど、編集させないとき true。 */
  readOnly?: boolean;
  /** 編集中の内容（未保存）。編集をやめた・保存したときは null。 */
  onDraftChange?: (itemId: SsbjItemId, text: SsbjDisclosableText | null) => void;
  /** 保存済みの内容と違う入力（保存しないと消える入力）があるか。編集をやめた・保存したときは false。 */
  onDirtyChange?: (itemId: SsbjItemId, dirty: boolean) => void;
  /** 2 画面エディタで、いま扱っている項目か（右のプレビューと同じ項目を目立たせる）。 */
  isActive?: boolean;
  /** カードの中にフォーカスが入った（この項目を扱い始めた）。 */
  onActivate?: (itemId: SsbjItemId) => void;
  /** 右のプレビューで押された項目。seq は押すたびに増える。 */
  editRequest?: { itemId: SsbjItemId; seq: number } | null;
  /** 「保存して次へ」で保存できたときに呼ぶ。無いときはボタンを出さない。 */
  onSaveAndNext?: (itemId: SsbjItemId) => void;
  /**
   * 「編集」を押した。親が、ほかに編集中のカードがあれば閉じて（変更があれば確認して）から、ref の openForEdit で開く。
   * 無いときは、このカードだけでその場で編集を始める。
   */
  onRequestEdit?: (itemId: SsbjItemId) => void;
  /** 編集を始めた・やめた（カードが外れたときも、やめたとして知らせる）。編集中のカードを 1 つにするため。 */
  onEditingChange?: (itemId: SsbjItemId, editing: boolean) => void;
  /** 親が「保存して次へ」の次の項目の編集を開く・ほかのカードを開く前にこのカードを閉じるための操作。 */
  ref?: Ref<SsbjNarrativeItemCardHandle>;
}

export interface SsbjNarrativeItemCardHandle {
  /**
   * この項目へ移って編集を始め、本文の欄に入る。編集できない項目・編集中の項目では何もしない。
   * inPlace のときは、移らず・欄にも入らず、その場で編集を始める（「編集」を押したとき。押した位置のまま開く）。
   */
  openForEdit: (options?: { inPlace?: boolean }) => void;
  /** 編集をやめる（保存していない入力は捨てる）。編集中でなければ何もしない。 */
  closeEdit: () => void;
}

const isSaveShortcut = (event: KeyboardEvent) =>
  (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 's';

export const SsbjNarrativeItemCard = ({
  entry,
  onSave,
  readOnly = false,
  onDraftChange,
  onDirtyChange,
  isActive = false,
  onActivate,
  editRequest = null,
  onSaveAndNext,
  onRequestEdit,
  onEditingChange,
  ref,
}: SsbjNarrativeItemCardProps) => {
  const id = useId();
  const [isEditing, setIsEditing] = useState(false);
  const [isChoosing, setIsChoosing] = useState(false);
  // 受け取り済みの editRequest の seq（最初に描いたときに来ていた依頼は受け取り済みとみなす）。
  const [handledSeq, setHandledSeq] = useState(() => editRequest?.seq ?? 0);
  const initialSeqRef = useRef(handledSeq);
  const form = useSsbjNarrativeForm(entry.itemId, onSave);
  const requirements = ssbjRequirementsOfItem(entry.itemId);
  const { disclosure, internalNote } = entry.text;
  const isTextEnabled = form.values.state === 'answered';
  const placeholders = isTextEnabled ? ssbjTemplatePlaceholders(form.values.text) : [];
  const { itemId } = entry;
  const choiceTemplate = entry.item ? findSsbjNarrativeChoiceTemplate(itemId) : undefined;
  const chosen = describeSsbjNarrativeTemplateInput(itemId, entry.templateInput);
  const hasStaleChoice = entry.templateInput != null && !isCurrentSsbjNarrativeTemplateInput(entry.templateInput);
  const cardRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  // 「保存して次へ」で保存を始めたか。確認のダイアログを挟んで保存したときも、次の項目へ移るために覚えておく。
  const nextAfterSaveRef = useRef(false);
  // 編集を始めたときの内容（Esc で編集をやめてよいか＝何も変えていないかを見るため）。
  const [startValues, setStartValues] = useState<SsbjNarrativeFormValues | null>(null);
  // 親に頼まれて編集を始めたとき、この項目へ移って本文の欄に入る。
  const focusOnOpenRef = useRef(false);
  const finishIfSaved = (saved: boolean) => {
    if (!saved) return;
    setIsEditing(false);
    if (nextAfterSaveRef.current) {
      nextAfterSaveRef.current = false;
      onSaveAndNext?.(itemId);
    }
  };

  // 編集中の内容を親へ渡す（プレビューにその場で反映する）。編集をやめたら取り消す。
  useEffect(() => {
    onDraftChange?.(itemId, isEditing ? normalizeSsbjNarrativeInput(form.values) : null);
  }, [isEditing, form.values, itemId, onDraftChange]);
  // 編集中のままカードが外れた（絞り込みで一覧から外れたなど）ときも、親から取り消す（プレビューに「編集中」を残さない）。
  useEffect(() => () => onDraftChange?.(itemId, null), [itemId, onDraftChange]);

  // 編集を始めた・やめたことを親に知らせる。カードが外れたときは、後片付けでやめたと知らせる。
  useEffect(() => {
    if (!isEditing) return;
    onEditingChange?.(itemId, true);
    return () => onEditingChange?.(itemId, false);
  }, [isEditing, itemId, onEditingChange]);

  const isDirty = isEditing && isSsbjNarrativeFormDirty(itemId, entry.text, entry.templateInput, form.values);
  // 未保存になったら知らせ、未保存でなくなった・カードが外れたときは後片付けで取り消す（数え残しで移動を止め続けないように）。
  useEffect(() => {
    if (!isDirty) return;
    onDirtyChange?.(itemId, true);
    return () => onDirtyChange?.(itemId, false);
  }, [isDirty, itemId, onDirtyChange]);

  // 編集を始める（state だけを変える。描画の中からも呼ぶので ref には触らない）。
  const beginEdit = () => {
    form.reset(entry.text, entry.templateInput);
    setStartValues(toSsbjNarrativeFormValues(entry.text, entry.templateInput));
    setIsChoosing(entry.templateInput != null);
    setIsEditing(true);
  };
  const startEdit = () => {
    nextAfterSaveRef.current = false;
    beginEdit();
  };

  // 右のプレビューで押されたら、描画の中で編集を始める（props の変化に合わせて state を変える React の書き方）。
  // 移る・フォーカスするのは、描き終えてから下の effect で行う。
  // 「保存して次へ」の印（nextAfterSaveRef）は、保存の操作ごとに付け直すので、ここでは戻さなくてよい。
  const isRequested = editRequest !== null && editRequest.itemId === itemId && editRequest.seq !== handledSeq;
  if (isRequested) {
    setHandledSeq(editRequest.seq);
    if (!isEditing && !readOnly && entry.item) beginEdit();
  }
  useEffect(() => {
    const card = cardRef.current;
    if (handledSeq === initialSeqRef.current || !card) return;
    // 書ける欄（本文が書けなければ状態の選択）へ。編集させないときはカードそのものへ。
    const field = [document.getElementById(`${id}-text`), document.getElementById(`${id}-state`)]
      .find(element => element instanceof HTMLElement && !element.hasAttribute('disabled')) ?? card;
    field.focus({ preventScroll: true });
    card.scrollIntoView?.({ block: 'start', behavior: ssbjScrollBehavior() });
  }, [handledSeq, id]);

  // 親から頼まれたら（「保存して次へ」の次の項目）、この項目へ移って編集を始め、本文の欄に入る。
  // 「編集」を押したとき（inPlace）は、今までどおりその場で編集を始める。親に頼まれて閉じるときは、入力を捨てて編集をやめる。
  const canEdit = entry.item !== null && entry.item !== undefined && !readOnly;
  useImperativeHandle(ref, () => ({
    openForEdit: ({ inPlace = false } = {}) => {
      if (!canEdit || isEditing) return;
      focusOnOpenRef.current = !inPlace;
      startEdit();
    },
    closeEdit: () => {
      if (!isEditing) return;
      // 保存の途中で閉じられたら、保存が終わっても次の項目へは移らない。
      nextAfterSaveRef.current = false;
      focusOnOpenRef.current = false;
      setIsEditing(false);
    },
  }));
  // 移るのは描き終えてから（同時に閉じたほかのカードの分だけ位置が動いた後）にする。先に移ると、閉じたカードが縮んで、
  // このカードの上が固定した上のバーとタブの下に隠れるため。
  useEffect(() => {
    if (!isEditing || !focusOnOpenRef.current) return;
    focusOnOpenRef.current = false;
    textRef.current?.focus({ preventScroll: true });
    cardRef.current?.scrollIntoView?.({ block: 'start', behavior: ssbjScrollBehavior() });
  }, [isEditing]);

  const saveAndNext = () => {
    nextAfterSaveRef.current = true;
    void form.submit().then(saved => {
      // 確認のダイアログを待っている（false）ときは、確認して保存したときに finishIfSaved が次へ移る。
      if (saved) finishIfSaved(true);
    });
  };

  const onFormKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    // 変換中のキーは変換の操作なので何もしない（SearchableSelect と同じ判定）。
    // isComposing に加えて keyCode 229 も見るのは、変換確定直後の keydown を isComposing=false・keyCode=229 で届けるブラウザがあるため。
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (isSaveShortcut(event)) {
      event.preventDefault();
      nextAfterSaveRef.current = false;
      void form.submit().then(finishIfSaved);
      return;
    }
    // Esc は、何も変えていないときだけ編集をやめる（書いた内容を黙って捨てない）。
    if (event.key === 'Escape' && !form.isSaving && startValues !== null
      && JSON.stringify(startValues) === JSON.stringify(form.values)) {
      event.preventDefault();
      setIsEditing(false);
    }
  };

  return (
    <Card
      ref={cardRef}
      data-testid="ssbj-narrative-item"
      data-active={isActive || undefined}
      tabIndex={-1}
      className={isActive ? `${SSBJ_STICKY_SCROLL_MARGIN} ring-2 ring-primary` : SSBJ_STICKY_SCROLL_MARGIN}
      onFocus={() => onActivate?.(itemId)}
    >
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="m-0 text-sm font-bold">{entry.item?.label ?? entry.itemId}</h3>
          {/* 項目 ID は名前より控えめに出し、問い合わせなどで使えるようコピーできるようにする。 */}
          <SsbjCopyableId value={entry.itemId} label="項目 ID" />
        </div>
        <div className="flex items-center gap-2">
          {entry.item?.kind === 'company_supplement' && <Badge variant="outline">企業固有の補足</Badge>}
          {!entry.item && <Badge variant="warning">要求項目マスターに無い項目</Badge>}
          {!isEditing && entry.item && !readOnly && (
            <Button type="button" variant="outline" size="sm" onClick={() => (onRequestEdit ? onRequestEdit(itemId) : startEdit())}>
              <Pencil size={14} />
              編集
            </Button>
          )}
        </div>
      </div>

      {requirements.length > 0 && (
        <ul className="m-0 mb-3 flex list-none flex-col gap-1 p-0 text-xs text-text-muted">
          {requirements.map(requirement => (
            <li key={requirement.id}>
              {PRIORITY_LABELS[requirement.priority]} {requirement.summary}
              <span className="text-text-subtle">
                （{requirement.references.map(formatParagraphReference).join('・')}・{requirement.id}）
              </span>
            </li>
          ))}
        </ul>
      )}

      {entry.item && (
        <details className="mb-3 rounded-md bg-bg-subtle px-3 py-2 text-sm">
          <summary className="cursor-pointer text-xs font-semibold text-primary">記載ガイド・記載例</summary>
          <ul className="m-0 mt-2 flex list-disc flex-col gap-1 pl-5">
            {requirements.map(requirement => <li key={requirement.id}>{requirement.guide}</li>)}
          </ul>
          <p className="m-0 mt-2 text-xs text-text-muted">記載例（架空の会社）: {entry.item.example}</p>
        </details>
      )}

      {isEditing ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={event => { nextAfterSaveRef.current = false; void form.submit(event).then(finishIfSaved); }}
          onKeyDown={onFormKeyDown}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-state`}>開示する文章の状態</Label>
            <select
              id={`${id}-state`}
              className="gt-field gt-field-select"
              value={form.values.state}
              disabled={form.isSaving}
              onChange={event => form.setState(event.target.value as SsbjFieldState)}
            >
              {SSBJ_FIELD_STATES.map(state => (
                <option key={state} value={state}>{SSBJ_FIELD_STATE_LABELS[state]}</option>
              ))}
            </select>
            {choiceTemplate && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-expanded={isChoosing}
                  disabled={form.isSaving}
                  onClick={() => setIsChoosing(open => !open)}
                >
                  <ListChecks size={14} />
                  {isChoosing ? '選択肢を閉じる' : '選択肢から下書きを作る'}
                </Button>
                {!isChoosing && (
                  <span className="text-xs text-text-muted">
                    選べるところは選び、残りの【 】を自社の内容に書き換えて使います（試行版の文例です）
                  </span>
                )}
              </div>
            )}
            {choiceTemplate && isChoosing && (
              <SsbjNarrativeTemplateChoices
                template={choiceTemplate}
                input={form.values.templateInput}
                onChange={form.setTemplateInput}
                onInsert={form.insertDraft}
                hasBody={form.values.text.trim() !== ''}
                disabled={form.isSaving}
              />
            )}
            <Textarea
              id={`${id}-text`}
              ref={textRef}
              aria-label="開示する文章"
              rows={4}
              maxLength={SSBJ_NARRATIVE_TEXT_MAX_LENGTH}
              placeholder={isTextEnabled ? '開示に載せる文章を入力してください' : '書き始めると、状態が「入力済み」になります'}
              value={form.values.text}
              disabled={form.isSaving}
              onChange={event => form.setText(event.target.value)}
            />
            {isTextEnabled && (
              <p data-testid="ssbj-narrative-text-length" className="m-0 text-right text-xs text-text-muted">
                {form.values.text.length} / {SSBJ_NARRATIVE_TEXT_MAX_LENGTH} 字
              </p>
            )}
            {!isTextEnabled && form.values.text.trim() !== '' && (
              <p data-testid="ssbj-narrative-text-not-saved" className="m-0 text-xs text-warning">
                状態が「{SSBJ_FIELD_STATE_LABELS[form.values.state]}」のため、この本文は保存されません。書き足すと「{SSBJ_FIELD_STATE_LABELS.answered}」になります。
              </p>
            )}
            {placeholders.length > 0 && (
              <p data-testid="ssbj-template-placeholders" className="m-0 text-xs text-warning">
                書き換えていない【 】が {placeholders.length} か所あります: {placeholders.join(' ')}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-internal-note`}>内部メモ（開示しない）</Label>
            <Textarea
              id={`${id}-internal-note`}
              maxLength={SSBJ_NARRATIVE_TEXT_MAX_LENGTH}
              value={form.values.internalNote}
              disabled={form.isSaving}
              onChange={event => form.setInternalNote(event.target.value)}
            />
          </div>
          {form.errors.length > 0 && (
            <ul role="alert" className="m-0 flex list-none flex-col gap-1 p-0 text-sm text-danger">
              {form.errors.map(error => <li key={error}>{error}</li>)}
            </ul>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="mr-auto text-xs text-text-muted">Ctrl+S（Mac は ⌘S）で保存</span>
            <Button type="button" variant="outline" disabled={form.isSaving} onClick={() => setIsEditing(false)}>
              キャンセル
            </Button>
            {onSaveAndNext && (
              <Button type="button" variant="outline" disabled={form.isSaving} onClick={saveAndNext}>
                保存して次へ
              </Button>
            )}
            <Button type="submit" disabled={form.isSaving}>{form.isSaving ? '保存中...' : '保存'}</Button>
          </div>
          <Dialog open={form.isConfirmingUneditedDraft} onOpenChange={open => { if (!open) form.cancelUneditedDraft(); }}>
            <DialogContent data-testid="ssbj-narrative-unedited-draft-dialog">
              <DialogHeader>
                <DialogTitle>選択肢から作った下書きのままです</DialogTitle>
                <DialogDescription asChild>
                  <div className="flex flex-col gap-2">
                    <p className="m-0">
                      下書きは、選んだ内容を並べただけの出発点です。開示する文章として、自社の事実（体制・時期・数値など）に合っているかを確かめ、必要に応じて書き足してから保存してください。
                    </p>
                    <p className="m-0">確かめたうえでこの文のままでよければ、「このまま保存」を押してください。</p>
                  </div>
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => { nextAfterSaveRef.current = false; form.cancelUneditedDraft(); }}>編集に戻る</Button>
                <Button type="button" onClick={() => void form.confirmUneditedDraft().then(finishIfSaved)}>
                  このまま保存
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Dialog open={form.isConfirmingDiscard} onOpenChange={open => { if (!open) form.cancelDiscard(); }}>
            <DialogContent data-testid="ssbj-narrative-discard-dialog">
              <DialogHeader>
                <DialogTitle>本文は保存されません</DialogTitle>
                <DialogDescription asChild>
                  <div className="flex flex-col gap-2">
                    <p className="m-0">
                      「{SSBJ_FIELD_STATE_LABELS[form.values.state]}」で保存すると、本文は保存されず空になります。書きかけの文章を残す場合は、内部メモに移してから保存してください。
                    </p>
                    <p className="m-0">
                      「編集に戻る」を押すと、保存せずに編集へ戻ります（入力した文章はそのまま残ります）。本文を保存するときは、状態を「{SSBJ_FIELD_STATE_LABELS.answered}」にしてください。
                    </p>
                  </div>
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => { nextAfterSaveRef.current = false; form.cancelDiscard(); }}>編集に戻る</Button>
                <Button type="button" variant="destructive" onClick={() => void form.confirmDiscard().then(finishIfSaved)}>
                  本文を空にして保存
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </form>
      ) : (
        <dl className="m-0 flex flex-col gap-2">
          <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
            <dt className="w-40 shrink-0 text-xs font-semibold text-text-muted">開示する文章</dt>
            <dd className={isAnswered(disclosure) ? 'm-0 text-sm whitespace-pre-wrap' : 'm-0 text-sm text-text-muted'}>
              {formatFieldValue(disclosure)}
            </dd>
          </div>
          <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
            <dt className="w-40 shrink-0 text-xs font-semibold text-text-muted">内部メモ（開示しない）</dt>
            <dd className={internalNote === null ? 'm-0 text-sm text-text-muted' : 'm-0 text-sm whitespace-pre-wrap'}>
              {internalNote ?? '未入力'}
            </dd>
          </div>
          {(chosen.length > 0 || hasStaleChoice) && (
            <div data-testid="ssbj-template-chosen" className="flex flex-col gap-1 sm:flex-row sm:gap-4">
              <dt className="w-40 shrink-0 text-xs font-semibold text-text-muted">選択式テンプレートで選んだ内容（開示しない）</dt>
              <dd className="m-0 text-sm">
                {hasStaleChoice ? (
                  <span className="text-text-muted">以前の版の選択肢で選んだ内容があります（編集で選び直せます）</span>
                ) : (
                  <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                    {chosen.map(choice => <li key={choice.label}>{choice.label}: {choice.value}</li>)}
                  </ul>
                )}
              </dd>
            </div>
          )}
        </dl>
      )}
    </Card>
  );
};
