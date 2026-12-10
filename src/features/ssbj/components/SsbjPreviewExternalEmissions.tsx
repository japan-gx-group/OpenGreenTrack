// プレビューの「外部で算定した排出量」欄（表示のみ）。保存版の sections.external_emissions を描く。
// OGT の算定値とは別の表にし、出典が外部算定値であることを必ず出す。出典の詳細（算定した者・方法・根拠文書の資料名・
// 確認者）と内部メモは内部記録なので、「内部メモも表示する」を選んだときだけ「開示しない」と明示して出す（§5）。
// interaction は 2 画面エディタの右側だけが渡す（行を押すと外部算定値の画面のその行へ移り、直近の保存版から変わった行は背景で示す）。

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTime } from '@/lib/datetime';
import type { SsbjExternalEmissionSnapshot } from '../types';
import { formatDecimalForDisplay } from '../utils/decimal';
import { externalEmissionGasesLabel, externalEmissionLabel } from '../utils/externalEmission';
import { SSBJ_PREVIEW_KEYS } from '../utils/previewTarget';
import {
  SsbjPreviewChangedMark,
  isSsbjPreviewChanged,
  ssbjPreviewTargetClassName,
  ssbjPreviewTargetProps,
  type SsbjPreviewInteraction,
} from './SsbjPreviewTarget.client';

// OGT の採用値が基準別の値を持つ版では、Scope 2 も同じ基準の CO2 を DB が止めている。持たない版（基準別の値を取り込む前）は、
// Scope 2 を止めていなかったので、注記をその時の決まりのままにする。
const SOURCE_NOTE_WITH_BASIS =
  '出典: 外部算定値（OGT の算定値ではない）。OGT の採用値に含まれる CO2（Scope 2 は同じ基準の値）を含まない。Scope 2 は基準ごとの値で、OGT の基準の区別のない値とは足し合わせない。単位は t-CO2e。';
const SOURCE_NOTE_WITHOUT_BASIS =
  '出典: 外部算定値（OGT の算定値ではない）。Scope 1・Scope 3 では、OGT の採用値に含まれる CO2 を含まない。Scope 2 は基準ごとの値で、OGT の採用値（基準不明）とは足し合わせない。単位は t-CO2e。';

/** items が undefined は「この版に外部算定値の項目が無い」。scope2WithBasis は、OGT の採用値が Scope 2 の基準別の値を持つか。 */
export const SsbjPreviewExternalEmissions = ({ items, showInternalNotes, scope2WithBasis, interaction }: {
  items: SsbjExternalEmissionSnapshot[] | undefined;
  showInternalNotes: boolean;
  scope2WithBasis: boolean;
  interaction?: SsbjPreviewInteraction;
}) => {
  // 外部算定値の項目を足す前の保存版にはキーが無い（ほかのセクションと同じく「この版には含まれていません」と出す）。
  if (items === undefined) return <p className="m-0 text-sm text-text-muted">この版には含まれていません。</p>;
  if (items.length === 0) {
    return <p className="m-0 text-sm text-text-muted">外部で算定した排出量は採用していません。</p>;
  }
  return (
    <div className="flex flex-col gap-2" data-testid="ssbj-preview-external-emissions">
      <p className="m-0 text-xs text-text-muted">
        {scope2WithBasis ? SOURCE_NOTE_WITH_BASIS : SOURCE_NOTE_WITHOUT_BASIS}
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>区分</TableHead>
            <TableHead>対象ガス</TableHead>
            <TableHead className="text-right">排出量</TableHead>
            <TableHead>期間</TableHead>
            {showInternalNotes && <TableHead>出典の詳細（内部記録・開示しない）</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map(item => {
            const key = SSBJ_PREVIEW_KEYS.external(item.id);
            return (
            <TableRow
              key={item.id}
              {...(interaction && ssbjPreviewTargetProps(interaction, key, `外部算定値 ${externalEmissionLabel(item)}`))}
              className={interaction && ssbjPreviewTargetClassName({
                changed: isSsbjPreviewChanged(interaction, key),
                active: interaction.activeKey === key,
                row: true,
              })}
            >
              <TableCell className="whitespace-normal font-medium">
                {externalEmissionLabel(item)}
                <SsbjPreviewChangedMark interaction={interaction} changedKey={key} />
              </TableCell>
              <TableCell>{externalEmissionGasesLabel(item.gases)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatDecimalForDisplay(item.value)} {item.unit}</TableCell>
              <TableCell>{item.period.startDate} 〜 {item.period.endDate}</TableCell>
              {showInternalNotes && (
                <TableCell className="whitespace-normal text-xs text-text-muted">
                  <span className="block">算定: {item.calculatedBy}</span>
                  <span className="block">方法: {item.calculationMethod}</span>
                  <span className="block">根拠文書: {item.evidenceTitle ?? '（見つかりません）'}</span>
                  <span className="block">確認: {item.confirmedByName ?? '不明な利用者'}（{formatDateTime(item.confirmedAt)}）</span>
                  {item.internalNote && <span className="block">内部メモ: {item.internalNote}</span>}
                </TableCell>
              )}
            </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
};
