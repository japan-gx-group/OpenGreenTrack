// プレビュー（T12）の「温室効果ガス排出」欄（表示のみ）。レポートに採用した OGT の値（sections.ghg）を描く。
// 未算定は 0 にせず「未算定」と出す。サプライヤー別の値は参考値として分けて出し、合計には足さない（docs/ssbj-spec.md §7）。
// changedKeys は 2 画面エディタの右側だけが渡す（直近の保存版から変わった行を、行の背景で示す。欄を押したときの動きは SsbjPreviewDocument）。

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTime } from '@/lib/datetime';
import type { OgtAdoptedValue, SsbjGhgAdoption } from '../types';
import { formatDecimalForDisplay } from '../utils/decimal';
import {
  formatScope2BasisTotal, OGT_DATA_QUALITY_LABELS, ogtMethodLabel, ogtValueKey, ogtValueLabel, scope2BasisTotalsOf,
} from '../utils/ogtValue';
import { SSBJ_PREVIEW_KEYS } from '../utils/previewTarget';

/** 変わった行の背景（SsbjPreviewTarget.client.tsx の表の行と同じ）。 */
const changedRowClass = (changed: boolean): string | undefined => (changed ? 'bg-info-soft hover:bg-info-soft' : undefined);

const ValueRow = ({ value, changed }: { value: OgtAdoptedValue; changed: boolean }) => (
  <TableRow className={changedRowClass(changed)} data-changed={changed || undefined}>
    <TableCell className="whitespace-normal font-medium">{ogtValueLabel(value)}</TableCell>
    <TableCell className="text-right tabular-nums">
      {value.value.state === 'answered' ? `${formatDecimalForDisplay(value.value.value)} ${value.unit}` : '未算定'}
    </TableCell>
    <TableCell>{value.value.state === 'answered' ? OGT_DATA_QUALITY_LABELS[value.dataQuality] : '未算定'}</TableCell>
    <TableCell>{ogtMethodLabel(value)}</TableCell>
  </TableRow>
);

const ValueTable = ({ values, changedKeys }: { values: OgtAdoptedValue[]; changedKeys?: ReadonlySet<string> }) => (
  <Table>
    <TableHeader>
      <TableRow>
        <TableHead>区分</TableHead>
        <TableHead className="text-right">排出量</TableHead>
        <TableHead>算定状態</TableHead>
        <TableHead>採用方式</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {values.map(value => (
        <ValueRow
          key={`${value.scope}-${value.scope3CategoryId ?? 'total'}`}
          value={value}
          changed={changedKeys?.has(SSBJ_PREVIEW_KEYS.ghgValue(ogtValueKey(value))) ?? false}
        />
      ))}
    </TableBody>
  </Table>
);

/** ghg が undefined は「この版に GHG の項目が無い」、null は「採用していない」。 */
export const SsbjPreviewGhg = ({ ghg, changedKeys }: { ghg: SsbjGhgAdoption | null | undefined; changedKeys?: ReadonlySet<string> }) => {
  if (ghg === undefined) {
    return <p className="m-0 text-sm text-text-muted">この版には温室効果ガス排出量の項目が含まれていません。</p>;
  }
  if (ghg === null) {
    return (
      <p className="m-0 text-sm text-text-muted">
        OGT の値はまだ採用されていません（「GHG排出量の候補値」の画面で採用できます）。
      </p>
    );
  }

  const totals = ghg.values.filter(value => value.scope3CategoryId === null);
  const categories = ghg.values.filter(value => value.scope3CategoryId !== null);
  const scope2 = ghg.values.find(value => value.scope === 2);
  const breakdown = scope2?.scope === 2 ? scope2.method.factorTypeBreakdown : null;
  const basisTotals = scope2BasisTotalsOf(ghg.values);
  const breakdownText = breakdown
    ? ` 係数区分の内訳：基礎 ${formatDecimalForDisplay(breakdown.basic)}／調整後 ${formatDecimalForDisplay(breakdown.adjusted)}／区分なし ${formatDecimalForDisplay(breakdown.unclassified)} t-CO2e`
    : '';

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-xs text-text-muted">
        出典: OGT 算定値。OGT から採用した値（採用日時 {formatDateTime(ghg.adoptedAt)}）。集計範囲は組織全体、単位は t-CO2e。
      </p>
      <ValueTable values={totals} changedKeys={changedKeys} />
      {basisTotals && scope2 ? (
        <>
          <h4 className="m-0 text-sm font-bold">Scope 2 の基準別</h4>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>基準</TableHead>
                <TableHead className="text-right">排出量</TableHead>
                <TableHead>算定状態</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {([
                ['ロケーション基準', basisTotals.locationBased],
                ['マーケット基準', basisTotals.marketBased],
                ['うち契約したメニューの係数による分', basisTotals.marketContract],
              ] as const).map(([label, total]) => (
                <TableRow key={label}>
                  <TableCell className="whitespace-normal">{label}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatScope2BasisTotal(total)}</TableCell>
                  {/* 算定状態は Scope 2 全体のもの（基準別の値も、同じ活動量から算定している）。CSV と同じ出し方。 */}
                  <TableCell>{total.state === 'answered' ? OGT_DATA_QUALITY_LABELS[scope2.dataQuality] : '未算定'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="m-0 text-sm text-text-muted">
            上の表の Scope 2 は、温対法の係数区分（基礎 / 調整後）による基準の区別のない値です。
            マーケット基準のうち契約したメニューの係数によらない分は、代替値で補っています。
            「外部で算定した排出量」の Scope 2 は、OGT の値とは別の値です（足し合わせていません）。
            {breakdownText}
          </p>
        </>
      ) : (
        <p className="m-0 text-sm text-text-muted">
          OGT の Scope 2 算定値は、ロケーション基準・マーケット基準の区別がありません（基準不明）。基準ごとの Scope 2 は、「外部で算定した排出量」に示したものだけです。
          {breakdownText}
        </p>
      )}
      <h4 className="m-0 text-sm font-bold">Scope 3 カテゴリ別</h4>
      <ValueTable values={categories} changedKeys={changedKeys} />
      {ghg.supplierReferences.length > 0 && (
        <>
          <h4 className="m-0 text-sm font-bold">サプライヤー別排出量（参考値。Scope 3 の合計には含めない）</h4>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>カテゴリ</TableHead>
                <TableHead>サプライヤー</TableHead>
                <TableHead className="text-right">排出量</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ghg.supplierReferences.map(item => (
                <TableRow
                  key={`${item.supplierId}-${item.scope3CategoryId}`}
                  className={changedRowClass(changedKeys?.has(SSBJ_PREVIEW_KEYS.ghgSupplier(item.scope3CategoryId, item.supplierId)) ?? false)}
                >
                  <TableCell>{item.scope3CategoryId}</TableCell>
                  <TableCell>{item.supplierName}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatDecimalForDisplay(item.emissions)} {item.unit}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </div>
  );
};
