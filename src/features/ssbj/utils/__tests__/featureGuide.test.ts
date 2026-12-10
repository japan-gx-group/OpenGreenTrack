import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SSBJ_FEATURE_RESULT_LIMIT,
  SSBJ_FEATURES,
  SSBJ_POPULAR_FEATURE_IDS,
  searchSsbjFeatures,
  ssbjFeatureHref,
  ssbjFeatureLocation,
  ssbjFeatureScore,
  ssbjSearchUnits,
  type SsbjFeature,
} from '../featureGuide';
import { SSBJ_REPORT_CONTENTS } from '../reportContents';

// SSBJ の「機能を調べる」の機能の一覧と探し方: 一覧の形、言い換え・漢字の重なりで期待の候補が上位に出ること、
// ひらがなだけの入力に漢字の点が付かないこと、閲覧者に閲覧できない画面の機能を出さないこと、移る先の URL と場所の表示を検証する。

const EDITOR = { workingAccess: true, inReport: true };
const VIEWER = { workingAccess: false, inReport: true };
const ids = (features: SsbjFeature[]) => features.map(feature => feature.id);
const top = (query: string) => searchSsbjFeatures(query, EDITOR)[0]?.id;

/** 閲覧者が見られるレポートの中の画面（概要と SSBJ_REPORT_CONTENTS の viewer）。 */
const VIEWER_PATHS = new Set(['', ...SSBJ_REPORT_CONTENTS.filter(content => content.viewer).map(content => content.path)]);

describe('SSBJ_FEATURES（機能の一覧）', () => {
  it('25〜35 件で、id が重ならず、名前・説明・言い換えがある', () => {
    expect(SSBJ_FEATURES.length).toBeGreaterThanOrEqual(25);
    expect(SSBJ_FEATURES.length).toBeLessThanOrEqual(35);
    expect(new Set(ids([...SSBJ_FEATURES])).size).toBe(SSBJ_FEATURES.length);
    for (const feature of SSBJ_FEATURES) {
      expect(feature.name).not.toBe('');
      expect(feature.description).not.toBe('');
      expect(feature.keywords.length).toBeGreaterThan(0);
    }
  });

  it('利用者が探しそうな機能をそろえている', () => {
    const names = SSBJ_FEATURES.map(feature => feature.name);
    for (const name of [
      '保存版を作成', '版を比べる', '版を元に戻す（復元）', 'この版から新版を作成', 'CSV・Excel の出力', '証跡一式の出力',
      '印刷・PDFとして保存', 'プレビュー（作業中・保存版）', '内部メモを表示', 'レビューを依頼', '承認・差戻し', '差し戻しの理由を見る',
      '依頼の前の点検', '進み具合と次にやること', '文章を書く', '選択肢から下書き', '保存して次へ', '判断を付ける', '判断をまとめて付ける',
      'リスク・機会を登録', '業種から候補', '時間軸の定義', 'OGT の値を採用', '削減目標の採用', '外部算定値を登録', '根拠文書を登録',
      'ファイルの照合（SHA-256）', '操作履歴を見る・出力', 'SSBJ の権限（ロール）', '未保存のまま離れたとき', '新しいレポートを作成',
    ]) {
      expect(names).toContain(name);
    }
  });

  it('レポートの中の機能の path は、レポートの中の画面（概要は \'\'）', () => {
    const paths = new Set(['', ...SSBJ_REPORT_CONTENTS.map(content => content.path)]);
    for (const feature of SSBJ_FEATURES.filter(item => item.area === 'report')) {
      expect(paths.has(feature.path), feature.id).toBe(true);
    }
  });

  it('閲覧者に出す機能は、閲覧者が見られる画面にある', () => {
    for (const feature of SSBJ_FEATURES.filter(item => item.viewer && item.area === 'report')) {
      expect(VIEWER_PATHS.has(feature.path), feature.id).toBe(true);
    }
  });

  it('目印（anchor）には、画面の側に同じ id の要素がある', () => {
    const dir = path.join(process.cwd(), 'src/features/ssbj/components');
    const sources = readdirSync(dir)
      .filter(name => name.endsWith('.tsx'))
      .map(name => readFileSync(path.join(dir, name), 'utf8'))
      .join('\n');
    for (const anchor of new Set(SSBJ_FEATURES.map(feature => feature.anchor).filter((value): value is string => !!value))) {
      expect(sources, anchor).toMatch(new RegExp(`(?<![-\\w])id="${anchor}"`));
    }
  });
});

describe('ssbjSearchUnits（重なりを数える単位）', () => {
  it('漢字は 1 文字ずつ、カタカナ・英数はひと続きの語で数え、ひらがな・記号・空白は数えない', () => {
    expect(ssbjSearchUnits('版の固定')).toEqual(['版', '固', '定']);
    expect(ssbjSearchUnits('レビューを依頼')).toEqual(['レビュー', '依', '頼']);
    expect(ssbjSearchUnits('ＰＤＦ・CSV 出力')).toEqual(['pdf', 'csv', '出', '力']);
    expect(ssbjSearchUnits('ばんをくらべる')).toEqual([]);
  });
});

describe('searchSsbjFeatures（探し方）', () => {
  it('「版の固定」→ 保存版を作成、「差分」→ 版を比べる が先頭に出る', () => {
    expect(top('版の固定')).toBe('version-save');
    expect(top('差分')).toBe('version-compare');
    expect(top('変更点')).toBe('version-compare');
    expect(top('前の版')).toBe('version-compare');
  });

  it('「PDF」（全角・小文字も）→ 印刷・PDF、「ハッシュ」→ ファイルの照合 が先頭に出る', () => {
    expect(top('PDF')).toBe('print');
    expect(top('ｐｄｆ')).toBe('print');
    expect(top('ハッシュ')).toBe('file-verify');
    expect(top('sha256')).toBe('file-verify');
  });

  it('ほかの言い換えでも、期待の機能が先頭に出る', () => {
    expect(top('復元')).toBe('version-restore');
    expect(top('エクセル')).toBe('version-export');
    expect(top('証跡')).toBe('audit-trail');
    expect(ids(searchSsbjFeatures('差し戻し', EDITOR)).slice(0, 2).sort()).toEqual(['approve', 'reopen-reason']);
    expect(top('次にやること')).toBe('progress');
    expect(top('権限')).toBe('roles');
    expect(top('一括')).toBe('judgement-bulk');
    expect(top('テンプレート')).toBe('template-choices');
    expect(top('承認')).toBe('approve');
    expect(top('リスク')).toBe('risk');
    expect(top('出力')).toBe('version-export');
  });

  it('完全に一致しなくても、漢字が重なる候補を出す（重なりの多い順）', () => {
    // 「比較する版」は言い換えに丸ごとは無いが、版・比・較が「版を比べる」の言い換え（比較）と名前に重なる。
    expect(top('比較する版')).toBe('version-compare');
    const results = searchSsbjFeatures('監査の証跡', EDITOR);
    expect(results[0].id).toBe('audit-trail');
  });

  it('漢字・カタカナ・英数が 1 つも当たらない候補は出さない', () => {
    const results = searchSsbjFeatures('版の固定', EDITOR);
    expect(results.length).toBeGreaterThan(0);
    for (const feature of results) {
      const text = [feature.name, ...feature.keywords, feature.description].join('');
      expect(['版', '固', '定'].some(char => text.includes(char)), feature.id).toBe(true);
    }
    expect(searchSsbjFeatures('炎', EDITOR)).toEqual([]);
  });

  it('ひらがなだけの入力では漢字の点が付かない（「ばん」で「版」の機能を出さない）', () => {
    for (const feature of SSBJ_FEATURES) {
      expect(ssbjFeatureScore(feature, 'ばん'), feature.id).toBe(0);
      expect(ssbjFeatureScore(feature, 'ばんをくらべる'), feature.id).toBe(0);
    }
    // ひらがな 1 文字では、説明の文字に含まれていても出さない。
    expect(searchSsbjFeatures('の', EDITOR)).toEqual([]);
  });

  it('点数の高い順に最大 6 件。同点は一覧の順', () => {
    const results = searchSsbjFeatures('版', EDITOR);
    expect(results).toHaveLength(SSBJ_FEATURE_RESULT_LIMIT);
    const scores = results.map(feature => ssbjFeatureScore(feature, '版'));
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
    const order = results.map(feature => SSBJ_FEATURES.indexOf(feature));
    for (let i = 1; i < results.length; i += 1) {
      if (scores[i] === scores[i - 1]) expect(order[i]).toBeGreaterThan(order[i - 1]);
    }
  });

  it('入力が空なら「よく使う機能」を 6 件、決めた順に出す', () => {
    expect(ids(searchSsbjFeatures('', EDITOR))).toEqual([...SSBJ_POPULAR_FEATURE_IDS]);
    expect(ids(searchSsbjFeatures('   ', EDITOR))).toEqual([...SSBJ_POPULAR_FEATURE_IDS]);
  });

  it('一覧から開いた（レポートを選んでいない）ときは、入力が空なら一覧でできることを先に出す', () => {
    const results = ids(searchSsbjFeatures('', { workingAccess: true, inReport: false }));
    expect(results.slice(0, 2)).toEqual(['report-create', 'roles']);
    expect(results).toHaveLength(SSBJ_FEATURE_RESULT_LIMIT);
  });

  it('閲覧者には、閲覧者が見られる画面の機能だけを出す', () => {
    expect(ids(searchSsbjFeatures('差分', VIEWER))).not.toContain('version-compare');
    expect(ids(searchSsbjFeatures('保存版', VIEWER))).not.toContain('version-save');
    expect(top('PDF')).toBe('print');
    expect(searchSsbjFeatures('PDF', VIEWER)[0].id).toBe('print');
    for (const query of ['', '版', '保存', '出力', '承認', '文章', 'リスク', '根拠', '権限', 'メモ']) {
      for (const feature of searchSsbjFeatures(query, VIEWER)) {
        expect(feature.viewer, `${query}: ${feature.id}`).toBe(true);
        if (feature.area === 'report') expect(VIEWER_PATHS.has(feature.path), feature.id).toBe(true);
      }
    }
  });
});

describe('移る先と場所の表示', () => {
  const feature = (id: string) => SSBJ_FEATURES.find(item => item.id === id)!;

  it('場所は「タブの名前 › 画面の中の場所」（概要は「概要」）', () => {
    expect(ssbjFeatureLocation(feature('version-compare'))).toBe('保存履歴 › 版を比べる');
    expect(ssbjFeatureLocation(feature('version-save'))).toBe('概要 › 保存版の作成');
    expect(ssbjFeatureLocation(feature('narratives'))).toBe('文章');
    expect(ssbjFeatureLocation(feature('report-create'))).toBe('SSBJレポートの一覧 › 新規作成');
    expect(ssbjFeatureLocation(feature('roles'))).toBe('SSBJ の権限');
  });

  it('レポートの中の機能は、レポートを開いていれば画面の URL と #目印、開いていなければ移れない', () => {
    expect(ssbjFeatureHref(feature('version-compare'), 'r-1')).toBe('/ssbj/r-1/versions#ssbj-version-compare');
    expect(ssbjFeatureHref(feature('version-save'), 'r-1')).toBe('/ssbj/r-1#ssbj-version-save');
    expect(ssbjFeatureHref(feature('narratives'), 'r-1')).toBe('/ssbj/r-1/narratives');
    expect(ssbjFeatureHref(feature('version-compare'), null)).toBeNull();
  });

  it('一覧でできること（新しいレポート・権限）は、レポートを開いていなくても移れる', () => {
    expect(ssbjFeatureHref(feature('report-create'), null)).toBe('/ssbj#ssbj-report-create');
    expect(ssbjFeatureHref(feature('roles'), null)).toBe('/ssbj/roles');
    expect(ssbjFeatureHref(feature('roles'), 'r-1')).toBe('/ssbj/roles');
  });
});
