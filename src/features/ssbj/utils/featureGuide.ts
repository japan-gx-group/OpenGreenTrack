// SSBJ の「機能を調べる」（虫眼鏡）の、機能の一覧と探し方の純関数。画面は components/SsbjFeatureSearch.client.tsx。
// 「版を保存する場所と版の変更を見る場所が違う」「どの機能がどこにあるか分からない」を、名前の一部や言い換えで探せるようにする。
// AI も新しいライブラリも使わない。入力と候補の文字の重なりで点数を付けて並べる（ssbjFeatureScore）。
// 機能を足した・場所を変えたときは、SSBJ_FEATURES の行を直す。anchor は移った先の要素の id で、画面の側にも同じ id を付ける
// （付け忘れはテストで確かめる）。

import { normalizeSearchText } from '@/components/ui/searchableSelectFilter';
import { SSBJ_REPORT_CONTENTS, ssbjReportPath } from './reportContents';

/**
 * 機能のある画面。report = レポートの中の画面（path を使う。レポートを開いてから使える）、
 * list = SSBJ レポートの一覧（/ssbj）、roles = SSBJ の権限（/ssbj/roles）。
 */
export type SsbjFeatureArea = 'report' | 'list' | 'roles';

export interface SsbjFeature {
  id: string;
  name: string;
  /** 1 行の説明。 */
  description: string;
  /** 言い換え（利用者が打ちそうな言葉）。名前と同じく、入力全体が含まれれば上位に出す。 */
  keywords: readonly string[];
  area: SsbjFeatureArea;
  /** レポートの中の画面の path（SSBJ_REPORT_CONTENTS の path。概要は ''）。area が report のときだけ使う。 */
  path: string;
  /** 画面の中の場所の名前（場所の表示「保存履歴 › 版を比べる」の後ろ）。画面そのものなら null。 */
  place: string | null;
  /** 画面の中の目印（移った先の要素の id。URL の #… にする）。画面の頭へ移るときは null。 */
  anchor: string | null;
  /** 閲覧者にも出すか。閲覧者が見られる画面（SSBJ_REPORT_CONTENTS の viewer）で、閲覧者も使える機能だけ true。 */
  viewer: boolean;
}

/** 候補として出す数の上限。 */
export const SSBJ_FEATURE_RESULT_LIMIT = 6;

const report = (path: string, place: string | null, anchor: string | null) =>
  ({ area: 'report' as const, path, place, anchor });

// 並びは同点のときの順になる。よく使うものを前に置く。
export const SSBJ_FEATURES: readonly SsbjFeature[] = [
  {
    id: 'version-save',
    name: '保存版を作成',
    description: '今の内容を、あとから書き換えられない版として残します。保存履歴の画面からも作れます。',
    keywords: ['版の固定', '版を固定', '固定', '版を作る', '版を残す', 'スナップショット', '確定', 'バージョン'],
    ...report('', '保存版の作成', 'ssbj-version-save'),
    viewer: false,
  },
  {
    id: 'version-compare',
    name: '版を比べる',
    description: '2 つの保存版を選び、変わった項目だけを並べます。',
    keywords: ['差分', '変更点', '違い', '比較', '前の版', '変わったところ', '見比べる', 'diff'],
    ...report('versions', '版を比べる', 'ssbj-version-compare'),
    viewer: false,
  },
  {
    id: 'version-restore',
    name: '版を元に戻す（復元）',
    description: '作業中の内容を、選んだ保存版の内容に戻します。戻す前の内容は保存版として残ります。',
    keywords: ['復元', '元に戻す', '戻す', 'ロールバック', '巻き戻し', '前の版に戻す', 'やり直し'],
    ...report('versions', '固定版の「その他の操作」', 'ssbj-versions-list'),
    viewer: false,
  },
  {
    id: 'version-copy',
    name: 'この版から新版を作成',
    description: '過去の保存版の内容を、新しい保存版として複製します。作業中の内容は変わりません。',
    keywords: ['複製', 'コピー', '新しい版', '新版', '版を複製'],
    ...report('versions', '固定版の「その他の操作」', 'ssbj-versions-list'),
    viewer: false,
  },
  {
    id: 'version-view',
    name: '保存版の内容を見る',
    description: '保存版の中身を、レポートの形・表・JSON で確かめます。',
    keywords: ['中身', '過去の版', '表で見る', 'JSON', '保存した内容'],
    ...report('versions', '固定版の「内容を見る」', 'ssbj-versions-list'),
    viewer: true,
  },
  {
    id: 'version-export',
    name: 'CSV・Excel の出力',
    description: '保存版の内容を、CSV か Excel のファイルに出力します。',
    keywords: ['CSV', 'Excel', 'エクセル', 'xlsx', 'ダウンロード', '書き出し', 'エクスポート', '出力'],
    ...report('versions', '固定版の「CSVを出力」「Excelを出力」', 'ssbj-versions-list'),
    viewer: true,
  },
  {
    id: 'audit-trail',
    name: '証跡一式の出力',
    description: '開示値・算定明細・係数・根拠・操作履歴をたどれる Excel を、保存版から出します。',
    keywords: ['証跡', '監査', '監査証跡', 'エビデンス', 'トレーサビリティ', '保証', '算定明細', '係数'],
    ...report('versions', '固定版の「証跡一式を出力」', 'ssbj-versions-list'),
    viewer: false,
  },
  {
    id: 'print',
    name: '印刷・PDFとして保存',
    description: '作業中の内容か保存版を、印刷用のタブで開いて印刷・PDF にします。',
    keywords: ['印刷', 'PDF', 'プリント', '紙', '書類'],
    ...report('preview', '印刷・PDFとして保存', 'ssbj-preview-print'),
    viewer: true,
  },
  {
    id: 'preview',
    name: 'プレビュー（作業中・保存版）',
    description: '作業中の内容か保存版を選んで、レポートの形で確かめます。',
    keywords: ['見た目', '完成形', '仕上がり', 'レポートの形', '作業中の内容', '下見'],
    ...report('preview', '表示する内容', 'ssbj-preview-options'),
    viewer: true,
  },
  {
    id: 'internal-notes',
    name: '内部メモを表示',
    description: 'プレビューで、開示しない内部メモ・内部記録も一緒に表示します（印刷・PDF には出しません）。',
    keywords: ['内部メモ', 'メモ', '開示しない', '社内用', '内部記録', '非開示'],
    ...report('preview', '内部メモも表示する', 'ssbj-preview-options'),
    viewer: false,
  },
  {
    id: 'review-request',
    name: 'レビューを依頼',
    description: '承認者を選んで、内容の確認（レビュー）を頼みます。',
    keywords: ['依頼', '承認依頼', '確認を頼む', '提出', '回覧', '承認者'],
    ...report('', '状態と承認', 'ssbj-report-status'),
    viewer: false,
  },
  {
    id: 'approve',
    name: '承認・差戻し',
    description: 'レビュー中のレポートを承認するか、理由を付けて作成中に戻します（承認担当・管理者）。',
    keywords: ['承認', '差戻し', '差し戻し', '却下', '決裁', 'OK'],
    ...report('', '状態と承認', 'ssbj-report-status'),
    viewer: false,
  },
  {
    id: 'reopen-reason',
    name: '差し戻しの理由を見る',
    description: '差し戻されたときの理由・誰が・いつを確かめます。差し戻されている間は、画面の上の帯にも出ます。',
    keywords: ['差戻しの理由', '差し戻された', '戻された', '理由', 'コメント', '指摘'],
    ...report('', '画面の上の帯', 'ssbj-reopen-notice'),
    viewer: false,
  },
  {
    id: 'review-checklist',
    name: '依頼の前の点検',
    description: 'レビューを頼む前に、抜けや、判断と文章の食い違いを点検表で確かめます。',
    keywords: ['点検', 'チェック', 'チェックリスト', '抜け', '漏れ', '食い違い', '矛盾'],
    ...report('', '状態と承認 › 点検表', 'ssbj-report-status'),
    viewer: false,
  },
  {
    id: 'progress',
    name: '進み具合と次にやること',
    description: '文章・判断・根拠がどこまで済んだかと、次にやることを確かめます。',
    keywords: ['進捗', '次にやること', '残り', 'やること', '何をすれば', 'TODO', '次'],
    ...report('', 'レポートの内容', 'ssbj-report-contents'),
    viewer: false,
  },
  {
    id: 'basic-info',
    name: '基本情報を編集',
    description: 'レポート名・期間・報告範囲・業種・親会社などの基本情報を直します。',
    keywords: ['基本情報', 'レポート名', '名前', '期間', '報告範囲', '業種', '親会社', '測定アプローチ'],
    ...report('', '基本情報', 'ssbj-basic-info'),
    viewer: false,
  },
  {
    id: 'narratives',
    name: '文章を書く',
    description: 'ガバナンス・戦略・リスク管理・指標及び目標の文章を、項目ごとに書きます。',
    keywords: ['文章', '記載', '本文', 'ガバナンス', '戦略', '指標', '書く', 'ナラティブ'],
    ...report('narratives', null, null),
    viewer: false,
  },
  {
    id: 'template-choices',
    name: '選択肢から下書き',
    description: '文章の項目で、選択肢を選んで下書きを作り、本文に入れます。',
    keywords: ['テンプレート', 'ひな形', '雛形', '穴埋め', '例文', '下書き', '選択式'],
    ...report('narratives', '各項目の「編集」', null),
    viewer: false,
  },
  {
    id: 'save-and-next',
    name: '保存して次へ',
    description: '文章の項目を保存し、まだ済んでいない次の項目の編集を開きます（判断の「詳細」にもあります）。',
    keywords: ['次の項目', '続けて', '連続', '次へ'],
    ...report('narratives', '各項目の「保存して次へ」', null),
    viewer: false,
  },
  {
    id: 'judgement',
    name: '判断を付ける',
    description: '要求ごとに、該当するか・重要性があるか・記載しない理由を記録します。',
    keywords: ['該当性', '重要性', '判断', '該当', '非該当', 'マテリアリティ', '記載しない理由', '経過措置', '省略'],
    ...report('judgements', null, null),
    viewer: false,
  },
  {
    id: 'judgement-bulk',
    name: '判断をまとめて付ける',
    description: '一覧で複数の要求を選び、該当性・重要性をまとめて付けます。',
    keywords: ['一括', 'まとめて', '一括入力', '一括変更', '複数'],
    ...report('judgements', '件数・絞り込みの帯', null),
    viewer: false,
  },
  {
    id: 'risk',
    name: 'リスク・機会を登録',
    description: 'リスク・機会の種類・説明・時間軸・関連する項目を記録します。',
    keywords: ['リスク', '機会', '物理的リスク', '移行リスク', '追加'],
    ...report('risks', '登録済みのリスク・機会', 'ssbj-risks-list'),
    viewer: false,
  },
  {
    id: 'risk-candidates',
    name: '業種から候補',
    description: '基本情報の業種（SICS）から、リスク・機会の候補を出して採用・除外します。',
    keywords: ['業種', 'SICS', '候補', 'おすすめ', '提案', '産業別'],
    ...report('risks', '業種から出した候補', 'ssbj-risk-candidates'),
    viewer: false,
  },
  {
    id: 'time-horizons',
    name: '時間軸の定義',
    description: 'レポートとしての短期・中期・長期の定義と、計画期間との関係を記録します。',
    keywords: ['短期', '中期', '長期', '時間軸', '計画期間'],
    ...report('risks', '時間軸の定義', 'ssbj-time-horizons'),
    viewer: false,
  },
  {
    id: 'ogt-adoption',
    name: 'OGT の値を採用',
    description: 'OGT で算定した Scope 別・カテゴリ別の排出量を、レポートに採用します。',
    keywords: ['GHG', '排出量', 'Scope', 'スコープ', '算定値', 'CO2', '取り込み', '反映', '採用'],
    ...report('ghg', 'レポートへの採用', 'ssbj-ogt-adoption'),
    viewer: false,
  },
  {
    id: 'reduction-target',
    name: '削減目標の採用',
    description: 'OGT で設定した削減目標を、Scope 別の値と一緒にレポートの「目標」に入れます。',
    keywords: ['削減目標', '目標', '基準年度', 'ネットゼロ', '削減'],
    ...report('ghg', 'OGT の削減目標', 'ssbj-reduction-target'),
    viewer: false,
  },
  {
    id: 'external',
    name: '外部算定値を登録',
    description: 'OGT で算定できない排出量（CO2 以外のガス、子会社の値など）を、出典と確認者を付けて登録します。',
    keywords: ['外部', '外部算定', 'CO2以外', 'メタン', 'フロン', '子会社', '他社', 'ガス'],
    ...report('external', '登録済みの外部算定値', 'ssbj-external-list'),
    viewer: false,
  },
  {
    id: 'evidence',
    name: '根拠文書を登録',
    description: '項目ごとの資料名・参照位置・主管部署と、開示する参照文を記録します。',
    keywords: ['根拠', '資料', 'エビデンス', '主管部署', '参照', '出典', '添付'],
    ...report('evidence', '登録済みの根拠文書', 'ssbj-evidence-list'),
    viewer: false,
  },
  {
    id: 'file-verify',
    name: 'ファイルの照合（SHA-256）',
    description: '手元のファイルが、根拠文書に記録したファイルと同じかを確かめます。',
    keywords: ['照合', 'ハッシュ', 'SHA-256', 'SHA256', '改ざん', '同じファイル', 'チェックサム', '検証'],
    ...report('evidence', '根拠文書の「照合」', 'ssbj-evidence-list'),
    viewer: false,
  },
  {
    id: 'audit-logs',
    name: '操作履歴を見る・出力',
    description: '誰がいつ何をしたかを確かめ、CSV・Excel で出力します。',
    keywords: ['操作履歴', 'ログ', '監査ログ', '変更履歴', '誰が', '記録'],
    ...report('history', null, null),
    viewer: false,
  },
  {
    id: 'unsaved',
    name: '未保存のまま離れたとき',
    description: '文章・判断を保存しないまま画面を離れようとすると、確かめる画面が出ます。「編集に戻る」で書き続けられます。',
    keywords: ['未保存', '保存し忘れ', '消えた', '離れる', '破棄', '編集に戻る'],
    ...report('narratives', null, null),
    viewer: false,
  },
  {
    id: 'report-create',
    name: '新しいレポートを作成',
    description: '選んでいる年度の SSBJ レポートを作ります（入力担当・管理者）。',
    keywords: ['新規作成', '新規', '新しいレポート', '作成', '年度'],
    area: 'list',
    path: '',
    place: '新規作成',
    anchor: 'ssbj-report-create',
    viewer: false,
  },
  {
    id: 'roles',
    name: 'SSBJ の権限（ロール）',
    description: '利用者ごとに、SSBJ レポートでできること（管理者・入力担当・承認担当・閲覧者）を確かめます。',
    keywords: ['権限', 'ロール', '役割', '承認担当', '入力担当', '閲覧者', '管理者', 'アクセス'],
    area: 'roles',
    path: '',
    place: null,
    anchor: null,
    viewer: true,
  },
];

/** 入力が空のときに出す「よく使う機能」（この順）。足りない分は一覧の順で埋める。 */
export const SSBJ_POPULAR_FEATURE_IDS: readonly string[] = [
  'version-save', 'version-compare', 'progress', 'review-request', 'print', 'version-export',
];

/**
 * 文字の重なりを数える単位。漢字は 1 文字ずつ、カタカナと英数はひと続きの語で数える
 * （カタカナ・英数を 1 文字ずつにすると、「レビュー」の「レ」が「レポート」に当たるなど、関係の無い候補が増えるため）。
 * ひらがな・記号・空白は数えない。同じ単位は 1 回だけ数える。
 */
export const ssbjSearchUnits = (text: string): string[] => {
  const units = normalizeSearchText(text).match(/\p{Script=Han}|\p{Script=Katakana}[\p{Script=Katakana}ー]*|[a-z0-9]+/gu) ?? [];
  return [...new Set(units)];
};

/** 名前か言い換えに、入力全体が含まれるときの点（大）。 */
const NAME_SCORE = 100;
/** 名前そのものに含まれるときに足す点（同じ「大」の中で、言い換えだけで当たる候補より前に出す）。 */
const NAME_BONUS = 10;
/** 説明に、入力全体が含まれるときの点（中）。 */
const DESCRIPTION_SCORE = 40;
/** 入力の単位がすべて候補に含まれるときの点（割合を掛ける）。 */
const UNIT_SCORE = 30;

/**
 * 入力に対する候補の点数（0 は候補に出さない）。入力と候補の文字は normalizeSearchText（NFKC・小文字）でそろえる。
 * - 名前か言い換えに入力全体が含まれる: 大（名前そのものに含まれれば少し足す）
 * - 説明に入力全体が含まれる: 中
 * - 入力の漢字・カタカナ・英数（ssbjSearchUnits）のうち、候補（名前＋言い換え＋説明）に含まれるものの割合
 * 入力全体が含まれず、単位が 1 つも当たらない候補は出さない。ひらがなだけの入力には単位が無いので、単位の点は付かない
 * （入力全体が含まれるときだけ出す。ひらがな 1 文字では出さない）。
 */
export const ssbjFeatureScore = (feature: SsbjFeature, query: string): number => {
  const keyword = normalizeSearchText(query.trim());
  if (!keyword) return 0;
  const name = normalizeSearchText(feature.name);
  const keywords = feature.keywords.map(normalizeSearchText);
  const description = normalizeSearchText(feature.description);
  const units = ssbjSearchUnits(keyword);
  const wholeMatches = units.length > 0 || [...keyword].length >= 2;

  let score = 0;
  if (wholeMatches && (name.includes(keyword) || keywords.some(word => word.includes(keyword)))) score += NAME_SCORE;
  if (wholeMatches && name.includes(keyword)) score += NAME_BONUS;
  if (wholeMatches && description.includes(keyword)) score += DESCRIPTION_SCORE;
  if (units.length > 0) {
    const haystack = [name, ...keywords, description].join('\n');
    const hits = units.filter(unit => haystack.includes(unit)).length;
    score += (UNIT_SCORE * hits) / units.length;
  }
  return score;
};

export interface SsbjFeatureSearchOptions {
  /** 作業中の内容を見られるか。false（閲覧者・ロールが分からない間）は、閲覧者に出す機能だけを出す。 */
  workingAccess: boolean;
  /** レポートを開いているか。false（一覧から開いた）のとき、入力が空なら一覧でできることを先に出す。 */
  inReport: boolean;
}

/**
 * 入力に合う機能を、点数の高い順に最大 SSBJ_FEATURE_RESULT_LIMIT 件（同点は一覧の順）。
 * 入力が空なら「よく使う機能」を出す。
 */
export const searchSsbjFeatures = (query: string, { workingAccess, inReport }: SsbjFeatureSearchOptions): SsbjFeature[] => {
  const shown = SSBJ_FEATURES.filter(feature => workingAccess || feature.viewer);
  if (!normalizeSearchText(query.trim())) {
    const popular = SSBJ_POPULAR_FEATURE_IDS
      .map(id => shown.find(feature => feature.id === id))
      .filter((feature): feature is SsbjFeature => !!feature);
    const outside = inReport ? [] : shown.filter(feature => feature.area !== 'report');
    const ordered = [...outside, ...popular, ...shown];
    return ordered.filter((feature, index) => ordered.indexOf(feature) === index).slice(0, SSBJ_FEATURE_RESULT_LIMIT);
  }
  return shown
    .map((feature, index) => ({ feature, index, score: ssbjFeatureScore(feature, query) }))
    .filter(entry => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, SSBJ_FEATURE_RESULT_LIMIT)
    .map(entry => entry.feature);
};

/** 画面の名前（タブの名前。概要は「概要」）。 */
const screenLabel = (feature: SsbjFeature): string => {
  if (feature.area === 'list') return 'SSBJレポートの一覧';
  if (feature.area === 'roles') return 'SSBJ の権限';
  if (feature.path === '') return '概要';
  return SSBJ_REPORT_CONTENTS.find(content => content.path === feature.path)?.tabLabel ?? '';
};

/** 機能の場所の表示（例「保存履歴 › 版を比べる」）。 */
export const ssbjFeatureLocation = (feature: SsbjFeature): string =>
  [screenLabel(feature), feature.place].filter(Boolean).join(' › ');

/**
 * 機能へ移る URL（目印があれば #目印 を付ける）。レポートの中の機能は、レポートを開いていない（reportId = null）と移れないので null。
 */
export const ssbjFeatureHref = (feature: SsbjFeature, reportId: string | null): string | null => {
  const hash = feature.anchor ? `#${feature.anchor}` : '';
  if (feature.area === 'list') return `/ssbj${hash}`;
  if (feature.area === 'roles') return `/ssbj/roles${hash}`;
  return reportId ? `${ssbjReportPath(reportId, feature.path)}${hash}` : null;
};
