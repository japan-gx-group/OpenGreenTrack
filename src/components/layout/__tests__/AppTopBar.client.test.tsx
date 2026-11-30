// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { click, focusElement, render, type RenderResult } from '@/lib/testing/render';
import { getMySsbjRole } from '@/features/ssbj/services/memberRoleService';
import { AppTopBar } from '../AppTopBar.client';

vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('@/hooks/useCurrentUser', () => ({ useCurrentUser: () => ({ profile: { organizationName: 'テスト組織' } }) }));
vi.mock('@/hooks/useAppRefresh', () => ({ useAppRefresh: () => ({ refreshToken: 0, requestRefresh: vi.fn() }) }));
vi.mock('../NotificationBell.client', () => ({ NotificationBell: () => null }));
vi.mock('@/features/ssbj/services/memberRoleService', () => ({ getMySsbjRole: vi.fn() }));

const reportPath = '/ssbj/5b1f0000-1111-4000-8000-000000000001';
let pathname: string;
let rendered: RenderResult;

const mount = (path: string) => {
  pathname = path;
  rendered = render(<AppTopBar />);
  return rendered.container.querySelector('nav[aria-label="パンくず"]')!;
};

const links = (breadcrumb: Element) => Array.from(breadcrumb.querySelectorAll('a'), link => [link.textContent, link.getAttribute('href')]);

const expectCurrent = (breadcrumb: Element, label: string) => {
  const current = breadcrumb.querySelectorAll('[aria-current="page"]');
  expect(current).toHaveLength(1);
  expect(current[0].textContent).toBe(label);
  expect(current[0].closest('a, button')).toBeNull();
  expect(breadcrumb.querySelector('button, [role="menu"], [aria-haspopup]')).toBeNull();
};

afterEach(() => {
  rendered?.unmount();
  vi.resetAllMocks();
});

it('上位階層を直接選べ、移動先が現在地になる', () => {
  const breadcrumb = mount(`${reportPath}/narratives`);
  expect(links(breadcrumb)).toEqual([['SSBJレポート', '/ssbj'], ['レポート詳細', reportPath]]);
  expectCurrent(breadcrumb, '四本柱の文章');
  // 組織名は画面の階層ではなく、現在の組織を示す表示。
  expect(rendered.container.textContent).toContain('テスト組織');
  expect(breadcrumb.textContent).not.toContain('テスト組織');

  const follow = (href: string) => {
    const link = breadcrumb.querySelector<HTMLAnchorElement>(`a[href="${href}"]`)!;
    focusElement(link);
    expect(document.activeElement).toBe(link);
    window.addEventListener('click', event => {
      event.preventDefault();
      pathname = link.getAttribute('href')!;
    }, { once: true });
    click(link);
    rendered.rerender(<AppTopBar />);
  };

  follow(reportPath);
  expect(links(breadcrumb)).toEqual([['SSBJレポート', '/ssbj']]);
  expectCurrent(breadcrumb, 'レポート詳細');

  follow('/ssbj');
  expect(links(breadcrumb)).toEqual([]);
  expectCurrent(breadcrumb, 'SSBJレポート');
  expect(getMySsbjRole).not.toHaveBeenCalled();
});

it('印刷ビューからプレビュー・詳細・一覧に直接戻れる', () => {
  const breadcrumb = mount(`${reportPath}/preview/print`);
  expect(links(breadcrumb)).toEqual([
    ['SSBJレポート', '/ssbj'], ['レポート詳細', reportPath], ['プレビュー', `${reportPath}/preview`],
  ]);
  expectCurrent(breadcrumb, '印刷・PDF');
  // 狭い画面でも階層を隠さず、折り返す。
  expect(breadcrumb.querySelector('ol')?.classList.contains('flex-wrap')).toBe(true);
  expect(breadcrumb.querySelectorAll('a.hidden, li.hidden')).toHaveLength(0);
});

it('SSBJ の権限は一覧へのリンクを表示する', () => {
  const breadcrumb = mount('/ssbj/roles');
  expect(links(breadcrumb)).toEqual([['SSBJレポート', '/ssbj']]);
  expectCurrent(breadcrumb, 'SSBJ の権限');
});

it.each([
  [`${reportPath}/preview`, 'プレビュー'],
  [`${reportPath}/versions`, '保存履歴と出力'],
])('閲覧者が使う %s でも上位階層だけをリンクにし、別タブを提示しない', (path, label) => {
  vi.mocked(getMySsbjRole).mockResolvedValue('viewer');
  const breadcrumb = mount(path);
  expect(links(breadcrumb)).toEqual([['SSBJレポート', '/ssbj'], ['レポート詳細', reportPath]]);
  expectCurrent(breadcrumb, label);
  expect(getMySsbjRole).not.toHaveBeenCalled();
});

it.each([
  ['/locations/example', '拠点詳細'],
  ['/dashboard', 'ダッシュボード'],
  [`${reportPath}/unknown`, 'SSBJレポート詳細'],
])('%s では従来と同じ画面名を表示する', (path, title) => {
  const breadcrumb = mount(path);
  expect(links(breadcrumb)).toEqual([]);
  expectCurrent(breadcrumb, title);
  expect(getMySsbjRole).not.toHaveBeenCalled();
});
