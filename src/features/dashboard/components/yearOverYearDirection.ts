// 前年比のピルで、増減の向きを読み上げに伝える言葉。
// 画面では矢印（↓・↑、aria-hidden）と色で向きを見せているが、読み上げでは数字（絶対値）しか読まれず、
// 増えたのか減ったのかが伝わらないため、.sr-only で添える。KPI カードと上位拠点の表で同じ言葉にそろえる。
export const YEAR_OVER_YEAR_DIRECTION_LABEL = {
  decrease: '削減',
  increase: '増加',
} as const;
