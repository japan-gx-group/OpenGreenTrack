'use client';

// 目盛りの桁数が増えても左端が欠けない Y 軸。recharts のグラフの中で YAxis の代わりに使う。
// recharts の width="auto" は最小の幅を持たず、短い目盛りでは軸が細くなってグラフの位置がずれる。
// そのため、固定幅に収まる長さの間は固定幅のままにし、超えたときだけ "auto" にする。

import { YAxis, usePlotArea, useYAxisInverseScale } from 'recharts';

/** 目盛りが短いときの軸の幅（px）。12px の文字で「999,999」までが欠けずに収まる。 */
const FIXED_WIDTH = 60;
const FIXED_WIDTH_MAX_LABEL_LENGTH = '999,999'.length;

export interface AutoWidthYAxisProps {
  tick: { fontSize: number; fill: string };
  tickFormatter: (value: number) => string;
}

export const AutoWidthYAxis = ({ tick, tickFormatter }: AutoWidthYAxisProps) => {
  // 目盛りの両端の値を、描画領域の上端・下端の位置から求める（データの最大値ではなく、きりのよい数に揃えたあとの値になる）。
  // useYAxisTicks は使わない。開発時の Strict Mode では、データが変わるまで undefined のままになり、幅が広がらないため。
  const plotArea = usePlotArea();
  const valueAt = useYAxisInverseScale();
  const edgeValues = plotArea && valueAt ? [valueAt(plotArea.y), valueAt(plotArea.y + plotArea.height)] : [];
  const needsMoreWidth = edgeValues.some(
    (value) => typeof value === 'number' && tickFormatter(value).length > FIXED_WIDTH_MAX_LABEL_LENGTH,
  );

  return (
    <YAxis
      axisLine={false}
      tickLine={false}
      tick={tick}
      width={needsMoreWidth ? 'auto' : FIXED_WIDTH}
      tickFormatter={tickFormatter}
    />
  );
};
