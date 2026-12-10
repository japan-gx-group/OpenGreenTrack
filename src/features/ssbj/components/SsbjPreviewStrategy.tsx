// プレビュー（T12）の「戦略」欄のうち、リスク・機会と時間軸の定義（表示のみ）。
// 未入力・未確認・非該当は状態のラベルで出し、空欄や「なし」にしない。内部メモは showInternalNotes のときだけ、
// 開示する文章と別の行に「開示しない」と明示して出す（docs/ssbj-spec.md §5）。
// interaction は 2 画面エディタの右側だけが渡す（項目を押すと入力へ移り、直近の保存版から変わった項目に印を出す。SsbjPreviewTarget.client.tsx）。

import {
  SSBJ_RISK_OPPORTUNITY_KIND_LABELS,
  SSBJ_RISK_TYPE_LABELS,
  SSBJ_TIME_HORIZON_LABELS,
  type SsbjRiskOpportunity,
  type SsbjTimeHorizonDefinitions,
} from '../types';
import { cn } from 'cn';
import { formatFieldValue, isAnswered } from '../utils/fieldValue';
import { SSBJ_PREVIEW_KEYS } from '../utils/previewTarget';
import { formatLinkTargetWithLabel } from '../utils/riskOpportunity';
import {
  SsbjPreviewChangedMark,
  SsbjPreviewTarget,
  isSsbjPreviewChanged,
  ssbjPreviewTargetClassName,
  ssbjPreviewTargetProps,
  type SsbjPreviewInteraction,
} from './SsbjPreviewTarget.client';

const Row = ({ label, value, muted }: { label: string; value: string; muted: boolean }) => (
  <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
    <dt className="w-44 shrink-0 text-xs font-semibold text-text-muted">{label}</dt>
    <dd className={muted ? 'm-0 text-sm text-text-muted' : 'm-0 text-sm whitespace-pre-wrap'}>{value}</dd>
  </div>
);

const NOT_INCLUDED = 'この版には含まれていません。';

// リスクの種類を追加する前に保存した版には riskType のキーが無いため、未入力として扱う（CSV と同じ）。
const UNANSWERED_RISK_TYPE = { state: 'unanswered' } as const;

export const SsbjPreviewRisks = ({
  items,
  showInternalNotes,
  interaction,
}: {
  items: SsbjRiskOpportunity[] | undefined;
  showInternalNotes: boolean;
  interaction?: SsbjPreviewInteraction;
}) => {
  if (items === undefined) return <p className="m-0 text-sm text-text-muted">{NOT_INCLUDED}</p>;
  if (items.length === 0) return <p className="m-0 text-sm text-text-muted">リスク・機会は登録されていません。</p>;

  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {items.map(item => {
        const key = SSBJ_PREVIEW_KEYS.risk(item.id);
        return (
          <li
            key={item.id}
            {...(interaction && ssbjPreviewTargetProps(interaction, key, item.title))}
            className={cn('rounded-lg border border-border p-4', interaction && ssbjPreviewTargetClassName({
              changed: isSsbjPreviewChanged(interaction, key),
              active: interaction.activeKey === key,
            }))}
          >
            <p className="m-0 mb-2 text-sm font-bold">
              {SSBJ_RISK_OPPORTUNITY_KIND_LABELS[item.kind]}：{item.title}
              <SsbjPreviewChangedMark interaction={interaction} changedKey={key} />
            </p>
            <dl className="m-0 flex flex-col gap-2">
              {item.kind === 'risk' && (
                <Row
                  label="リスクの種類"
                  value={formatFieldValue(item.riskType ?? UNANSWERED_RISK_TYPE, value => SSBJ_RISK_TYPE_LABELS[value])}
                  muted={!isAnswered(item.riskType ?? UNANSWERED_RISK_TYPE)}
                />
              )}
              <Row
                label="時間軸"
                value={formatFieldValue(item.timeHorizon, value => SSBJ_TIME_HORIZON_LABELS[value])}
                muted={!isAnswered(item.timeHorizon)}
              />
              <Row
                label="説明"
                value={formatFieldValue(item.description.disclosure)}
                muted={!isAnswered(item.description.disclosure)}
              />
              {showInternalNotes && (
                <Row
                  label="内部メモ（開示しない）"
                  value={item.description.internalNote ?? '未入力'}
                  muted={item.description.internalNote === null}
                />
              )}
              <Row
                label="関連する章・項目"
                value={item.linkTargets.length === 0 ? '関連付けなし' : item.linkTargets.map(formatLinkTargetWithLabel).join('、')}
                muted={item.linkTargets.length === 0}
              />
            </dl>
          </li>
        );
      })}
    </ul>
  );
};

export const SsbjPreviewTimeHorizons = ({
  definitions,
  showInternalNotes,
  interaction,
}: {
  definitions: SsbjTimeHorizonDefinitions | undefined;
  showInternalNotes: boolean;
  interaction?: SsbjPreviewInteraction;
}) => {
  if (definitions === undefined) return <p className="m-0 text-sm text-text-muted">{NOT_INCLUDED}</p>;
  const rows: [string, SsbjTimeHorizonDefinitions['shortTerm']][] = [
    ['「短期」の定義', definitions.shortTerm],
    ['「中期」の定義', definitions.mediumTerm],
    ['「長期」の定義', definitions.longTerm],
    ['戦略上の計画期間との関係', definitions.planningHorizonRelation],
  ];
  return (
    <SsbjPreviewTarget interaction={interaction} targetKey={SSBJ_PREVIEW_KEYS.timeHorizons} label="時間軸の定義">
      <dl className="m-0 flex flex-col gap-2">
        {rows.map(([label, value]) => (
          <Row key={label} label={label} value={formatFieldValue(value)} muted={!isAnswered(value)} />
        ))}
        {showInternalNotes && (
          <Row
            label="内部メモ（開示しない）"
            value={definitions.internalNote ?? '未入力'}
            muted={definitions.internalNote === null}
          />
        )}
      </dl>
    </SsbjPreviewTarget>
  );
};
