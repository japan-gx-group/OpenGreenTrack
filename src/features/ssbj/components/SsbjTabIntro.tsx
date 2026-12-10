// レポートの中の画面（タブ）の頭に出す、同じ形の短い説明（表示のみ）。
// 「このタブで記入すること」「先に要るもの」（無ければ出さない）「終わったら」の 3 つを並べる。
// 文は utils/reportContents.ts に画面ごとに置く（概要は SSBJ_REPORT_OVERVIEW_INTRO）。
// 画面ごとの注意書き（二重計上の説明・判断はソフトが決めないことなど）は、この部品には入れず、画面の中に残す。

import { ssbjTabIntro } from '../utils/reportContents';

interface SsbjTabIntroProps {
  /** レポートの中の画面のパス（SSBJ_REPORT_CONTENTS の path。概要は ''）。 */
  path: string;
}

const Row = ({ label, text }: { label: string; text: string }) => (
  <p className="m-0 flex flex-col gap-0.5 sm:flex-row sm:gap-4">
    <span className="shrink-0 text-xs font-semibold text-text-muted sm:w-40 sm:pt-0.5">{label}</span>
    <span>{text}</span>
  </p>
);

export const SsbjTabIntro = ({ path }: SsbjTabIntroProps) => {
  const intro = ssbjTabIntro(path);
  if (!intro) return null;
  return (
    <section aria-label="このタブの説明" data-testid="ssbj-tab-intro" className="rounded-lg border border-border bg-card px-4 py-3 text-sm">
      <div className="flex flex-col gap-1.5">
        <Row label="このタブで記入すること" text={intro.task} />
        {intro.prerequisite && <Row label="先に要るもの" text={intro.prerequisite} />}
        <Row label="終わったら" text={intro.next} />
      </div>
    </section>
  );
};
