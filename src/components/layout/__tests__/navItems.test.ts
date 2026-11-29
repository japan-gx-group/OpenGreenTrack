import { describe, expect, it } from 'vitest';
import { SSBJ_REPORT_CONTENTS } from '@/features/ssbj/utils/reportContents';
import { getBreadcrumbs, getPageTitle } from '../navItems';

describe('getPageTitle', () => {
  it('SSBJ の権限の画面は、レポート詳細より先に一致させる', () => {
    expect(getPageTitle('/ssbj/roles')).toBe('SSBJ の権限');
    expect(getPageTitle('/ssbj/5b1f0000-1111-4000-8000-000000000001')).toBe('SSBJレポート詳細');
    expect(getPageTitle('/ssbj')).toBe('SSBJレポート');
  });
});

describe('getBreadcrumbs', () => {
  const detailPath = '/ssbj/5b1f0000-1111-4000-8000-000000000001';
  const root = { label: 'SSBJレポート', href: '/ssbj' };
  const detail = { label: 'レポート詳細', href: detailPath };

  it('一覧と詳細は現在地だけを非リンクにする', () => {
    expect(getBreadcrumbs('/ssbj')).toEqual([{ label: root.label }]);
    expect(getBreadcrumbs('/ssbj/')).toEqual([{ label: root.label }]);
    expect(getBreadcrumbs(detailPath)).toEqual([root, { label: detail.label }]);
  });

  it.each(SSBJ_REPORT_CONTENTS)('$label は一覧・同じレポートの詳細・現在地の順に表示する', ({ path, label }) => {
    expect(getBreadcrumbs(`${detailPath}/${path}`)).toEqual([root, detail, { label }]);
  });

  it('印刷ビューはプレビューも上位階層に含める', () => {
    expect(getBreadcrumbs(`${detailPath}/preview/print`)).toEqual([
      root, detail, { label: 'プレビュー', href: `${detailPath}/preview` }, { label: '印刷・PDF' },
    ]);
  });

  it('SSBJ の権限はレポート詳細ではなく一覧の下の階層とする', () => {
    expect(getBreadcrumbs('/ssbj/roles')).toEqual([root, { label: 'SSBJ の権限' }]);
  });

  it.each([
    '/ssbj/roles/risks', '/ssbj/%E0%A4/risks', '/ssbj/%2F/preview',
    '/ssbj/%2e%2e/risks', `${detailPath}/unknown`, `${detailPath}/risks/print`,
    `${detailPath}/preview/other`,
  ])('存在しない階層へのリンクを作らない: %s', path => {
    expect(getBreadcrumbs(path)).toEqual([{ label: getPageTitle(path) }]);
  });

  it.each(['/dashboard', '/locations/example', '/settings/company'])('SSBJ 以外は従来の画面名だけを出す: %s', path => {
    expect(getBreadcrumbs(path)).toEqual([{ label: getPageTitle(path) }]);
  });
});
