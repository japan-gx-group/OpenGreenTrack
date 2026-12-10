// SSBJ の画面で上に固定する部分（上のバー・レポートの中の画面のタブ）の高さを、画面の中の部品に渡す CSS 変数。
// 値は hooks/useSsbjStickyTop.ts が測って document.documentElement に置く（固定しない md 未満では 0px。SSBJ 以外の画面では置かない）。
// 変数が無いとき（単体で描いたとき・SSBJ 以外の画面）は 0px として使う。

/** 上のバー（パンくず）の高さ。タブを上のバーのすぐ下に固定するのに使う。 */
export const SSBJ_TOP_BAR_HEIGHT_VAR = '--ssbj-top-bar-height';

/** 上のバー＋タブの高さ。中の sticky（判断の帯・右のプレビュー）の top と、移ったときの余白に使う。 */
export const SSBJ_STICKY_TOP_VAR = '--ssbj-sticky-top';

/**
 * 項目へ移ったとき（scrollIntoView・目次のリンク）に、固定した部分に隠れず、そのすぐ下に 16px 空けて来るようにする scroll-margin-top。
 * Tailwind がクラス名を拾えるよう、文字列のまま書く（変数名は SSBJ_STICKY_TOP_VAR と同じ）。
 */
export const SSBJ_STICKY_SCROLL_MARGIN = 'scroll-mt-[calc(var(--ssbj-sticky-top,0px)+16px)]';
