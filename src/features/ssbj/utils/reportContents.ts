// SSBJ レポートの中の画面の一覧。詳細画面の「レポートの内容」（SsbjReportContentsNav）と、画面の上のタブ（SsbjReportTabs）が使う。
// 入力画面を足した機能は SSBJ_REPORT_CONTENTS に 1 行追加する。
// 各画面の頭に出す説明（SsbjTabIntro）の文も、ここに画面ごとに置く（概要は SSBJ_REPORT_OVERVIEW_INTRO）。

/** タブの頭に出す説明（SsbjTabIntro）。どの画面も同じ 3 つの欄で書く。 */
export type SsbjTabIntroText = {
  /** このタブで記入すること（記入するものが無い画面は、何を確かめるか）。 */
  task: string;
  /** 先に要るもの。無ければ省く（欄を出さない）。 */
  prerequisite?: string;
  /** 終わったら（次にすること）。 */
  next: string;
};

export type SsbjReportContent = {
  /** /ssbj/[reportId]/ の下のパス。 */
  path: string;
  label: string;
  /** タブに出す短い名前。 */
  tabLabel: string;
  description: string;
  /** 閲覧者（作業中の内容を見られない）にも出すか。 */
  viewer?: boolean;
  /** 画面の頭に出す説明。 */
  intro: SsbjTabIntroText;
};

// viewer = 閲覧者（作業中の内容を見られない）にも出すか。承認した保存版を見る画面だけ。
export const SSBJ_REPORT_CONTENTS: readonly SsbjReportContent[] = [
  {
    path: 'narratives',
    label: 'ガバナンス・戦略等の文章',
    tabLabel: '文章',
    description: 'ガバナンス・戦略・リスク管理・指標及び目標の文章を、要求項目と記載ガイドを見ながら書きます。',
    intro: {
      task: 'SSBJ の開示要求の一覧（試行版）の項目ごとに、開示する文章を書きます。1 つの文章で、一般開示基準と気候関連開示基準の同じ趣旨の要求にまとめて答えます。',
      next: '「保存して次へ」で、まだ済んでいない次の項目に進めます。書き終えたら、判断のタブで該当性・重要性を付け、根拠のタブで根拠文書を付けます。変更は作業中の内容です。版として残すには「保存版を作成」を押します。',
    },
  },
  {
    path: 'risks',
    label: 'リスク・機会',
    tabLabel: 'リスク・機会',
    description: 'リスク・機会（種類・説明・時間軸・関連する章や項目）と、時間軸の定義を記録します。',
    intro: {
      task: 'レポートとしての時間軸（短期・中期・長期）の定義と、リスク・機会（種類・説明・時間軸・関連する項目）を記録します。',
      prerequisite: '業種から候補を出すには、概要の基本情報で業種（SICS）を選んでおきます。',
      next: '登録した内容は、プレビューの「戦略」に出ます。判断のタブでは、リスク・機会に関連する要求に絞り込んで判断を付けられます。',
    },
  },
  {
    path: 'judgements',
    label: '該当性・重要性の判断',
    tabLabel: '判断',
    description: '要求ごとに、該当するか・重要性があるか・記載しない場合の理由（経過措置など）を記録します。',
    intro: {
      task: 'SSBJ の開示要求の一覧（試行版）の要求ごとに、自社に該当するか、重要性があるか、記載しない場合はその理由を記録します。',
      next: '記載しない要求は「詳細」で理由と開示する説明を書きます。済んだら、概要の「状態と承認」の点検表で、文章との食い違いを確かめます。変更は作業中の内容です。版として残すには「保存版を作成」を押します。',
    },
  },
  {
    path: 'ghg',
    label: 'GHG排出量の候補値',
    tabLabel: 'GHG',
    description: 'OGTのScope別・カテゴリ別の値と算定条件を確認し、レポートに採用します。',
    intro: {
      task: 'OGT で算定した Scope 別・カテゴリ別の値と算定条件を確かめ、レポートに採用します。OGT の削減目標も一緒に採用します。',
      prerequisite: 'OGT で、このレポートの年度の活動量を登録し、算定を済ませておきます。',
      next: '採用した値は、OGT で算定し直しても自動では変わりません。値が変わったら、この画面で採用し直します。OGT で算定できない排出量は、外部算定値のタブで登録します。',
    },
  },
  {
    path: 'external',
    label: '外部で算定した排出量',
    tabLabel: '外部算定値',
    description: 'OGT で算定できない排出量（CO2 以外のガスなど）を、出典・根拠文書・確認者を付けて採用します。',
    intro: {
      task: 'OGT で算定できない排出量（CO2 以外のガス、対応していない排出源、子会社から届いた値など）を、出典と確認者を付けて登録します。',
      prerequisite: '根拠のタブで、算定の資料を根拠文書として登録しておきます（外部算定値には根拠文書が要ります）。',
      next: 'プレビューで、OGT の値と分けて「出典: 外部算定値」と出ていることを確かめます。',
    },
  },
  {
    path: 'evidence',
    label: '根拠文書・主管部署',
    tabLabel: '根拠',
    description: '項目ごとの資料名、参照位置、主管部署を記録します。',
    intro: {
      task: '文章の項目ごとに、根拠になる資料（資料名・参照位置・主管部署）と、開示する参照文を記録します。ファイルを選ぶと、照合に使う SHA-256 も記録します。',
      next: '入力済みの文章すべてに根拠文書が付くと、根拠のタブの数がそろいます。外部算定値を登録するときは、ここで登録した資料から根拠を選びます。',
    },
  },
  {
    path: 'preview',
    viewer: true,
    label: 'プレビュー',
    tabLabel: 'プレビュー',
    description: '作業中の内容または保存版を、レポートの形で確認し、印刷・PDFとして保存します。',
    intro: {
      task: '記入するものはありません。作業中の内容か保存版を選んで、レポートの形で確かめます。',
      next: '「印刷・PDFとして保存」で、印刷・PDF にできます。直すところは、各タブで書き直します。',
    },
  },
  {
    path: 'versions',
    viewer: true,
    label: '保存履歴と出力',
    tabLabel: '保存履歴',
    description: '保存版の内容の確認、過去の版への復元、CSV・Excel の出力を行います。',
    intro: {
      task: '保存版の内容を確かめ、CSV・Excel で出力します。ロールによっては、保存版の作成、版どうしの比較、証跡一式の出力、過去の版の内容への復元もここで行います。',
      prerequisite: '確かめる・出力するには保存版が要ります（この画面か概要の「保存版を作成」で作ります）。',
      next: 'レビューを依頼するときは、概要の「状態と承認」から依頼します。',
    },
  },
  {
    path: 'history',
    label: '操作履歴',
    tabLabel: '操作履歴',
    description: '誰がいつ何をしたか（作成・更新・承認・出力など）を確認し、CSV・Excel で出力します。',
    intro: {
      task: '記入するものはありません。このレポートで、誰がいつ何をしたか（データの作成・更新・削除、状態の変更、保存版の作成・復元、ファイルの出力）を確かめます。',
      next: '残しておく必要があれば、CSV・Excel で出力します（出力したことも記録されます）。',
    },
  },
];

/** 概要（詳細画面。path = ''）の頭に出す説明。 */
export const SSBJ_REPORT_OVERVIEW_INTRO: SsbjTabIntroText = {
  task: 'レポートの基本情報（名前・期間・報告範囲・業種など）を確かめ、レポートの状態（作成中・レビュー中・承認済み）を進めます。',
  next: '各タブの入力が済んだら、「保存版を作成」で版を残し、「状態と承認」からレビューを依頼します。',
};

/** レポートの中の画面（path = '' は概要）の頭に出す説明。知らない画面なら null。 */
export const ssbjTabIntro = (path: string): SsbjTabIntroText | null =>
  path === '' ? SSBJ_REPORT_OVERVIEW_INTRO : SSBJ_REPORT_CONTENTS.find(content => content.path === path)?.intro ?? null;

/** 画面の上のタブの並び。先頭は詳細画面（path = ''）。workingAccess = false（閲覧者）のときは閲覧できる画面だけ。 */
export const ssbjReportTabs = (workingAccess: boolean): { path: string; label: string }[] => [
  { path: '', label: '概要' },
  ...SSBJ_REPORT_CONTENTS
    .filter(content => workingAccess || content.viewer)
    .map(content => ({ path: content.path, label: content.tabLabel })),
];

/** レポートの中の画面の URL（path = '' は詳細画面）。 */
export const ssbjReportPath = (reportId: string, path: string): string =>
  `/ssbj/${encodeURIComponent(reportId)}${path ? `/${path}` : ''}`;
